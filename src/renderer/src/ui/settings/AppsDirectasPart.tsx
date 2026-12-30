/**
 * Ajustes → Conectores → Conexión directa (24 dic 2026, pedido por el equipo): apps en las que se inicia sesión en el navegador,
 * sin Composio y sin gastar acciones. Al terminar, la tarjeta se pone en verde sola. No hace falta cuenta kywai.
 */
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, RefreshCw, Search, Unplug, Zap } from "lucide-react";
import {
  APPS_DIRECTAS,
  appDirecta,
  type AppDirecta,
  type CategoriaDirecta,
  type ConectarDirecta,
  type DatosDirecta,
  type EstadoDirectas,
} from "@shared/appsDirectas";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";
import { cx, errorText } from "../common/util";
import { Logo, Pill } from "./ConnectorsPieces";
import { Fold } from "./Fold";
import { logoDeApp } from "./logosApps";
import u from "../common/ui.module.css";
import s from "./ConnectorsTab.module.css";

const CATEGORIAS: Record<CategoriaDirecta, string> = {
  documentos: 'Documentos',
  tareas: 'Tareas y proyectos',
  diseno: 'Diseño y webs',
  reuniones: 'Reuniones',
  ventas: 'Ventas y clientes',
  pagos: 'Pagos',
  codigo: 'Código',
  datos: 'Datos',
};

const conLogo = (a: AppDirecta) => ({
  slug: a.slug,
  name: a.name,
  logo: logoDeApp(a.slug),
});

export function AppsDirectasPart() {
  const [st, setSt] = useState<EstadoDirectas | null>(null);
  const [query, setQuery] = useState("");
  const [todas, setTodas] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** La app que pide datos (una clave o una app propia) antes de conectar. */
  const [pide, setPide] = useState<AppDirecta | null>(null);
  const [pegada, setPegada] = useState("");
  const waiting = st?.waiting ? appDirecta(st.waiting.slug) : null;

  useEffect(() => {
    void api?.appsDirectasEstado?.().then(setSt, (e) => setError(errorText(e)));
  }, []);

  // Mientras se inicia sesión en el navegador, se mira cada poco si ya terminó.
  useEffect(() => {
    if (!st?.waiting) return;
    const id = setInterval(
      () => void api!.appsDirectasEstado!().then(setSt, () => undefined),
      2000,
    );
    return () => clearInterval(id);
  }, [st?.waiting?.url]);

  const libres = useMemo(() => {
    const q = query.trim().toLowerCase();
    const puestas = new Set(st?.connected.map((a) => a.slug));
    return APPS_DIRECTAS.filter(
      (a) =>
        !puestas.has(a.slug) &&
        (!q || `${a.name} ${t(CATEGORIAS[a.cat])}`.toLowerCase().includes(q)),
    );
  }, [query, st]);

  // Son muchas: sin buscar salen las primeras y el resto, al pedirlo.
  const visibles = todas || query.trim() ? libres : libres.slice(0, 24);

  if (!api?.appsDirectasEstado) return null;

  const run = async (key: string, fn: () => Promise<unknown>): Promise<void> => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const connect = (app: AppDirecta, datos?: DatosDirecta): void => {
    if (app.modo !== "navegador" && !datos) {
      setError(null);
      setPide(app);
      return;
    }
    void run(`connect:${app.slug}`, async () => {
      const r: ConectarDirecta = await api!.appsDirectasConectar!(app.slug, datos);
      setSt(await api!.appsDirectasEstado!());
      if ("error" in r) return setError(r.error);
      setPide(null);
      setPegada("");
      if ("url" in r) void api!.openExternal(r.url);
    });
  };

  const pegar = (): void =>
    void run("pegar", async () => {
      const ok = await api!.appsDirectasVuelta!(pegada);
      const next = await api!.appsDirectasEstado!();
      setSt(next);
      if (ok) setPegada("");
      else if (!next.error) setError(t("Esa dirección no es la de este inicio de sesión. Cópiala entera de la barra del navegador."));
    });

  const disconnect = (app: AppDirecta): void => {
    if (!window.confirm(t("¿Desconectar {app}? Tus agentes dejarán de poder usarla.", { app: app.name }))) return;
    void run(`off:${app.slug}`, async () => setSt(await api!.appsDirectasDesconectar!(app.slug)));
  };

  return (
    <div className={s.directas}>
    <Fold
      title={t("Conexión directa")}
      icon={<Zap size={18} />}
      summary={
        st?.connected.length
          ? t("Conectadas ({n})", { n: st.connected.length })
          : t("{n} apps, sin gastar acciones", { n: APPS_DIRECTAS.length })
      }
      defaultOpen
    >
      <div className={s.pila}>
      <p className={s.hint}>
        {t(
          "Inicias sesión en la propia app desde tu navegador y tus agentes la usan sin límite de acciones. El permiso se guarda cifrado donde trabaja kywai.",
        )}
      </p>

      {waiting && (
        <div className={s.waiting} role="status">
          <RefreshCw size={14} aria-hidden="true" className={u.spin} />
          <span className={s.grow}>
            {t("Autoriza {app} en la página que se ha abierto. Aquí se pondrá en verde en cuanto termines.", { app: waiting.name })}
          </span>
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api!.openExternal(st!.waiting!.url)}>
            {t("Abrir otra vez")}
          </button>
          <button
            type="button"
            className={cx(u.btn, u.btnSm, s.quiet)}
            onClick={() => void run("cancel", async () => setSt(await api!.appsDirectasCancelar!()))}
          >
            {t("Cancelar")}
          </button>
          <details className={s.paste}>
            <summary>{t("¿La página no carga al terminar?")}</summary>
            <p className={s.hint}>{t("Copia la dirección de esa página y pégala aquí.")}</p>
            <form
              className={s.row}
              onSubmit={(e) => {
                e.preventDefault();
                pegar();
              }}
            >
              <input
                className={cx(s.input, s.grow)}
                value={pegada}
                spellCheck={false}
                autoComplete="off"
                aria-label={t("Dirección de la página")}
                placeholder="http://localhost…"
                onChange={(e) => setPegada(e.target.value)}
              />
              <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!!busy || !pegada.trim()}>
                {t("Terminar")}
              </button>
            </form>
          </details>
        </div>
      )}

      {pide && st && (
        <DatosApp
          key={pide.slug}
          app={pide}
          redirect={st.redirect}
          busy={!!busy}
          onCancel={() => setPide(null)}
          onSend={(d) => connect(pide, d)}
        />
      )}

      {(error || st?.error) && (
        <p className={s.error} role="alert">
          {error ?? st?.error}
        </p>
      )}

      {!!st?.connected.length && (
        <div className={s.connected}>
          {st.connected.map((c) => {
            const app = appDirecta(c.slug);
            if (!app) return null;
            const ok = c.status === "active";
            return (
              <div key={c.slug} className={cx(s.card, s.cardRow, s.connCard)}>
                <Logo app={conLogo(app)} />
                <span className={s.text}>
                  <span className={s.name}>
                    {app.name}{" "}
                    {ok ? <Pill kind="ok">{t("Conectada")}</Pill> : <Pill kind="warn">{t("Hay que volver a conectarla")}</Pill>}
                  </span>
                  <span className={s.desc}>
                    {!ok
                      ? t("El permiso caducó o se quitó en {app}.", { app: app.name })
                      : c.canAct
                        ? t("Puede actuar: leer, crear y enviar. Borrar, bloqueado.")
                        : t("Solo leer")}
                  </span>
                </span>
                <span className={s.connActions}>
                  {ok ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={c.canAct}
                      className={s.switchBtn}
                      disabled={!!busy}
                      title={
                        c.canAct
                          ? t("Pulsa para que vuelva a solo leer")
                          : t("Deja que tus agentes también creen y envíen (borrar sigue bloqueado)")
                      }
                      aria-label={t("Puede actuar")}
                      onClick={() => void run(`act:${c.slug}`, async () => setSt(await api!.appsDirectasPermitir!(c.slug, !c.canAct)))}
                    >
                      <span className={cx(u.switch, c.canAct && u.switchOn)} aria-hidden="true" />
                    </button>
                  ) : (
                    <button type="button" className={cx(u.btn, u.btnSm, s.btnWarn)} disabled={!!busy} onClick={() => connect(app)}>
                      {t("Volver a conectar")}
                    </button>
                  )}
                  <button
                    type="button"
                    className={cx(u.btn, u.btnSm, s.quiet)}
                    disabled={!!busy}
                    title={t("Desconectar")}
                    onClick={() => disconnect(app)}
                  >
                    <Unplug size={14} aria-hidden="true" />
                    <span className={s.hideNarrow}>{t("Desconectar")}</span>
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      )}

      <label className={s.search}>
        <Search size={15} aria-hidden="true" />
        <input
          value={query}
          spellCheck={false}
          placeholder={t("Busca una app (Notion, Linear, Canva…)")}
          aria-label={t("Buscar")}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {libres.length ? (
        <div className={s.grid}>
          {visibles.map((a) => (
            <div key={a.slug} className={s.tile}>
              <Logo app={conLogo(a)} small />
              <span className={s.tileName} title={a.name}>
                {a.name}
                <small className={s.tileNote}>
                  {a.modo === "clave" ? t("Con tu clave") : a.modo === "propia" ? t("Con tu propia app") : t(CATEGORIAS[a.cat])}
                </small>
              </span>
              <button
                type="button"
                className={cx(u.btn, u.btnSm, a.modo === "navegador" && u.btnPrimary)}
                disabled={!!busy}
                aria-label={`${t("Conectar")} ${a.name}`}
                onClick={() => connect(a)}
              >
                {busy === `connect:${a.slug}` ? t("Abriendo…") : t("Conectar")}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className={s.muted}>{t("Aquí no está. Búscala abajo, en «Conecta una app».")}</p>
      )}
      {visibles.length < libres.length && (
        <button type="button" className={cx(u.btn, u.btnSm, s.verMas)} onClick={() => setTodas(true)}>
          {t("Ver más ({n})", { n: libres.length - visibles.length })}
        </button>
      )}
      <p className={s.note}>
        {t("Nia, los avisos de mensajes nuevos y las tareas que se disparan con una app siguen usando las apps de abajo (Composio).")}
      </p>
      </div>
    </Fold>
    </div>
  );
}

/** Lo que hay que poner a mano: una clave de la cuenta o los datos de una app propia. */
function DatosApp({
  app,
  redirect,
  busy,
  onCancel,
  onSend,
}: {
  app: AppDirecta;
  redirect: string;
  busy: boolean;
  onCancel: () => void;
  onSend: (d: DatosDirecta) => void;
}) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const clave = app.modo === "clave";
  return (
    <form
      className={cx(s.card, s.datos)}
      onSubmit={(e) => {
        e.preventDefault();
        onSend(clave ? { token: a } : { clientId: a, clientSecret: b });
      }}
    >
      <span className={s.name}>{t("Conectar {app}", { app: app.name })}</span>
      <span className={s.desc}>
        {clave
          ? t("Crea una clave en {app} y pégala aquí. Se guarda cifrada.", { app: app.name })
          : t("{app} no deja que otras apps entren solas: crea la tuya allí, ponle esta dirección de vuelta y pega sus datos.", { app: app.name })}
      </span>
      {!clave && <code className={s.redirect}>{redirect}</code>}
      <input
        className={s.input}
        type={clave ? "password" : "text"}
        value={a}
        autoFocus
        autoComplete="off"
        spellCheck={false}
        placeholder={clave ? t("Clave") : "Client ID"}
        aria-label={clave ? t("Clave") : "Client ID"}
        onChange={(e) => setA(e.target.value)}
      />
      {!clave && (
        <input
          className={s.input}
          type="password"
          value={b}
          autoComplete="off"
          placeholder="Client secret"
          aria-label="Client secret"
          onChange={(e) => setB(e.target.value)}
        />
      )}
      <span className={s.row}>
        <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || !a.trim()}>
          {t("Conectar")}
        </button>
        {app.crear && (
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api!.openExternal(app.crear!)}>
            <ExternalLink size={14} aria-hidden="true" /> {clave ? t("Crear la clave") : t("Crear la app")}
          </button>
        )}
        <button type="button" className={cx(u.btn, u.btnSm, s.quiet)} onClick={onCancel}>
          {t("Cancelar")}
        </button>
      </span>
    </form>
  );
}
