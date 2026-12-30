// «Mapa del proyecto» (24 nov 2026; idea de un reel de nacho.mirandap): en un proyecto de código grande, kywai crea
// solo un mapa del código con Graphify (Apache-2.0, tree-sitter: local, sin modelo ni claves) y lo pone al día tras
// cada encargo. Los agentes lo consultan con «consultar_mapa» (coworkMcp.ts) antes de abrir archivos: en vez de leer
// medio proyecto para orientarse, preguntan al mapa qué funciones y archivos tocan lo que buscan y abren solo esos.
//
// El mapa vive en <carpeta>/graphify-out (graph.json para consultar, graph.html para verlo, GRAPH_REPORT.md con el
// resumen) y se aparta de git en .git/info/exclude (solo en este equipo: no cambia el .gitignore del usuario).
// El programa se instala solo con uv (`uv tool install "graphifyy[mcp]"`; el extra trae lo que pide «query»).
//
// Ahorro: cada consulta apunta lo que habría costado abrir los archivos que nombra la respuesta (los 6 primeros y hasta
// 24 KB de cada uno, para no inflarlo) menos lo que ocupa la respuesta (4 caracteres ≈ 1 token). Es una estimación y
// así se enseña en «Uso y coste».
import { execFile } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join, resolve, sep } from 'node:path'
import type { ProjectMapSavings, ProjectMapStatus } from '@shared/types'
import { getConfig } from './config'

export const MAP_DIR = 'graphify-out'
/** A partir de aquí el mapa se crea solo (con menos, leer los archivos sale igual de barato). */
export const MIN_CODE_FILES = 200
/** Tope del recuento: no hace falta saber si son 5.000 o 50.000. */
const COUNT_CAP = 5000
/** Entre dos puestas al día de la misma carpeta (varias tareas que terminan a la vez). */
const UPDATE_GAP_MS = 60_000
const INSTALL = ['tool', 'install', 'graphifyy[mcp]']
const IS_WIN = process.platform === 'win32'
/** Marca interna del fallo «no hay código que mapear» (no es un error de verdad: el estado se enseña aparte). */
export const NO_CODE = 'no-code'
/** Lo que dice Graphify (en inglés) cuando la carpeta no tiene nada que mapear: «found 0 code…», «graph is empty…». */
export function isEmptyGraphError(text: string): boolean {
  return /graph is empty|extraction produced no nodes|found 0 code, 0 docs/i.test(text)
}

export const CODE_EXT = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'go', 'rs', 'java', 'kt', 'kts', 'swift', 'c', 'h', 'cc', 'cpp', 'hpp',
  'cs', 'rb', 'php', 'scala', 'dart', 'lua', 'vue', 'svelte', 'ex', 'exs', 'erl', 'hs', 'ml', 'clj', 'zig', 'm', 'mm',
  'sql', 'sh', 'ps1', 'r', 'jl', 'groovy', 'tf'
])
/** ¿Es un archivo de código (por su extensión)? */
export function isCodePath(path: string): boolean {
  const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 && CODE_EXT.has(name.slice(dot + 1).toLowerCase())
}

/** Carpetas que no son código del proyecto (dependencias, compilados, datos de la app). */
const SKIP_DIRS = new Set([
  'node_modules', 'dist', 'build', 'out', 'release', 'target', 'coverage', 'vendor', '__pycache__', 'venv', 'workspace',
  'attachments', MAP_DIR
])

/** Archivos de código de la carpeta (sin dependencias ni ocultas), hasta `cap`. */
export function countCodeFiles(root: string, cap = COUNT_CAP): number {
  let n = 0
  const visit = (dir: string): void => {
    let names: string[]
    try {
      names = readdirSync(dir)
    } catch {
      return
    }
    for (const name of names) {
      if (n >= cap) return
      if (name.startsWith('.') || SKIP_DIRS.has(name)) continue
      const abs = join(dir, name)
      let st
      try {
        st = statSync(abs)
      } catch {
        continue
      }
      if (st.isDirectory()) visit(abs)
      else if (CODE_EXT.has(name.slice(name.lastIndexOf('.') + 1).toLowerCase())) n++
    }
  }
  visit(root)
  return n
}

/** Nodos, enlaces y grupos del mapa, sacados del resumen («- 12612 nodes · 37048 edges · 334 communities»). */
export function parseReportSummary(report: string): { nodes: number; edges: number; groups: number } | null {
  const m = /(\d[\d,.]*)\s+nodes\s*·\s*(\d[\d,.]*)\s+edges\s*·\s*(\d[\d,.]*)\s+communities/.exec(report)
  if (!m) return null
  const num = (s: string): number => Number(s.replace(/[,.]/g, ''))
  return { nodes: num(m[1]), edges: num(m[2]), groups: num(m[3]) }
}

/** ¿Hay un mapa hecho en esta carpeta? */
export function hasMap(root: string): boolean {
  return existsSync(join(root, MAP_DIR, 'graph.json'))
}

// --- El programa -------------------------------------------------------------------------------------------------

function userBin(name: string): string {
  return join(homedir(), '.local', 'bin', IS_WIN ? `${name}.exe` : name)
}

function pathEnv(): NodeJS.ProcessEnv {
  const bin = join(homedir(), '.local', 'bin')
  const path = process.env.PATH ?? ''
  return { ...process.env, PATH: path.split(delimiter).includes(bin) ? path : `${bin}${delimiter}${path}`, PYTHONIOENCODING: 'utf-8' }
}

interface RunOut {
  ok: boolean
  out: string
  err: string
}

function run(cmd: string, args: string[], cwd: string, timeoutMs: number): Promise<RunOut> {
  return new Promise((done) => {
    execFile(cmd, args, { cwd, env: pathEnv(), timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) =>
      done({ ok: !error, out: String(stdout ?? ''), err: String(stderr ?? '') || (error ? String(error.message) : '') })
    )
  })
}

async function works(cmd: string): Promise<boolean> {
  if (cmd.includes(sep) && !existsSync(cmd)) return false
  return (await run(cmd, ['--version'], homedir(), 20_000)).ok
}

let graphifyPath: string | null | undefined
let installing: Promise<string | null> | null = null

/** El programa graphify de este equipo, o null. */
export async function findGraphify(): Promise<string | null> {
  if (graphifyPath) return graphifyPath
  for (const c of [userBin('graphify'), 'graphify']) if (await works(c)) return (graphifyPath = c)
  return null
}

async function findUv(): Promise<string | null> {
  for (const c of [userBin('uv'), join(homedir(), '.cargo', 'bin', IS_WIN ? 'uv.exe' : 'uv'), 'uv']) if (await works(c)) return c
  return null
}

let lastError = ''

/** graphify, instalándolo con uv si falta (una vez a la vez). Sin uv no se instala nada: lo dice el estado. */
async function ensureGraphify(): Promise<string | null> {
  const found = await findGraphify()
  if (found) return found
  installing ??= (async () => {
    const uv = await findUv()
    if (!uv) {
      lastError = 'needs-uv'
      return null
    }
    const r = await run(uv, INSTALL, homedir(), 10 * 60_000)
    if (!r.ok) lastError = r.err.trim().split('\n').slice(-3).join(' ').slice(0, 300)
    graphifyPath = undefined
    return findGraphify()
  })().finally(() => {
    installing = null
  })
  return installing
}

// --- Crear y poner al día ---------------------------------------------------------------------------------------

const building = new Map<string, Promise<boolean>>()
const lastRun = new Map<string, number>()
const failures = new Map<string, string>()

/** Que git no vea el mapa: .git/info/exclude es de este equipo, no se sube. */
export function excludeFromGit(root: string): void {
  try {
    if (!statSync(join(root, '.git')).isDirectory()) return
    const file = join(root, '.git', 'info', 'exclude')
    const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
    if (text.split(/\r?\n/).some((l) => l.trim() === `${MAP_DIR}/` || l.trim() === MAP_DIR)) return
    mkdirSync(join(root, '.git', 'info'), { recursive: true })
    appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}# Mapa del proyecto de kywai (Graphify)\n${MAP_DIR}/\n`)
  } catch {
    /* sin git o sin permiso: no pasa nada */
  }
}

/**
 * Crea el mapa (primera vez: extraer el código y agruparlo, sin modelo) o lo pone al día (solo lo que cambió).
 * Una sola a la vez por carpeta; `force` se salta la espera entre puestas al día.
 */
export function buildMap(root: string, force = false): Promise<boolean> {
  const key = resolve(root)
  const running = building.get(key)
  if (running) return running
  if (!force && hasMap(key) && Date.now() - (lastRun.get(key) ?? 0) < UPDATE_GAP_MS) return Promise.resolve(true)
  const job = (async () => {
    const bin = await ensureGraphify()
    if (!bin) {
      failures.set(key, lastError || 'needs-uv')
      return false
    }
    excludeFromGit(key)
    const fresh = !hasMap(key)
    const steps: string[][] = fresh ? [['extract', '.', '--code-only'], ['cluster-only', '.', '--no-label']] : [['update', '.']]
    for (const args of steps) {
      const r = await run(bin, args, key, 20 * 60_000)
      if (!r.ok) {
        const text = `${r.err}\n${r.out}`
        failures.set(key, isEmptyGraphError(text) ? NO_CODE : (r.err || r.out).trim().split('\n').slice(-3).join(' ').slice(0, 300))
        return false
      }
    }
    // Sin el HTML no hay nada que ver (una versión que no lo hizo al poner al día): se rehace la vista.
    if (!existsSync(join(key, MAP_DIR, 'graph.html'))) await run(bin, ['cluster-only', '.', '--no-label'], key, 10 * 60_000)
    failures.delete(key)
    return true
  })()
    .catch((e: unknown) => {
      failures.set(key, e instanceof Error ? e.message : String(e))
      return false
    })
    .finally(() => {
      lastRun.set(key, Date.now())
      building.delete(key)
    })
  building.set(key, job)
  return job
}

/** ¿Va con mapa automático esta carpeta? (el ajuste encendido y código de sobra, o un mapa ya hecho). */
export function wantsAutoMap(root: string): boolean {
  if (getConfig().projectMap === false || !root) return false
  return hasMap(root) || countCodeFiles(root, MIN_CODE_FILES) >= MIN_CODE_FILES
}

/** Lo que hace kywai al empezar y al terminar cada encargo: crear o poner al día el mapa, sin esperar. */
export function autoMap(root: string): void {
  try {
    if (wantsAutoMap(root)) void buildMap(root)
  } catch {
    /* nunca frena un encargo */
  }
}

// --- Para el agente ----------------------------------------------------------------------------------------------

/**
 * Las líneas del encargo cuando hay mapa (vacío si no lo hay o está apagado). `copy`: trabaja en una copia aparte, que no
 * lleva el mapa: sin la herramienta de kywai no hay nada que consultar.
 */
export function mapPromptLines(root: string, tools: boolean, copy = false): string[] {
  if (getConfig().projectMap === false || !hasMap(root) || (copy && !tools)) return []
  return [
    tools
      ? '- Mapa del proyecto: kywai mantiene un mapa del código de esta carpeta (Graphify). Antes de abrir archivos para orientarte, pregunta al mapa con «consultar_mapa» (qué funciones y archivos tocan lo que buscas, qué depende de qué, el camino entre dos piezas) y abre solo los archivos que te nombre. Busca por nombres: pregunta con dos o tres palabras como las que habría en el código (en el idioma del código), no con una frase. Gastas muchos menos tokens que leyendo carpetas enteras. No edites graphify-out/: kywai lo pone al día solo al terminar.'
      : `- Mapa del proyecto: hay un mapa del código en ${MAP_DIR}/ (Graphify). Antes de abrir archivos para orientarte, consúltalo en la terminal: \`graphify query "<pregunta>"\`, \`graphify explain "<función>"\` o \`graphify path "A" "B"\` (resumen general en ${MAP_DIR}/GRAPH_REPORT.md), y abre solo los archivos que te nombre. No edites ${MAP_DIR}/.`
  ]
}

/** Archivos que nombra una respuesta del mapa («src=ruta» o «Source: ruta L12» o «ruta:L12»). */
export function filesInAnswer(text: string): string[] {
  const files = new Set<string>()
  for (const m of text.matchAll(/\bsrc=([^\s\]]+)/g)) files.add(m[1])
  for (const m of text.matchAll(/^\s*Source:\s+(\S+)/gm)) files.add(m[1])
  for (const m of text.matchAll(/\s([\w./-]+\.[A-Za-z]{1,5}):L\d+/g)) files.add(m[1])
  return [...files]
}

/** Para no inflar el ahorro: los primeros archivos de la respuesta (los que más encajan) y, de cada uno, lo que un agente lee de una vez. */
export const SAVING_FILES = 6
export const SAVING_FILE_BYTES = 24 * 1024

/**
 * Tokens que se habría gastado abriendo los archivos que nombra la respuesta (los SAVING_FILES primeros y hasta
 * SAVING_FILE_BYTES de cada uno), menos lo que ocupa la respuesta. Nunca negativo: es una estimación a la baja.
 */
export function savedTokens(root: string, answer: string): number {
  const base = resolve(root)
  let bytes = 0
  let files = 0
  for (const rel of filesInAnswer(answer)) {
    if (files >= SAVING_FILES) break
    const abs = resolve(base, rel)
    if (abs !== base && !abs.startsWith(base + sep)) continue
    try {
      bytes += Math.min(statSync(abs).size, SAVING_FILE_BYTES)
      files++
    } catch {
      /* ya no existe */
    }
  }
  return Math.max(0, Math.round((bytes - answer.length) / 4))
}

const MAX_ANSWER = 24_000

/**
 * Pregunta al mapa: «pregunta» (lo que busca, en palabras), «explicar» (una función o archivo y lo que lo rodea) o
 * «desde» + «hasta» (cómo se conectan dos piezas). Apunta el ahorro estimado del proyecto.
 */
export async function queryMap(root: string, projectId: string, args: { pregunta?: string; explicar?: string; desde?: string; hasta?: string }): Promise<string> {
  if (!hasMap(root)) {
    if (wantsAutoMap(root)) void buildMap(root)
    throw new Error('Este proyecto aún no tiene mapa (kywai lo está creando o el proyecto es pequeño): busca los archivos como siempre')
  }
  const bin = await findGraphify()
  if (!bin) throw new Error('Graphify no está instalado en este equipo: busca los archivos como siempre')
  const clean = (s: string | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)
  const q = clean(args.pregunta)
  const x = clean(args.explicar)
  const a = clean(args.desde)
  const b = clean(args.hasta)
  const cmd = a && b ? ['path', a, b] : x ? ['explain', x] : q ? ['query', q, '--budget', '3000'] : null
  if (!cmd) throw new Error('Dime «pregunta», «explicar» o «desde» y «hasta»')
  const r = await run(bin, cmd, resolve(root), 60_000)
  const text = (r.out || r.err).trim().slice(0, MAX_ANSWER)
  if (!text) throw new Error('El mapa no respondió: busca los archivos como siempre')
  if (r.ok) recordSaving(projectId, savedTokens(root, text))
  return text
}

// --- Ahorro ------------------------------------------------------------------------------------------------------

interface Ledger {
  [projectId: string]: { at: number; tokens: number }[]
}
const MAX_EVENTS = 2000

function ledgerFile(): string {
  return join(getConfig().workspaceRoot, 'mapa-ahorro.json')
}

function readLedger(): Ledger {
  try {
    const raw = JSON.parse(readFileSync(ledgerFile(), 'utf8')) as unknown
    return raw && typeof raw === 'object' ? (raw as Ledger) : {}
  } catch {
    return {}
  }
}

export function recordSaving(projectId: string, tokens: number, at = Date.now()): void {
  try {
    const ledger = readLedger()
    const list = (ledger[projectId] ??= [])
    list.push({ at, tokens: Math.max(0, Math.round(tokens)) })
    if (list.length > MAX_EVENTS) list.splice(0, list.length - MAX_EVENTS)
    mkdirSync(getConfig().workspaceRoot, { recursive: true })
    writeFileSync(ledgerFile(), JSON.stringify(ledger))
  } catch {
    /* el ahorro es informativo */
  }
}

/** Consultas al mapa y tokens ahorrados (estimados) desde `from`, de un proyecto o de todos. */
export function mapSavings(from = 0, projectId?: string): ProjectMapSavings {
  const ledger = readLedger()
  let queries = 0
  let tokens = 0
  for (const [id, list] of Object.entries(ledger)) {
    if (projectId && id !== projectId) continue
    for (const e of list) {
      if (e.at < from) continue
      queries++
      tokens += e.tokens
    }
  }
  return { queries, tokens }
}

// --- Para la interfaz --------------------------------------------------------------------------------------------

/** Cómo está el mapa de una carpeta (para la sección «Mapa del proyecto» de la pestaña Memoria). */
export async function mapStatus(root: string, projectId: string): Promise<ProjectMapStatus> {
  const key = resolve(root)
  const auto = getConfig().projectMap !== false
  const saved = mapSavings(0, projectId)
  const base = { auto, minFiles: MIN_CODE_FILES, queries: saved.queries, savedTokens: saved.tokens }
  if (building.has(key)) return { ...base, state: 'building' }
  if (hasMap(key)) {
    let summary: { nodes: number; edges: number; groups: number } | null = null
    try {
      summary = parseReportSummary(readFileSync(join(key, MAP_DIR, 'GRAPH_REPORT.md'), 'utf8'))
    } catch {
      /* sin resumen */
    }
    const html = existsSync(join(key, MAP_DIR, 'graph.html'))
    return {
      ...base,
      state: 'ready',
      builtAt: statSync(join(key, MAP_DIR, 'graph.json')).mtimeMs,
      ...(summary ?? {}),
      ...(html ? { view: `${MAP_DIR}/graph.html` } : {})
    }
  }
  const failed = failures.get(key)
  if (failed === 'needs-uv') return { ...base, state: 'needs-uv' }
  const files = countCodeFiles(key)
  // Una carpeta de solo documentos no tiene nada que mapear: no es un error y reintentar no lo arregla.
  if (files === 0 || failed === NO_CODE) return { ...base, state: 'no-code', codeFiles: files }
  if (failed) return { ...base, state: 'error', error: failed }
  return { ...base, state: files >= MIN_CODE_FILES ? 'missing' : 'small', codeFiles: files }
}
