// El asistente de kywai dentro de kywai Colab (como la barra de IA de Miro): lo que le pides a kywai desde la pizarra
// lo hace el mejor agente del equipo directamente en ella. Aquí está el texto de la petición y las sugerencias.
import type { PizarraItem, PizarraMarco } from '@shared/pizarraItems'
import { t } from '@/lib/i18n'
import { cajaDeTodos } from './pizarraSeleccion'

export interface Sugerencia {
  id: string
  /** Lo que sale en el botón. */
  texto: () => string
  /** Lo que deja escrito en la caja (se puede terminar o cambiar). */
  peticion: () => string
}

export const SUGERENCIAS: Sugerencia[] = [
  { id: 'resumir', texto: () => t('Resumir la pizarra'), peticion: () => t('Resume lo que hay en esta pizarra en una nota.') },
  { id: 'diagrama', texto: () => t('Hacer un diagrama'), peticion: () => t('Haz un diagrama de ') },
  { id: 'ordenar', texto: () => t('Ordenar lo que hay'), peticion: () => t('Ordena lo que hay en la pizarra: agrúpalo por temas y deja cada tema en UN documento grande (títulos y listas), todos del mismo ancho y en rejilla, sin tarjetas pequeñas.') },
  { id: 'taller', texto: () => t('Preparar un taller'), peticion: () => t('Prepara un taller sobre ') },
  { id: 'ideas', texto: () => t('Dame ideas'), peticion: () => t('Dame 10 ideas, cada una en una nota, sobre ') },
  { id: 'comentarios', texto: () => t('Responder comentarios'), peticion: () => t('Responde los comentarios que haya sin resolver y márcalos como resueltos si ya está hecho lo que pedían.') }
]

/** Dónde poner lo nuevo: a la derecha de lo que ya hay (o en el centro de lo que se ve si la pizarra está vacía). */
export function huecoLibre(items: PizarraItem[], marcos: PizarraMarco[], centro: { x: number; y: number }): { x: number; y: number } {
  const caja = cajaDeTodos([...items, ...marcos.map((m) => ({ x: m.x, y: m.y, w: m.w, h: m.h }))])
  if (!caja) return { x: Math.round(centro.x - 200), y: Math.round(centro.y - 150) }
  return { x: Math.round(caja.x + caja.w + 120), y: Math.round(caja.y) }
}

/** El mensaje que recibe el equipo de kywai: la petición con todo lo necesario para hacerla en esta pizarra. */
export function promptAsistente(o: {
  nombre: string
  id: string
  peticion: string
  items: PizarraItem[]
  marcos: PizarraMarco[]
  seleccion: string[]
  centro: { x: number; y: number }
  soloLeer: boolean
}): string {
  const hueco = huecoLibre(o.items, o.marcos, o.centro)
  const lineas = [
    `En la pizarra de kywai Colab «${o.nombre}» (ID ${o.id}) necesito esto: ${o.peticion.trim()}`,
    '',
    `Contexto: ahora hay ${o.items.length} objeto(s) y ${o.marcos.length} marco(s); yo la estoy viendo centrada en (${Math.round(o.centro.x)}, ${Math.round(o.centro.y)}).` +
      (o.seleccion.length ? ` Tengo seleccionado(s): ${o.seleccion.slice(0, 12).map((s) => `[${s}]`).join(' ')}.` : ''),
    o.soloLeer
      ? 'Mi permiso en esta pizarra es solo de lectura: puedes leerla (colab_pizarra_leer) y contestarme aquí, pero no puedes escribir en ella.'
      : `«kywai Colab», «la pizarra» o «la pizarra Kywai» significan SIEMPRE esta pizarra de kywai Colab: nunca vayas a Miro, Notion u otra app aunque tengan un tablero con el mismo nombre. Hazlo directamente en la pizarra, sin pedirme permiso: léela primero con colab_pizarra_leer y escribe con las herramientas colab_* (colab_objetos_crear para crear varios objetos de una vez, colab_marco_crear para secciones, colab_objeto_cambiar para mover o editar lo que ya hay). Si hace falta sitio nuevo, empieza en (${hueco.x}, ${hueco.y}) para no pisar lo que hay, y deja lo nuevo ordenado y alineado. REGLA DE ORO: nunca tarjetas ni notas pequeñas ajustadas al tamaño de su texto, ni de tamaños distintos (visualmente no queda bien). Si me piden un texto largo (un informe, un resumen, un plan, notas) o «todo junto en una página», usa colab_documento_crear: UN papel blanco con títulos, listas y negritas. Si me piden ORDENAR lo que ya hay: léelo todo, agrúpalo por temas y usa colab_documentos_crear con un documento por tema (título y su contenido en viñetas, todos del mismo ancho y en rejilla) y pasa en «reemplaza» los IDs de las notas y tarjetas cuyo texto ya está dentro, para no dejar duplicados. Si es el REGISTRO de un proyecto (muchas cosas distintas: decisiones, tareas, informes, cambios), haz una FICHA por cada cosa con colab_documentos_crear en modo «fichas» (título grande en negrita, línea gris «_fecha · quién · tipo_», resumen con el detalle real de 2 a 5 líneas y campos «**Qué:**», «**Dónde:**», «**Estado:**» y «**Pendiente:**», cada uno en su línea; lo más reciente primero; nunca una ficha con solo título y dos líneas): todas del mismo tamaño y en rejilla sobre un marco de fondo con el nombre del proyecto (parámetro «marco»), como un tablero de tarjetas. Para estados o listas de cosas (Esperando / En marcha / Hecho, ideas) usa colab_tablero_crear (un marco por sección con FICHAS grandes del mismo tamaño, cada una con «titulo», «meta», «texto» y «campos» con información real, nunca solo un título; para ordenar lo que ya hay usa el MISMO nombre de sección que el marco viejo («Hecho»): el tablero nuevo lo sustituye en su sitio, pasa a fichas lo que solo estaba allí y borra lo viejo, sin duplicados ni nada encima; las notas sueltas fuera de marcos pásalas en «reemplaza»). Para AÑADIR o apuntar una cosa nueva en un marco que ya existe usa colab_tarjeta_crear (mismo formato, mismo tamaño, sitio libre): NUNCA una nota suelta, un texto ni una lista dentro de un marco, aunque el cambio que te pidan sea pequeño; y para cambiar una ficha que ya existe, colab_objeto_cambiar con el Markdown entero (conserva el título en negrita, la línea gris y los campos). UN TEMA = UN MARCO: nunca partas un tema en varios marcos («Ideas (1/2)», «Hecho (2/3)»); el marco se agranda con más columnas de tarjetas. Si al ordenar ves un tema ya partido en varios marcos, júntalo en uno solo y borra los marcos sobrantes. Los marcos y las tarjetas siguen las medidas del tablero de Miro del equipo: grandes, legibles y con aire, nunca estrechos y altos con letra diminuta. Si de verdad hacen falta notas sueltas, todas del mismo tamaño (mínimo 240×160) y alineadas en rejilla. La COMPOSICIÓN la decides TÚ, sin que yo te la explique: si te pido «ponlo en Colab» o te paso un archivo, léelo entero, mira qué es (tareas o estados, el registro de un proyecto, un informe largo, ideas sueltas, una comparación, pasos) y elige la mejor forma de colocarlo, como alguien que maqueta bien un tablero de Miro: lo importante arriba y destacado, cada tema en su marco con un nombre claro («Hecho», «En marcha», «Esperando…», «Fallos», «Ideas» salen con su color), en cada ficha «**Estado:** Hecho / En marcha / Esperando / Fallo / Idea» (sale como etiqueta de su color), lo que falta o un aviso en «**Pendiente:** …» o «**Nota:** …» (sale como un pósit amarillo dentro de la ficha), y los enlaces como [texto](https://…) para que se puedan pulsar; nunca una lista de texto negro sin nada que la destaque. Usa SOLO las herramientas colab_*: NO tomes el control del ratón, del teclado ni de la pantalla del ordenador, ni abras la app para escribir a mano. Así, quien me pide esto te ve trabajar en la pizarra con tu cursor, como un colaborador más.`,
    'Al terminar, dime en una frase qué has hecho.'
  ]
  return lineas.join('\n')
}
