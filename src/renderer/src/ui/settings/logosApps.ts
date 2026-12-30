/** Los logos oficiales de las apps de Conexión directa, dentro de kywai (su origen, en `assets/apps/README.md`). */
import { APPS_DIRECTAS } from "@shared/appsDirectas";

const LOGOS = Object.fromEntries(
  Object.entries(
    import.meta.glob("../../assets/apps/*.{svg,png}", { eager: true, import: "default" }) as Record<string, string>,
  ).map(([path, url]) => [path.replace(/^.*\/|\.\w+$/g, ""), url]),
);

/** El logo de una app por su nombre en Conexión directa o en Composio; `null` si kywai no lo trae. */
export function logoDeApp(slug: string): string | null {
  return LOGOS[slug] ?? LOGOS[APPS_DIRECTAS.find((a) => a.composio?.includes(slug))?.slug ?? ""] ?? null;
}
