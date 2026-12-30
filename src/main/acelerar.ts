// «/acelerar <programa o carpeta>» (30 nov 2026, pedido del dueño tras ver fast-anything en un reel): un agente mide
// dónde se va el tiempo de un programa, porta a Rust solo las pocas funciones lentas y las activa únicamente si
// repiten las mismas respuestas. No trae motor nuevo: lanza la habilidad de serie «acelerar-con-rust»
// (fastAnythingSkill.ts, fast-anything de EL4CTEO, MIT) como encargo directo, igual que «/seo». Nada se instala sin que
// la persona diga que sí en el chat, y el trabajo se hace en una rama o copia aparte.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { BUILTIN_SKILLS } from './builtinSkills'
import { FAST_ANYTHING_VERSION } from './fastAnythingSkill'

export const ACCELERATE_SKILL = 'acelerar-con-rust'
export const ACCELERATE_DIR = 'acelerar'

export interface AccelerateRequest {
  /** Lo que escribió detrás de la orden: la orden con la que ejecuta el programa, una carpeta, qué función o qué le parece lento. */
  note: string
}

const NAMES = /^\/(acelerar|acelera|acelerar-con-rust|speedup|faster)(?=\s|$)([\s\S]*)$/i

/** «/acelerar …» (con sus otros nombres). null si no es esa orden. */
export function parseAccelerateRequest(text: string): AccelerateRequest | null {
  const m = NAMES.exec(text.trim())
  if (!m) return null
  return { note: m[2].trim().slice(0, 4000) }
}

export interface AccelerateContext {
  /** La carpeta del proyecto (donde trabaja el agente). */
  projectRoot: string
  /** Si esa carpeta es un repositorio git (el trabajo va en una rama nueva). */
  git: boolean
  /** La carpeta de las habilidades (skillsDir()). */
  skillsDir: string
  /** «2026-11-30-1830»: para los nombres de la rama y del informe. */
  stamp: string
  lang: string
}

/** Cómo llega la habilidad al encargo: su ruta si sigue en la carpeta de habilidades y, si la borraron, su método copiado. */
function skillLines(skillsDir: string): string[] {
  const file = skillsDir ? join(skillsDir, ACCELERATE_SKILL, 'SKILL.md') : ''
  if (file && existsSync(file)) return [`Sigue la habilidad «${ACCELERATE_SKILL}»: léela entera antes de empezar (${file}).`]
  const body = (BUILTIN_SKILLS[ACCELERATE_SKILL] ?? '').replace(/^---[\s\S]*?---\s*/, '').trim()
  return body ? [`Sigue este método (la habilidad «${ACCELERATE_SKILL}» de kywai):`, '', body] : []
}

/** El encargo de «/acelerar». */
export function acceleratePrompt(req: AccelerateRequest, ctx: AccelerateContext): string {
  const report = `${ACCELERATE_DIR}/informe-${ctx.stamp}.md`
  const branch = `acelerar-${ctx.stamp}`
  return [
    'Haz que un programa de la persona vaya más rápido con fast-anything: mide dónde se va el tiempo, porta a Rust solo las pocas funciones lentas y deja activas únicamente las que repiten las mismas respuestas.',
    '',
    req.note
      ? `Lo que escribió la persona (puede ser la orden con la que ejecuta el programa, una carpeta, una función o lo que le parece lento): ${req.note}`
      : `La persona no dijo cuál: trabaja con el programa de la carpeta de este proyecto (${ctx.projectRoot}). Mira su README y sus archivos para saber con qué orden se ejecuta y con qué datos de verdad; si no lo puedes saber, pregúntaselo antes de empezar.`,
    '',
    ...skillLines(ctx.skillsDir),
    '',
    'Orden de trabajo:',
    `1. Comprueba qué hay (\`fast-anything doctor\`). Si fast-anything no está instalado, NO lo instales todavía: dile en una frase qué es (proyecto de terceros, licencia MIT), que fijarás la versión ${FAST_ANYTHING_VERSION} y que se quita borrando su carpeta .fast/ y desinstalando el paquete, y espera su «sí» en el chat. Si falta Rust (rustup), dile también que hace falta y que lo instale ella o dé su sí.`,
    ctx.git
      ? `2. La carpeta es un repositorio git: crea una rama nueva «${branch}» y trabaja solo en ella. No subas nada.`
      : '2. La carpeta no es un repositorio git: trabaja en una copia aparte (por ejemplo, la carpeta con «-rapido» detrás) y no toques los archivos originales.',
    '3. Escanea con la carga de verdad de la persona, elige la función de arriba marcada «portable» que pese más del 2 %, porta y verifica. Si ninguna merece la pena o ninguna es portable, dilo con el motivo: es una respuesta válida y no hay que forzar nada.',
    '4. Activa solo lo que pasó la verificación entera. Mide con `bench` y cuenta los números reales (todo el programa y por llamada); nunca prometas los de otro programa.',
    `5. Deja el informe en ${report} (dentro de la carpeta del proyecto): qué mediste, qué portaste, los números, qué se queda sin portar y por qué, y cómo deshacerlo (\`fast-anything disable <id>\` o \`FAST_ANYTHING_DISABLE=1\`).`,
    '',
    'Reglas: nada se instala sin el sí de la persona. Nunca actives un port que no pasó la verificación ni edites las grabaciones. Las llamadas grabadas pueden llevar datos reales de la persona: quedan en .fast/ y no se suben ni se pegan en ningún sitio. No publiques ni envíes nada.',
    `Responde en ${ctx.lang}, corto: qué función era la lenta, la mejora real (o por qué no se activó nada), qué dejaste cambiado y dónde (${ctx.git ? `rama «${branch}»` : 'la copia'}) y la ruta del informe.`
  ].join('\n')
}

/** Fecha y hora para los nombres de la rama y el informe: 2026-11-30-1830. */
export function accelerateStamp(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}
