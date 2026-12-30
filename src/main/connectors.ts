// Ajustes → Conectores (1.18.0). Habla con el portal de Mi cuenta:
//   GET  /api/apps/conectores?q=&comprobar=1  estado de cada app conectada y el catálogo (o lo buscado)
//   POST /api/apps/conectar     {slug}        enlace seguro de Composio para autorizarla (se abre en el navegador)
//   POST /api/apps/desconectar  {slug}
//   POST /api/apps/permiso      {slug, act}   que los agentes también puedan crear y enviar (borrar nunca)
// Con el token del equipo enlazado (kyl_, instalación propia) o, en kywai Cloud, con el secreto del espacio. La clave
// de Composio nunca llega aquí. Solo se guardan nombres y estados, nunca lo que hay dentro de las apps.
import type {
  ConnectedConnector,
  ConnectorAccount,
  ConnectorApp,
  ConnectorLink,
  ConnectorsState,
  ConnectorStatus,
} from "@shared/connectors";
import type { AppsPortal } from "./appTriggers";

type Fetch = (
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const SLUG_RE = /^[a-z0-9][a-z0-9_]{1,59}$/;
const ACCOUNT_RE = /^[A-Za-z0-9_-]{3,80}$/;
const STATUSES: readonly ConnectorStatus[] = ["active", "broken", "pending"];

const num = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
const text = (v: unknown, max = 60): string =>
  typeof v === "string"
    ? v
        .replace(/[\r\n\t]/g, " ")
        .trim()
        .slice(0, max)
    : "";

/** Solo logos servidos por kywai.app (nada de terceros al abrir la pestaña). */
function logoOf(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" &&
      u.hostname === "kywai.app" &&
      u.pathname.startsWith("/assets/composio/")
      ? u.href
      : null;
  } catch {
    return null;
  }
}

function appOf(v: unknown): ConnectorApp | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Record<string, unknown>;
  const slug = typeof a.slug === "string" ? a.slug : "";
  const name = text(a.name);
  return SLUG_RE.test(slug) && name
    ? { slug, name, logo: logoOf(a.logo) }
    : null;
}

/** Limpia lo que manda el portal. */
export function cleanConnectors(data: unknown): ConnectorsState {
  const d = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;
  const list = (v: unknown): unknown[] =>
    Array.isArray(v) ? v.slice(0, 200) : [];
  const connected: ConnectedConnector[] = [];
  for (const item of list(d.connected)) {
    const app = appOf(item);
    if (!app || connected.some((x) => x.slug === app.slug)) continue;
    const r = item as Record<string, unknown>;
    const status = (STATUSES as readonly unknown[]).includes(r.status)
      ? (r.status as ConnectorStatus)
      : "pending";
    const accounts = Array.isArray(r.accounts)
      ? r.accounts
          .slice(0, 10)
          .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
          .filter((x) => typeof x.id === "string" && ACCOUNT_RE.test(x.id))
          .map((x) => ({ id: x.id as string, name: text(x.name, 80) }))
      : null;
    connected.push({
      ...app,
      status,
      canAct: r.canAct === true,
      ...(accounts ? { accounts } : {}),
    });
  }
  const results: ConnectorApp[] = [];
  for (const item of list(d.results)) {
    const app = appOf(item);
    if (
      app &&
      !results.some((x) => x.slug === app.slug) &&
      !connected.some((x) => x.slug === app.slug)
    )
      results.push(app);
  }
  return {
    status: "ok",
    connected,
    results,
    more: num(d.more),
    count: num(d.count),
    used: num(d.used),
    limit: num(d.limit),
    extra: num(d.extra),
    cloud: d.cloud === true,
  };
}

/** Solo enlaces https de composio.dev, sin usuario ni contraseña. */
export function safeLink(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v);
    const host = u.hostname;
    return u.protocol === "https:" &&
      (host === "composio.dev" || host.endsWith(".composio.dev")) &&
      !u.username &&
      !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
}

export class Connectors {
  constructor(
    private readonly portal: () => AppsPortal | null,
    private readonly fetchFn: Fetch,
    /** Tras conectar, desconectar o cambiar un permiso (para poner al día la extensión «Apps conectadas»). */
    private readonly changed: () => Promise<unknown> = async () => undefined,
  ) {}

  private async call(
    path: string,
    body?: unknown,
  ): Promise<{ status: number; data: unknown } | null> {
    const p = this.portal();
    if (!p) return null;
    const res = await this.fetchFn(`${p.base}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...p.headers,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20_000),
    });
    return { status: res.status, data: await res.json().catch(() => null) };
  }

  private failed(status: number, data: unknown): ConnectorsState {
    const message =
      text((data as Record<string, unknown> | null)?.error, 300) || undefined;
    if (status === 401 || status === 403)
      return { status: "error", reason: "auth" };
    if (status === 404) return { status: "error", reason: "disabled" };
    return { status: "error", reason: "failed", message };
  }

  private async state(path: string, body?: unknown): Promise<ConnectorsState> {
    let r: { status: number; data: unknown } | null;
    try {
      r = await this.call(path, body);
    } catch {
      return { status: "error", reason: "offline" };
    }
    if (!r) return { status: "none" };
    return r.status === 200
      ? cleanConnectors(r.data)
      : this.failed(r.status, r.data);
  }

  /** Estado y catálogo; `query` busca entre todas; `check` vuelve a preguntar a Composio. */
  async list(query: unknown, check: unknown): Promise<ConnectorsState> {
    const q = typeof query === "string" ? query.trim().slice(0, 60) : "";
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (check === true) params.set("comprobar", "1");
    const out = await this.state(
      `/api/apps/conectores${params.size ? `?${params}` : ""}`,
    );
    if (check === true && out.status === "ok")
      await this.changed().catch(() => undefined);
    return out;
  }

  /** `another`: una cuenta más de una app ya conectada (otro Google Calendar). */
  async connect(slug: unknown, another = false): Promise<ConnectorLink> {
    if (typeof slug !== "string" || !SLUG_RE.test(slug))
      return { error: "App no válida" };
    let r: { status: number; data: unknown } | null;
    try {
      r = await this.call(
        "/api/apps/conectar",
        another ? { slug, otra: true } : { slug },
      );
    } catch {
      return { error: "offline" };
    }
    if (!r) return { error: "none" };
    const url =
      r.status === 200
        ? safeLink((r.data as Record<string, unknown> | null)?.url)
        : null;
    if (url) return { url };
    return {
      error:
        text((r.data as Record<string, unknown> | null)?.error, 300) ||
        "failed",
    };
  }

  async disconnect(slug: unknown): Promise<ConnectorsState> {
    if (typeof slug !== "string" || !SLUG_RE.test(slug))
      return { status: "error", reason: "failed" };
    const out = await this.state("/api/apps/desconectar", { slug });
    if (out.status === "ok") await this.changed().catch(() => undefined);
    return out;
  }

  /** Quita una sola cuenta de una app con varias. */
  async disconnectAccount(
    slug: unknown,
    account: unknown,
  ): Promise<ConnectorsState> {
    if (
      typeof slug !== "string" ||
      !SLUG_RE.test(slug) ||
      typeof account !== "string" ||
      !ACCOUNT_RE.test(account)
    )
      return { status: "error", reason: "failed" };
    const out = await this.state("/api/apps/desconectar-cuenta", {
      slug,
      account,
    });
    if (out.status === "ok") await this.changed().catch(() => undefined);
    return out;
  }

  /** Las cuentas de una app con varias (de lo que dice el portal ahora), o null si no hay portal o falla. */
  async accounts(
    slug: string,
    check = false,
  ): Promise<{ accounts: ConnectorAccount[]; canAct: boolean } | null> {
    const st = await this.list("", check);
    if (st.status !== "ok") return null;
    const app = st.connected.find((x) => x.slug === slug && x.status === "active");
    return { accounts: app?.accounts ?? [], canAct: app?.canAct === true };
  }

  /**
   * Ejecuta en una cuenta concreta una de las pocas herramientas que el portal deja (leer o crear eventos de Google
   * Calendar). Lanza un Error con el motivo si no se puede.
   */
  async execute(
    tool: string,
    account: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const r = await this.call("/api/apps/ejecutar", {
      tool,
      account,
      arguments: args,
    });
    if (!r) throw new Error("none");
    const d = (r.data ?? {}) as Record<string, unknown>;
    if (r.status !== 200 || d.successful === false)
      throw new Error(text(d.error, 300) || `HTTP ${r.status}`);
    return d.data;
  }

  async permission(slug: unknown, act: unknown): Promise<ConnectorsState> {
    if (
      typeof slug !== "string" ||
      !SLUG_RE.test(slug) ||
      typeof act !== "boolean"
    )
      return { status: "error", reason: "failed" };
    const out = await this.state("/api/apps/permiso", { slug, act });
    if (out.status === "ok") await this.changed().catch(() => undefined);
    return out;
  }
}
