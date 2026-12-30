import { describe, expect, it, vi } from "vitest";
import { Connectors, cleanConnectors, safeLink } from "./connectors";

const PORTAL = {
  base: "https://cuenta.kywai.app",
  headers: { Authorization: "Bearer kyl_x" },
};

function fake(status: number, data: unknown) {
  return vi.fn(async () => ({
    ok: status === 200,
    status,
    json: async () => data,
  }));
}

describe("Conectores (Ajustes → Conectores)", () => {
  it("limpia lo que manda el portal: estados, logos solo de kywai.app y sin repetir las conectadas", () => {
    const st = cleanConnectors({
      connected: [
        {
          slug: "gmail",
          name: "Gmail",
          logo: "https://kywai.app/assets/composio/gmail.svg",
          status: "active",
          canAct: true,
        },
        {
          slug: "youtube",
          name: "YouTube\n",
          logo: "https://evil.example/x.svg",
          status: "broken",
        },
        { slug: "MAL slug", name: "x" },
        { slug: "notion", name: "Notion", status: "raro" },
      ],
      results: [
        { slug: "gmail", name: "Gmail" },
        {
          slug: "github",
          name: "GitHub",
          logo: "http://kywai.app/assets/composio/github.svg",
        },
      ],
      more: 3,
      count: 1740,
      used: 2,
      limit: 50,
      extra: -1,
      cloud: false,
    });
    expect(st).toEqual({
      status: "ok",
      connected: [
        {
          slug: "gmail",
          name: "Gmail",
          logo: "https://kywai.app/assets/composio/gmail.svg",
          status: "active",
          canAct: true,
        },
        {
          slug: "youtube",
          name: "YouTube",
          logo: null,
          status: "broken",
          canAct: false,
        },
        {
          slug: "notion",
          name: "Notion",
          logo: null,
          status: "pending",
          canAct: false,
        },
      ],
      results: [{ slug: "github", name: "GitHub", logo: null }],
      more: 3,
      count: 1740,
      used: 2,
      limit: 50,
      extra: 0,
      cloud: false,
    });
  });

  it("solo abre enlaces https de composio.dev", () => {
    expect(safeLink("https://connect.composio.dev/link/ln_1")).toBe(
      "https://connect.composio.dev/link/ln_1",
    );
    expect(safeLink("https://composio.dev.evil.example/")).toBeNull();
    expect(safeLink("http://connect.composio.dev/x")).toBeNull();
    expect(safeLink("https://user:pw@connect.composio.dev/x")).toBeNull();
    expect(safeLink(42)).toBeNull();
  });

  it("sin cuenta enlazada dice «none» y no llama a nadie", async () => {
    const f = fake(200, {});
    const c = new Connectors(() => null, f);
    expect(await c.list("", false)).toEqual({ status: "none" });
    expect(await c.connect("gmail")).toEqual({ error: "none" });
    expect(f).not.toHaveBeenCalled();
  });

  it("busca y comprueba con el token, y pone al día la extensión tras comprobar", async () => {
    const f = fake(200, { connected: [], results: [], count: 10 });
    const changed = vi.fn(async () => undefined);
    const c = new Connectors(() => PORTAL, f, changed);
    await c.list("  notion ", true);
    expect(f).toHaveBeenCalledWith(
      "https://cuenta.kywai.app/api/apps/conectores?q=notion&comprobar=1",
      expect.objectContaining({
        method: "GET",
        headers: { Authorization: "Bearer kyl_x" },
      }),
    );
    expect(changed).toHaveBeenCalledTimes(1);
    await c.list("", false);
    expect(f).toHaveBeenLastCalledWith(
      "https://cuenta.kywai.app/api/apps/conectores",
      expect.anything(),
    );
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("conectar devuelve el enlace de Composio o el motivo del portal", async () => {
    const ok = new Connectors(
      () => PORTAL,
      fake(200, { url: "https://connect.composio.dev/link/ln_1" }),
    );
    expect(await ok.connect("gmail")).toEqual({
      url: "https://connect.composio.dev/link/ln_1",
    });
    const evil = new Connectors(
      () => PORTAL,
      fake(200, { url: "https://evil.example/" }),
    );
    expect(await evil.connect("gmail")).toEqual({ error: "failed" });
    const said = new Connectors(
      () => PORTAL,
      fake(502, { error: "Gmail todavía no se puede conectar desde kywai." }),
    );
    expect(await said.connect("gmail")).toEqual({
      error: "Gmail todavía no se puede conectar desde kywai.",
    });
    expect(await ok.connect("../x")).toEqual({ error: "App no válida" });
    const down = new Connectors(
      () => PORTAL,
      vi.fn(async () => Promise.reject(new Error("sin red"))),
    );
    expect(await down.connect("gmail")).toEqual({ error: "offline" });
  });

  it("desconectar y dar permiso mandan el cuerpo justo y explican los fallos", async () => {
    const f = fake(200, {
      connected: [
        { slug: "gmail", name: "Gmail", status: "active", canAct: true },
      ],
      results: [],
    });
    const changed = vi.fn(async () => undefined);
    const c = new Connectors(() => PORTAL, f, changed);
    const st = await c.permission("gmail", true);
    expect(st.status === "ok" && st.connected[0].canAct).toBe(true);
    expect(f).toHaveBeenLastCalledWith(
      "https://cuenta.kywai.app/api/apps/permiso",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ slug: "gmail", act: true }),
      }),
    );
    await c.disconnect("gmail");
    expect(f).toHaveBeenLastCalledWith(
      "https://cuenta.kywai.app/api/apps/desconectar",
      expect.objectContaining({ body: JSON.stringify({ slug: "gmail" }) }),
    );
    expect(changed).toHaveBeenCalledTimes(2);
    expect(await c.permission("gmail", "yes")).toEqual({
      status: "error",
      reason: "failed",
    });
    expect(
      await new Connectors(() => PORTAL, fake(401, {})).disconnect("gmail"),
    ).toEqual({ status: "error", reason: "auth" });
    expect(
      await new Connectors(() => PORTAL, fake(404, {})).list("", false),
    ).toEqual({ status: "error", reason: "disabled" });
  });
});

describe("Conectores con varias cuentas (Google Calendar)", () => {
  it("lee las cuentas de cada app y descarta ids raros", () => {
    const st = cleanConnectors({
      connected: [
        {
          slug: "googlecalendar",
          name: "Google Calendar",
          status: "active",
          canAct: true,
          accounts: [
            { id: "ca_1", name: "yo@gmail.test" },
            { id: "ca/../x", name: "mala" },
            { id: "ca_2" },
          ],
        },
      ],
    });
    expect(st.status === "ok" && st.connected[0]?.accounts).toEqual([
      { id: "ca_1", name: "yo@gmail.test" },
      { id: "ca_2", name: "" },
    ]);
  });

  it("añade otra cuenta, quita una y ejecuta en una cuenta concreta", async () => {
    const fetchFn = vi.fn(async (_url: string, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? "{}") as Record<string, unknown>;
      return {
        ok: true,
        status: 200,
        json: async () =>
          body.tool
            ? { successful: true, data: { items: [] } }
            : body.otra
              ? { url: "https://connect.composio.dev/link/x" }
              : { connected: [] },
      };
    });
    const c = new Connectors(() => PORTAL, fetchFn);
    expect(await c.connect("googlecalendar", true)).toEqual({
      url: "https://connect.composio.dev/link/x",
    });
    expect(JSON.parse(fetchFn.mock.calls[0]![1]!.body!)).toEqual({
      slug: "googlecalendar",
      otra: true,
    });
    await c.disconnectAccount("googlecalendar", "ca_1");
    expect(fetchFn.mock.calls[1]![0]).toBe(
      "https://cuenta.kywai.app/api/apps/desconectar-cuenta",
    );
    expect(
      (await c.disconnectAccount("googlecalendar", "../x")).status,
    ).toBe("error");
    expect(
      await c.execute("GOOGLECALENDAR_EVENTS_LIST", "ca_1", { timeMin: "x" }),
    ).toEqual({ items: [] });
  });

  it("un error del portal llega con su motivo", async () => {
    const c = new Connectors(
      () => PORTAL,
      fake(403, { error: "Deja que tus agentes actúen", reason: "act" }),
    );
    await expect(
      c.execute("GOOGLECALENDAR_CREATE_EVENT", "ca_1", {}),
    ).rejects.toThrow("Deja que tus agentes actúen");
  });
});
