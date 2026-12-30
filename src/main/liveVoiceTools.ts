import { AGENDA_TOOL, SEARCH_TOOL, WEATHER_TOOL, WEB_TOOL } from '@shared/liveVoice'
import { fetchUrl, webSearch } from './agents/localTools'
import { weatherFromWttr } from './tiempo'

/** Lo más que se le devuelve a la voz de una web o una búsqueda (unas páginas): lo demás no lo va a decir en voz alta. */
const MAX_TEXT = 8000

export interface LiveVoiceToolDeps {
  search?: (query: string, signal: AbortSignal) => Promise<string>
  read?: (url: string, signal: AbortSignal) => Promise<string>
  weather?: (lugar: string | null, lang: string) => Promise<string>
  /** Lo que hay en su agenda entre dos momentos (ms): eventos de los calendarios conectados y notas de kywai. */
  agenda?: (from: number, to: number) => Promise<AgendaData> | AgendaData
}

export interface AgendaData {
  /** null o vacío: no tiene ningún calendario conectado. */
  conectado: boolean
  eventos: { titulo: string; at: number; fin?: number; todoElDia?: boolean; ubicacion?: string }[]
  notas: { tipo: string; at: number; titulo: string; proyecto?: string }[]
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** «AAAA-MM-DD» en la hora de la persona (offset en segundos respecto a UTC) → inicio de ese día en ms. */
function dayStart(text: string, offset: number): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text.trim())
  if (!m) return null
  const ms = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) - offset * 1000
  return Number.isFinite(ms) ? ms : null
}

/** Su agenda de esos días, en su hora, lista para decirla. */
export function agendaSpoken(data: AgendaData, from: number, to: number, offset: number): string {
  const local = (ms: number): Date => new Date(ms + offset * 1000)
  const hora = (ms: number): string => `${pad(local(ms).getUTCHours())}:${pad(local(ms).getUTCMinutes())}`
  const dia = (ms: number): string => `${local(ms).getUTCFullYear()}-${pad(local(ms).getUTCMonth() + 1)}-${pad(local(ms).getUTCDate())}`
  const items: { at: number; text: string }[] = []
  for (const e of data.eventos) {
    if ((e.fin ?? e.at) < from || e.at >= to) continue
    items.push({ at: e.at, text: `${dia(e.at)} ${e.todoElDia ? 'todo el día' : `${hora(e.at)}${e.fin ? `-${hora(e.fin)}` : ''}`}: ${e.titulo}${e.ubicacion ? ` (${e.ubicacion})` : ''}` })
  }
  for (const n of data.notas) {
    if (n.at < from || n.at >= to || n.tipo === 'resumen') continue
    items.push({ at: n.at, text: `${dia(n.at)} ${hora(n.at)}: ${n.tipo} «${n.titulo}»${n.proyecto ? ` (proyecto ${n.proyecto})` : ''}` })
  }
  items.sort((a, b) => a.at - b.at)
  const range = dia(from) === dia(to - 1) ? `del ${dia(from)}` : `del ${dia(from)} al ${dia(to - 1)}`
  const sin = data.conectado ? '' : ' No tiene ningún calendario (Google u Outlook) conectado en kywai: solo se miraron las notas de kywai; se conecta en Ajustes → Conectores.'
  if (!items.length) return `No hay nada en su agenda ${range}.${sin} Díselo en una frase.`
  return [`Su agenda ${range} (en su hora; cuéntasela por orden, en pocas frases):`, ...items.slice(0, 25).map((i) => `- ${i.text}`), sin.trim()].filter(Boolean).join('\n')
}

/**
 * Las herramientas que la voz («Hablar con kywai») usa ella misma, al momento (17 dic 2026): buscar en internet,
 * leer una web y el tiempo. Mismo buscador y lector que el Agente kywai (localTools.ts): solo webs públicas.
 */
export async function liveVoiceTool(
  input: { name?: unknown; args?: unknown; lang?: unknown; offset?: unknown },
  deps: LiveVoiceToolDeps = {}
): Promise<{ result: string }> {
  const name = String(input?.name ?? '')
  const args = input?.args && typeof input.args === 'object' ? (input.args as Record<string, unknown>) : {}
  const lang = typeof input?.lang === 'string' && /^[a-z]{2}$/.test(input.lang) ? input.lang : 'es'
  const signal = AbortSignal.timeout(20_000)
  const text = (v: unknown, max: number): string => String(v ?? '').trim().slice(0, max)
  let out: string
  if (name === SEARCH_TOOL) {
    const q = text(args.consulta ?? args.query, 300)
    if (!q) throw new Error('Falta qué buscar')
    out = await (deps.search ?? ((query, s) => webSearch({ signal: s }, { query })))(q, signal)
  } else if (name === WEB_TOOL) {
    const url = text(args.url, 2000)
    if (!url) throw new Error('Falta la dirección de la web')
    out = await (deps.read ?? ((u, s) => fetchUrl({ signal: s }, { url: u })))(url, signal)
  } else if (name === WEATHER_TOOL) {
    out = await (deps.weather ?? ((l, lg) => weatherFromWttr(l, lg)))(text(args.lugar, 120) || null, lang)
  } else if (name === AGENDA_TOOL) {
    if (!deps.agenda) throw new Error('Esta versión de kywai aún no puede mirar la agenda desde la voz')
    // Su zona la manda la app (la del navegador o el equipo de la persona), no la del servidor donde corre kywai.
    const off = typeof input?.offset === 'number' && Math.abs(input.offset) <= 14 * 3600 ? Math.round(input.offset) : -new Date().getTimezoneOffset() * 60
    const today = new Date(Date.now() + off * 1000)
    const hoy = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - off * 1000
    const from = dayStart(text(args.desde, 20), off) ?? hoy
    const last = dayStart(text(args.hasta, 20), off) ?? from
    const to = Math.min(Math.max(last, from) + 86_400_000, from + 31 * 86_400_000)
    out = agendaSpoken(await deps.agenda(from, to), from, to, off)
  } else throw new Error(`No conozco la herramienta ${name}`)
  return { result: out.length > MAX_TEXT ? `${out.slice(0, MAX_TEXT)}…` : out }
}
