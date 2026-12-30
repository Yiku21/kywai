// La versión mínima de Claude Code que kywai pide. En las anteriores a la 2.1.331, una herramienta MCP que respondía mal
// (las de kywai van por MCP en cada tarea) dejaba la llamada esperando hasta 30 minutos y la tarea parecía atascada.
// La comprueban «Configurar agentes → Programas» (botón «Actualizar») y «/probar» (aviso bajo la tabla).

export const CLAUDE_MIN_VERSION = '2.1.331'

/** La versión de «claude --version» («2.1.331 (Claude Code)» → «2.1.331»); null si no se reconoce. */
export function parseClaudeVersion(text: string): string | null {
  return /(\d+)\.(\d+)\.(\d+)/.exec(text)?.[0] ?? null
}

/** ¿Es `v` anterior a `min`? Compara número a número; una versión que no se entiende no cuenta como antigua. */
export function olderThan(v: string | null | undefined, min: string = CLAUDE_MIN_VERSION): boolean {
  const a = v ? parseClaudeVersion(v) : null
  if (!a) return false
  const x = a.split('.').map(Number)
  const y = min.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]
  return false
}
