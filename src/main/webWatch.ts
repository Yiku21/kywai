// «/vigilar <web> [cada N horas] [condición]»: vigila una página y te avisa en «Te necesita» cuando cambia lo que te
// importa («avísame si baja de 50 €», «cuando vuelva a haber stock», «si sale una versión nueva»).
//
// Idea sacada de changedetection.io (Apache-2.0), reimplementada con lo que ya tiene kywai, sin instalar nada:
//  - Al escribir la orden se crea una rutina «cada N horas» (6 por defecto) con la misma orden, y se mira ya una vez.
//    La rutina se ve, se pausa y se borra en la pestaña Rutinas como cualquier otra.
//  - Cada vez, un agente lee la página (Scrapling si está en el equipo, si no un navegador o la descarga normal), se
//    queda solo con lo que importa, lo compara con la vez anterior y escribe estado.json en vigilancias/<web>/.
//  - Al terminar, si estado.json dice «aviso», sale un aviso «Vigilancia» en «Te necesita» (y en Órbita) con lo que
//    cambió y un botón para abrir la página. El mismo cambio no avisa dos veces.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { MAX_INTERVAL_HOURS, MIN_INTERVAL_HOURS } from '@shared/routines'
import { tl } from '@shared/i18n'
import { tapEvents } from './events'
import { addInbox } from './inbox'

/** Carpeta del proyecto con una subcarpeta por web vigilada. */
export const WATCH_DIR = 'vigilancias'
export const WATCH_STATE = 'estado.json'
export const DEFAULT_WATCH_HOURS = 6

export interface WatchRequest {
  /** La página (con https://); vacía si no se escribió ninguna. */
  url: string
  /** Cada cuántas horas se mira. */
  hours: number
  /** Lo que tiene que pasar para avisar; vacío = cualquier cambio de lo importante de la página. */
  condition: string
}

/** «/vigilar …», «/vigila …», «/vigilancia …» o «/watch …». null si no es la orden. */
export function parseWatchRequest(text: string): WatchRequest | null {
  const m = /^\/(?:vigilar|vigila|vigilancia|watch)(?=\s|$)([\s\S]*)$/i.exec(text.trim())
  if (!m) return null
  let rest = m[1].trim().slice(0, 3000)
  let url = ''
  const u = /(?:https?:\/\/[^\s<>"'«»]+|(?<![@\w.-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>"'«»]*)?)/i.exec(rest)
  if (u) {
    url = u[0].replace(/[),.;:!?]+$/, '')
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`
    rest = (rest.slice(0, u.index) + ' ' + rest.slice(u.index + u[0].length)).trim()
  }
  let hours = DEFAULT_WATCH_HOURS
  const every = /(?:^|\s)(?:cada|every)\s+(?:(\d{1,3})\s+)?(horas?|hours?|d[ií]as?|days?)\b/i.exec(rest)
  const daily = /(?:^|\s)(?:a\s+diario|cada\s+d[ií]a|diariamente|daily)\b/i.exec(rest)
  const hit = every ?? daily
  if (every) {
    const n = every[1] ? Number(every[1]) : 1
    hours = /^d/i.test(every[2]) ? n * 24 : n
  } else if (daily) hours = 24
  if (hit) rest = (rest.slice(0, hit.index) + ' ' + rest.slice(hit.index + hit[0].length)).trim()
  hours = Math.min(MAX_INTERVAL_HOURS, Math.max(MIN_INTERVAL_HOURS, Math.round(hours)))
  const condition = rest.replace(/\s+/g, ' ').replace(/^[\s,.:;—–-]+|[\s,;—–-]+$/g, '').trim()
  return { url, hours, condition }
}

/** Nombre de la carpeta de una web («https://www.tienda.com/p/123» → tienda.com-p-123). */
export function watchSlug(url: string): string {
  let host = url
  let path = ''
  try {
    const u = new URL(url)
    host = u.hostname.replace(/^www\./, '')
    path = `${u.pathname}${u.search}`
  } catch {
    /* tal cual */
  }
  const tail = path
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
  const base = host.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').slice(0, 60) || 'web'
  return tail ? `${base}-${tail}` : base
}

/** El texto de la rutina (lo que se envía cada vez): la misma orden, sin el horario, que ya va en la rutina. */
export function watchRoutineRequest(req: WatchRequest): string {
  return `/vigilar ${req.url}${req.condition ? ` ${req.condition}` : ''}`
}

/** Nombre corto de la rutina. */
export function watchRoutineName(req: WatchRequest): string {
  let host = req.url
  try {
    host = new URL(req.url).hostname.replace(/^www\./, '')
  } catch {
    /* tal cual */
  }
  const name = `Vigilar ${host}${req.condition ? `: ${req.condition}` : ''}`
  return name.length > 48 ? `${name.slice(0, 47).replace(/\s+\S*$/, '')}…` : name
}

/** El encargo del agente para mirar la página una vez. `dir` es relativa a la carpeta del proyecto. */
export function watchPrompt(req: WatchRequest, input: { dir: string; lang: string; first: boolean }): string {
  const d = input.dir
  return [
    `Vigila esta página y dime si ha cambiado lo que me importa: ${req.url}`,
    req.condition
      ? `Avisa solo si se cumple esto: ${req.condition}`
      : 'Avisa si cambia lo importante de la página (el contenido principal: precios, textos, listas, versiones…), no por detalles que cambian en cada visita.',
    input.first ? 'Es la primera vez: guarda cómo está ahora para compararla las próximas veces.' : `Ya la has mirado antes: lo de la última vez está en ${d}/ultima.md y lo que avisaste, en ${d}/${WATCH_STATE}.`,
    '',
    'Pasos:',
    '1. Lee la página. Si el programa scrapling está en este equipo, úsalo (scrapling extract get "<url>" salida.md; si la página necesita JavaScript, scrapling extract fetch). Si no, un navegador que tengas (Blood Browser, Obscura, Playwright, agent-browser) o la descarga normal. No inicies sesión, no rellenes formularios, no compres nada y no te saltes captchas, muros de pago ni las condiciones de la web: si no se puede leer así, dilo.',
    `2. Quédate solo con lo que importa para la condición (sin menús, anuncios, cookies, fechas ni contadores que cambian cada vez) y guárdalo en ${d}/ahora.md, corto y siempre en el mismo orden para que se pueda comparar.`,
    `3. Si existe ${d}/ultima.md, compáralo con ahora.md. Después mueve ultima.md a anterior.md y ahora.md a ultima.md.`,
    `4. Decide si hay que avisar: solo si se cumple la condición ahora (o, sin condición, si cambió algo importante) y no es el mismo motivo del aviso anterior que está en ${d}/${WATCH_STATE}. La primera vez solo avisa si la condición ya se cumple.`,
    `5. Añade una línea a ${d}/historial.md: fecha y hora, «aviso», «cambió» o «igual», y en pocas palabras qué viste (el precio, la versión, el estado…).`,
    `6. Escribe ${d}/${WATCH_STATE} con este JSON y nada más: {"comprobado": "<fecha ISO>", "aviso": true o false, "resumen": "<una frase: qué cambió o cómo está>", "valor": "<lo medido, si hay: 49,90 €, v2.3, agotado…>"}.`,
    '',
    `Responde en ${input.lang}, en una o dos líneas: cómo está ahora y si avisas. No mandes nada a nadie.`
  ].join('\n')
}

export interface WatchState {
  aviso: boolean
  resumen: string
  valor: string
}

/** Lo que escribió el agente en estado.json, si lo escribió después de `since`. */
export function readWatchState(dir: string, since = 0): WatchState | null {
  const file = join(dir, WATCH_STATE)
  try {
    if (!existsSync(file) || statSync(file).mtimeMs < since) return null
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
    const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
    return { aviso: raw.aviso === true || raw.aviso === 'true', resumen: text(raw.resumen, 600), valor: text(raw.valor, 120) }
  } catch {
    return null
  }
}

/** Las comprobaciones en marcha: id de la petición → de qué web es. */
const pending = new Map<string, { projectId: string; dir: string; url: string; startedAt: number }>()
let untap: (() => void) | null = null

/** Apunta una comprobación recién enviada: al terminar se mira su estado.json. */
export function trackWatch(runId: string, info: { projectId: string; dir: string; url: string; startedAt?: number }): void {
  pending.set(runId, { ...info, startedAt: info.startedAt ?? Date.now() - 1000 })
  if (pending.size > 200) pending.delete(pending.keys().next().value!)
}

/** El aviso de «Te necesita» si la comprobación lo pide (lo usa el motor al terminar; aparte para las pruebas). */
export function watchFinished(runId: string): boolean {
  const info = pending.get(runId)
  if (!info) return false
  pending.delete(runId)
  const state = readWatchState(info.dir, info.startedAt)
  if (!state?.aviso) return false
  let host = info.url
  try {
    host = new URL(info.url).hostname.replace(/^www\./, '')
  } catch {
    /* tal cual */
  }
  const why = state.resumen || state.valor
  addInbox({
    kind: 'watch',
    projectId: info.projectId,
    runId,
    // El mismo motivo no vuelve a salir aunque lo descartes (addInbox respeta la X con la misma clave).
    key: `watch:${info.projectId}:${watchSlug(info.url)}:${createHash('sha1').update(`${state.valor}|${state.resumen}`).digest('hex').slice(0, 12)}`,
    title: tl('Ha cambiado lo que vigilas en {host}', { host }),
    detail: [...(why ? [why] : []), ...(state.valor && state.resumen ? [tl('Ahora: {valor}', { valor: state.valor })] : [])],
    actions: [
      { id: 'open-watch', label: tl('Abrir la página'), url: info.url },
      { id: 'dismiss', label: tl('Entendido') }
    ]
  })
  return true
}

/** Escucha el final de las comprobaciones (lo enciende el motor al arrancar). */
export function initWebWatch(): void {
  untap?.()
  untap = tapEvents((e) => {
    if (e.kind === 'run.finished' && pending.has(e.runId)) watchFinished(e.runId)
  })
}

export function stopWebWatch(): void {
  untap?.()
  untap = null
  pending.clear()
}
