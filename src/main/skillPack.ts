// Paquete «kywai default skills»: las habilidades que hemos ido eligiendo para kywai vienen ya puestas, sin buscarlas,
// descargarlas ni instalarlas. Se descargan solas la primera vez (en segundo plano, una vez por fuente) a
// habilidades/kywai-default-skills/<fuente>/<habilidad>/SKILL.md, y cada una se puede quitar (o el paquete entero) en
// Ajustes → Extensiones → Habilidades: lo que quitas no vuelve.
//
// Para que salga barato: no se listan una a una en cada encargo. El agente ve una línea por fuente (de qué va y
// cuántas trae) y kywai le pega enteras solo las que encajan con su tarea (como mucho tres, skills.ts). Las demás las
// pide por su nombre o las busca con «leer_habilidad».
//
// Se descargan como un .tar.gz de codeload.github.com (sin el límite de consultas de la API de GitHub: importa en
// kywai cloud, donde todas las cuentas salen por la misma IP) y pasan por SkillSpector si está en el equipo.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, relative, sep } from 'node:path'
import type { SkillPackStatus } from '@shared/extensions'
import { tr } from '@shared/i18n'
import { downloadFolder } from './plugins'
import { blockedMessage, cautionMessage, scanSkillFolder } from './skillScan'

export const PACK_NAME = 'kywai default skills'
/** Subcarpeta de «habilidades» con el paquete (no es una habilidad: no tiene SKILL.md). */
export const PACK_FOLDER = 'kywai-default-skills'
const STATE_FILE = '.kywai-default-skills.json'

/** Una fuente del paquete: un repositorio de GitHub (o una carpeta suya) con habilidades. */
export interface PackSource {
  source: string
  /** Nombre corto que ve el agente y el usuario. */
  label: string
  /** De qué va, en pocas palabras (es lo que lee el agente en cada encargo). */
  what: string
  /** Solo esta carpeta del repositorio. */
  folder?: string
  /**
   * Commit fijo (los 40 caracteres) en vez de lo último: para repositorios que crecieron hasta no caber o cuya versión
   * de hoy no pasa SkillSpector. Los equipos que la tienen de otro commit la vuelven a poner al arrancar.
   */
  ref?: string
  /** Solo estas habilidades (por el nombre de su carpeta). */
  only?: string[]
  /** Su SKILL.md tiene otro nombre: esta ruta (dentro de `folder`), y estas carpetas van con él. */
  md?: string
  extra?: Record<string, string>
  /** Solo las habilidades cuyo `subdomain:` (en su SKILL.md) sea uno de estos (se comparan sin guiones ni mayúsculas). */
  subdomains?: string[]
  /** Tope de habilidades de esta fuente (por defecto MAX_PER_SOURCE). */
  max?: number
  /** Tope de archivos por habilidad (por defecto MAX_FILES_PER_SKILL): las que traen su programa entero pasan de 400. */
  maxFiles?: number
  /** Habilidades que NO entran (por el nombre de su carpeta): las que dependen de ganchos o programas que kywai no trae. */
  exclude?: string[]
  /**
   * Además de las habilidades, los subagentes del repositorio (carpeta de .md sueltos con name y description) pasan a
   * ser habilidades con este prefijo: «code-reviewer» → «agente-code-reviewer». Solo los de `only`. Se baja el repo
   * una vez y de él salen las dos cosas.
   */
  agents?: { folder: string; prefix: string; only: string[] }
}

/**
 * Lo que trae el paquete: todo lo que hemos ido poniendo en kywai (el catálogo de Extensiones y lo que el equipo pidió en
 * el proyecto). Fuera: Ponytail (va con su interruptor por proyecto, apagado porque la calidad va primero), Remotion
 * Skills y remocn (Remotion pide licencia a empresas) y lo que kywai ya instala solo cuando hace falta (estudio de
 * vídeo, PPT Master, Instagram). Añadir una fuente aquí la instala en todos los equipos al arrancar.
 */
export const PACK_SOURCES: PackSource[] = [
  // Con `ref` van tres que se estropearon solas al bajar siempre lo último (29 dic 2026). Auditoría de seguridad: el
  // repositorio añadió copias de laboratorio de la habilidad y se instalaba una de ellas; la versión fija es la última
  // antes de rehacerla. Taste Skill (v2.1.5): pasó de 39 archivos a más de 3.500 y ya no cabe. Archify (v3.4.0): la
  // siguiente no pasa SkillSpector. Para subir de versión: cambiar `ref` y lanzar la revisión de scripts/seguridad.
  { source: 'obra/superpowers', label: 'Superpowers', what: 'planificar, TDD, depurar con método, revisar código' },
  { source: 'anthropics/skills', label: 'Anthropic Skills', what: 'PDF, Word, Excel, PowerPoint, diseño, pruebas de webs, crear habilidades', folder: 'skills' },
  { source: 'anthropics/knowledge-work-plugins', label: 'Knowledge Work', what: 'ventas, marketing, finanzas, legal, soporte, producto, datos, RR. HH.' },
  { source: 'addyosmani/agent-skills', label: 'Agent Skills (Addy Osmani)', what: 'ingeniería para producción: planificar, probar, medir, lanzar' },
  { source: 'vercel-labs/agent-skills', label: 'Vercel Agent Skills', what: 'React, Next.js, rendimiento web, despliegue' },
  { source: 'pbakaus/impeccable', label: 'Impeccable', what: 'interfaces que no parecen hechas por IA', only: ['impeccable'] },
  { source: 'Nutlope/hallmark', label: 'Hallmark', what: 'webs y páginas nuevas con diseño de verdad', only: ['hallmark'] },
  { source: 'GoogleChrome/modern-web-guidance', label: 'Modern Web Guidance', what: 'HTML, CSS y JavaScript modernos', only: ['modern-web-guidance'] },
  { source: 'xenitV1/liquid-glass-skill', label: 'Liquid Glass', what: 'interfaces de cristal líquido al estilo de Apple' },
  { source: 'cathrynlavery/diagram-design', label: 'Diagram Design', what: 'diagramas cuidados: arquitectura, flujos, secuencias', only: ['diagram-design'] },
  { source: 'google-labs-code/stitch-skills', label: 'Stitch Skills', what: 'pantallas con Google Stitch a React o shadcn (con el servidor Stitch)' },
  { source: 'nilbuild/page-mascot', label: 'Page Mascot', what: 'mascotas animadas que miran al ratón', only: ['page-mascot'] },
  { source: 'cloudflare/security-audit-skill', label: 'Auditoría de seguridad', what: 'revisión de seguridad del código antes de publicar', folder: 'skills', ref: 'c1c8a8c1471069fb0e188eeaff69b8e8db6564a8' },
  { source: 'alibaba/open-code-review', label: 'Open Code Review', what: 'revisión de código a fondo con la línea exacta', only: ['open-code-review-delegate'] },
  { source: 'Graphify-Labs/graphify', label: 'Graphify', what: 'mapa de un proyecto grande para leer menos', md: 'graphify/skill.md', extra: { 'graphify/skills/claude/references': 'references' } },
  { source: 'morluto/rea', label: 'REA', what: 'averiguar cómo está hecha una app, web o programa', only: ['reverse-engineer-anything'] },
  { source: 'kalil0321/reverse-api-engineer', label: 'Reverse API Engineer', what: 'convertir lo que hace una web en una API con cliente tipado', only: ['reverse-api-engineer'] },
  { source: 'vercel-labs/agent-browser', label: 'agent-browser', what: 'manejar un Chrome desde la terminal gastando poco', only: ['agent-browser'] },
  { source: 'D4Vinci/Scrapling', label: 'Scrapling', what: 'leer, rastrear y sacar datos de webs', folder: 'agent-skill/Scrapling-Skill' },
  { source: 'mvanhorn/last30days-skill', label: '/last30days', what: 'qué se dijo de un tema en 30 días en Reddit, X, YouTube…', only: ['last30days'] },
  { source: 'blader/humanizer', label: 'Humanizer', what: 'quitar a los textos el aire de IA', only: ['humanizer'] },
  { source: 'earthtojake/text-to-cad', label: 'Text to CAD', what: 'piezas 3D (STEP, STL, 3MF), placas de circuito y pruebas de resistencia', folder: 'skills' },
  { source: 'gamedev-skills/awesome-gamedev-agent-skills', label: 'Gamedev Skills', what: 'videojuegos en Godot, Unity, Unreal, Roblox, three.js, Phaser…' },
  { source: 'heygen-com/hyperframes', label: 'HyperFrames', what: 'vídeos a partir de HTML' },
  { source: 'bangtutorial/bang-motion', label: 'Bang Motion', what: 'motion graphics para vídeo en un solo HTML', only: ['bang-motion'] },
  // Añadidas el 20 nov 2026 tras mirar los rankings de skills más usadas (todas MIT salvo Archify, Apache-2.0).
  { source: 'mattpocock/skills', label: 'Matt Pocock Skills', what: 'programar paso a paso: diagnosticar, especificar, implementar, revisar', folder: 'skills' },
  { source: 'OthmanAdi/planning-with-files', label: 'Planning with Files', what: 'planes en archivos para tareas largas que no se pierden', folder: 'skills', only: ['planning-with-files'] },
  { source: 'nextlevelbuilder/ui-ux-pro-max-skill', label: 'UI UX Pro Max', what: 'sistema de diseño: tipografía, colores, maquetación', only: ['ui-ux-pro-max'] },
  { source: 'Leonxlnx/taste-skill', label: 'Taste Skill', what: 'webs de empresa con buen gusto', folder: 'skills', ref: '12af471f627f866411b4bd785b19646d3672784c' },
  { source: 'emilkowalski/skills', label: 'Emil Kowalski Skills', what: 'animaciones y detalles finos de interfaz', folder: 'skills' },
  { source: 'tt-a1i/archify', label: 'Archify', what: 'diagramas de arquitectura y secuencia en HTML', folder: 'archify', only: ['archify'], maxFiles: 1000, ref: '50e924bcff4a9c89feb831b3ba94539e9cd84f72' },
  { source: 'zarazhangrui/frontend-slides', label: 'Frontend Slides', what: 'presentaciones web con estilo' },
  { source: 'phuryn/pm-skills', label: 'PM Skills', what: 'gestión de producto: descubrir, priorizar, lanzar, crecer' },
  { source: 'K-Dense-AI/scientific-agent-skills', label: 'Scientific Skills', what: 'ciencia y datos: Python científico, bases de datos, artículos', folder: 'skills', max: 250 },
  // 26 nov 2026 (reel de duncanrogoff, Apache-2.0): 818 habilidades de seguridad, de las que solo entran las de
  // defender y revisar lo que se programa (web, APIs, nube, contenedores, DevSecOps, cadena de suministro, IA,
  // criptografía y vulnerabilidades). Las de ataque, malware, forense y control industrial se quedan fuera.
  { source: 'mukul975/Anthropic-Cybersecurity-Skills', label: 'Cybersecurity Skills', what: 'seguridad de lo que se programa: web, APIs, nube, contenedores, DevSecOps, cadena de suministro, IA, criptografía y vulnerabilidades', folder: 'skills', subdomains: ['web-application-security', 'api-security', 'cloud-security', 'container-security', 'devsecops', 'supply-chain-security', 'ai-security', 'cryptography', 'vulnerability-management'], max: 300 },
  { source: 'hardikpandya/stop-slop', label: 'Stop Slop', what: 'textos sin frases ni estructuras de IA' },
  { source: 'jakubkrehel/make-interfaces-feel-better', label: 'Make Interfaces Feel Better', what: 'detalles finos de interfaz: animaciones, alineación, radios, sombras, zonas de clic', folder: 'skills', only: ['make-interfaces-feel-better'] },
  { source: 'Forward-Future/loopy', label: 'Loopy', what: 'bucles de hacer, comprobar y corregir para tareas largas, con cuándo parar', folder: 'skills', only: ['loopy'] },
  // 24 nov 2026 (reel de los 30 plugins, ambas MIT). Get Shit Done se quedó fuera: no trae SKILL.md, su instalador
  // genera las habilidades con hooks y rutas propias y se solapa con Superpowers y Planning with Files.
  { source: 'ayghri/i-have-adhd', label: 'I Have ADHD', what: 'respuestas para quien tiene TDAH: el siguiente paso primero, pasos numerados, sin rodeos (se activa con /i-have-adhd)', folder: 'skills', only: ['i-have-adhd'] },
  // 30 nov 2026 (reel del equipo, MIT): antes de actuar, repite con sus palabras tu objetivo y tu problema. Además de la habilidad
  // a mano, kywai trae su idea como interruptor por proyecto encendido de fábrica («Repetir lo que entendí», estiloRespuesta.ts).
  { source: 'backnotprop/pstack', label: 'In your own words', what: 'antes de actuar, repite con sus palabras tu objetivo y tu problema (se activa con /in-your-own-words)', folder: 'skills', only: ['in-your-own-words'] },
  { source: 'career-ops-hq/career-ops', label: 'Career Ops', what: 'buscar trabajo: evaluar ofertas, adaptar el CV, cartas, seguimiento y entrevistas (instala career-ops solo si el usuario dice que sí)', folder: 'claude-directory/skills', only: ['career-ops'] },
  // 24 nov 2026 (reel de pablotapias.ia, MIT): las 4 reglas de Karpathy para no suponer, no complicar y no tocar de más.
  { source: 'forrestchang/andrej-karpathy-skills', label: 'Reglas de Karpathy', what: 'antes de programar: decir lo que supones, lo más sencillo, cambios quirúrgicos y una meta comprobable', folder: 'skills', only: ['karpathy-guidelines'] },
  // 25 nov 2026 (reel de vgpu, MIT): la librería WebGPU de Vercel pensada para agentes, para webs con efectos 3D, luz y
  // shaders (lava, cristal, partículas) sin escribir el shader a mano. Va con proyectos que se compilan (npm), no con
  // el index.html suelto de «/diseno».
  { source: 'vercel-labs/vgpu', label: 'vgpu', what: 'efectos 3D, luz y shaders WebGPU para webs (lava, cristal, partículas), con su galería de ejemplos', folder: 'skills', only: ['vgpu'] },
  // 26 nov 2026 (vigía, ronda 7; MIT, del equipo de Unlayer): correos, páginas, PDF e imágenes con componentes de React
  // que salen bien en Outlook y Gmail, y la prueba del correo en esos clientes, gratis y en el equipo.
  { source: 'hyper-elements/hyper-elements', label: 'Hyper Elements', what: 'correos, páginas, PDF e imágenes PNG/SVG con componentes de React, y probar el correo en Outlook y Gmail', folder: 'skills', only: ['hyper-elements', 'email-testing'] },
  // 29 nov 2026 (reel de antonspain_ia: «que lo tenga ya de por sí en la app»). Everything Claude Code, MIT: 328
  // habilidades y 72 subagentes. Entran las que sirven en kywai: fuera las que dependen de los ganchos y del
  // instalador de ECC (no existen aquí: llevarían al agente a ejecutar algo que no está), las que ya hace kywai por su
  // cuenta (aprender del usuario, memoria, «/seguridad») y las de ataque (caza de recompensas, OSINT), igual que en
  // Cybersecurity Skills. De los subagentes solo los perfiles generales, como «agente-<nombre>».
  {
    source: 'affaan-m/ECC',
    label: 'ECC (Everything Claude Code)',
    what: 'ingeniería con agentes: TDD, revisión, seguridad, pruebas E2E, bases de datos, despliegue, patrones por lenguaje y framework, investigación y marketing; y perfiles de especialista («agente-…»: planificador, revisor, arquitecto…)',
    folder: 'skills',
    max: 330,
    exclude: [
      'skill-stocktake', 'config-gc', 'config-health', 'continuous-learning', 'continuous-learning-v2', 'security-scan', 'gateguard',
      'hookify-rules', 'strategic-compact', 'ecc-recipes', 'ecc-guide', 'ecc-contribution-review', 'ecc-tools-cost-audit', 'configure-ecc',
      'unified-memory', 'dmux-workflows', 'devfleet', 'skill-scout', 'skill-comply', 'skill-host-compat', 'rules-distill', 'plankton-code-quality',
      'ck', 'agentic-os', 'deepseek-harness-setup', 'terminal-opener', 'security-bounty-hunter', 'osint-investigation'
    ],
    agents: {
      folder: 'agents',
      prefix: 'agente-',
      only: [
        'planner', 'architect', 'code-architect', 'code-explorer', 'code-reviewer', 'code-simplifier', 'security-reviewer', 'tdd-guide', 'build-error-resolver',
        'refactor-cleaner', 'doc-updater', 'e2e-runner', 'performance-optimizer', 'silent-failure-hunter', 'database-reviewer', 'spec-miner', 'seo-specialist', 'marketing-agent'
      ]
    }
  },
  // 29 nov 2026 (reel de aldopaucaria, MIT): Watch, para que un agente vea un vídeo (enlace o archivo) con fotogramas y
  // transcripción con minutos, o —con una clave gratis de Google AI Studio— con Gemini viéndolo entero con su sonido.
  // kywai ya trae su propia herramienta «ver_video» (sin claves, en el equipo); esta habilidad añade el motor Gemini.
  { source: 'bradautomates/claude-video', label: 'Watch', what: 'ver un vídeo con Gemini (clave gratis de Google AI Studio): lo mira entero con su sonido y contesta con minutos; sin clave, fotogramas y subtítulos', folder: 'skills', only: ['watch'] },
  // 1 dic 2026 (reel de antonspain_ia: «sí»). Unslop, de Damir Sokolovsky (@heydamir), CC BY 4.0: se puede usar, también
  // en una app de pago, con atribución y enlace al repositorio (THIRD-PARTY-NOTICES.md y MANUAL). Se baja entero y sin tocar
  // (no se copia al repositorio de kywai). Convive con Impeccable porque, como todo el paquete, solo se pega entera cuando
  // su nombre aparece en la tarea («unslop esta pantalla»); el resto del tiempo el agente ve la línea de este tema.
  { source: 'heydamir/unslop', label: 'Unslop', what: 'convertir una interfaz con aspecto de IA (degradados morados, brillos, emojis, textos a gritos) en una diseñada, pasada a pasada (Damir Sokolovsky, CC BY 4.0)', folder: 'skills', only: ['unslop'] }
]

const MAX_PER_SOURCE = 150
const MAX_FILES_PER_SKILL = 400
const MAX_FILE_BYTES = 3_000_000
const MAX_SKILL_BYTES = 40_000_000
/** Si una fuente falla (sin red, GitHub caído), se vuelve a intentar pasado este tiempo. */
const RETRY_MS = 24 * 60 * 60 * 1000

interface PackState {
  /** Fuentes ya instaladas: las habilidades que trajo cada una. */
  sources: Record<string, { names: string[]; at: string; label?: string; what?: string; ref?: string }>
  /** Cuándo falló cada fuente por última vez. */
  failed: Record<string, string>
  /** Las que quitó el usuario (por fuente/nombre): no vuelven. */
  removed: string[]
  /** El usuario quitó el paquete entero. */
  off?: boolean
}

const fresh = (): PackState => ({ sources: {}, failed: {}, removed: [] })

export function packRoot(skillsDir: string): string {
  return skillsDir ? join(skillsDir, PACK_FOLDER) : ''
}

/** La carpeta de una fuente dentro del paquete («obra/superpowers» → «obra__superpowers»). */
export function sourceFolder(source: string): string {
  return source.toLowerCase().replace(/[^a-z0-9._-]+/g, '__')
}

function readState(skillsDir: string): PackState {
  try {
    const s = JSON.parse(readFileSync(join(skillsDir, STATE_FILE), 'utf8')) as Partial<PackState>
    return { sources: s.sources ?? {}, failed: s.failed ?? {}, removed: Array.isArray(s.removed) ? s.removed : [], ...(s.off ? { off: true } : {}) }
  } catch {
    return fresh()
  }
}

function writeState(skillsDir: string, s: PackState): void {
  try {
    writeFileSync(join(skillsDir, STATE_FILE), JSON.stringify(s, null, 2) + '\n', 'utf8')
  } catch {
    /* sin permiso */
  }
  version++
}

/** Sube cada vez que el paquete cambia (para que skills.ts sepa cuándo volver a leerlo). */
let version = 0
export function packVersion(): number {
  return version
}

function safeJoin(root: string, rel: string): string | null {
  const abs = normalize(join(root, rel))
  const r = relative(root, abs)
  return !r || r.startsWith('..') || r.includes(`..${sep}`) ? null : abs
}

const SKIP_DIR = /(^|\/)(node_modules|test|tests|__tests__|fixtures|\.github)(\/|$)/
const SAFE_NAME = (s: string): string => s.replace(/[^\p{L}\p{N} ._-]/gu, '-').replace(/^[\s.]+/, '').slice(0, 64)

function declaredName(md: string): string | undefined {
  const fm = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(md)?.[1] ?? ''
  return /^name\s*:\s*["']?([^"'\r\n]+)/m.exec(fm)?.[1]?.trim()
}

/** El campo `subdomain:` de su cabecera, sin guiones, espacios ni mayúsculas («Web Application Security» → «webapplicationsecurity»). */
function declaredSubdomain(md: string): string {
  const fm = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(md)?.[1] ?? ''
  return normalizeSubdomain(/^subdomain\s*:\s*["']?([^"'\r\n]+)/m.exec(fm)?.[1] ?? '')
}

const normalizeSubdomain = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

/**
 * De los archivos de una fuente, sus habilidades: carpeta → [nombre, archivos (ruta en la habilidad → contenido)].
 * Las que están dentro de otra son parte de ella; con el mismo nombre en dos sitios, la segunda lleva delante el de
 * su carpeta de arriba (en Knowledge Work, «sales-…» y «legal-…»).
 */
export function planSource(p: PackSource, files: Map<string, Buffer>): Array<{ name: string; files: Map<string, Buffer> }> {
  if (p.md) {
    const main = files.get(p.md)
    if (!main) return []
    const out = new Map<string, Buffer>([['SKILL.md', main]])
    for (const [from, to] of Object.entries(p.extra ?? {})) {
      const fp = `${from.replace(/\/+$/, '')}/`
      for (const [f, b] of files) if (f.startsWith(fp)) out.set(`${to.replace(/\/+$/, '')}/${f.slice(fp.length)}`, b)
    }
    const name = SAFE_NAME(declaredName(main.toString('utf8')) ?? p.source.split('/')[1]) || 'habilidad'
    return [{ name, files: out }]
  }
  const dirs = [...files.keys()]
    .filter((f) => f === 'SKILL.md' || f.endsWith('/SKILL.md'))
    .map((f) => f.replace(/\/?SKILL\.md$/, ''))
    .filter((d) => !SKIP_DIR.test(d))
  const top = dirs
    .filter((d) => !dirs.some((o) => o !== d && (o === '' || d.startsWith(`${o}/`))))
    .filter((d) => !p.only || p.only.includes(d.split('/').pop() || p.source.split('/')[1]))
    .filter((d) => !p.exclude?.includes(d.split('/').pop() || ''))
    .filter((d) => {
      if (!p.subdomains) return true
      const want = new Set(p.subdomains.map(normalizeSubdomain))
      return want.has(declaredSubdomain(files.get(d ? `${d}/SKILL.md` : 'SKILL.md')!.toString('utf8')))
    })
    .sort()
  const taken = new Set<string>()
  const out: Array<{ name: string; files: Map<string, Buffer> }> = []
  for (const d of top) {
    if (out.length >= (p.max ?? MAX_PER_SOURCE)) break
    const md = files.get(d ? `${d}/SKILL.md` : 'SKILL.md')!
    const text = md.toString('utf8')
    if (!/^﻿?---/.test(text)) continue
    const parts = d.split('/')
    let name = SAFE_NAME(declaredName(text) ?? (parts[parts.length - 1] || p.source.split('/')[1])) || 'habilidad'
    // Con «only» se busca una sola: si sale repetida (copias de la misma en varias carpetas), vale la primera.
    if (p.only && taken.has(name.toLowerCase())) continue
    if (taken.has(name.toLowerCase())) {
      const parent = parts.slice(0, -1).filter((x) => x !== 'skills').pop()
      name = SAFE_NAME(`${parent ?? 'otra'}-${name}`)
    }
    if (taken.has(name.toLowerCase())) continue
    taken.add(name.toLowerCase())
    const prefix = d ? `${d}/` : ''
    const mine = new Map<string, Buffer>()
    let total = 0
    for (const [f, b] of files) {
      // Una habilidad en la raíz es el repositorio entero: sus carpetas van con ella, menos pruebas y carpetas ocultas.
      if (!f.startsWith(prefix) || (!d && (SKIP_DIR.test(f) || /(^|\/)\./.test(f)))) continue
      if (mine.size >= (p.maxFiles ?? MAX_FILES_PER_SKILL) || b.length > MAX_FILE_BYTES || total + b.length > MAX_SKILL_BYTES) continue
      mine.set(f.slice(prefix.length), b)
      total += b.length
    }
    out.push({ name, files: mine })
  }
  return out
}

/** Los archivos que están dentro de una carpeta del repositorio, con su ruta sin ella. */
function under(files: Map<string, Buffer>, folder: string): Map<string, Buffer> {
  const prefix = folder ? `${folder.replace(/^\/+|\/+$/g, '')}/` : ''
  const out = new Map<string, Buffer>()
  for (const [f, b] of files) if (f.startsWith(prefix)) out.set(f.slice(prefix.length), b)
  return out
}

const fmField = (md: string, key: string): string => {
  const fm = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(md)?.[1] ?? ''
  return (new RegExp(`^${key}\\s*:\\s*(.+)$`, 'm').exec(fm)?.[1] ?? '').trim().replace(/^["']|["']$/g, '').trim()
}

/**
 * Los subagentes (.md sueltos con name y description) como habilidades «<prefijo><nombre>». La cabecera se rehace con
 * solo name y description (lo demás —herramientas, modelo— es de Claude Code) y se avisa de que es un perfil: el
 * agente lo sigue «como si fuera ese especialista».
 */
export function planAgents(p: PackSource, files: Map<string, Buffer>): Array<{ name: string; files: Map<string, Buffer> }> {
  const a = p.agents
  if (!a) return []
  const out: Array<{ name: string; files: Map<string, Buffer> }> = []
  for (const [f, b] of [...files].sort(([x], [y]) => x.localeCompare(y))) {
    if (f.includes('/') || !/\.md$/i.test(f)) continue
    const text = b.toString('utf8')
    const base = f.replace(/\.md$/i, '')
    if (!a.only.includes(base) || !/^﻿?---/.test(text)) continue
    const description = fmField(text, 'description')
    if (!description) continue
    const name = SAFE_NAME(`${a.prefix}${fmField(text, 'name') || base}`)
    const body = text.replace(/^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim()
    const md = `---\nname: ${name}\ndescription: ${description.replace(/\s+/g, ' ')}\n---\n\nEs el perfil de un subagente de ${p.label}: sigue estas instrucciones como si fueras ese especialista. Las herramientas que nombra son orientativas: usa las que tengas.\n\n${body}\n`
    out.push({ name, files: new Map([['SKILL.md', Buffer.from(md)]]) })
  }
  return out
}

/** Descarga una fuente y deja sus habilidades en su carpeta del paquete (menos las que quitó el usuario). */
export async function installPackSource(skillsDir: string, p: PackSource): Promise<{ names: string[]; warnings: string[]; cautions: string[]; unscanned: string[] }> {
  const ref = p.ref ?? 'HEAD'
  // Con subagentes se baja el repositorio entero (una sola vez) y de él salen las habilidades y los perfiles.
  const all = p.agents ? await downloadFolder({ repo: p.source, ref, path: '' }) : null
  const files = all ? under(all, p.folder ?? '') : await downloadFolder({ repo: p.source, ref, path: p.folder ?? '' })
  const plan = [...planSource(p, files), ...(all && p.agents ? planAgents(p, under(all, p.agents.folder)) : [])]
  if (!plan.length) throw new Error(`${p.source}: sin habilidades`)
  const state = readState(skillsDir)
  const dir = join(packRoot(skillsDir), sourceFolder(p.source))
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const names: string[] = []
  const warnings: string[] = []
  const cautions: string[] = []
  /** Las que se quedan sin revisar (SkillSpector no está, falló o pasó de su tiempo): la revisión nocturna las cuenta. */
  const unscanned: string[] = []
  for (const sk of plan) {
    if (state.removed.includes(`${p.source}/${sk.name}`)) continue
    const target = safeJoin(dir, sk.name)
    if (!target) continue
    for (const [rel, b] of sk.files) {
      const abs = safeJoin(target, rel)
      if (!abs) continue
      mkdirSync(dirname(abs), { recursive: true })
      writeFileSync(abs, b)
    }
    // Revisión de seguridad (si SkillSpector está): las bloqueadas (YARA) no se quedan; las de «con cuidado» sí, con aviso.
    const scan = await scanSkillFolder(target)
    if (scan?.verdict === 'block') {
      rmSync(target, { recursive: true, force: true })
      warnings.push(blockedMessage(sk.name, scan))
      continue
    }
    if (!scan) unscanned.push(sk.name)
    if (scan?.verdict === 'caution') cautions.push(cautionMessage(sk.name, scan))
    names.push(sk.name)
  }
  return { names, warnings, cautions, unscanned }
}

let running: Promise<string[]> | null = null

/**
 * Pone las fuentes del paquete que faltan (las nuevas, o las que fallaron hace más de un día) y las que tienen un
 * commit fijo distinto del que hay puesto (si la descarga falla, se queda la que había). Una detrás de otra y
 * en segundo plano; si el usuario quitó el paquete, nada. Devuelve las fuentes que instaló.
 */
export function seedSkillPack(skillsDir: string, sources = PACK_SOURCES, now = Date.now()): Promise<string[]> {
  if (!skillsDir) return Promise.resolve([])
  if (running) return running
  running = (async () => {
    const done: string[] = []
    for (const p of sources) {
      const state = readState(skillsDir)
      if (state.off) break
      const had = state.sources[p.source]
      if (had && (!p.ref || had.ref === p.ref)) continue
      const last = state.failed[p.source]
      if (last && now - Date.parse(last) < RETRY_MS) continue
      try {
        const r = await installPackSource(skillsDir, p)
        const s = readState(skillsDir)
        if (s.off) {
          rmSync(join(packRoot(skillsDir), sourceFolder(p.source)), { recursive: true, force: true })
          break
        }
        s.sources[p.source] = { names: r.names, at: new Date(now).toISOString(), label: p.label, what: p.what, ...(p.ref ? { ref: p.ref } : {}) }
        delete s.failed[p.source]
        writeState(skillsDir, s)
        done.push(p.source)
        for (const w of [...r.warnings, ...r.cautions]) console.warn(`[cowork] paquete de habilidades: ${w}`)
      } catch (e) {
        const s = readState(skillsDir)
        s.failed[p.source] = new Date(now).toISOString()
        writeState(skillsDir, s)
        console.warn(`[cowork] no se pudo poner ${p.source} del paquete de habilidades: ${(e as Error).message}`)
      }
    }
    return done
  })().finally(() => {
    running = null
  })
  return running
}

/** ¿Está poniendo fuentes ahora mismo? */
export function packInstalling(): boolean {
  return running !== null
}

/** Las fuentes conocidas: las del paquete y las que se pusieron con otra versión de kywai (con su nombre guardado). */
function knownSources(state: PackState): PackSource[] {
  const extra = Object.entries(state.sources)
    .filter(([src]) => !PACK_SOURCES.some((p) => p.source === src))
    .map(([source, v]) => ({ source, label: v.label ?? source, what: v.what ?? '' }))
  return [...PACK_SOURCES, ...extra]
}

/** Las carpetas de las fuentes que hay en el disco (en el orden del paquete), para listar sus habilidades. */
export function packSourceDirs(skillsDir: string): Array<{ source: PackSource; dir: string }> {
  const root = packRoot(skillsDir)
  if (!root || !existsSync(root)) return []
  const state = readState(skillsDir)
  if (state.off) return []
  const out: Array<{ source: PackSource; dir: string }> = []
  for (const p of knownSources(state)) {
    const dir = join(root, sourceFolder(p.source))
    if (existsSync(dir)) out.push({ source: p, dir })
  }
  return out
}

function skillFolders(dir: string): Array<{ name: string; description: string }> {
  let names: string[] = []
  try {
    names = readdirSync(dir).sort((a, b) => a.localeCompare(b))
  } catch {
    return []
  }
  const out: Array<{ name: string; description: string }> = []
  for (const n of names) {
    const f = join(dir, n, 'SKILL.md')
    try {
      if (!statSync(join(dir, n)).isDirectory() || !existsSync(f)) continue
      const text = readFileSync(f, 'utf8').slice(0, 4000)
      const d = /^description\s*:\s*(.*)$/m.exec(/^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '')?.[1] ?? ''
      out.push({ name: n, description: d.replace(/^["']|["']$/g, '').trim().slice(0, 300) })
    } catch {
      /* la siguiente */
    }
  }
  return out
}

/** Cómo está el paquete, para Extensiones → Habilidades. */
export function skillPackStatus(skillsDir: string): SkillPackStatus {
  const state = readState(skillsDir)
  const root = packRoot(skillsDir)
  const sources = state.off
    ? []
    : knownSources(state).map((p) => {
        const dir = join(root, sourceFolder(p.source))
        const skills = existsSync(dir) ? skillFolders(dir) : []
        return {
          source: p.source,
          label: p.label,
          what: p.what,
          skills,
          pending: !state.sources[p.source],
          ...(state.failed[p.source] ? { failed: true } : {})
        }
      })
  return {
    name: PACK_NAME,
    off: !!state.off,
    installing: packInstalling(),
    total: sources.reduce((n, s) => n + s.skills.length, 0),
    removed: state.removed.length,
    sources
  }
}

/** Quita una habilidad del paquete (su fuente y su nombre): no vuelve al actualizar ni al arrancar. */
export function removePackSkill(skillsDir: string, source: unknown, name: unknown): SkillPackStatus {
  const p = knownSources(readState(skillsDir)).find((x) => x.source === source)
  if (!p || typeof name !== 'string' || !name) throw new Error(tr('Datos no válidos'))
  const dir = join(packRoot(skillsDir), sourceFolder(p.source))
  const target = safeJoin(dir, name)
  if (!target) throw new Error(tr('Datos no válidos'))
  rmSync(target, { recursive: true, force: true })
  const s = readState(skillsDir)
  const key = `${p.source}/${name}`
  if (!s.removed.includes(key)) s.removed.push(key)
  writeState(skillsDir, s)
  return skillPackStatus(skillsDir)
}

/** Quita el paquete entero (y no vuelve hasta que lo pidas con «Volver a ponerlo»). */
export function removeSkillPack(skillsDir: string): SkillPackStatus {
  rmSync(packRoot(skillsDir), { recursive: true, force: true })
  const s = readState(skillsDir)
  writeState(skillsDir, { ...fresh(), removed: s.removed, off: true })
  return skillPackStatus(skillsDir)
}

/**
 * Vuelve a poner el paquete (o lo pone al día): se descargan otra vez todas sus fuentes. Con `all`, también las que
 * quitaste una a una. Va en segundo plano: lo que devuelve es el estado al empezar.
 */
export function restoreSkillPack(skillsDir: string, all = false, sources = PACK_SOURCES): SkillPackStatus {
  const s = readState(skillsDir)
  writeState(skillsDir, { ...fresh(), removed: all ? [] : s.removed })
  void seedSkillPack(skillsDir, sources)
  return skillPackStatus(skillsDir)
}
