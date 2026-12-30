// «Quién pasa al Pocket» (22 dic 2026): qué avisos llegan a kywai pocket y cómo. La persona pone reglas para una
// persona o un tema, y un trato para cada clase de aviso. Se guarda dentro del texto de «Personaliza a Nia» (nia.ts), con
// líneas que también se leen a simple vista: «- Vera: avisar ya».
//
// Solo cuenta para el Pocket: lo que aquí no se enseña sigue saliendo en kywai. Lo que espera una decisión de la persona
// («Te necesita») y los recordatorios pasan siempre.

/** ya = suena una vez, enciende la pantalla y se ve · luego = se cuenta en «N para luego» · nada = no llega al Pocket. */
export type Paso = 'ya' | 'luego' | 'nada'
export const PASOS: Paso[] = ['ya', 'luego', 'nada']

/** Las clases de aviso que siempre están en la lista. */
export type ClaseAviso = 'correos' | 'tareas' | 'promos' | 'otros'
export const CLASES: ClaseAviso[] = ['correos', 'tareas', 'promos', 'otros']

export interface ReglaPaso {
  /** Una persona («Vera») o un tema («facturas»). */
  quien: string
  paso: Paso
}

export interface QuienPasa extends Record<ClaseAviso, Paso> {
  reglas: ReglaPaso[]
  /** «De noche, sin sonido»: de 22:00 a 7:00 «Avisar ya» no suena (los recordatorios sí). */
  nocheSinSonido: boolean
}

export const QUIEN_PASA: QuienPasa = { reglas: [], correos: 'luego', tareas: 'luego', promos: 'nada', otros: 'luego', nocheSinSonido: true }

export const MAX_REGLAS = 20
export const MAX_QUIEN = 40

const EN_TEXTO: Record<Paso, string> = { ya: 'avisar ya', luego: 'para luego', nada: 'no enseñar' }
const NOMBRE_CLASE: Record<ClaseAviso, string> = {
  correos: '(correos importantes)',
  tareas: '(tareas de tus agentes)',
  promos: '(promociones y boletines)',
  otros: '(otros mensajes)'
}
const NOCHE = '(de noche)'

/** Sin tildes ni mayúsculas, con un solo espacio entre palabras. */
export function llanoPaso(t: string): string {
  return t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

/** El nombre de una regla, limpio: sin saltos, dos puntos ni paréntesis (separan las partes de la línea guardada). */
export function limpiarQuien(t: string): string {
  return t.replace(/[\r\n:()]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_QUIEN).trim()
}

/** Las reglas que valen: con nombre, sin repetir (manda la última) y como mucho MAX_REGLAS. */
export function reglasValidas(reglas: ReglaPaso[]): ReglaPaso[] {
  const m = new Map<string, ReglaPaso>()
  for (const r of reglas) {
    const quien = limpiarQuien(r.quien)
    const k = llanoPaso(quien)
    if (k && PASOS.includes(r.paso)) m.set(k, { quien, paso: r.paso })
  }
  return [...m.values()].slice(0, MAX_REGLAS)
}

/** Las líneas para guardar: solo lo que cambia de lo normal ('' si no cambia nada). */
export function escribirQuienPasa(q: QuienPasa): string {
  return [
    ...reglasValidas(q.reglas).map((r) => `- ${r.quien}: ${EN_TEXTO[r.paso]}`),
    ...CLASES.filter((c) => q[c] !== QUIEN_PASA[c]).map((c) => `- ${NOMBRE_CLASE[c]}: ${EN_TEXTO[q[c]]}`),
    ...(q.nocheSinSonido ? [] : [`- ${NOCHE}: con sonido`])
  ].join('\n')
}

export function leerQuienPasa(texto: string): QuienPasa {
  const q: QuienPasa = { ...QUIEN_PASA, reglas: [] }
  for (const linea of texto.split('\n')) {
    const m = /^\s*-?\s*(.+?)\s*:\s*(.+?)\s*$/.exec(linea)
    if (!m) continue
    const [, quien, valor] = m as unknown as [string, string, string]
    if (quien === NOCHE) {
      q.nocheSinSonido = !/^con sonido/i.test(valor)
      continue
    }
    const paso = PASOS.find((p) => llanoPaso(EN_TEXTO[p]) === llanoPaso(valor))
    if (!paso) continue
    const clase = CLASES.find((c) => NOMBRE_CLASE[c] === quien)
    if (clase) q[clase] = paso
    else q.reglas.push({ quien, paso })
  }
  q.reglas = reglasValidas(q.reglas)
  return q
}

/** Lo que se sabe de un aviso para decidir su paso. */
export interface AvisoAPasar {
  clase: ClaseAviso
  /** Quién lo manda. */
  de?: string
  texto: string
  /** El nombre de la regla que vio el filtro con IA; '' = lo miró y ninguna. Sin él, se busca en el texto. */
  regla?: string
  urgente?: boolean
}

const contiene = (donde: string, quien: string): boolean => ` ${llanoPaso(donde)} `.includes(` ${llanoPaso(quien)} `)

/** La regla de una persona o tema que toca: primero quién lo manda, luego lo que vio la IA, y si no la hubo, el texto. */
export function reglaDe(a: AvisoAPasar, q: QuienPasa): ReglaPaso | null {
  const de = a.de ? q.reglas.find((r) => contiene(a.de!, r.quien)) : undefined
  if (de) return de
  if (a.regla !== undefined) return a.regla ? (q.reglas.find((r) => llanoPaso(r.quien) === llanoPaso(a.regla!)) ?? null) : null
  return q.reglas.find((r) => contiene(a.texto, r.quien)) ?? null
}

/** Cómo pasa un aviso. Lo urgente sube a «ya» solo si no hay una regla suya y su clase no está en «no enseñar». */
export function pasoDe(a: AvisoAPasar, q: QuienPasa): Paso {
  const r = reglaDe(a, q)
  if (r) return r.paso
  const p = q[a.clase]
  return p === 'luego' && a.urgente && a.clase !== 'promos' ? 'ya' : p
}

/** La clase que nombra la persona al hablar («las tareas», «correos», «publicidad»…), o null si es una persona o un tema. */
export function claseDicha(t: string): ClaseAviso | null {
  const x = llanoPaso(t).replace(/^(el|la|los|las|mis|sus|todos los|todas las|the|my) /, '')
  if (/^(correos?|correos? importantes?|emails?|mails?)$/.test(x)) return 'correos'
  if (/^(tareas?|tareas? de (tus|mis|sus|los) agentes|agentes|tasks?)$/.test(x)) return 'tareas'
  if (/^(promos?|promociones|promociones y boletines|publicidad|boletines|anuncios|newsletters?|ads)$/.test(x)) return 'promos'
  if (/^(otros|otros mensajes|mensajes|demas|demas mensajes|resto|others?|messages?)$/.test(x)) return 'otros'
  return null
}

/** Cambia el paso de una persona, un tema o una clase; null lo quita (una clase vuelve a lo normal). */
export function cambiarPaso(q: QuienPasa, quien: string, paso: Paso | null): QuienPasa {
  const clase = claseDicha(quien)
  if (clase) return { ...q, [clase]: paso ?? QUIEN_PASA[clase] }
  const k = llanoPaso(limpiarQuien(quien))
  const hay = q.reglas.some((r) => llanoPaso(r.quien) === k)
  if (!paso) return { ...q, reglas: q.reglas.filter((r) => llanoPaso(r.quien) !== k) }
  if (hay) return { ...q, reglas: q.reglas.map((r) => (llanoPaso(r.quien) === k ? { ...r, paso } : r)) }
  return { ...q, reglas: reglasValidas([...q.reglas, { quien, paso }]) }
}

/** Las reglas dichas en palabras, para que Nia las cuente. */
export function contarQuienPasa(q: QuienPasa): string {
  return [
    'Quién pasa al Pocket (avisar ya = suena y se ve; para luego = solo se cuenta; no enseñar = no llega al Pocket):',
    ...q.reglas.map((r) => `- ${r.quien}: ${EN_TEXTO[r.paso]}`),
    ...CLASES.map((c) => `- ${NOMBRE_CLASE[c].slice(1, -1)}: ${EN_TEXTO[q[c]]}`),
    `- De noche (22:00 a 7:00): ${q.nocheSinSonido ? 'sin sonido, salvo los recordatorios' : 'con sonido'}`
  ].join('\n')
}
