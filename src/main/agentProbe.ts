// «Probar agentes»: una prueba de verdad a cada agente, todos a la vez, y una tabla con lo que respondió cada uno.
// La lanza «/probar» o un mensaje como «prueba cada agente a ver si están en línea». No pasa por el plan ni por otro
// agente: es una acción de la app, segundos y casi sin tokens (cada agente contesta una palabra con su modelo rápido).
// El trabajo (lanzar las llamadas) lo hace orchestrator.ts (probeTeam); aquí, qué la activa y cómo se enseña.
import { CLAUDE_MIN_VERSION, olderThan } from '@shared/claudeVersion'
import { tr } from '@shared/i18n'

/** Lo que se le pide a cada agente: una palabra, para que tarde y gaste lo mínimo. */
export const PROBE_PROMPT = 'Esto es una prueba de conexión de kywai. Responde solo con la palabra OK, sin nada más y sin usar herramientas.'

/** Tope de cada prueba: un agente que no contesta en este tiempo sale como «no responde». */
export const PROBE_TIMEOUT_MS = 60_000

const PROBE_COMMAND = /^\s*\/(probar|prueba|probar-agentes|ping|test)\b/i
// «prueba (a) cada agente / todos los agentes», «¿están todos los agentes en línea / funcionando / conectados?»,
// «comprueba que los agentes responden», «test all agents».
const PROBE_VERB = /\b(prueba|pruébalos|pruebalos|probar|comprueba|comprobar|revisa|mira|check|test|ping)\b/i
const PROBE_TEAM = /\b(cada agente|cada uno de los agentes|todos los agentes|los agentes|el equipo|all agents|every agent|each agent|the agents)\b/i
const PROBE_STATE = /\b(en l[ií]nea|online|conectad[oa]s|funcionan|funcionando|responden|configurad[oa]s|vivos|disponibles|working|up)\b/i

/** ¿Pide probar a los agentes? «/probar», o un mensaje corto que nombra al equipo y su estado. */
export function wantsAgentProbe(text: string): boolean {
  const t = text.trim()
  if (PROBE_COMMAND.test(t)) return true
  if (t.length > 220) return false
  return PROBE_TEAM.test(t) && PROBE_STATE.test(t) && (PROBE_VERB.test(t) || /^\W*(est[aá]n|funcionan|responden|are|is)\b/i.test(t))
}

export interface ProbeResult {
  name: string
  /** Modelo con el que contestó (el rápido si tiene). */
  model?: string
  ok: boolean
  ms: number
  /** Por qué no: sin programa, sin sesión, sin cuota, no responde… */
  reason?: string
  /** Es quien coordina. */
  coordinator?: boolean
  /** Si tardó, en qué se le fue el tiempo (arranque, reintentos). */
  slow?: string
}

/** Pasado este tiempo, la tabla dice en qué se fue (4 dic 2026: Codex tardó 18 s en decir «OK»). */
export const PROBE_SLOW_MS = 5_000

/** «arranca en 1,2 s · 5 reintentos de conexión · contesta a los 17 s», o null si fue rápido o no se sabe. */
export function probeSlowNote(t: { startupMs?: number; firstTextMs?: number; totalMs: number; retries?: number } | undefined): string | null {
  if (!t || t.totalMs < PROBE_SLOW_MS) return null
  const parts: string[] = []
  if (t.startupMs !== undefined) parts.push(tr('arranca en {s}', { s: secs(t.startupMs) }))
  if (t.retries) parts.push(tr('{n} reintentos de conexión', { n: t.retries }))
  if (t.firstTextMs !== undefined) parts.push(tr('contesta a los {s}', { s: secs(t.firstTextMs) }))
  return parts.length ? parts.join(' · ') : null
}

/** Por qué falló, en palabras sencillas. */
export function probeReason(kind: string | undefined, message: string | undefined, timedOut: boolean): string {
  if (timedOut) return tr('No responde (más de {s} s)', { s: Math.round(PROBE_TIMEOUT_MS / 1000) })
  if (kind === 'auth') return tr('Sin sesión o con la clave mal: conéctalo de nuevo')
  if (kind === 'quota') return tr('Sin cuota ahora mismo')
  if (kind === 'missing') return tr('Su programa no está instalado')
  if (kind === 'offline') return tr('Apagado o sin conexión')
  const m = (message ?? '').replace(/\s+/g, ' ').trim()
  return m ? m.slice(0, 120) : tr('Falló sin decir por qué')
}

const secs = (ms: number): string => (ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`)

/** El mensaje del chat: una línea con el resultado y la tabla, los que fallan primero. */
export function probeReport(results: ProbeResult[]): string {
  if (!results.length) return tr('No hay agentes en el equipo para probar.')
  const bad = results.filter((r) => !r.ok)
  const sorted = [...bad, ...results.filter((r) => r.ok)]
  const head = !bad.length
    ? tr('Los {n} agentes responden bien.', { n: results.length })
    : bad.length === results.length
      ? tr('Ningún agente responde.')
      : tr('{ok} de {n} agentes responden; {bad} no.', { ok: results.length - bad.length, n: results.length, bad: bad.map((r) => r.name).join(', ') })
  const rows = sorted.map(
    (r) =>
      `| ${r.ok ? '✅' : '❌'} ${r.name}${r.coordinator ? ` (${tr('coordina')})` : ''} | ${r.model ?? '—'} | ${r.ok ? secs(r.ms) : '—'} | ${r.ok ? (r.slow ? `${tr('Responde')} (${r.slow})` : tr('Responde')) : (r.reason ?? '')} |`
  )
  return [
    head,
    '',
    `| ${tr('Agente')} | ${tr('Modelo')} | ${tr('Tarda')} | ${tr('Estado')} |`,
    '| --- | --- | --- | --- |',
    ...rows,
    ...(bad.length ? ['', tr('Para arreglar uno, ábrelo en Mis agentes y pulsa «Conectar» o «Probar».')] : [])
  ].join('\n')
}

/** Aviso bajo la tabla si Claude Code es anterior a la versión mínima; null si está al día o no se sabe. */
export function claudeOutdatedNote(version: string | null): string | null {
  if (!olderThan(version)) return null
  return tr(
    'Claude Code {v} está anticuado: actualízalo a la {min} o posterior en ⚙ → Configurar agentes → Programas (botón «Actualizar»). En las versiones anteriores, una herramienta de kywai podía dejar la tarea esperando hasta 30 minutos.',
    { v: version ?? '', min: CLAUDE_MIN_VERSION }
  )
}
