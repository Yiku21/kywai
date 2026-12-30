// «Esto ya me lo pediste»: cuando el usuario manda por tercera vez casi el mismo encargo, kywai le propone guardarlo
// como plantilla fija (un botón encima del chat que va directo al agente que lo hizo bien). Aquí solo está la cuenta:
// qué peticiones se parecen y cuántas veces salió una. Lo usa src/main/orchestrator.ts (maybeProposeTemplate).
// Si además llega con un ritmo (cada lunes, cada día), propone dejarlo como rutina en vez de como plantilla.
import type { RoutineTrigger } from './types'

/** Veces que tiene que salir el mismo encargo (contando el de ahora) para proponer la plantilla. */
export const REPEAT_MIN = 3
/** Solo cuentan las peticiones de estos últimos días. */
export const REPEAT_DAYS = 60
/** Lo que tienen que compartir dos peticiones (palabras con peso, de 0 a 1) para contar como el mismo encargo. */
export const REPEAT_SIMILARITY = 0.6

// Palabras que no dicen de qué va el encargo (español, inglés y portugués, que son los idiomas que más se escriben).
const STOP = new Set(
  (
    'a al algo ante con contra de del desde el ella en entre es esa ese esta este esto eso hacia hasta la las le les lo los me mi mis ' +
    'nos o para pero por que qué se si sí sin sobre su sus te tu tus un una uno unos unas y ya yo muy más mas también tambien ' +
    'puedes podrias podrías quiero necesito hazme haz dame favor porfa porfavor gracias hola oye vale bueno ahora otra otro vez ' +
    'the a an and or of to in on for with from by at is are be me my you your please can could i we our it this that again now ' +
    'o os as um uma do da dos das no na nos nas em com pra para por voce você meu minha'
  ).split(/\s+/)
)

/** Las palabras que cuentan de una petición: minúsculas, sin tildes, sin enlaces ni cifras sueltas ni palabras vacías. */
export function requestWords(text: string): Set<string> {
  const plain = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
  const out = new Set<string>()
  for (const w of plain.split(/[^\p{L}\p{N}]+/u)) {
    if (w.length < 3 || /^\d+$/.test(w) || STOP.has(w)) continue
    // «informes» y «informe», «revisa» y «revisar» cuentan igual: basta con la raíz corta.
    out.add(w.length > 6 ? w.slice(0, 6) : w)
  }
  return out
}

/** Cuánto se parecen dos peticiones: palabras en común entre todas las de las dos (0 a 1). */
export function requestSimilarity(a: string | Set<string>, b: string | Set<string>): number {
  const x = typeof a === 'string' ? requestWords(a) : a
  const y = typeof b === 'string' ? requestWords(b) : b
  if (x.size < 2 || y.size < 2) return 0
  let common = 0
  for (const w of x) if (y.has(w)) common++
  return common / (x.size + y.size - common)
}

export interface PastRequest {
  text: string
  at: number
}

/**
 * Las peticiones anteriores (sin la de ahora) que son este mismo encargo, dentro de REPEAT_DAYS.
 * Las órdenes «/…» y las peticiones muy cortas no cuentan: eso ya tiene su atajo o no es un encargo.
 */
export function similarRequests(text: string, past: PastRequest[], now = Date.now()): PastRequest[] {
  if (!isRepeatable(text)) return []
  const words = requestWords(text)
  const since = now - REPEAT_DAYS * 86_400_000
  return past.filter((p) => p.at >= since && isRepeatable(p.text) && requestSimilarity(words, p.text) >= REPEAT_SIMILARITY)
}

/** Cuántas veces salió este encargo en las peticiones anteriores (sin contar la de ahora). */
export function repeatCount(text: string, past: PastRequest[], now = Date.now()): number {
  return similarRequests(text, past, now).length
}

export function isRepeatable(text: string): boolean {
  const t = text.trim()
  return !t.startsWith('/') && !t.startsWith('@') && requestWords(t).size >= 3 && t.length <= 2000
}

/** Nombre corto para el botón de la plantilla: las primeras palabras de la petición, como mucho 40 letras. */
export function templateNameFrom(text: string): string {
  const first = text.trim().split(/\n/)[0].replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim()
  const words = first.split(' ')
  let name = ''
  for (const w of words) {
    if ((name + ' ' + w).trim().length > 40) break
    name = (name + ' ' + w).trim()
  }
  name = (name || first.slice(0, 40)).replace(/[\s,.;:¿?¡!]+$/, '')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** Entre la hora más temprana y la más tardía de las últimas veces: con más diferencia no hay una hora «de siempre». */
export const RHYTHM_MAX_SPREAD_MIN = 180

// «Arregla…», «sigue sin ir…»: si vuelve cada día es porque no quedó bien, no porque sea una costumbre.
const FIX = /^\s*(?:arregl|corrig|corregi|repar|solucion|fix\b|repair\b|solve\b)|\b(?:sigue|siguen)\s+(?:sin|igual|fallando|mal)\b|\b(?:todavia|aun)\s+(?:no|falla)\b|\bstill\s+(?:not|broken|fail)/i

const pad = (n: number): string => String(n).padStart(2, '0')

/**
 * El ritmo con el que llega un encargo repetido, mirando las tres últimas veces (en días distintos): el mismo día de la
 * semana en semanas seguidas → ese día; días seguidos → cada día, o de lunes a viernes si ninguno cae en fin de semana.
 * La hora es la de en medio, redondeada a la media hora de antes. Sin un ritmo claro, o a horas muy distintas, null.
 * Con las horas del equipo donde corre, igual que las rutinas (routines.ts).
 */
export function repeatRhythm(times: number[]): RoutineTrigger | null {
  const byDay = new Map<number, { minutes: number; weekday: number }>()
  for (const at of [...times].sort((a, b) => a - b)) {
    const d = new Date(at)
    // Día del calendario como número entero: así un cambio de hora (días de 23 o 25 horas) no rompe la cuenta.
    const day = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000)
    if (!byDay.has(day)) byDay.set(day, { minutes: d.getHours() * 60 + d.getMinutes(), weekday: d.getDay() })
  }
  const last = [...byDay].slice(-REPEAT_MIN)
  if (last.length < REPEAT_MIN) return null
  const minutes = last.map(([, x]) => x.minutes).sort((a, b) => a - b)
  if (minutes[minutes.length - 1] - minutes[0] > RHYTHM_MAX_SPREAD_MIN) return null
  const mid = Math.floor(minutes[Math.floor(minutes.length / 2)] / 30) * 30
  const time = `${pad(Math.floor(mid / 60))}:${pad(mid % 60)}`
  const gaps = last.slice(1).map(([day], i) => day - last[i][0])
  if (gaps.every((g) => g === 7)) return { type: 'weekly', days: [last[0][1].weekday], time }
  const workdays = last.every(([, x]) => x.weekday >= 1 && x.weekday <= 5)
  // Del viernes al lunes también son días seguidos si solo se pide entre semana.
  if (gaps.every((g, i) => g === 1 || (workdays && g === 3 && last[i][1].weekday === 5))) {
    return workdays ? { type: 'weekly', days: [1, 2, 3, 4, 5], time } : { type: 'daily', time }
  }
  return null
}

/** El ritmo de este encargo contando el de ahora, o null si no lo hay o es un arreglo que no acaba de salir. */
export function requestRhythm(text: string, past: PastRequest[], now = Date.now()): RoutineTrigger | null {
  if (!isRepeatable(text) || FIX.test(text.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) return null
  return repeatRhythm([...similarRequests(text, past, now).map((p) => p.at), now])
}

const DAY_WORDS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/** La orden «/rutina …» de ese ritmo: la misma que escribirías tú (la entiende parseRoutineCommand). */
export function rhythmCommand(trigger: RoutineTrigger, request: string): string | null {
  if (trigger.type === 'daily') return `/rutina cada día a las ${trigger.time}: ${request.trim()}`
  if (trigger.type !== 'weekly') return null
  const days = trigger.days.length === 5 ? 'de lunes a viernes' : `cada ${trigger.days.map((d) => DAY_WORDS[d]).join(' y ')}`
  return `/rutina ${days} a las ${trigger.time}: ${request.trim()}`
}
