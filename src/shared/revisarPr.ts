// «Revisar código» (24 dic 2026: «el Code Review, que se vincula con tu cuenta y te va revisando todo el código»;
// idea de Friday, escrita desde cero): los pull requests de tu cuenta de GitHub, qué le falta a cada uno para poder
// fusionarse, sus cambios por archivo y la revisión de un agente. Aquí, los tipos y lo que se calcula sin red; lo que
// habla con GitHub está en main/revisarPr.ts.
import { tr } from './i18n'

/** «dueño/repo» y número: con esto se identifica un pull request en todas partes. */
export interface PrRef {
  repo: string
  number: number
}

/** 'aprobar': los de otras personas, porque te piden revisarlos o porque van a un repositorio tuyo. */
export type PrGrupo = 'tuyos' | 'aprobar' | 'fusionados'
/** Cómo van sus comprobaciones, en una palabra. */
export type PrCi = 'verde' | 'rojo' | 'marcha' | 'ninguna'

export interface PrFila extends PrRef {
  title: string
  url: string
  author: string
  branch: string
  base: string
  draft: boolean
  state: 'abierto' | 'fusionado' | 'cerrado'
  add: number
  del: number
  updatedAt: number
  mergedAt?: number
  ci: PrCi
  grupos: PrGrupo[]
}

/** Por qué no se ven los PR: falta el programa de GitHub, falta entrar en la cuenta, u otra cosa. */
export type PrProblema = 'programa' | 'cuenta'

export interface PrLista {
  login: string
  prs: PrFila[]
  problema?: PrProblema
}

export interface PrCheck {
  name: string
  estado: 'bien' | 'mal' | 'marcha'
  url?: string
  /** Ejecución de GitHub Actions, para poder repetirla. */
  runId?: number
  /** Cancelada o esperando a una persona: no es un fallo del código. */
  cancelada?: boolean
}

export interface PrArchivo {
  path: string
  status: 'A' | 'M' | 'D' | 'R'
  add: number
  del: number
  /** El parche de este archivo; sin él, es binario o GitHub no lo manda por largo. */
  patch?: string
  /** Por qué conviene mirarlo con calma (dependencias, permisos, datos…). */
  ojo?: string
}

export interface PrCommit {
  sha: string
  title: string
  author: string
  at: number
}

export interface PrComentario {
  author: string
  body: string
  path?: string
  line?: number
  at?: number
  /** Lo escribió alguien que colabora en el repositorio. */
  confianza?: boolean
}

export type PrMetodo = 'squash' | 'merge' | 'rebase'

export interface PrDetalle extends PrFila {
  body: string
  headSha: string
  checks: PrCheck[]
  /** Lo que dice GitHub de la revisión que exige el repositorio. */
  revision: 'aprobada' | 'cambios' | 'falta' | 'no-hace-falta'
  /** ¿Choca con la rama a la que va? 'mirando': GitHub todavía lo está calculando. */
  conflictos: 'no' | 'si' | 'mirando'
  /** GitHub no deja fusionarlo por una regla de la rama. */
  bloqueado: boolean
  /** Lleva commits de retraso y la rama exige estar al día. */
  atrasado: boolean
  /** Las formas de fusionar que admite el repositorio (la primera es la que usa kywai); vacío si no tienes permiso. */
  metodos: PrMetodo[]
  archivos: PrArchivo[]
  /** Cuántos archivos cambia en total (puede haber más de los que se enseñan). */
  totalArchivos: number
  commits: PrCommit[]
  totalCommits: number
  /** Comentarios de revisión sin resolver. */
  comentarios: PrComentario[]
  /** Proyecto de kywai cuya carpeta es este repositorio. */
  projectId?: string
  revisionAgente?: PrRevision
}

export type PrGravedad = 'grave' | 'media' | 'leve'

export interface PrHallazgo {
  gravedad: PrGravedad
  titulo: string
  detalle: string
  archivo?: string
  linea?: number
}

/** Lo que dejó un agente al revisar un pull request. */
export interface PrRevision {
  estado: 'en-marcha' | 'lista' | 'error'
  agentId: string
  agentName: string
  /** El commit que miró: si el PR tiene otro, la revisión se quedó antigua. */
  sha: string
  at: number
  resumen?: string
  hallazgos: PrHallazgo[]
  /** Por dónde empezar a leer: archivos en orden y por qué. */
  recorrido: { archivo: string; porque: string }[]
  /** El cambio era muy largo y no lo vio entero. */
  parcial?: boolean
  error?: string
}

/** Entrar en GitHub: el código que se escribe en github.com/login/device. */
export interface PrConexion {
  estado: 'nada' | 'instalando' | 'codigo' | 'conectado' | 'error'
  codigo?: string
  url?: string
  error?: string
}

/** Qué hace el piloto automático con un pull request (main/pilotoPr.ts). */
export type PrPilotoEstado = 'borrador' | 'sin-proyecto' | 'esperando' | 'arreglando' | 'revisando' | 'rendido' | 'listo'

export interface PrPiloto {
  on: boolean
  prs: Record<string, { modo?: 'si' | 'no'; estado?: PrPilotoEstado; intentos: number }>
}

export const prId = (p: PrRef): string => `${p.repo}#${p.number}`

export function validPrRef(v: unknown): PrRef | null {
  const r = v as Partial<PrRef> | null
  if (!r || typeof r.repo !== 'string' || !/^[\w-][\w.-]*\/[\w-][\w.-]*$/.test(r.repo)) return null
  return Number.isInteger(r.number) && r.number! > 0 ? { repo: r.repo, number: r.number! } : null
}

export interface PrFalta {
  id: 'borrador' | 'checks' | 'revision' | 'conflictos'
  estado: 'bien' | 'mal' | 'marcha' | 'neutro'
  texto: string
}

/** Las cuatro cosas que se miran antes de fusionar, en el orden en que se enseñan. */
export function pasosParaFusionar(d: Pick<PrDetalle, 'draft' | 'checks' | 'revision' | 'conflictos' | 'bloqueado' | 'atrasado' | 'base'>): PrFalta[] {
  const mal = d.checks.filter((c) => c.estado === 'mal')
  const marcha = d.checks.filter((c) => c.estado === 'marcha')
  const checks: PrFalta = mal.length
    ? { id: 'checks', estado: 'mal', texto: mal.length === 1 ? tr('Falla «{name}»', { name: mal[0].name }) : tr('Fallan {n}: {names}', { n: mal.length, names: mal.slice(0, 3).map((c) => c.name).join(', ') }) }
    : marcha.length
      ? { id: 'checks', estado: 'marcha', texto: tr('{n} en marcha', { n: marcha.length }) }
      : d.checks.length
        ? { id: 'checks', estado: 'bien', texto: tr('Todas en verde ({n})', { n: d.checks.length }) }
        : { id: 'checks', estado: 'neutro', texto: tr('Este pull request no tiene') }
  const revision: PrFalta =
    d.revision === 'cambios'
      ? { id: 'revision', estado: 'mal', texto: tr('Alguien pidió cambios') }
      : d.revision === 'falta'
        ? { id: 'revision', estado: 'mal', texto: tr('Falta que alguien lo apruebe') }
        : d.revision === 'aprobada'
          ? { id: 'revision', estado: 'bien', texto: tr('Aprobada') }
          : { id: 'revision', estado: 'neutro', texto: tr('Este repositorio no la exige') }
  // «Bloqueado» sin otro motivo a la vista: una regla de la rama que solo se ve en GitHub.
  const sinMotivo = d.bloqueado && !d.draft && checks.estado !== 'mal' && checks.estado !== 'marcha' && revision.estado !== 'mal'
  const conflictos: PrFalta =
    d.conflictos === 'si'
      ? { id: 'conflictos', estado: 'mal', texto: tr('Choca con {base}: hay que resolver los conflictos', { base: d.base }) }
      : d.conflictos === 'mirando'
        ? { id: 'conflictos', estado: 'marcha', texto: tr('GitHub está mirando si choca con {base}', { base: d.base }) }
        : d.atrasado
          ? { id: 'conflictos', estado: 'mal', texto: tr('Le faltan los últimos cambios de {base}', { base: d.base }) }
          : sinMotivo
            ? { id: 'conflictos', estado: 'mal', texto: tr('Una regla de {base} no deja fusionarlo todavía', { base: d.base }) }
            : { id: 'conflictos', estado: 'bien', texto: tr('Entra limpio en {base}', { base: d.base }) }
  return [...(d.draft ? [{ id: 'borrador', estado: 'mal', texto: tr('Sigue en borrador') } as PrFalta] : []), checks, revision, conflictos]
}

/**
 * ¿Se puede fusionar? 'si'; 'avisando' (GitHub deja, pero alguna comprobación falla o sigue en marcha); 'no'.
 */
export function sePuedeFusionar(d: Pick<PrDetalle, 'state' | 'draft' | 'checks' | 'revision' | 'conflictos' | 'bloqueado' | 'atrasado' | 'base' | 'metodos'>): 'si' | 'avisando' | 'no' {
  if (d.state !== 'abierto' || d.draft || d.bloqueado || d.atrasado || d.conflictos !== 'no' || !d.metodos.length || d.revision === 'cambios') return 'no'
  return d.checks.some((c) => c.estado !== 'bien') ? 'avisando' : 'si'
}

/** Archivos que conviene leer con calma, y por qué. Va por el nombre: no sustituye a la revisión. */
export function ojoCon(path: string): string | undefined {
  const p = path.toLowerCase()
  const name = p.split('/').pop() ?? p
  if (/^(package(-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|cargo\.(toml|lock)|go\.(mod|sum)|requirements.*\.txt|pyproject\.toml|poetry\.lock|uv\.lock|gemfile(\.lock)?|composer\.(json|lock)|build\.gradle(\.kts)?|pom\.xml)$/.test(name)) return tr('Cambia dependencias o la versión')
  if (/^\.github\/|(^|\/)(dockerfile[^/]*|docker-compose[^/]*|\.gitlab-ci\.yml|jenkinsfile)$|\.tf$/.test(p)) return tr('Cambia cómo se compila o se publica')
  if (/(^|\/)migrations?\/|\.sql$|schema\.prisma$/.test(p)) return tr('Cambia la base de datos')
  if (/(^|\/)\.env|secret|credential|\.pem$|\.key$/.test(p)) return tr('Puede llevar claves')
  if (/(^|[/_.-])(auth|login|session|permis\w*|payment|pago|stripe|billing|crypto|token)s?([/_.-]|$)/.test(p)) return tr('Toca cuentas, permisos o pagos')
  return undefined
}

/** El encargo para que el equipo arregle los hallazgos de la revisión (se suma al de las comprobaciones). */
export function hallazgosTexto(hallazgos: PrHallazgo[]): string {
  return [
    tr('La revisión de código encontró esto (compruébalo antes de cambiar nada: puede equivocarse):'),
    ...hallazgos.map((h) => `- ${h.archivo ? `${h.archivo}${h.linea ? `:${h.linea}` : ''} — ` : ''}${h.titulo}${h.detalle ? `: ${h.detalle.replace(/\n+/g, ' ')}` : ''}`)
  ].join('\n')
}
