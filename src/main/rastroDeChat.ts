// Qué es de cada chat: los archivos que entregó, sus adjuntos, sus tareas y sus peticiones. Todos los chats de un
// proyecto comparten carpeta y lista de archivos, así que sin esto un chat nuevo recibía como «archivos recientes» lo de
// cualquier otro y los agentes lo abrían: tiempo, tokens y datos que no venían al caso (28 dic 2026). Lo usan los
// encargos (orchestrator.ts), para enseñar solo lo del chat, y borrarChat.ts, para borrar solo lo suyo. Puro: sin disco.
import type { Artifact, MemoryEntry } from '@shared/types'
import { fold, wordsOf } from '@shared/rankHistory'

export interface Rastro {
  artifacts: Set<string>
  tasks: Set<string>
  runs: Set<string>
  attachments: Set<string>
  /** Copias de imágenes que se enseñan mientras una tarea trabaja («avances/…»). */
  avances: Set<string>
}

export const sinRastro = (): Rastro => ({ artifacts: new Set(), tasks: new Set(), runs: new Set(), attachments: new Set(), avances: new Set() })

/** Suma a `out` todo lo que nombra una conversación (también en las versiones anteriores de sus mensajes). */
export function sumarRastro(v: unknown, out: Rastro): Rastro {
  if (Array.isArray(v)) {
    for (const x of v) sumarRastro(x, out)
    return out
  }
  if (!v || typeof v !== 'object') return out
  for (const [k, x] of Object.entries(v)) {
    if (k === 'runId' && typeof x === 'string') out.runs.add(x)
    else if (k === 'taskId' && typeof x === 'string') out.tasks.add(x)
    else if (k === 'relPath' && typeof x === 'string' && x.startsWith('avances/')) out.avances.add(x)
    else if (k === 'artifactIds' && Array.isArray(x)) for (const id of x) typeof id === 'string' && out.artifacts.add(id)
    else if (Array.isArray(x)) {
      if (k === 'tasks' || k === 'attachments') {
        const ids = k === 'tasks' ? out.tasks : out.attachments
        for (const o of x as Array<{ id?: unknown } | null>) if (typeof o?.id === 'string') ids.add(o.id)
      }
      sumarRastro(x, out)
    } else sumarRastro(x, out)
  }
  return out
}

/** Ese archivo lo entregó, o lo lleva en un mensaje, alguno de estos chats. */
export const esDelRastro = (a: Pick<Artifact, 'id' | 'taskId'>, r: Rastro): boolean => r.artifacts.has(a.id) || (!!a.taskId && r.tasks.has(a.taskId))

const AREA = /^(artifacts|\.ai-cowork\/entregables)\//i
/** Carpetas de kywai donde cada archivo va por su cuenta (no son «la carpeta de un trabajo»). */
const SUELTOS = /^(attachments|documentos|avances|\.ai-cowork)$/i

const limpia = (rel: string): string => rel.replace(/\\/g, '/').replace(/^\.\//, '')

/**
 * La pieza a la que pertenece un archivo: la carpeta de un trabajo (artifacts/web/js/a.js → artifacts/web) o el propio
 * archivo si va suelto. Una web se conserva o se borra entera, nunca a medias.
 */
export function piezaDe(rel: string): string {
  const r = limpia(rel)
  const area = AREA.exec(r)?.[0] ?? ''
  const [first, ...rest] = r.slice(area.length).split('/')
  if (!rest.length || (!area && SUELTOS.test(first))) return r
  return area + first
}

/** Está en una carpeta de entregas de kywai (y no es código de la carpeta del usuario). */
export const enEntregas = (rel: string): boolean => AREA.test(limpia(rel))

/** El usuario habla de algo hecho antes: entonces sí vienen al caso los archivos de otros chats. */
const DE_ANTES =
  /otr[oa]s? (chat|conversaci|hilo)|de antes|anterior|que (hicimos|hiciste|hizo|hicieron|creaste|creamos|te ped[ií]|entregaste)|la otra vez|el otro d[ií]a|\bayer\b|ya (hicimos|hiciste|hecho|hecha)|todo (el|este) proyecto|other chat|last time|previous|earlier|yesterday|(we|you) (made|did|built|created)|outr[ao] (chat|conversa)|que (fizemos|fizeste|você fez)|\bontem\b|autre (chat|conversation)|\bhier\b|(on|tu|vous) (a|as|avez) (fait|créé)|之前|上次|昨天|पहले|पिछल/i

/** Palabras que llevan mil archivos distintos: «hazme una web» no es hablar de la web de otro chat. */
const COMUNES = new Set(
  wordsOf(
    'web webs landing portada index inicio home pagina paginas page app apps aplicacion logo imagen imagenes image img foto fotos captura capturas informe report resumen summary nota notas notes texto text datos data tabla lista plan guia regla reglas archivo archivos file files documento doc docs readme main test tests prueba pruebas style styles estilo estilos script scripts assets src css html final nuevo nueva new version tarea proyecto project kywai para con los las del una the and for with hacer haz crear crea create make'
  )
)

/** La petición nombra esto: sus palabras propias (dos, o la única que tenga), no las que lleva cualquier archivo. */
function nombrado(name: string, said: Set<string>): boolean {
  const own = [...new Set(wordsOf(name))].filter((w) => w.length > 2 && !COMUNES.has(w))
  return own.length > 0 && own.filter((w) => said.has(w)).length >= Math.min(2, own.length)
}

/** De los archivos de otros chats, los que nombra la petición (o todos, si habla de algo hecho antes). */
export function losQueNombra<T extends { relPath: string }>(others: T[], request: string): T[] {
  if (DE_ANTES.test(request)) return others
  const said = new Set(wordsOf(request))
  const text = request.toLowerCase()
  return others.filter((a) => {
    const rel = limpia(a.relPath)
    const file = rel.slice(rel.lastIndexOf('/') + 1)
    const piece = piezaDe(rel)
    return text.includes(file.toLowerCase()) || nombrado(file.replace(/\.[a-z0-9]{1,5}$/i, ''), said) || (piece !== rel && nombrado(piece.replace(AREA, ''), said))
  })
}

/**
 * La memoria sin los resúmenes «Hecho en «…»» que dejaron tareas de otros chats, salvo los que nombra la petición: las
 * decisiones, preferencias y datos valen para todo el proyecto; qué entregó otro chat, no.
 */
export function memoriaDelChat(entries: MemoryEntry[], mine: Pick<Rastro, 'tasks'>, about: string): MemoryEntry[] {
  const isSummary = (e: MemoryEntry): boolean => e.by !== 'user' && e.status !== 'confirmed' && !!e.taskId && /^hecho en «/i.test(fold(e.text))
  if (!entries.some(isSummary) || DE_ANTES.test(about)) return entries
  const said = new Set(wordsOf(about))
  return entries.filter((e) => !isSummary(e) || mine.tasks.has(e.taskId!) || nombrado(e.taskTitle ?? '', said))
}
