/**
 * El robot de kywai en «Ayuda y guía»: la persona le escribe una duda y contesta con la base de conocimiento de kywai
 * (src/shared/ayuda.ts: funciones, órdenes «/» y «Por qué kywai», y los extractos del manual donde el manual viaja con
 * la app). Lo contesta quien coordina (Hermes u otro agente) con una llamada corta, fuera de cualquier proyecto y chat:
 * no crea tareas ni toca archivos. Si no hay ningún agente disponible, tarda o falla, contesta la propia base
 * (respuestaLocal), así que el robot responde siempre.
 */
import type { AyudaPreguntaInput, AyudaRespuesta } from '@shared/types'
import { promptAyuda, respuestaLocal, type AyudaTurno } from '@shared/ayudaBot'
import { LANGS, tIn, type Lang } from '@shared/i18n'

export const AYUDA_PREGUNTA_MAX = 600
const TURNO_MAX = 1500
const TURNOS_MAX = 6
const RESPUESTA_MAX = 4000

export interface AyudaBotDeps {
  /** Una pregunta corta a quien coordina; ok:false si no hay quien conteste, tarda o falla. */
  ask: (prompt: string, signal?: AbortSignal) => Promise<{ ok: true; text: string; agent: string } | { ok: false }>
  /** Extractos del manual que responden a la pregunta (vacío si el manual no viaja con esta app). */
  manual?: (question: string) => string[]
}

/** Lo que llega del navegador o de la ventana, ya comprobado; null si no es una pregunta. */
export function cleanAyudaInput(raw: unknown): { question: string; history: AyudaTurno[]; lang: Lang } | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const question = typeof r.question === 'string' ? r.question.trim().slice(0, AYUDA_PREGUNTA_MAX) : ''
  if (!question) return null
  const lang = LANGS.some((l) => l.id === r.lang) ? (r.lang as Lang) : 'es'
  const history: AyudaTurno[] = []
  if (Array.isArray(r.history)) {
    for (const t of r.history.slice(-TURNOS_MAX)) {
      if (!t || typeof t !== 'object') continue
      const quien = (t as Record<string, unknown>).quien
      const texto = (t as Record<string, unknown>).texto
      if ((quien === 'usuario' || quien === 'robot') && typeof texto === 'string' && texto.trim()) history.push({ quien, texto: texto.trim().slice(0, TURNO_MAX) })
    }
  }
  return { question, history, lang }
}

export async function askKywaiHelp(raw: unknown, deps: AyudaBotDeps, signal?: AbortSignal): Promise<AyudaRespuesta> {
  const input = cleanAyudaInput(raw as AyudaPreguntaInput)
  if (!input) return { text: respuestaLocal('', 'es'), source: 'base' }
  const { question, history, lang } = input
  // Las descripciones de las órdenes «/» están escritas en español: se leen en el idioma de quien pregunta.
  const translate = (es: string): string => tIn(lang, es)
  const local = (): AyudaRespuesta => ({ text: respuestaLocal(question, lang, translate), source: 'base' })
  try {
    const manual = deps.manual?.(question) ?? []
    const out = await deps.ask(promptAyuda(question, history, lang, manual, translate), signal)
    if (!out.ok) return local()
    const text = out.text.trim().slice(0, RESPUESTA_MAX)
    return text ? { text, source: 'agente', agent: out.agent } : local()
  } catch {
    return local()
  }
}
