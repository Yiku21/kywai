"""El lanzador de kywai para Agent Reach (lo escribe la app; se vuelve a escribir en cada versión).

Agent Reach (https://github.com/Panniantong/Agent-Reach, MIT) se instala tal cual, sin tocar sus archivos. Aquí se cambia,
solo mientras corre, lo que choca con las reglas de kywai:
  - su navegador es el Chrome de siempre, sin disfraz: nunca descarga CloakBrowser;
  - nunca copia la sesión del Chrome de la persona: ella entra, a mano, en una ventana aparte;
  - activar, entrar, salir y configurar solo lo hace la persona desde Ajustes (KYWAI_AGENT_REACH=1), no un agente;
  - un canal sin activar solo usa la búsqueda pública: no instala nada por su cuenta;
  - sus datos van en la carpeta de kywai, y no enseña anuncios ni avisos de versión.
"""

import atexit
import os
import runpy
import shutil
import subprocess
import sys
import tempfile
import types
from pathlib import Path

AQUI = Path(__file__).resolve().parent
VIGILANTE = "agent_reach.runtime.browser_watcher"
NAVEGADOR = {"opencli", "boss-agent-cli"}
#: Acciones que abren el navegador aunque su nombre no lo diga.
CON_SESION = {("xueqiu", "hot_posts"), ("xueqiu", "hot_stocks")}
DE_AJUSTES = {"setup", "add", "remove", "login", "logout", "browser", "skill", "check", "update", "uninstall", "configure"}
ACTIVAR = ("Este canal no está activado o le falta algo. Dile a la persona que lo active en Ajustes > Conectores > "
           "Fuentes de internet. No lo instales tú ni busques otro camino para entrar.")
ENTRAR = ("Hace falta la sesión de la persona. Dile que entre ella en Ajustes > Conectores > Fuentes de internet. "
          "Nunca le pidas la contraseña ni un código.")
PISTAS = {
    "NEED_SETUP": ACTIVAR,
    "NEED_LOGIN": ENTRAR,
    "PLATFORM_BLOCKED": "La web ha bloqueado el acceso o pide una comprobación. Para aquí, no lo saltes ni lo repitas, y díselo a la persona.",
    "RATE_LIMITED": "La web pide ir más despacio. No insistas: usa otra fuente o espera.",
    "UPSTREAM_BROKEN": "Este canal no funciona ahora. Dilo y usa otra fuente; no lo repitas en bucle.",
    "TIMEOUT": "Ha tardado demasiado. Prueba una vez más como mucho o usa otra fuente.",
    "BUSY": "El navegador está ocupado o la persona está entrando en su cuenta. Prueba en un minuto.",
}


def permitido() -> bool:
    return os.environ.get("KYWAI_AGENT_REACH") == "1"


def carpeta_de_datos() -> Path:
    """La de kywai o, si el agente corre encerrado y no puede escribir ahí, una de usar y tirar (sin canales activados)."""
    datos = AQUI / "datos"
    try:
        datos.mkdir(mode=0o700, parents=True, exist_ok=True)
        with tempfile.TemporaryFile(dir=datos):
            return datos
    except OSError:
        suelta = tempfile.mkdtemp(prefix="kywai-reach-")
        atexit.register(shutil.rmtree, suelta, ignore_errors=True)
        return Path(suelta)


def preparar() -> None:
    os.environ.setdefault("REACH_BROWSER_PORT", "9377")  # el 9222 lo usan otros programas
    os.environ["AGENT_REACH_NO_CLOUD_HINT"] = "1"
    datos = carpeta_de_datos()

    from agent_reach.utils import paths
    paths.home_dir = lambda: datos  # antes que nada: los demás módulos lo copian al importarse

    from agent_reach.runtime import browser, cloud_hint, session_reuse, update_notice
    from agent_reach.runtime.result import NEED_SETUP, ReachError
    cloud_hint.maybe_hint_for_payload = lambda *a, **k: None
    update_notice.notice = lambda *a, **k: None

    def chrome(*, retry_cloak=False):
        exe = browser._system_chrome()
        if not exe:
            raise ReachError(NEED_SETUP, "Google Chrome is not installed",
                             hint="Falta Google Chrome. La persona lo instala desde google.com/chrome y lo vuelve a intentar.")
        browser.update_state(backend="chrome", executable=exe, launcher_python=None, fallback_reason=None)
        return exe

    browser.ensure_chrome = chrome
    session_reuse.profiles = lambda: []
    session_reuse._source_cookies = lambda *a, **k: ([], "kywai")

    # El vigilante del navegador es otro proceso: que arranque por aquí, con estos mismos cambios.
    def popen(argv, *a, **k):
        if isinstance(argv, list) and argv[1:3] == ["-m", VIGILANTE]:
            argv = [sys.executable, "-I", str(AQUI / Path(__file__).name), "--vigilante", *argv[3:]]
        return subprocess.Popen(argv, *a, **k)

    browser.subprocess = types.SimpleNamespace(**{**vars(subprocess), "Popen": popen})


def ajustar_ordenes():
    from agent_reach.runtime import cli, dispatch, manage, state
    from agent_reach.runtime.result import NEED_SETUP, ReachError, envelope
    correr, emitir, entrada = cli.run_action, cli._emit, cli.main

    def run_action(canal, accion, params, *, timeout=dispatch.DEFAULT_TIMEOUT, only_backend=None):
        accion_real = dispatch.find_action(canal, accion)
        if accion_real is None or manage.is_added(canal, state.load()):
            return correr(canal, accion, params, timeout=timeout, only_backend=only_backend)
        vias = {v for v, _ in accion_real.backends}
        necesita = bool(vias & NAVEGADOR) or (canal.name, accion) in CON_SESION
        if necesita and (not accion_real.public_web or only_backend in NAVEGADOR):
            return envelope(channel=canal.name, action=accion, error=ReachError(NEED_SETUP, canal.name + " is not activated"))
        fuera = correr(canal, accion, params, timeout=timeout, only_backend="public-web" if necesita else only_backend)
        if necesita and not fuera["ok"] and fuera["error"]["code"] != "BAD_INPUT":
            fuera["error"]["hint"] = "La búsqueda pública no ha dado nada. " + ACTIVAR
        return fuera

    def _emit(payload):
        error = payload.get("error")
        if isinstance(error, dict):
            pista = str(error.get("hint") or "")
            if error.get("code") in PISTAS and not pista.startswith(("La búsqueda pública", "Falta Google Chrome")):
                error["hint"] = PISTAS[error["code"]]
            for k in ("message", "hint"):
                error[k] = str(error.get(k) or "").replace("agent-reach", "kywai-reach")
        for canal in payload.get("channels") or [] if "commands" in payload else []:
            canal["activated"] = manage.is_added(cli._channel(canal["name"]), state.load())
            for a in canal["actions"]:
                a["usage"] = a["usage"].replace("agent-reach", "kywai-reach", 1)
            if canal.get("login"):
                canal["login"].pop("command", None)
        if "commands" in payload:
            payload["commands"] = {k: v.replace("agent-reach", "kywai-reach") for k, v in payload["commands"].items()}
        return emitir(payload)

    def main(argv):
        if not argv or argv[0] in ("help", "-h", "--help"):
            argv = ["channels"]
        if argv[0] in DE_AJUSTES and not permitido():
            return _emit({"schema_version": 1, "ok": False, "action": argv[0], "result": None, "error": {
                "code": "NOT_ALLOWED", "message": "'" + argv[0] + "' is only for the user",
                "hint": "Esto lo hace la persona en Ajustes > Conectores > Fuentes de internet."}})
        return entrada(argv)

    cli.run_action, cli._emit, cli.main = run_action, _emit, main


if __name__ == "__main__":
    preparar()
    if sys.argv[1:2] == ["--vigilante"]:
        sys.argv = [sys.argv[0], *sys.argv[2:]]
        runpy.run_module(VIGILANTE, run_name="__main__")
    else:
        ajustar_ordenes()
        from agent_reach.cli import main
        main()
