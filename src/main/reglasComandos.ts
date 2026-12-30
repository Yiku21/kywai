// Reglas de comandos en el núcleo: dónde está el motor en Rust (`kywai-reglas`, rust/reglas-comandos), el archivo de
// reglas que lee, el gancho PreToolUse de Claude Code y los avisos de cada llamada.
//
// El motor decide; aquí no se repite su lógica. Si el binario no está (no se compiló en este equipo), los agentes
// trabajan como antes y Ajustes lo dice.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CommandRule, CommandRuleCheck } from '@shared/types'
import { cleanCommandRules, parseRuleNotices, ruleNoticesText, rulesAsk } from '@shared/commandRules'
import { plataforma } from './plataforma'

const EXE = process.platform === 'win32' ? 'kywai-reglas.exe' : 'kywai-reglas'

let dir = ''
let binary: string | null | undefined
let defaults: CommandRule[] | null = null
let saved: CommandRule[] | undefined

/** Dónde buscar el motor: KYWAI_REGLAS_BIN (Tauri lo pone), junto a la app empaquetada, o compilado en el repo. */
export function reglasCandidates(env: NodeJS.ProcessEnv = process.env, resources?: string, appDir?: string): string[] {
  const out: string[] = []
  if (env.KYWAI_REGLAS_BIN) out.push(env.KYWAI_REGLAS_BIN)
  if (resources) out.push(join(resources, EXE))
  if (appDir) out.push(join(appDir, 'rust', 'reglas-comandos', 'target', 'release', EXE))
  return out
}

/** El motor, si está en este equipo. */
export function reglasBinary(): string | null {
  if (binary !== undefined) return binary
  let appDir: string | undefined
  try {
    appDir = plataforma().rutaApp()
  } catch {
    appDir = process.cwd()
  }
  const resources = (process as { resourcesPath?: string }).resourcesPath
  binary = reglasCandidates(process.env, resources, appDir).find((p) => existsSync(p)) ?? null
  return binary
}

/** Comillas para la orden del gancho: rutas con barras normales; si llevan algo raro, no hay gancho. */
function quoted(p: string): string | null {
  const s = p.replace(/\\/g, '/')
  return /["$`\n\r]/.test(s) ? null : `"${s}"`
}

/** La entrada de PreToolUse para los ajustes de Claude Code (solo Bash y PowerShell). */
export function commandRulesHook(bin: string | null = reglasBinary(), folder = dir): Record<string, unknown> | null {
  if (!bin || !folder) return null
  const b = quoted(bin)
  const r = quoted(join(folder, 'reglas.json'))
  const a = quoted(join(folder, 'avisos'))
  const p = quoted(join(folder, 'reparto'))
  if (!b || !r || !a || !p) return null
  // Bash y PowerShell para las reglas; las de escribir para los archivos asignados a otra tarea (reparto).
  return { matcher: 'Bash|PowerShell|Write|Edit|MultiEdit|NotebookEdit', hooks: [{ type: 'command', command: `${b} --reglas ${r} --avisos-dir ${a} --reparto-dir ${p}`, timeout: 10 }] }
}

/** El motor y sus carpetas, para que lleve él todos los ganchos de Claude Code (outputSqueeze.ts). null si no está. */
export function rustHooks(bin: string | null = reglasBinary(), folder = dir): { bin: string; rules: string; notices: string; claims: string } | null {
  if (!bin || !folder) return null
  return { bin, rules: join(folder, 'reglas.json'), notices: join(folder, 'avisos'), claims: join(folder, 'reparto') }
}

/**
 * Prepara la carpeta y escribe las reglas guardadas (sin ellas, el motor usa las de fábrica). Se llama al arrancar y
 * cada vez que cambian en Ajustes; el gancho lee el archivo en cada comando, así que no hace falta reiniciar nada.
 */
export function installCommandRules(workspaceRoot: string, rules: CommandRule[] | undefined): void {
  try {
    dir = join(workspaceRoot, 'reglas')
    saved = rules
    mkdirSync(join(dir, 'avisos'), { recursive: true })
    mkdirSync(join(dir, 'reparto'), { recursive: true })
    const file = join(dir, 'reglas.json')
    if (rules === undefined) rmSync(file, { force: true })
    else writeFileSync(file, JSON.stringify({ reglas: cleanCommandRules(rules) }, null, 2), 'utf8')
    pruneOld(join(dir, 'avisos'), 7 * 24 * 3600_000)
  } catch (e) {
    console.warn('[reglas] no se pudieron preparar las reglas de comandos', e)
  }
}

/**
 * ¿Hay reglas que preguntan y un motor que las aplica? Entonces Claude Code lleva la herramienta de pedir permiso
 * aunque el agente tenga acceso completo: sin ella, en `claude -p` «preguntar» acaba en «denegar» (probado con Claude
 * Code 2.1.337, en bypassPermissions y en acceptEdits).
 */
export function rulesWantAsk(): boolean {
  return !!dir && !!reglasBinary() && rulesAsk(saved)
}

/** Las reglas de fábrica (las del motor). Vacío si el motor no está. */
export function commandRulesDefaults(): CommandRule[] {
  if (defaults) return defaults
  const bin = reglasBinary()
  if (!bin) return []
  try {
    const out = execFileSync(bin, ['--fabrica'], { encoding: 'utf8', timeout: 5000, windowsHide: true })
    defaults = cleanCommandRules((JSON.parse(out) as { reglas?: unknown }).reglas)
    return defaults
  } catch (e) {
    console.warn('[reglas] el motor no dio sus reglas de fábrica', e)
    return []
  }
}

/** Qué haría el motor con este comando, con las reglas guardadas. null si el motor no está o falla. */
export function checkCommand(command: string, shell: 'bash' | 'powershell'): CommandRuleCheck | null {
  const bin = reglasBinary()
  if (!bin || !dir) return null
  try {
    const out = execFileSync(bin, ['--reglas', join(dir, 'reglas.json'), '--consola', shell, '--comando', command.slice(0, 20000)], { encoding: 'utf8', timeout: 5000, windowsHide: true })
    const o = JSON.parse(out) as Partial<CommandRuleCheck>
    if (!o.accion) return null
    return { accion: o.accion, regla: typeof o.regla === 'number' ? o.regla : null, programa: typeof o.programa === 'string' ? o.programa : null, motivo: typeof o.motivo === 'string' ? o.motivo : '' }
  } catch (e) {
    console.warn('[reglas] el motor no pudo decidir', e)
    return null
  }
}

/** Lee y borra los avisos de una llamada (id de KYWAI_LLAMADA). Texto para el chat, o vacío. */
export function takeRuleNotices(callId: string, folder = dir): string {
  if (!folder || !/^[A-Za-z0-9_-]{1,64}$/.test(callId)) return ''
  const file = join(folder, 'avisos', `${callId}.jsonl`)
  try {
    if (!existsSync(file)) return ''
    const text = readFileSync(file, 'utf8')
    rmSync(file, { force: true })
    return ruleNoticesText(parseRuleNotices(text))
  } catch {
    return ''
  }
}

function pruneOld(folder: string, maxAgeMs: number, now = Date.now()): void {
  try {
    for (const f of readdirSync(folder)) {
      const p = join(folder, f)
      try {
        if (now - statSync(p).mtimeMs > maxAgeMs) rmSync(p, { force: true })
      } catch {
        /* otra sesión lo borró */
      }
    }
  } catch {
    /* sin carpeta */
  }
}

// ───────── Archivos asignados a cada tarea (idea de OpenCognit) ─────────
// Lo que el plan da a cada tarea en "files" es suyo mientras trabaja: si otro agente intenta escribir ahí, el motor
// (rust/reglas-comandos/src/reparto.rs) le dice que no y de quién es. Leer siempre se puede.

interface Assignment {
  tarea: string
  numero?: number
  agente: string
  archivos: string[]
}

const claims = new Map<string, { carpeta: string; tasks: Map<string, Assignment> }>()

/** El nombre del archivo de reparto de un proyecto (lo mismo que hace el motor con KYWAI_PROYECTO). */
export function claimsFileName(projectId: string): string {
  return `${projectId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80)}.json`
}

function writeClaims(projectId: string): void {
  if (!dir) return
  const file = join(dir, 'reparto', claimsFileName(projectId))
  const p = claims.get(projectId)
  try {
    if (!p || !p.tasks.size) {
      claims.delete(projectId)
      rmSync(file, { force: true })
      return
    }
    writeFileSync(file, JSON.stringify({ carpeta: p.carpeta, tareas: [...p.tasks.values()] }, null, 2), 'utf8')
  } catch (e) {
    console.warn('[reparto] no se pudo guardar el reparto de archivos', e)
  }
}

/** La tarea empieza: sus archivos («files» del plan) pasan a ser suyos hasta que acabe. Sin archivos, nada. */
export function claimTaskFiles(projectId: string, carpeta: string, task: { id: string; seq?: number; files?: string[] }, agentName: string): void {
  const archivos = (task.files ?? []).map((f) => f.trim()).filter(Boolean).slice(0, 50)
  if (!archivos.length) return
  let p = claims.get(projectId)
  if (!p) claims.set(projectId, (p = { carpeta, tasks: new Map() }))
  p.tasks.set(task.id, { tarea: task.id, ...(task.seq ? { numero: task.seq } : {}), agente: agentName, archivos })
  writeClaims(projectId)
}

/** La tarea acabó o se paró: sus archivos quedan libres. */
export function releaseTaskFiles(projectId: string, taskId: string): void {
  const p = claims.get(projectId)
  if (!p?.tasks.delete(taskId)) return
  writeClaims(projectId)
}

/** Solo para las pruebas. */
export function __setReglasForChecks(bin: string | null, folder: string): void {
  binary = bin
  dir = folder
  defaults = null
}
