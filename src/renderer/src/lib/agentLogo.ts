import { LOGO_OF } from '@shared/agentWays'

// Las marcas oficiales de los agentes (las mismas que kywai.app y «Mis agentes» de kywai cloud), sin conexión a internet.
const LOGOS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../assets/agentes/*.{png,svg,ico}', { eager: true, import: 'default' }) as Record<string, string>).map(
    ([path, url]) => [path.slice(path.lastIndexOf('/') + 1).replace(/\.\w+$/, ''), url]
  )
)

// Algunas marcas (Codex, Forge, CodeWhale, Antigravity) cambian de color con el modo oscuro del sistema y se quedan
// blancas sobre la placa blanca en la que kywai las enseña siempre. Se sirven sin esa regla, como en modo claro; el
// archivo sigue siendo la copia sin modificar del proveedor.
const DARK_RULE = /@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g

/** El SVG tal cual, pero siempre en su versión para fondo claro. */
export function lightSvg(svg: string): string {
  return svg.replace(DARK_RULE, '')
}

for (const [path, svg] of Object.entries(import.meta.glob('../assets/agentes/*.svg', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>)) {
  if (/prefers-color-scheme\s*:\s*dark/.test(svg)) {
    LOGOS[path.slice(path.lastIndexOf('/') + 1, -4)] = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(lightSvg(svg))}`
  }
}

/** El icono de un agente del catálogo por su id (claude, codex, kilo…), si lo hay. */
export function agentLogo(id: string): string | undefined {
  // En el alta, la configuración y Mis agentes, Hermes se identifica con el mismo robot que en el chat.
  if (id === 'hermes') return undefined
  return LOGOS[LOGO_OF[id] ?? id]
}

/** El icono oficial de un agente del equipo: su ficha del catálogo, o su proveedor (hermes, claude, ollama…). */
export function agentLogoOf(a: { id: string; provider: string; cli?: { presetId?: string } }): string | undefined {
  return agentLogo(a.cli?.presetId ?? (a.provider === 'cli' ? a.id : a.provider))
}
