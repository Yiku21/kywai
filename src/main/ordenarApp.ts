// «/ordenar-app» (30 nov 2026, pedido del dueño: «usa esa skill como hábito», «siempre activa»): un agente mira el código
// del proyecto y saca un informe con las 3 mejoras que más lo ordenarían (antes y después de cada una), SIN cambiar
// nada. Lanza la habilidad «improve-codebase-architecture» de mattpocock/skills (MIT), que ya viene en el paquete
// «kywai default skills» (skillPack.ts), como encargo directo, igual que «/acelerar» y «/seo». Esa habilidad no se
// pega sola en los encargos (solo encajan hasta 3 por palabras), por eso aquí se manda leer por su nombre y su ruta.
// Cuando la persona elige una mejora, el agente sigue con la conversación de la propia habilidad; cambiar código solo
// después de que lo pida.
import { packSkills } from './skills'

export const ORDER_SKILL = 'improve-codebase-architecture'
/** Las habilidades que la anterior llama por su nombre (vocabulario, interrogatorio y glosario). Vienen en la misma fuente. */
export const ORDER_COMPANIONS = ['codebase-design', 'grilling', 'domain-modeling'] as const
export const ORDER_DIR = 'ordenar'

export interface OrderRequest {
  /** Lo que escribió detrás de la orden: un módulo, una carpeta o lo que le duele. Vacío: el agente busca los puntos calientes. */
  note: string
}

const NAMES = /^\/(ordenar-app|ordenar|ordenar-codigo|arquitectura|architecture|improve-codebase-architecture)(?=\s|$)([\s\S]*)$/i

/** «/ordenar-app …» (con sus otros nombres). null si no es esa orden. */
export function parseOrderRequest(text: string): OrderRequest | null {
  const m = NAMES.exec(text.trim())
  if (!m) return null
  return { note: m[2].trim().slice(0, 4000) }
}

export interface OrderContext {
  /** La carpeta del proyecto (donde trabaja el agente). */
  projectRoot: string
  /** Si esa carpeta es un repositorio git (para mirar su historial). */
  git: boolean
  /** La carpeta de las habilidades (skillsDir()). */
  skillsDir: string
  /** «2026-11-30-1830»: para el nombre del informe. */
  stamp: string
  lang: string
}

/** Las rutas de las habilidades que hacen falta, si están en el paquete. */
function skillFiles(skillsDir: string): Map<string, string> {
  const want = new Set<string>([ORDER_SKILL, ...ORDER_COMPANIONS])
  const out = new Map<string, string>()
  for (const s of skillsDir ? packSkills(skillsDir) : []) if (want.has(s.name.toLowerCase())) out.set(s.name.toLowerCase(), s.file)
  return out
}

/** Cómo llega la habilidad al encargo: su ruta (y la de sus compañeras) si están; si no, un método corto de kywai. */
function skillLines(skillsDir: string): string[] {
  const files = skillFiles(skillsDir)
  const main = files.get(ORDER_SKILL)
  if (main) {
    const rest = ORDER_COMPANIONS.filter((n) => files.has(n)).map((n) => `«${n}» (${files.get(n)})`)
    return [
      `Sigue la habilidad «${ORDER_SKILL}»: léela entera antes de empezar (${main}); trae también su guía del informe HTML (HTML-REPORT.md, en la misma carpeta).`,
      ...(rest.length ? [`Las habilidades que ella nombra también están en el paquete: ${rest.join(', ')}. Léelas (herramienta «leer_habilidad» o abriendo el archivo) cuando ella lo diga.`] : [])
    ]
  }
  return [
    `La habilidad «${ORDER_SKILL}» no está en el paquete de habilidades (quizá sin conexión o la quitaron). Haz esto, que es su idea de fondo:`,
    '- Busca módulos «poco profundos»: con una interfaz casi tan complicada como lo que esconden, o que obligan a saltar entre muchos archivos pequeños para entender una cosa.',
    '- Pruébalos con el «test de borrado»: si borrarlo concentra la complejidad en un solo sitio, es buena señal; si solo la mueve, no.',
    '- Fíjate más en lo que cambió hace poco (historial de git) y en lo que cuesta probar.',
    '- Presenta las mejoras como «profundizar» módulos, con el antes y el después, sin proponer todavía interfaces.'
  ]
}

/** El encargo de «/ordenar-app». */
export function orderPrompt(req: OrderRequest, ctx: OrderContext): string {
  const report = `${ORDER_DIR}/informe-${ctx.stamp}.html`
  return [
    'Mira el código del proyecto de la persona y dile qué 3 cosas lo dejarían más ordenado (más fácil de entender, de probar y de que los agentes lo recorran), con un informe visual. No cambies nada.',
    '',
    req.note
      ? `Lo que escribió la persona (un módulo, una carpeta o lo que más le molesta): ${req.note}`
      : `La persona no dijo dónde mirar: trabaja con el proyecto de la carpeta ${ctx.projectRoot}.`,
    '',
    ...skillLines(ctx.skillsDir),
    '',
    'Orden de trabajo:',
    req.note
      ? '1. Mira primero donde dijo la persona.'
      : ctx.git
        ? '1. Es un repositorio git: repasa su historial (`git log --oneline`) para ver qué zonas cambian más y empieza por ellas; si los cambios están repartidos sin una zona clara, abre más la mirada.'
        : '1. No hay historial de git: empieza por la carpeta de código principal y por lo que tenga más archivos pequeños enredados entre sí.',
    '2. Si existen un GLOSSARY.md o decisiones guardadas (docs/adr/), léelos antes: dan nombres a las costuras y no se discuten dos veces.',
    `3. Escribe el informe en ${report} (dentro de la carpeta del proyecto, NO en la carpeta temporal del sistema, para que la persona lo vea en kywai): un solo archivo HTML, con como mucho 3 mejoras, las que más ordenarían. Cada una con sus archivos, el problema, la solución en palabras sencillas, lo que ganaría, un dibujo del antes y el después y una etiqueta Fuerte / Merece la pena / Especulativa. Acaba con «Mi primera recomendación» y por qué. No abras ningún navegador.`,
    '4. Termina preguntando: «¿Cuál de estas quieres explorar?». No propongas todavía cómo quedarían las interfaces.',
    '',
    'Reglas: en esta tarea solo se escribe el informe. No edites, muevas ni borres archivos del proyecto, no crees ramas ni commits, no instales nada y no publiques ni envíes nada. Solo cuando la persona elija una mejora sigues con la conversación que explica la habilidad (preguntarle por las condiciones y la forma que tendría); cambiar código solo después de que lo pida con claridad, en una rama nueva.',
    `Responde en ${ctx.lang}, corto: las 3 mejoras en una línea cada una, cuál recomiendas y la ruta del informe (${report}).`
  ].join('\n')
}

/** Fecha y hora para el nombre del informe: 2026-11-30-1830. */
export function orderStamp(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}
