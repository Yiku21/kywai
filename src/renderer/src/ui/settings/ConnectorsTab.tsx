/**
 * Ajustes → Conectores (1.18.0, pedido por el equipo): las apps de Composio con las que trabajan los agentes (Gmail,
 * Drive, GitHub, Notion…), cada una con su estado y su botón para conectar, desconectar o dejar que actúe, y debajo
 * las integraciones propias de kywai (Slack, Teams, Telegram, WhatsApp, Mi YouTube)
 * con un acceso a donde se configuran. Antes estaba en Extensiones → Apps conectadas y solo enseñaba la lista.
 *
 * En la instalación propia hay que enlazar antes el equipo con la cuenta kywai (código corto que se confirma en Mi
 * cuenta); en kywai Cloud ya va enlazado con el espacio. Conectar abre la página segura del servicio en el navegador
 * y la pestaña mira cada pocos segundos hasta que la app sale conectada. kywai nunca ve las contraseñas.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Fold } from "./Fold";
import {
  Bell,
  Blocks,
  Hash,
  MessageCircle,
  Plug,
  RefreshCw,
  Search,
  Send,
  Play,
  Unplug,
  Users,
} from "lucide-react";
import type {
  ConnectedConnector,
  ConnectorApp,
  ConnectorsState,
} from "@shared/connectors";
import {
  KYWAI_CREDITS_URL,
  type KywaiAppsProblem,
  type KywaiAppsStatus,
} from "@shared/kywaiApps";
import type {
  EstadoVigilanteMensajes,
  SlackStatus,
  TeamsStatus,
  TelegramStatus,
  WhatsAppStatus,
} from "@shared/types";
import { directaDeComposio } from "@shared/appsDirectas";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";
import { useYoutubeAccount } from "@/lib/youtubeAccount";
import { cx, errorText } from "../common/util";
import { AppsDirectasPart } from "./AppsDirectasPart";
import { FuentesPart } from "./FuentesPart";
import { Logo, Pill } from "./ConnectorsPieces";
import { WebApiPart } from "./WebApiPart";
import u from "../common/ui.module.css";
import s from "./ConnectorsTab.module.css";

/** Abre otra pestaña de Ajustes (y, si se da, una de sus secciones). Lo pasa SettingsDialog para no importarse en círculo. */
export type OpenSettingsAt = (
  tab: "connection",
  section?: string,
) => void;

/** Cada cuánto se mira si la app ya quedó conectada, y durante cuánto tiempo como mucho. */
const WAIT_EVERY = 4000;
const WAIT_FOR = 5 * 60_000;

export function appsProblem(p: KywaiAppsProblem): string {
  switch (p) {
    case "offline":
      return t(
        "No se pudo llegar a cuenta.kywai.app. Comprueba la conexión a internet de este equipo.",
      );
    case "disabled":
      return t(
        "Las apps conectadas todavía no están activadas en kywai. Vuelve a intentarlo más adelante.",
      );
    case "busy":
      return t(
        "Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.",
      );
    case "denied":
      return t("Se rechazó el enlace en Mi cuenta. No se ha enlazado nada.");
    case "expired":
      return t(
        "El código caducó. Vuelve a pulsar «Enlazar con mi cuenta kywai».",
      );
    case "unlinked":
      return t(
        "Este equipo se desenlazó de tu cuenta kywai. Vuelve a enlazarlo para usar tus apps.",
      );
    case "tools":
      return t(
        "Tus apps están conectadas, pero no se pudieron dar a los agentes. Pulsa «Comprobar» en un momento.",
      );
    default:
      return t(
        "Algo falló al hablar con tu cuenta kywai. Vuelve a intentarlo en un momento.",
      );
  }
}

function stateProblem(st: ConnectorsState): string | null {
  if (st.status !== "error") return null;
  if (st.message) return st.message;
  if (st.reason === "offline") return appsProblem("offline");
  if (st.reason === "disabled") return appsProblem("disabled");
  if (st.reason === "auth")
    return t(
      "Tu cuenta kywai no dejó entrar a este equipo. Desenlázalo y vuelve a enlazarlo.",
    );
  return appsProblem("failed");
}

export function ConnectorsTab({ openAt }: { openAt: OpenSettingsAt }) {
  return (
    <>
      <header className={s.head}>
        <h3 className={s.title}>{t("Conectores")}</h3>
        <p className={s.subtitle}>
          {t(
            "Las apps con las que trabajan tus agentes. Conecta o desconecta cada una con un clic; kywai nunca ve tus contraseñas.",
          )}
        </p>
      </header>
      <AppsDirectasPart />
      <FuentesPart />
      <ComposioPart />
      <MessageWatchPart />
      <WebApiPart />
      <OwnIntegrations openAt={openAt} />
    </>
  );
}

/**
 * Avisarme de mensajes nuevos (17 dic 2026): lo nuevo que te llega por Teams, Gmail, Outlook, Slack… sale en
 * «Te necesita», en el móvil y en kywai pocket. Encendido para todos; aquí se ve qué apps avisan y se puede apagar.
 */
function MessageWatchPart() {
  const [st, setSt] = useState<EstadoVigilanteMensajes | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!api?.vigilanteMensajes) return;
    void api.vigilanteMensajes().then(setSt, (e) => setError(errorText(e)));
  }, []);
  if (!api?.vigilanteMensajesEncender || (!st && !error)) return null;
  const toggle = async (): Promise<void> => {
    if (!st) return;
    setBusy(true);
    setError(null);
    try {
      setSt(await api!.vigilanteMensajesEncender!(!st.encendido));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const watching = st?.apps.filter((a) => a.vigilando) ?? [];
  const without = st?.apps.filter((a) => !a.vigilando && a.motivo) ?? [];
  return (
    <section className={cx(s.card, s.cardRow)}>
      <span className={cx(s.logo, s.logoPlug)} aria-hidden="true">
        <Bell size={18} />
      </span>
      <span className={s.text}>
        <span className={s.name}>{t("Avisarme de mensajes nuevos")}</span>
        <span className={s.desc}>
          {t(
            "Cuando te escriben o te mandan algo por tus apps conectadas (Teams, Gmail, Outlook, Slack…), el Agente kywai lo lee y te avisa en «Te necesita», en el móvil y en kywai pocket si es para ti.",
          )}
        </span>
        {st?.encendido && (
          <span className={s.desc}>
            {watching.length
              ? t("Avisando de: {apps}", {
                  apps: watching.map((a) => a.nombre).join(", "),
                })
              : t("Aún no hay ninguna app que avise. Conecta una arriba.")}
            {without.length > 0 &&
              " · " +
                t("Sin aviso posible: {apps}", {
                  apps: without.map((a) => a.nombre).join(", "),
                })}
          </span>
        )}
        {error && (
          <span className={s.error} role="alert">
            {error}
          </span>
        )}
      </span>
      {st && (
        <button
          type="button"
          role="switch"
          aria-checked={st.encendido}
          className={s.switchBtn}
          disabled={busy}
          aria-label={t("Avisarme de mensajes nuevos")}
          onClick={() => void toggle()}
        >
          <span
            className={cx(u.switch, st.encendido && u.switchOn)}
            aria-hidden="true"
          />
        </button>
      )}
    </section>
  );
}

/** Las apps de Composio: enlazar el equipo (si hace falta), las conectadas y el buscador. */
function ComposioPart() {
  const [link, setLink] = useState<KywaiAppsStatus | null>(null);
  const [st, setSt] = useState<ConnectorsState | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<{
    slug: string;
    name: string;
    url: string;
    since: number;
  } | null>(null);
  const queryRef = useRef("");
  queryRef.current = query;
  const usable = !!link && (link.inCloud || link.linked);

  const load = (check = false): Promise<ConnectorsState | null> =>
    api!.connectorsList
      ? api!.connectorsList(queryRef.current, check).then(
          (r) => {
            setSt(r);
            return r;
          },
          (e) => {
            setError(errorText(e));
            return null;
          },
        )
      : Promise.resolve(null);

  useEffect(() => {
    api!.kywaiAppsStatus().then(setLink, (e) => setError(errorText(e)));
  }, []);

  // Mientras espera la confirmación del enlace en el navegador, se mira cada pocos segundos.
  useEffect(() => {
    if (!link?.waiting) return;
    const id = setInterval(
      () => void api!.kywaiAppsStatus().then(setLink, () => undefined),
      2500,
    );
    return () => clearInterval(id);
  }, [link?.waiting]);

  // Enlazado (o en la nube): se lee el estado, preguntando de nuevo a Composio la primera vez.
  useEffect(() => {
    if (usable) void load(true);
  }, [usable]);

  // El buscador espera a que se deje de escribir.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!usable) return;
    const id = setTimeout(() => void load(false), 300);
    return () => clearTimeout(id);
  }, [query]);

  // Tras pulsar «Conectar»: se mira cada pocos segundos hasta que esa app sale conectada (o pasa el tiempo).
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => {
      if (Date.now() - waiting.since > WAIT_FOR) {
        setWaiting(null);
        return;
      }
      void load(true).then((r) => {
        if (
          r?.status === "ok" &&
          r.connected.some(
            (a) => a.slug === waiting.slug && a.status === "active",
          )
        )
          setWaiting(null);
      });
    }, WAIT_EVERY);
    return () => clearInterval(id);
  }, [waiting]);

  const run = async (
    key: string,
    fn: () => Promise<unknown>,
  ): Promise<void> => {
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

  const connect = (app: ConnectorApp): Promise<void> =>
    run(`connect:${app.slug}`, async () => {
      const r = await api!.connectorsConnect!(app.slug);
      if ("url" in r) {
        void api!.openExternal(r.url);
        setWaiting({
          slug: app.slug,
          name: app.name,
          url: r.url,
          since: Date.now(),
        });
      } else {
        setError(
          r.error === "offline"
            ? appsProblem("offline")
            : r.error === "none" || r.error === "failed"
              ? t(
                  "No pudimos abrir la conexión con {app}. Inténtalo de nuevo en un momento.",
                  { app: app.name },
                )
              : r.error,
        );
      }
    });

  const disconnect = (app: ConnectedConnector): void => {
    if (
      !window.confirm(
        t("¿Desconectar {app}? Tus agentes dejarán de poder usarla.", {
          app: app.name,
        }),
      )
    )
      return;
    void run(`off:${app.slug}`, async () =>
      setSt(await api!.connectorsDisconnect!(app.slug)),
    );
  };

  const permit = (app: ConnectedConnector): Promise<void> =>
    run(`act:${app.slug}`, async () =>
      setSt(await api!.connectorsPermission!(app.slug, !app.canAct)),
    );

  const linkRun = (fn: () => Promise<KywaiAppsStatus>): Promise<void> =>
    run("link", async () => {
      const r = await fn();
      setLink(r);
      if (r.linkUrl && r.waiting) void api!.openExternal(r.linkUrl);
    });

  if (!link) return <p className={s.muted}>{error ?? t("Cargando…")}</p>;

  // Instalación propia sin enlazar: primero, enlazar el equipo con la cuenta kywai.
  if (!usable) {
    return (
      <section className={s.card}>
        <div className={s.cardHead}>
          <span className={cx(s.logo, s.logoPlug)} aria-hidden="true">
            <Plug size={18} />
          </span>
          <span className={s.text}>
            <span className={s.name}>
              {t("Enlaza este equipo con tu cuenta kywai")}
            </span>
            <span className={s.desc}>
              {t(
                "Para conectar Gmail, Google Drive, YouTube, Notion, GitHub y más de mil apps. Necesitas una cuenta kywai (gratis): con kywai instalado en tu equipo tienes {n} acciones con apps al día.",
                { n: 50 },
              )}
            </span>
          </span>
        </div>
        {link.waiting ? (
          <>
            <p className={s.muted}>
              {t(
                "Confirma el enlace en la página de Mi cuenta que se ha abierto. Comprueba que muestra este código:",
              )}
            </p>
            <p className={s.code}>{link.code}</p>
            <div className={s.row}>
              {link.linkUrl && (
                <button
                  type="button"
                  className={cx(u.btn, u.btnSm)}
                  onClick={() => void api!.openExternal(link.linkUrl!)}
                >
                  {t("Abrir otra vez")}
                </button>
              )}
              <button
                type="button"
                className={cx(u.btn, u.btnSm)}
                disabled={busy === "link"}
                onClick={() => void linkRun(() => api!.kywaiAppsCancel())}
              >
                {t("Cancelar")}
              </button>
            </div>
          </>
        ) : (
          <div className={s.row}>
            <button
              type="button"
              className={cx(u.btn, u.btnSm, u.btnPrimary)}
              disabled={busy === "link"}
              onClick={() => void linkRun(() => api!.kywaiAppsLink())}
            >
              <Plug size={14} aria-hidden="true" />{" "}
              {t("Enlazar con mi cuenta kywai")}
            </button>
          </div>
        )}
        {link.problem && (
          <p className={s.error} role="alert">
            {appsProblem(link.problem)}
          </p>
        )}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
      </section>
    );
  }

  const ok = st?.status === "ok" ? st : null;
  const problem = st ? stateProblem(st) : null;
  const pct =
    ok && ok.limit > 0
      ? Math.min(100, Math.round((ok.used * 100) / ok.limit))
      : 0;
  const outOfFree =
    !!ok && !ok.cloud && ok.limit > 0 && ok.used >= ok.limit && !ok.extra;

  return (
    <>
      <div className={s.strip}>
        <span className={cx(s.dot, problem && s.dotOff)} aria-hidden="true" />
        <span className={s.stripName}>
          {link.inCloud ? t("kywai Cloud") : t("Enlazado con tu cuenta kywai")}
        </span>
        {ok && ok.limit > 0 && (
          <>
            <span className={s.stripSep} aria-hidden="true">
              ·
            </span>
            <span>
              {t("Acciones hoy: {used} de {limit}", {
                used: ok.used,
                limit: ok.limit,
              })}
            </span>
            <span
              className={s.meter}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-label={t("Acciones hoy")}
            >
              <i style={{ width: `${pct}%` }} />
            </span>
          </>
        )}
        <span className={s.stripBtns}>
          <button
            type="button"
            className={cx(u.btn, u.btnSm)}
            disabled={!!busy}
            title={t("Vuelve a preguntar a cada app cómo está")}
            onClick={() => void run("check", () => load(true))}
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={busy === "check" ? u.spin : undefined}
            />{" "}
            {t("Comprobar")}
          </button>
          {!link.inCloud && (
            <button
              type="button"
              className={cx(u.btn, u.btnSm, s.quiet)}
              disabled={!!busy}
              onClick={() => void linkRun(() => api!.kywaiAppsUnlink())}
            >
              {t("Desenlazar")}
            </button>
          )}
        </span>
      </div>
      {ok?.extra ? (
        <p className={s.muted}>
          {t("Además te quedan {n} acciones extra.", { n: ok.extra })}
        </p>
      ) : null}
      {outOfFree && (
        <p className={s.error} role="alert">
          {t(
            "Has usado tus {n} acciones gratis de hoy. Si quieres usarlo a diario, pásate a kywai Cloud (300 al día) o compra más acciones con créditos kywai.",
            { n: ok!.limit },
          )}{" "}
          <button
            type="button"
            className={s.linkBtn}
            onClick={() => void api!.openExternal(KYWAI_CREDITS_URL)}
          >
            {t("Más acciones")}
          </button>
        </p>
      )}
      {waiting && (
        <div className={s.waiting} role="status">
          <RefreshCw size={14} aria-hidden="true" className={u.spin} />
          <span className={s.grow}>
            {t(
              "Autoriza {app} en la página que se ha abierto. Aquí se pondrá en verde en cuanto termines.",
              { app: waiting.name },
            )}
          </span>
          <button
            type="button"
            className={cx(u.btn, u.btnSm)}
            onClick={() => void api!.openExternal(waiting.url)}
          >
            {t("Abrir otra vez")}
          </button>
          <button
            type="button"
            className={cx(u.btn, u.btnSm, s.quiet)}
            onClick={() => setWaiting(null)}
          >
            {t("Cancelar")}
          </button>
        </div>
      )}
      {(problem || error) && (
        <p className={s.error} role="alert">
          {error ?? problem}
        </p>
      )}

      <Fold
        title={ok ? t("Conectadas ({n})", { n: ok.connected.length }) : t("Conectadas")}
        icon={<Plug size={18} />}
        defaultOpen
      >
      {!st ? (
        <p className={s.muted}>{t("Cargando…")}</p>
      ) : ok && ok.connected.length ? (
        <div className={s.connected}>
          {ok.connected.map((a) => (
            <div key={a.slug} className={cx(s.card, s.cardRow, s.connCard)}>
              <Logo app={a} />
              <span className={s.text}>
                <span className={s.name}>
                  {a.name}{" "}
                  {a.status === "active" ? (
                    <Pill kind="ok">{t("Conectada")}</Pill>
                  ) : a.status === "broken" ? (
                    <Pill kind="warn">{t("Hay que volver a conectarla")}</Pill>
                  ) : (
                    <Pill kind="off">{t("A medias")}</Pill>
                  )}
                </span>
                <span className={s.desc}>
                  {a.status !== "active"
                    ? t("El permiso caducó o se quitó en {app}.", {
                        app: a.name,
                      })
                    : a.canAct
                      ? t(
                          "Puede actuar: leer, crear y enviar. Borrar, bloqueado.",
                        )
                      : t("Solo leer")}
                </span>
              </span>
              <span className={s.connActions}>
                {a.status === "active" ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={a.canAct}
                    className={s.switchBtn}
                    disabled={!!busy}
                    title={
                      a.canAct
                        ? t("Pulsa para que vuelva a solo leer")
                        : t(
                            "Deja que tus agentes también creen y envíen (borrar sigue bloqueado)",
                          )
                    }
                    aria-label={t("Puede actuar")}
                    onClick={() => void permit(a)}
                  >
                    <span
                      className={cx(u.switch, a.canAct && u.switchOn)}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    className={cx(u.btn, u.btnSm, s.btnWarn)}
                    disabled={!!busy}
                    onClick={() => void connect(a)}
                  >
                    {t("Volver a conectar")}
                  </button>
                )}
                <button
                  type="button"
                  className={cx(u.btn, u.btnSm, s.quiet)}
                  disabled={!!busy}
                  title={t("Desconectar")}
                  onClick={() => disconnect(a)}
                >
                  <Unplug size={14} aria-hidden="true" />
                  <span className={s.hideNarrow}>{t("Desconectar")}</span>
                </button>
              </span>
            </div>
          ))}
        </div>
      ) : ok ? (
        <p className={s.muted}>
          {t(
            "Aún no has conectado ninguna app. Elige una abajo y pulsa «Conectar».",
          )}
        </p>
      ) : null}
      </Fold>

      <Fold
        title={t("Conecta una app")}
        icon={<Search size={18} />}
        summary={ok && ok.count > 0 ? t("Composio · {n} apps", { n: ok.count.toLocaleString() }) : undefined}
      >
      <label className={s.search}>
        <Search size={15} aria-hidden="true" />
        <input
          value={query}
          spellCheck={false}
          placeholder={
            ok && ok.count
              ? t("Busca entre {n} apps (Notion, Drive, Calendar, Trello…)", {
                  n: ok.count.toLocaleString(),
                })
              : t("Buscar")
          }
          aria-label={t("Buscar")}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {ok && (
        <>
          {!query.trim() && <p className={s.hint}>{t("Las más usadas")}</p>}
          {ok.results.length ? (
            <div className={s.grid}>
              {ok.results.map((a) => (
                <div key={a.slug} className={s.tile}>
                  <Logo app={a} small />
                  <span className={s.tileName} title={a.name}>
                    {a.name}
                  </span>
                  <button
                    type="button"
                    className={cx(u.btn, u.btnSm, !directaDeComposio(a.slug) && u.btnPrimary)}
                    title={
                      directaDeComposio(a.slug)
                        ? t("Arriba, en «Conexión directa», se conecta sin gastar acciones")
                        : undefined
                    }
                    disabled={!!busy || !api!.connectorsConnect}
                    onClick={() => void connect(a)}
                  >
                    {busy === `connect:${a.slug}`
                      ? t("Abriendo…")
                      : t("Conectar")}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className={s.muted}>{t("No hay ninguna app con ese nombre.")}</p>
          )}
          {ok.more > 0 && (
            <p className={s.hint}>
              {t("Y {n} más: escribe más letras para encontrarla.", {
                n: ok.more,
              })}
            </p>
          )}
        </>
      )}
      <p className={s.note}>
        {t(
          "Por defecto tus agentes solo leen: buscar correos, ver archivos o consultar tu calendario. Con «Puede actuar» también crean y envían, por ejemplo mandar un correo o subir un archivo. Borrar está siempre bloqueado. Las apps llegan a Claude, Codex, Gemini y Hermes como la extensión «Apps conectadas».",
        )}
      </p>
      </Fold>
    </>
  );
}

interface OwnState {
  slack?: SlackStatus | null;
  teams?: TeamsStatus | null;
  telegram?: TelegramStatus | null;
  whatsapp?: WhatsAppStatus | null;
}

/** Las integraciones propias de kywai: su estado y un acceso a donde se configuran (no se mueven de su sitio). */
function OwnIntegrations({ openAt }: { openAt: OpenSettingsAt }) {
  const [own, setOwn] = useState<OwnState>({});
  const youtube = useYoutubeAccount();
  useEffect(() => {
    const quiet = <T,>(p: Promise<T> | undefined): Promise<T | null> =>
      p ? p.catch(() => null) : Promise.resolve(null);
    void Promise.all([
      quiet(api!.slackStatus?.()),
      quiet(api!.teamsStatus?.()),
      quiet(api!.telegramStatus?.()),
      quiet(api!.whatsappStatus?.()),
    ]).then(([slack, teams, telegram, whatsapp]) =>
      setOwn({ slack, teams, telegram, whatsapp }),
    );
  }, []);

  const items: Array<{
    id: string;
    icon: ReactNode;
    color: string;
    name: string;
    on: boolean | null;
    warn?: boolean;
    hint: string;
    open?: () => void;
  }> = [
    {
      id: "slack",
      icon: <Hash size={17} />,
      color: "#4a154b",
      name: "Slack",
      on: own.slack ? own.slack.paired : null,
      warn: !!own.slack?.error,
      hint: own.slack?.paired
        ? (own.slack.team ?? t("Hablar con kywai desde Slack"))
        : t("Hablar con kywai desde Slack"),
      open: () => openAt("connection", "slack"),
    },
    {
      id: "teams",
      icon: <Users size={17} />,
      color: "#5059c9",
      name: "Microsoft Teams",
      on: own.teams ? own.teams.signedIn : null,
      warn: !!own.teams?.error,
      hint: own.teams?.account ?? t("Hablar con kywai desde Teams"),
      open: () => openAt("connection", "teams"),
    },
    {
      id: "telegram",
      icon: <Send size={17} />,
      color: "#229ed9",
      name: "Telegram",
      on: own.telegram ? own.telegram.paired : null,
      warn: !!own.telegram?.error,
      hint: own.telegram?.botName
        ? `@${own.telegram.botName}`
        : t("Hablar con kywai desde Telegram"),
      open: () => openAt("connection", "telegram"),
    },
    {
      id: "whatsapp",
      icon: <MessageCircle size={17} />,
      color: "#25d366",
      name: t("WhatsApp (experimental)"),
      on: own.whatsapp ? own.whatsapp.state === "open" : null,
      warn: !!own.whatsapp?.error,
      hint: own.whatsapp?.phone ?? t("Hablar con kywai desde WhatsApp"),
      open: () => openAt("connection", "whatsapp"),
    },
    {
      id: "youtube",
      icon: <Play size={17} />,
      color: "#e62117",
      name: t("Mi YouTube"),
      on: youtube,
      hint: t("Tu cuenta en la música del espacio (se elige en la música)"),
    },
  ];

  return (
    <>
      <Fold title={t("Integraciones propias de kywai")} icon={<Blocks size={18} />}>
      <div className={s.own}>
        {items
          .filter((x) => x.on !== null)
          .map((x) => (
            <div key={x.id} className={cx(s.card, s.cardRow)}>
              <span
                className={s.logo}
                style={{ background: x.color }}
                aria-hidden="true"
              >
                {x.icon}
              </span>
              <span className={s.text}>
                <span className={s.name}>
                  {x.name}{" "}
                  {x.warn ? (
                    <Pill kind="warn">{t("Revisar")}</Pill>
                  ) : x.on ? (
                    <Pill kind="ok">{t("Conectada")}</Pill>
                  ) : (
                    <Pill kind="off">{t("Sin conectar")}</Pill>
                  )}
                </span>
                <span className={s.desc}>{x.hint}</span>
              </span>
              {x.open && (
                <button
                  type="button"
                  className={cx(u.btn, u.btnSm)}
                  onClick={x.open}
                >
                  {t("Abrir")}
                </button>
              )}
            </div>
          ))}
      </div>
      </Fold>
    </>
  );
}
