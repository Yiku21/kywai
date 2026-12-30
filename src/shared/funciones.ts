// El panel «Qué puede hacer kywai» (3 dic 2026, el equipo eligió la opción B + D de /mnt/project-files/menu-sin-barra/).
// Quien no quiere escribir órdenes «/…» abre «Funciones», busca o mira por categorías y pulsa la que quiere. Las
// categorías de marketing (Clientes y Contenido) se quitaron el 15 dic 2026: kywai es para desarrolladores. Una
// función puede nombrar el especialista que la hacía (de las instalaciones que aún lo tienen); si no, la hace el
// Agente kywai. Por dentro sigue siendo la misma orden de BUILTIN_COMMANDS: las
// funciones no cambian, solo cómo se llega a ellas.
//
// Lo usan el cuadro de texto del escritorio y la web (Composer.tsx y el submenú «Funciones» del menú «+», MasMenu.tsx). Órbita tiene su copia en
// android/.../orbita/Funciones.kt y el iPhone en ios/KywaiCore/Sources/KywaiCore/Funciones.swift: si se añade o
// cambia una función, cambiarla en los tres sitios (funciones.test.ts lo comprueba).
import { t } from './i18n'
import { BUILTIN_COMMANDS, type ChatCommand } from './chatCommands'
import type { AgentConfig } from './types'

export type FuncionCat = 'web' | 'mas'

export interface FuncionCategoria {
  id: FuncionCat
  /** En español; se traduce al enseñarlo (t). */
  label: string
}

/** Las categorías, en el orden del panel. */
export const FUNCION_CATS: readonly FuncionCategoria[] = [
  { id: 'web', label: 'Web y apps' },
  { id: 'mas', label: 'Más' }
]

export interface Funcion {
  /** La orden de BUILTIN_COMMANDS que hace el trabajo (no se enseña). */
  command: string
  /** Su nombre en el panel, como lo diría la persona. */
  title: string
  /** Una frase corta: lo que consigue. */
  blurb: string
  cat: FuncionCat
  /** El especialista que la hacía (id de la especialidad de un agente antiguo). Sin él, la hace el Agente kywai. */
  specialist?: string
}

const f = (command: string, cat: FuncionCat, title: string, blurb: string, specialist?: string): Funcion => ({ command, cat, title, blurb, ...(specialist ? { specialist } : {}) })

/** Todas las funciones de kywai, por categoría y en el orden del panel. Ninguna orden de kywai se queda fuera. */
export const FUNCIONES: readonly Funcion[] = [
  // Web y apps
  f('diseno', 'web', 'Diseñar una web o una pantalla', 'Una landing, una web o una app que se abre en la vista previa', undefined),
  f('juego', 'web', 'Juego para el navegador', 'Pequeño y original; el agente lo prueba antes', undefined),
  f('extension', 'web', 'Extensión para kywai', 'Con una frase: un agente la hace y se instala', undefined),
  f('manual', 'web', 'Manual paso a paso', 'kywai lo hace y captura cada paso', undefined),
  f('arreglar', 'web', 'Arreglar un fallo', 'Lo reproduce, lo arregla y te deja el cambio para revisar', undefined),
  f('seguridad', 'web', 'Revisar la seguridad', 'Busca fallos y otro agente los comprueba', undefined),
  f('ordenar-app', 'web', 'Ordenar el código', 'Las 3 mejoras que más lo ordenarían', undefined),
  f('acelerar', 'web', 'Acelerar un programa', 'Porta lo lento a Rust si da lo mismo', undefined),
  f('imprimir3d', 'web', 'Pieza para imprimir en 3D', 'De una foto o un boceto, con medidas exactas', undefined),
  f('sprite', 'web', 'Personaje en pixel art', 'Hoja de sprites animada para tu juego', undefined),
  f('instalar', 'web', 'Instalar un programa', 'Blender, Krita, Audacity… para tus tareas', undefined),
  // Más
  f('presentacion', 'mas', 'Presentación', 'Un PowerPoint editable con gráficos y notas', undefined),
  f('vigilar', 'mas', 'Vigilar una página', 'Te avisa si cambia un precio, una oferta o el stock', undefined),
  f('rutina', 'mas', 'Programar una tarea', 'A una hora o que se repita', undefined),
  f('recuerda', 'mas', 'Recordar un dato', 'Lo guarda en la memoria del proyecto', undefined),
  f('secreto', 'mas', 'Guardar una clave', 'Los agentes la usan sin verla', undefined),
  f('plan', 'mas', 'Ver el plan antes de empezar', 'Espera tu visto bueno', undefined),
  f('meta', 'mas', 'Trabajar hasta un objetivo', 'Con criterios que se repasan uno a uno', undefined),
  f('consejo', 'mas', 'Preguntar a varios agentes', 'Junta lo mejor y dice en qué coinciden', undefined),
  f('explorar', 'mas', 'Varios agentes, el mismo encargo', 'Se queda con el que gana', undefined),
  f('aprende', 'mas', 'Aprender de un enlace o un vídeo', 'Lo convierte en una habilidad o en notas', undefined),
  f('guardar-habilidad', 'mas', 'Guardar este chat como habilidad', 'El equipo podrá repetir lo que hicisteis', undefined),
  f('repasar-habilidades', 'mas', 'Mejorar las habilidades', 'Las que dieron problemas esta semana', undefined),
  f('exportar-entrenamiento', 'mas', 'Ajustar el Agente kywai', 'Tus respuestas con 👍, listas para Colab', undefined),
  f('paquete', 'mas', 'Instalar un equipo de plantillas', 'Desde un archivo o un enlace de GitHub', undefined),
  f('directo', 'mas', 'Hablar con un agente', 'Sin pasar por el coordinador', undefined),
  f('permisos', 'mas', 'Permisos de este proyecto', 'Completo, preguntar o solo la carpeta', undefined),
  f('puedo', 'mas', 'Qué puede hacer este equipo', 'Voz, manejar apps y lo que falta instalar', undefined),
  f('probar', 'mas', 'Probar a los agentes', 'Cuáles responden y cuánto tardan', undefined),
  f('equipos', 'mas', 'Equipos conectados', 'Qué hace cada uno y cuánto tarda', undefined),
  f('uso', 'mas', 'Cuota que queda', 'Lo que le queda a cada agente', undefined),
  f('model', 'mas', 'Cambiar el modelo de Hermes', 'El que coordina al equipo', undefined),
  f('nuevo', 'mas', 'Chat nuevo', 'Empieza de cero en este proyecto', undefined)
]

const norm = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** La orden de kywai de una función. */
export function funcionCommand(fn: Funcion): ChatCommand | undefined {
  return BUILTIN_COMMANDS.find((c) => c.name === fn.command)
}

/**
 * Las funciones que encajan con lo buscado (sin acentos ni mayúsculas): por su nombre, su frase, lo que hace la orden o
 * sus otras formas («landing», «slides»). Sin búsqueda, todas; con categoría, solo las suyas.
 */
export function buscarFunciones(query: string, cat: FuncionCat | null): Funcion[] {
  const words = norm(query).split(/\s+/).filter(Boolean)
  return FUNCIONES.filter((fn) => {
    if (cat && fn.cat !== cat) return false
    if (!words.length) return true
    const c = funcionCommand(fn)
    const hay = norm([t(fn.title), t(fn.blurb), fn.title, fn.blurb, c?.description ?? '', fn.command, ...(c?.aliases ?? [])].join(' '))
    return words.every((w) => hay.includes(w))
  })
}

/** El agente de la persona que hace esta función (su especialista), o null si la hace el Agente kywai. */
export function funcionOwner<A extends Pick<AgentConfig, 'specialty'>>(fn: Funcion, agents: readonly A[]): A | null {
  if (!fn.specialist) return null
  return agents.find((a) => a.specialty?.id === fn.specialist) ?? null
}

/**
 * «/diseno texto…»: el cuadro empieza por la orden de una función ya elegida (con el espacio detrás). Entonces el
 * cuadro enseña el nombre de la función como una etiqueta y solo lo que escribe la persona; la orden va por dentro.
 */
export function funcionElegida(text: string): { funcion: Funcion; prefix: string } | null {
  const m = /^\/([a-z0-9][a-z0-9-]*)(\s)/i.exec(text)
  if (!m) return null
  const name = norm(m[1])
  const c = BUILTIN_COMMANDS.find((x) => x.name === name || x.aliases.map(norm).includes(name))
  const fn = c && FUNCIONES.find((x) => x.command === c.name)
  return fn ? { funcion: fn, prefix: m[0] } : null
}

/*
 * Fase 2 (opción D, el equipo 3 dic 2026): si la persona escribe con sus palabras algo que una función hace, el especialista
 * de esa función aparece encima del cuadro con «Empezar». Las pistas son trozos de frase en español, en minúscula y
 * sin acentos; gana la pista más larga que aparezca como palabras enteras. Pocas y claras: mejor no sugerir nada que
 * sugerir algo raro. Copias en Funciones.kt y Funciones.swift (funciones.test.ts comprueba que coinciden).
 */
export const PISTAS: Readonly<Record<string, readonly string[]>> = {
  vigilar: ['mi competencia', 'mis competidores', 'vigilar a la competencia'],
  presentacion: ['presentacion', 'powerpoint', 'diapositivas'],
  diseno: ['landing', 'pagina web', 'hazme una web', 'crea una web', 'disena una web'],
  juego: ['un juego', 'videojuego'],
  rutina: ['todos los dias a las', 'cada lunes', 'cada semana', 'programa una tarea'],
  recuerda: ['recuerda que', 'acuerdate de']
}

/** Tras un resultado, lo que suele venir después: botones con la siguiente función. */
export const SIGUIENTES: Readonly<Record<string, readonly string[]>> = {
  arreglar: ['seguridad'],
  diseno: ['seguridad']
}

const porOrden = (command: string): Funcion | undefined => FUNCIONES.find((x) => x.command === command)

/** La función que encaja con lo que se está escribiendo, o null. No sugiere nada para órdenes, menciones o textos cortos. */
export function sugerirFuncion(text: string): Funcion | null {
  const raw = text.trim()
  if (raw.length < 6 || raw.startsWith('/') || raw.startsWith('@')) return null
  const hay = ` ${norm(raw).replace(/[^a-z0-9ñ]+/g, ' ')} `
  let best: { fn: Funcion; len: number } | null = null
  for (const [command, pistas] of Object.entries(PISTAS)) {
    for (const p of pistas) {
      if (hay.includes(` ${p} `) && (!best || p.length > best.len)) {
        const fn = porOrden(command)
        if (fn) best = { fn, len: p.length }
      }
    }
  }
  return best?.fn ?? null
}

/** La función con la que empieza un mensaje ya enviado («/diseno una landing…» o «/uso»), o null. */
export function funcionDeMensaje(text: string): Funcion | null {
  return funcionElegida(/^\/[a-z0-9-]+$/i.test(text.trim()) ? `${text.trim()} ` : text)?.funcion ?? null
}

/**
 * Los siguientes pasos que ofrecer al final del chat: si lo último que pidió la persona fue una función y ya hay
 * respuesta (nadie sigue trabajando), las funciones que suelen venir después. Si no, null.
 */
export function siguientesPasos(messages: readonly { author: { type: string }; text: string; streaming?: boolean }[], busy: boolean): { after: Funcion; next: Funcion[] } | null {
  if (busy || !messages.length) return null
  const last = messages[messages.length - 1]
  if (last.author.type === 'user' || last.streaming) return null
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].author.type !== 'user') continue
    const after = funcionDeMensaje(messages[i].text)
    const next = (after && SIGUIENTES[after.command]?.map(porOrden).filter((x): x is Funcion => !!x)) || []
    return after && next.length ? { after, next } : null
  }
  return null
}
