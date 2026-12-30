// Calendarios por enlace iCal (.ics): Apple iCloud (calendario público), Yahoo, Proton, Fastmail, Outlook publicado,
// el de la universidad o el del equipo… (15 dic 2026: «aquí solo sale Google Calendar… agrega que se sincronicen
// los demás»). Se leen sin librerías: VEVENT con sus repeticiones más comunes (RRULE diaria, semanal, mensual y anual,
// con INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY y BYMONTH), EXDATE y los cambios de una repetición (RECURRENCE-ID).

export interface EventoIcal {
  uid: string
  titulo: string
  at: number
  fin?: number
  todoElDia: boolean
  texto?: string
  ubicacion?: string
  enlace?: string
}

export interface CalendarioIcal {
  nombre: string
  color: string | null
  eventos: EventoIcal[]
}

/** Las zonas de Windows que mandan Outlook y Exchange en sus .ics, a su zona IANA. */
const ZONAS_WINDOWS: Record<string, string> = {
  'Central Standard Time': 'America/Chicago',
  'Eastern Standard Time': 'America/New_York',
  'Mountain Standard Time': 'America/Denver',
  'US Mountain Standard Time': 'America/Phoenix',
  'Pacific Standard Time': 'America/Los_Angeles',
  'Alaskan Standard Time': 'America/Anchorage',
  'Hawaiian Standard Time': 'Pacific/Honolulu',
  'Central Standard Time (Mexico)': 'America/Mexico_City',
  'Pacific SA Standard Time': 'America/Santiago',
  'SA Pacific Standard Time': 'America/Bogota',
  'Argentina Standard Time': 'America/Argentina/Buenos_Aires',
  'E. South America Standard Time': 'America/Sao_Paulo',
  'Venezuela Standard Time': 'America/Caracas',
  'GMT Standard Time': 'Europe/London',
  'Romance Standard Time': 'Europe/Paris',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Central European Standard Time': 'Europe/Warsaw',
  'India Standard Time': 'Asia/Kolkata',
  'China Standard Time': 'Asia/Shanghai',
  'Tokyo Standard Time': 'Asia/Tokyo',
  UTC: 'UTC',
  'Coordinated Universal Time': 'UTC'
}

/** Una zona que entiende Intl (IANA, o una de Windows de la lista), o null. */
export function zonaIana(tz: string | undefined): string | null {
  if (!tz) return null
  const z = ZONAS_WINDOWS[tz] ?? tz.replace(/^\/[^/]+\/[^/]+\//, '')
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: z })
    return z
  } catch {
    return null
  }
}

/** Cuánto va por delante de UTC esa zona en ese instante (ms). */
function desfase(zona: string, ms: number): number {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: zona,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric'
  }).formatToParts(new Date(ms))
  const v = (t: string): number => Number(p.find((x) => x.type === t)?.value ?? 0)
  return Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'), v('second')) - Math.floor(ms / 1000) * 1000
}

/** La hora de pared (año, mes…) en esa zona, a ms. Sin zona válida, como UTC. */
export function horaEnZona(y: number, mo: number, d: number, h: number, mi: number, s: number, zona: string | null): number {
  const pared = Date.UTC(y, mo, d, h, mi, s)
  if (!zona || zona === 'UTC') return pared
  let ms = pared - desfase(zona, pared)
  // Una segunda vuelta para los días que cambia la hora.
  ms = pared - desfase(zona, ms)
  return ms
}

interface Cuando {
  /** Día entero: las 0:00 UTC de ese día (como Google). Con hora: el instante. */
  at: number
  todoElDia: boolean
  /** La hora de pared y su zona, para repetir en la misma hora aunque cambie el horario de verano. */
  pared: [number, number, number, number, number, number]
  zona: string | null
}

function leerFecha(valor: string, params: Record<string, string>): Cuando | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(valor.trim())
  if (!m) return null
  const [y, mo, d] = [+m[1]!, +m[2]! - 1, +m[3]!]
  if (!m[4] || params.VALUE === 'DATE')
    return {
      at: Date.UTC(y, mo, d),
      todoElDia: true,
      pared: [y, mo, d, 0, 0, 0],
      zona: 'UTC'
    }
  const [h, mi, s] = [+m[4], +m[5]!, +m[6]!]
  const zona = m[7] ? 'UTC' : zonaIana(params.TZID)
  return {
    at: horaEnZona(y, mo, d, h, mi, s, zona),
    todoElDia: false,
    pared: [y, mo, d, h, mi, s],
    zona
  }
}

/** «P1D», «PT1H30M», «P1W». */
function leerDuracion(v: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim())
  if (!m) return null
  const ms = ((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 86_400 + +(m[4] ?? 0) * 3600 + +(m[5] ?? 0) * 60 + +(m[6] ?? 0)) * 1000
  return m[1] === '-' ? -ms : ms
}

const texto = (v: string): string =>
  v
    .replace(/\\n/gi, '\n')
    .replace(/\\([,;\\])/g, '$1')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim()

interface Linea {
  nombre: string
  params: Record<string, string>
  valor: string
}

function lineas(ics: string): Linea[] {
  // Las líneas largas siguen en la siguiente si esta empieza por espacio o tabulador.
  const crudas = ics
    .replace(/\r\n?/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n')
  const out: Linea[] = []
  for (const l of crudas) {
    const i = l.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    if (i <= 0) continue
    const [nombre, ...ps] = l.slice(0, i).split(';')
    const params: Record<string, string> = {}
    for (const p of ps) {
      const j = p.indexOf('=')
      if (j > 0) params[p.slice(0, j).toUpperCase()] = p.slice(j + 1).replace(/^"|"$/g, '')
    }
    out.push({ nombre: nombre!.toUpperCase(), params, valor: l.slice(i + 1) })
  }
  return out
}

interface Crudo {
  uid: string
  titulo: string
  ini: Cuando
  dur: number | null
  todoElDia: boolean
  texto?: string
  ubicacion?: string
  enlace?: string
  rrule?: Record<string, string>
  exdate: Set<number>
  /** Si cambia una repetición: el instante de la repetición original. */
  recurrencia?: number
  cancelado: boolean
}

const DIAS_SEMANA = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const MAX_REPETICIONES = 1000

/** Las fechas de inicio (hora de pared) de una regla RRULE entre `desde` y `hasta`. */
function repetir(c: Crudo, desde: number, hasta: number): number[] {
  const r = c.rrule!
  const freq = r.FREQ
  const intervalo = Math.max(1, Number(r.INTERVAL) || 1)
  const cuenta = r.COUNT ? Math.max(1, Number(r.COUNT) || 1) : Infinity
  const hastaRegla = r.UNTIL ? (leerFecha(r.UNTIL, {})?.at ?? Infinity) : Infinity
  const byday = (r.BYDAY ?? '')
    .split(',')
    .filter(Boolean)
    .map((x) => {
      const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x.toUpperCase())
      return m ? { n: m[1] ? Number(m[1]) : 0, dia: DIAS_SEMANA.indexOf(m[2]!) } : null
    })
    .filter((x): x is { n: number; dia: number } => !!x)
  const bymonthday = (r.BYMONTHDAY ?? '')
    .split(',')
    .filter(Boolean)
    .map(Number)
    .filter((n) => n && Math.abs(n) <= 31)
  const bymonth = (r.BYMONTH ?? '')
    .split(',')
    .filter(Boolean)
    .map((n) => Number(n) - 1)
    .filter((n) => n >= 0 && n < 12)
  const [y0, mo0, d0, h, mi, s] = c.ini.pared
  const instante = (y: number, mo: number, d: number): number => (c.todoElDia ? Date.UTC(y, mo, d) : horaEnZona(y, mo, d, h, mi, s, c.ini.zona))
  const out: number[] = []
  let n = 0
  // Cada periodo (día, semana, mes o año) da sus días; se cuentan en orden desde el primero.
  const dar = (dias: Array<[number, number, number]>): boolean => {
    for (const [y, mo, d] of dias.sort((a, b) => Date.UTC(...a) - Date.UTC(...b))) {
      const at = instante(y, mo, d)
      if (at < c.ini.at) continue
      if (at > hastaRegla || n >= cuenta) return false
      n++
      if (at > hasta) return false
      if (at + (c.dur ?? 0) >= desde) out.push(at)
      if (out.length >= MAX_REPETICIONES) return false
    }
    return true
  }
  const diasDelMes = (y: number, mo: number): number => new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()
  for (let i = 0; i < 5000; i++) {
    if (freq === 'DAILY') {
      const f = new Date(Date.UTC(y0, mo0, d0 + i * intervalo))
      const dia: [number, number, number] = [f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()]
      const vale = (!bymonth.length || bymonth.includes(dia[1])) && (!byday.length || byday.some((b) => b.dia === f.getUTCDay()))
      if (!dar(vale ? [dia] : [])) break
    } else if (freq === 'WEEKLY') {
      // La semana empieza el lunes (WKST por defecto).
      const base = new Date(Date.UTC(y0, mo0, d0))
      const lunes = Date.UTC(y0, mo0, d0 - ((base.getUTCDay() + 6) % 7) + i * 7 * intervalo)
      const dias = (byday.length ? byday.map((b) => b.dia) : [base.getUTCDay()]).map((dia) => {
        const f = new Date(lunes + ((dia + 6) % 7) * 86_400_000)
        return [f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()] as [number, number, number]
      })
      if (!dar(dias)) break
    } else if (freq === 'MONTHLY' || freq === 'YEARLY') {
      const anual = freq === 'YEARLY'
      const meses = anual
        ? (bymonth.length ? bymonth : [mo0]).map((mo) => [y0 + i * intervalo, mo])
        : [[new Date(Date.UTC(y0, mo0 + i * intervalo, 1)).getUTCFullYear(), new Date(Date.UTC(y0, mo0 + i * intervalo, 1)).getUTCMonth()]]
      const dias: Array<[number, number, number]> = []
      for (const [y, mo] of meses as Array<[number, number]>) {
        const total = diasDelMes(y, mo)
        if (byday.length) {
          for (const b of byday) {
            const todos: number[] = []
            for (let d = 1; d <= total; d++) if (new Date(Date.UTC(y, mo, d)).getUTCDay() === b.dia) todos.push(d)
            const elegidos = b.n === 0 ? todos : [todos[b.n > 0 ? b.n - 1 : todos.length + b.n]].filter((x): x is number => x != null)
            for (const d of elegidos) if (!bymonthday.length || bymonthday.includes(d)) dias.push([y, mo, d])
          }
        } else {
          for (const md of bymonthday.length ? bymonthday : [d0]) {
            const d = md > 0 ? md : total + md + 1
            if (d >= 1 && d <= total) dias.push([y, mo, d])
          }
        }
      }
      if (!dar(dias)) break
    } else {
      break
    }
  }
  return out
}

/** Lee un .ics y devuelve sus eventos entre `desde` y `hasta` (las repeticiones, una a una). */
export function leerIcal(ics: string, desde: number, hasta: number, max = 1500): CalendarioIcal {
  let nombre = ''
  let color: string | null = null
  const crudos: Crudo[] = []
  let actual: (Partial<Crudo> & { exdate?: Set<number>; fin?: Cuando | null }) | null = null
  let profundidad = 0
  for (const l of lineas(ics)) {
    if (l.nombre === 'BEGIN') {
      if (l.valor.toUpperCase() === 'VEVENT' && !actual) {
        actual = { exdate: new Set(), cancelado: false }
        profundidad = 0
      } else if (actual) profundidad++
      continue
    }
    if (l.nombre === 'END') {
      if (actual && profundidad > 0) profundidad--
      else if (actual && l.valor.toUpperCase() === 'VEVENT') {
        const a = actual
        actual = null
        if (!a.ini || !a.uid) continue
        const fin = a.fin && a.fin.at > a.ini.at ? a.fin.at - a.ini.at : null
        crudos.push({
          uid: a.uid,
          titulo: a.titulo || '',
          ini: a.ini,
          dur: a.dur ?? fin ?? (a.ini.todoElDia ? 86_400_000 : null),
          todoElDia: a.ini.todoElDia,
          ...(a.texto ? { texto: a.texto } : {}),
          ...(a.ubicacion ? { ubicacion: a.ubicacion } : {}),
          ...(a.enlace ? { enlace: a.enlace } : {}),
          ...(a.rrule ? { rrule: a.rrule } : {}),
          exdate: a.exdate ?? new Set(),
          ...(a.recurrencia != null ? { recurrencia: a.recurrencia } : {}),
          cancelado: a.cancelado === true
        })
      }
      continue
    }
    if (!actual) {
      if (l.nombre === 'X-WR-CALNAME') nombre = texto(l.valor).slice(0, 80)
      if (l.nombre === 'X-APPLE-CALENDAR-COLOR' || l.nombre === 'COLOR') {
        const c = /^#([0-9a-f]{6})/i.exec(l.valor.trim())
        if (c) color = `#${c[1]!.toLowerCase()}`
      }
      continue
    }
    if (profundidad > 0) continue // VALARM y demás dentro del evento
    switch (l.nombre) {
      case 'UID':
        actual.uid = texto(l.valor).slice(0, 200)
        break
      case 'SUMMARY':
        actual.titulo = texto(l.valor).replace(/\s+/g, ' ').slice(0, 140)
        break
      case 'DESCRIPTION':
        actual.texto = texto(l.valor).slice(0, 1500)
        break
      case 'LOCATION':
        actual.ubicacion = texto(l.valor).replace(/\s+/g, ' ').slice(0, 200)
        break
      case 'URL':
        if (/^https:\/\/[^\s]+$/.test(l.valor.trim())) actual.enlace = l.valor.trim().slice(0, 500)
        break
      case 'DTSTART':
        actual.ini = leerFecha(l.valor, l.params) ?? undefined
        break
      case 'DTEND':
        actual.fin = leerFecha(l.valor, l.params)
        break
      case 'DURATION':
        actual.dur = leerDuracion(l.valor) ?? undefined
        break
      case 'STATUS':
        actual.cancelado = l.valor.trim().toUpperCase() === 'CANCELLED'
        break
      case 'RRULE': {
        const r: Record<string, string> = {}
        for (const p of l.valor.split(';')) {
          const [k, v] = p.split('=')
          if (k && v) r[k.toUpperCase()] = v.toUpperCase()
        }
        actual.rrule = r
        break
      }
      case 'EXDATE':
        for (const v of l.valor.split(',')) {
          const f = leerFecha(v, l.params)
          if (f) actual.exdate!.add(f.at)
        }
        break
      case 'RECURRENCE-ID': {
        const f = leerFecha(l.valor, l.params)
        if (f) actual.recurrencia = f.at
        break
      }
    }
  }
  // Los cambios de una repetición sustituyen a esa repetición.
  const cambios = new Map<string, Crudo>()
  for (const c of crudos) if (c.recurrencia != null) cambios.set(`${c.uid}\u0000${c.recurrencia}`, c)
  const eventos: EventoIcal[] = []
  const poner = (c: Crudo, at: number, uid: string): void => {
    if (c.cancelado) return
    const fin = c.dur && c.dur > 0 ? at + c.dur : undefined
    if (at > hasta || (fin ?? at) < desde) return
    eventos.push({
      uid,
      titulo: c.titulo,
      at,
      ...(fin ? { fin } : {}),
      todoElDia: c.todoElDia,
      ...(c.texto ? { texto: c.texto } : {}),
      ...(c.ubicacion ? { ubicacion: c.ubicacion } : {}),
      ...(c.enlace ? { enlace: c.enlace } : {})
    })
  }
  for (const c of crudos) {
    if (c.recurrencia != null) {
      poner(c, c.ini.at, `${c.uid}/${c.recurrencia}`)
      continue
    }
    if (!c.rrule) {
      poner(c, c.ini.at, c.uid)
      continue
    }
    for (const at of repetir(c, desde, hasta)) {
      if (c.exdate.has(at) || cambios.has(`${c.uid}\u0000${at}`)) continue
      poner(c, at, `${c.uid}/${at}`)
      if (eventos.length >= max) break
    }
    if (eventos.length >= max) break
  }
  return { nombre, color, eventos: eventos.slice(0, max) }
}

/** La dirección de un calendario iCal tal como se pega: webcal:// pasa a https://. Solo https. null si no vale. */
export function urlIcal(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const x = v.trim().replace(/^webcals?:\/\//i, 'https://')
  try {
    const u = new URL(x)
    if (u.protocol !== 'https:' || u.username || u.password || x.length > 2000) return null
    return u.toString()
  } catch {
    return null
  }
}
