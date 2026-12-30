// F0 de los hilos: medir cómo va hoy el chat con lo que ya está guardado, sin añadir nada que registre. Es una función
// pura sobre conversaciones y avisos: sale la línea de «antes» con la que se compara cuando los hilos estén encendidos.
import type { HiloBaseline } from './hilos'
import type { ChatMessage } from './types'

const percentile = (sorted: number[], p: number): number => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0)
const round1 = (n: number): number => Math.round(n * 10) / 10

/**
 * `chats`: los mensajes de cada conversación del periodo. `notices`: cuándo salió cada aviso de «Te necesita».
 * Una petición es un mensaje tuyo con `runId`; sus respuestas son los mensajes de agentes con el mismo `runId`.
 */
export function baselineFrom(chats: ChatMessage[][], notices: number[], now: number, days: number): HiloBaseline {
  const since = now - days * 86_400_000
  const counts: number[] = []
  const delays: number[] = []
  let silent = 0
  for (const msgs of chats) {
    const byRun = new Map<string, ChatMessage[]>()
    for (const m of msgs) if (m.runId) byRun.set(m.runId, [...(byRun.get(m.runId) ?? []), m])
    for (const group of byRun.values()) {
      const ask = group.filter((m) => m.author.type === 'user' && m.createdAt >= since).sort((a, b) => a.createdAt - b.createdAt)[0]
      if (!ask) continue
      const replies = group.filter((m) => m.author.type !== 'user' && m.createdAt >= ask.createdAt)
      if (!replies.length) {
        silent++
        continue
      }
      counts.push(replies.length)
      delays.push(Math.min(...replies.map((m) => m.createdAt)) - ask.createdAt)
    }
  }
  counts.sort((a, b) => a - b)
  delays.sort((a, b) => a - b)
  const hours = new Map<number, number>()
  const inPeriod = notices.filter((t) => t >= since)
  for (const t of inPeriod) hours.set(Math.floor(t / 3_600_000), (hours.get(Math.floor(t / 3_600_000)) ?? 0) + 1)
  const perHour = [...hours.values()]
  return {
    days,
    requests: counts.length,
    messagesPerRequest: { avg: counts.length ? round1(counts.reduce((a, b) => a + b, 0) / counts.length) : 0, p50: percentile(counts, 0.5), p90: percentile(counts, 0.9) },
    firstSignalMs: { p50: percentile(delays, 0.5), p90: percentile(delays, 0.9) },
    withoutSignal: silent,
    noticesPerHour: { avg: perHour.length ? round1(perHour.reduce((a, b) => a + b, 0) / perHour.length) : 0, peak: perHour.length ? Math.max(...perHour) : 0 },
    notices: inPeriod.length
  }
}
