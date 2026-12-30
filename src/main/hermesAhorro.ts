// Salidas recortadas y aviso de bucle también para Hermes (v1.30.42 y v1.30.43). Hermes acepta plugins de Python en
// su carpeta (~/.hermes/plugins): kywai deja uno pequeño, «kywai-ahorro», que llama al mismo programa que los ganchos
// de Claude Code (outputSqueeze.ts). Así las reglas son las mismas en los dos agentes.
// - transform_terminal_output: recorta la salida de un comando ruidoso antes de que Hermes la lea.
// - transform_tool_result: si repite la misma llamada 3 veces sin avanzar, pega un aviso a su resultado; si vuelve a
//   atascarse, le pide que pare y cuente.
// - pre_tool_call: a partir de ahí, esa llamada repetida se bloquea (el motivo le llega como resultado).
// Hermes trata pre_tool_call como «si falla, bloquea»: el plugin captura TODO y ante cualquier problema no hace nada.
// Los plugins de carpeta hay que activarlos una vez (`hermes plugins enable`); entran al encenderse el gateway.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { hermesHome } from './hermesModels'
import { squeezeRuntime, type SqueezeRuntime } from './outputSqueeze'

export const HERMES_AHORRO_PLUGIN = 'kywai-ahorro'
/** Sube si cambia el plugin: se reescribe y se vuelve a activar. */
const PLUGIN_VERSION = '1'

export const HERMES_AHORRO_YAML = `name: ${HERMES_AHORRO_PLUGIN}
version: ${PLUGIN_VERSION}.0.0
description: "kywai: recorta las salidas ruidosas de la terminal y avisa cuando Hermes repite la misma llamada sin avanzar"
author: kywai
provides_hooks:
  - pre_tool_call
  - transform_terminal_output
  - transform_tool_result
`

export const HERMES_AHORRO_PY = String.raw`"""kywai-ahorro: salidas recortadas y aviso de bucle para Hermes (lo escribe kywai; se reescribe al actualizarse).

Llama al programa de kywai (kywai-ahorro.cjs) con kywai en modo Node. Si algo falla, no hace nada: Hermes sigue
como siempre. Para desactivarlo: hermes plugins disable kywai-ahorro.
"""
from __future__ import annotations

import base64
import json
import os
import subprocess
from pathlib import Path

_CONFIG = Path(__file__).with_name("kywai.json")
_MIN_CHARS = 3000
_TIMEOUT_S = 8


def _config():
    try:
        c = json.loads(_CONFIG.read_text(encoding="utf-8"))
        if os.path.isfile(c.get("exec", "")) and os.path.isfile(c.get("script", "")):
            return c
    except Exception:
        pass
    return None


def _run(args, text=""):
    c = _config()
    if not c:
        return ""
    env = dict(os.environ)
    env.pop("KYWAI_LLAMADA", None)
    p = subprocess.run([c["exec"], c["script"], args[0], c.get("dir", "")] + list(args[1:]), input=text,
                       capture_output=True, text=True, errors="replace", timeout=_TIMEOUT_S, env=env)
    return p.stdout if p.returncode == 0 else ""


def _b64(s):
    return base64.b64encode(str(s).encode("utf-8", "replace")).decode("ascii")


def register(ctx):
    ctx.register_hook("pre_tool_call", _pre_tool_call)
    ctx.register_hook("transform_terminal_output", _transform_terminal_output)
    ctx.register_hook("transform_tool_result", _transform_tool_result)


def _transform_terminal_output(command=None, output=None, **_kw):
    try:
        if not isinstance(output, str) or len(output) < _MIN_CHARS or not isinstance(command, str):
            return None
        small = _run(["filtrar", _b64(command)], output)
        return small if small.strip() else None
    except Exception:
        return None


# Bucles: la misma llamada 3 veces entre las 6 últimas. Se cuenta aquí (en memoria del gateway, por sesión), sin
# lanzar nada: pre_tool_call corre antes de CADA herramienta y tiene que ser instantáneo.
_REPEATS = 3
_WINDOW = 6
_NUDGE = ("kywai: llevas 3 veces la misma llamada sin avanzar. No la repitas: piensa qué está fallando y prueba "
          "otro enfoque.")
_STOP = ("kywai: te has vuelto a quedar en bucle. No repitas esta llamada: para, y cuenta lo que ya tienes y qué te "
         "falta para seguir.")
_sessions = {}


def _record(kind):
    try:
        c = _config()
        if not c or not c.get("dir"):
            return
        d = Path(c["dir"]) / "llamadas"
        d.mkdir(parents=True, exist_ok=True)
        with open(d / "hermes.jsonl", "a", encoding="utf-8") as f:
            f.write(json.dumps({"k": kind}) + "\n")
    except Exception:
        pass


def _key(tool_name, args):
    if not isinstance(tool_name, str) or not tool_name:
        return None
    try:
        return tool_name + "\0" + json.dumps(args if isinstance(args, dict) else {}, sort_keys=True, ensure_ascii=False)
    except Exception:
        return None


def _state(session_id):
    sid = session_id if isinstance(session_id, str) and session_id else "hermes"
    if len(_sessions) > 200:
        _sessions.clear()
    return _sessions.setdefault(sid, {"calls": [], "warned": False, "blocked": None})


def _pre_tool_call(tool_name=None, args=None, session_id=None, **_kw):
    # Solo bloquea la llamada que ya se le pidió dejar de repetir; lo demás pasa siempre.
    try:
        key = _key(tool_name, args)
        if key and _state(session_id)["blocked"] == key:
            _record("parada")
            return {"action": "block", "message": _STOP}
        return None
    except Exception:
        return None


def _transform_tool_result(tool_name=None, args=None, result=None, session_id=None, **_kw):
    # La llamada se hace; si es la tercera igual, el aviso va pegado a su resultado.
    try:
        key = _key(tool_name, args)
        if not key or not isinstance(result, str):
            return None
        st = _state(session_id)
        st["calls"] = (st["calls"] + [key])[-_WINDOW:]
        if st["calls"].count(key) < _REPEATS:
            return None
        st["calls"] = []
        if st["warned"]:
            st["blocked"] = key
            _record("parada")
            return result + "\n\n" + _STOP
        st["warned"] = True
        _record("bucle")
        return result + "\n\n" + _NUDGE
    except Exception:
        return None
`

/** Lo que el plugin necesita para llamar al programa de kywai. */
export function hermesAhorroConfig(execPath: string, script: string, dir: string): string {
  return JSON.stringify({ exec: execPath, script, dir }, null, 2)
}

/**
 * Deja el plugin en la carpeta de Hermes (si Hermes está instalado) y lo activa la primera vez. Sin Hermes, o si algo
 * falla, no hace nada: Hermes trabaja como antes.
 */
export function installHermesAhorro(script: string, dir: string, runtime: SqueezeRuntime = squeezeRuntime(), home = hermesHome()): void {
  try {
    if (!script || !dir || !existsSync(home)) return
    const pdir = join(home, 'plugins', HERMES_AHORRO_PLUGIN)
    mkdirSync(pdir, { recursive: true })
    writeFileSync(join(pdir, 'plugin.yaml'), HERMES_AHORRO_YAML, 'utf8')
    writeFileSync(join(pdir, '__init__.py'), HERMES_AHORRO_PY, 'utf8')
    writeFileSync(join(pdir, 'kywai.json'), hermesAhorroConfig(runtime.node || runtime.execPath, script, dir), 'utf8')
    const mark = join(pdir, '.activado')
    let done = ''
    try {
      done = readFileSync(mark, 'utf8').trim()
    } catch {
      /* primera vez */
    }
    if (done === PLUGIN_VERSION) return
    const child = spawn('hermes', ['plugins', 'enable', HERMES_AHORRO_PLUGIN], { stdio: 'ignore', shell: process.platform === 'win32', windowsHide: true })
    const timer = setTimeout(() => child.kill(), 60_000)
    child.on('error', () => clearTimeout(timer))
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) {
        try {
          writeFileSync(mark, PLUGIN_VERSION, 'utf8')
        } catch {
          /* se intentará en el próximo arranque */
        }
      }
    })
  } catch (e) {
    console.warn('[ahorro] no se pudo preparar el plugin de Hermes', e)
  }
}
