import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APPS_DIRECTAS } from "@shared/appsDirectas";
import { logoDeApp } from "./logosApps";

describe("logos de las apps", () => {
  // La copia pública (scripts/abierto) no lleva los logos que no se pueden repartir: ahí sale la inicial.
  it.runIf(existsSync("nube"))("cada app de Conexión directa trae su logo", () => {
    expect(APPS_DIRECTAS.filter((a) => !logoDeApp(a.slug)).map((a) => a.slug)).toEqual([]);
  });

  it("sirve también para los nombres de Composio, y no inventa uno para las demás", () => {
    const conComposio = APPS_DIRECTAS.find((a) => a.composio?.length)!;
    expect(logoDeApp(conComposio.composio![0])).toBeTruthy();
    expect(logoDeApp("app-que-no-existe")).toBeNull();
  });
});
