/**
 * Ajustes → Conectores → Fuentes de internet (31 dic 2026, pedido por el equipo): los 14 sitios donde los agentes buscan y leen con
 * «kywai-reach» (src/main/agentReach). Los que piden cuenta los activa la persona: entra ella, en una ventana aparte de Chrome.
 */
import { useEffect, useState } from "react";
import { ExternalLink, Globe, RefreshCw, Unplug } from "lucide-react";
import {
  CANALES_REACH,
  canalReach,
  type AccionReach,
  type CanalReach,
  type EstadoCanal,
  type EstadoReach,
} from "@shared/agentReach";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";
import { cx, errorText } from "../common/util";
import { Logo, Pill } from "./ConnectorsPieces";
import { Fold } from "./Fold";
import { logoDeApp } from "./logosApps";
import u from "../common/ui.module.css";
import s from "./ConnectorsTab.module.css";

const ESTADO: Record<EstadoCanal, { texto: string; kind: "ok" | "warn" | "off" }> = {
  apagada: { texto: 'Sin activar', kind: "off" },
  activada: { texto: 'Activada', kind: "ok" },
  funciona: { texto: 'Funciona', kind: "ok" },
  entrar: { texto: 'Falta entrar', kind: "warn" },
  espera: { texto: 'En pausa', kind: "warn" },
  falla: { texto: 'No funciona ahora', kind: "warn" },
  falta: { texto: 'Falta una pieza', kind: "warn" },
};

const HACIENDO: Record<AccionReach | "instalar" | "clave", string> = {
  activar: 'Preparando {app}…',
  entrar: 'Preparando {app}: se abrirá una ventana de Chrome aparte. Si te pide añadir la extensión OpenCLI, acéptala; luego entra en tu cuenta ahí.',
  comprobar: 'Comprobando {app}…',
  quitar: 'Quitando {app}…',
  instalar: 'Instalando las fuentes de internet…',
  clave: 'Guardando la clave y preparando lo que falta…',
};

export function FuentesPart() {
  const [st, setSt] = useState<EstadoReach | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clave, setClave] = useState("");
  const trabajo = st?.trabajo ?? null;

  useEffect(() => {
    void api?.reachEstado?.().then(setSt, (e) => setError(errorText(e)));
  }, []);

  // Entrar en una web o instalar puede tardar minutos: se mira cada poco si ya terminó.
  useEffect(() => {
    if (!trabajo) return;
    const id = setInterval(() => void api!.reachEstado!().then(setSt, () => undefined), 2000);
    return () => clearInterval(id);
  }, [!trabajo]);

  if (!api?.reachEstado) return null;

  const pedir = (p: Promise<EstadoReach>): Promise<boolean> => {
    setError(null);
    return p.then(
      (x) => (setSt(x), true),
      (e) => (setError(errorText(e)), false),
    );
  };
  const hacer = (c: CanalReach, accion: AccionReach): void => void pedir(api!.reachAccion!(c.id, accion));
  const quitar = (c: CanalReach): void => {
    if (window.confirm(t("¿Quitar {app}? Se borra también la sesión que guardaba kywai.", { app: c.nombre }))) hacer(c, "quitar");
  };

  const visibles = CANALES_REACH.filter((c) => !st?.nube || c.tipo !== "cuenta");
  const puestas = visibles.filter((c) => !["apagada", "falta", undefined].includes(st?.canales[c.id])).length;

  return (
    <div className={s.directas}>
      <Fold
        title={t("Fuentes de internet")}
        icon={<Globe size={18} />}
        summary={st?.instalado ? t("Activadas: {n} de {total}", { n: puestas, total: visibles.length }) : t("Reddit, YouTube, GitHub, X…")}
      >
        <div className={s.pila}>
          <p className={s.hint}>
            {t("Tus agentes buscan y leen en estos sitios. Solo leen: nunca publican, comentan ni mandan mensajes.")}
          </p>

          {trabajo && (
            <div className={s.waiting} role="status">
              <RefreshCw size={14} aria-hidden="true" className={u.spin} />
              <span className={s.grow}>{t(HACIENDO[trabajo.accion], { app: canalReach(trabajo.canal)?.nombre ?? "" })}</span>
            </div>
          )}
          {(error || (!trabajo && st?.error)) && (
            <p className={s.error} role="alert">
              {error ?? st?.error}
            </p>
          )}

          {st && !st.instalado && !trabajo && (
            <div className={s.waiting}>
              <span className={s.grow}>{t("Se instalan solas al rato de abrir kywai. También puedes ponerlas ya.")}</span>
              <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} onClick={() => hacer(canalReach("bilibili")!, "activar")}>
                {t("Instalar")}
              </button>
            </div>
          )}

          {st?.instalado && (
            <div className={s.connected}>
              {visibles.map((c) => (
                <Canal key={c.id} canal={c} estado={st.canales[c.id]} clave={st.clave} busy={!!trabajo} hacer={hacer} quitar={quitar} />
              ))}
            </div>
          )}

          {st?.instalado && !st.clave && (
            <form
              className={cx(s.card, s.datos)}
              onSubmit={(e) => {
                e.preventDefault();
                void pedir(api!.reachClave!(clave)).then((ok) => ok && setClave(""));
              }}
            >
              <span className={s.name}>{t("Pasar a texto vídeos sin subtítulos y podcasts")}</span>
              <span className={s.desc}>{t("Con una clave gratis de Groq. Se guarda donde trabaja kywai y solo se usa para esto.")}</span>
              <span className={s.row}>
                <input
                  className={cx(s.input, s.grow)}
                  style={{ flexBasis: 200 }}
                  type="password"
                  value={clave}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="gsk_…"
                  aria-label={t("Clave de Groq")}
                  onChange={(e) => setClave(e.target.value)}
                />
                <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!!trabajo || !clave.trim()}>
                  {t("Guardar")}
                </button>
                <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api!.openExternal("https://console.groq.com/keys")}>
                  <ExternalLink size={14} aria-hidden="true" /> {t("Crear la clave")}
                </button>
              </span>
            </form>
          )}

          <p className={s.note}>
            {st?.nube
              ? t("Reddit, LinkedIn, X y las demás webs con cuenta se activan en la app de tu equipo: aquí no hay ventana donde entrar.")
              : t("En las webs con cuenta entras tú, en una ventana de Chrome aparte: kywai no ve tu contraseña ni usa la sesión de tu navegador. Mejor con una cuenta secundaria: esas webs pueden limitar las que se leen con programas.")}
          </p>
          <p className={s.note}>
            {t("La búsqueda en la web pasa por Exa y Jina, servicios de otras empresas. Funciona con Agent Reach, de código abierto.")}
          </p>
        </div>
      </Fold>
    </div>
  );
}

function Canal({
  canal: c,
  estado = "apagada",
  clave,
  busy,
  hacer,
  quitar,
}: {
  canal: CanalReach;
  estado?: EstadoCanal;
  clave: boolean;
  busy: boolean;
  hacer: (c: CanalReach, a: AccionReach) => void;
  quitar: (c: CanalReach) => void;
}) {
  const puesta = estado !== "apagada";
  const e = c.tipo === "clave" && !clave ? { texto: 'Falta la clave', kind: "off" as const } : ESTADO[estado];
  const boton = (texto: string, accion: AccionReach, fuerte = false) => (
    <button
      type="button"
      className={cx(u.btn, u.btnSm, fuerte && u.btnPrimary)}
      disabled={busy}
      aria-label={`${t(texto)} ${c.nombre}`}
      onClick={() => hacer(c, accion)}
    >
      {t(texto)}
    </button>
  );
  return (
    <div className={cx(s.card, s.cardRow, s.connCard)}>
      <Logo app={{ slug: c.id, name: c.nombre, logo: logoDeApp(c.id) }} />
      <span className={s.text}>
        <span className={s.name}>
          {c.nombre} <Pill kind={e.kind}>{t(e.texto)}</Pill>
        </span>
        <span className={s.desc}>
          {t(c.da)}
          {c.inestable && ` · ${t("Experimental: puede dejar de ir")}`}
        </span>
      </span>
      <span className={s.connActions}>
        {c.tipo !== "cuenta" && estado === "falta" && (c.tipo === "libre" || clave) && boton('Instalar', "activar")}
        {c.tipo === "cuenta" && !puesta && boton('Activar', "entrar")}
        {c.tipo === "cuenta" && puesta && (
          <>
            {boton('Comprobar', "comprobar", estado === "activada")}
            {boton('Entrar', "entrar", estado === "entrar")}
            <button
              type="button"
              className={cx(u.btn, u.btnSm, s.quiet)}
              disabled={busy}
              title={t("Quitar")}
              aria-label={`${t("Quitar")} ${c.nombre}`}
              onClick={() => quitar(c)}
            >
              <Unplug size={14} aria-hidden="true" />
            </button>
          </>
        )}
      </span>
    </div>
  );
}
