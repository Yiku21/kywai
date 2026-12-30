// «Salidas recortadas» (24 nov 2026, v1.30.42; idea de Squeez, claudioemmanuel/squeez, Apache 2.0, y de Token Optimizer;
// nada de su código está copiado aquí). Cuando un agente ejecuta algo ruidoso (instalar paquetes, compilar, pasar
// pruebas, git log…), la salida entera le llenaba el contexto: miles de líneas de progreso y de pruebas que pasan. Ahora
// kywai la recorta ANTES de que la lea: quita el progreso, las líneas repetidas y las parecidas, y deja siempre los
// errores, los avisos y el principio y el final. Lo que se omite se dice en una línea, con cómo verlo entero.
//
// Va con un pequeño programa (SQUEEZE_SCRIPT) que kywai escribe en su carpeta de datos y que se ejecuta con el propio
// kywai en modo Node (como el servidor MCP de las tareas):
// - Claude Code: un gancho PostToolUse (archivo de ajustes que se pasa con --settings). Claude Code ≥ 2.1.119 deja
//   cambiar lo que devuelve la herramienta (updatedToolOutput). Solo llega a los comandos que acaban bien: los que
//   fallan pasan por PostToolUseFailure, que no deja cambiar nada (probado con Claude Code 2.1.331).
// - Hermes: un plugin (transform_terminal_output) que kywai deja en su carpeta de plugins y que llama al mismo programa.
// El mismo programa vigila los bucles (v1.30.43, ver loopGuard en el script) y apunta lo que ahorra (v1.30.44).
//
// Si algo falla, la salida pasa tal cual: nunca se pierde un resultado por recortarlo.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { which } from './linuxDesktop'
import { olderThan } from '@shared/claudeVersion'
import { claudeSandboxSettings, isolateCommands } from './agents/aislar'
import { claudeDataFenceSettings } from './agents/frontera'

/** Lo que apunta el programa en el archivo de una llamada (una línea JSON por suceso). */
export interface SqueezeEvent {
  /** recorte: una salida recortada (antes y después, en caracteres); bucle: un aviso de bucle; parada: bloqueó una repetición. */
  k: 'recorte' | 'bucle' | 'parada'
  antes?: number
  despues?: number
}

/** Lo que ahorró una llamada, para «Uso y coste». */
export interface SqueezeTotals {
  /** Tokens que el agente no tuvo que leer (unos 4 caracteres por token). */
  trimmedTokens: number
  /** Salidas recortadas. */
  trims: number
  /** Avisos de bucle (y repeticiones bloqueadas). */
  loops: number
}

export const SQUEEZE_SCRIPT = String.raw`'use strict'
// Recortar salidas y vigilar bucles de los agentes de kywai (lo genera la app; se reescribe en cada arranque).
// Uso: claude-post <carpeta> · claude-pre <carpeta> · claude-recorte <carpeta> · filtrar <carpeta> <comando en base64> (salida por la entrada)
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const MIN_CHARS = 3000
const MAX_LINES = 150
const HEAD = 30
const TAIL = 40
const MAX_IMPORTANT = 60
const CONTEXT_AFTER = 2
const MIN_SAVING = 0.2
const BYPASS = 'kywai-entero'

// Programas (y sus órdenes) cuya salida es ruido casi siempre: instalar, compilar, probar, desplegar. Con «*», cualquier
// orden. Nunca los que listan datos que el agente necesita tal cual (npm view, pip list, docker ps, kubectl get…).
const PM = ['install', 'i', 'ci', 'add', 'update', 'upgrade', 'up', 'run', 'test', 't', 'build', 'exec', 'publish', 'rebuild', 'dlx', 'x']
const NOISY = {
  npm: PM, pnpm: PM, yarn: PM.concat(['']), bun: PM, npx: '*', bunx: '*', pip: ['install', 'download', 'wheel'], pip3: ['install', 'download', 'wheel'],
  uv: ['pip', 'sync', 'add', 'run', 'lock', 'venv', 'tool'], poetry: ['install', 'add', 'update', 'lock', 'build'], pipenv: ['install', 'sync', 'update'],
  cargo: ['build', 'test', 'check', 'clippy', 'install', 'update', 'fetch', 'b', 't', 'c'], go: ['build', 'test', 'get', 'mod', 'install', 'vet', 'generate'],
  make: '*', cmake: '*', ninja: '*', gradle: '*', gradlew: '*', mvn: '*', pytest: '*', jest: '*', vitest: '*', tsc: '*', eslint: '*',
  ruff: '*', mypy: '*', pylint: '*', xcodebuild: '*', tox: '*', nox: '*', rspec: '*', phpunit: '*', 'electron-builder': '*',
  docker: ['build', 'pull', 'push', 'compose', 'buildx'], podman: ['build', 'pull', 'push'], kubectl: ['logs', 'apply', 'rollout'],
  terraform: ['init', 'plan', 'apply', 'destroy'], helm: ['install', 'upgrade', 'dependency'], brew: ['install', 'upgrade', 'update', 'reinstall'],
  apt: ['install', 'upgrade', 'update'], 'apt-get': ['install', 'upgrade', 'update', 'dist-upgrade'], dnf: ['install', 'upgrade', 'update'],
  yum: ['install', 'update'], pacman: '*', dotnet: ['build', 'test', 'restore', 'publish'], swift: ['build', 'test'],
  flutter: ['build', 'test', 'pub'], composer: ['install', 'update', 'require'], bundle: ['install', 'update'], gem: ['install', 'update'],
  conda: ['install', 'create', 'update', 'env'], mamba: ['install', 'create', 'update'], playwright: ['test', 'install'],
  cypress: ['run'], next: ['build'], vite: ['build'], webpack: '*', turbo: ['run', 'build', 'test'], nx: ['run', 'build', 'test'],
  deno: ['test', 'install', 'compile'], mix: ['deps.get', 'compile', 'test'], rake: '*'
}
// De git, solo lo que suelta progreso o listas largas (nunca diff, show ni blame: ahí cada línea cuenta).
const GIT_NOISY = new Set(['log', 'clone', 'fetch', 'pull', 'push', 'status', 'checkout', 'switch', 'rebase', 'merge', 'gc',
  'submodule', 'lfs', 'reflog', 'shortlog', 'cherry-pick', 'am'])
// Si el comando lleva alguno de estos, el agente quiere el texto exacto: no se toca.
const EXACT = new Set(['cat', 'head', 'tail', 'sed', 'awk', 'jq', 'yq', 'diff', 'less', 'more', 'grep', 'rg', 'egrep', 'fgrep',
  'base64', 'xxd', 'od', 'hexdump', 'strings', 'echo', 'printf', 'cut', 'sort', 'uniq', 'wc', 'nl', 'tr', 'column', 'bat'])
const PREFIX = new Set(['sudo', 'time', 'env', 'nice', 'nohup', 'command', 'exec', 'xargs', 'timeout', 'stdbuf'])

function programOf(segment) {
  const words = segment.trim().split(/\s+/).filter(Boolean)
  let i = 0
  while (i < words.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i]) || PREFIX.has(words[i]) || (words[i].startsWith('-') && i > 0 && PREFIX.has(words[i - 1])))) i++
  if (i >= words.length) return null
  const prog = words[i].replace(/^.*[\\/]/, '').replace(/\.(exe|cmd|bat)$/i, '').toLowerCase()
  // «python -m pytest …» cuenta como pytest.
  if (/^python[\d.]*$|^py$/.test(prog) && words[i + 1] === '-m' && words[i + 2]) return { prog: words[i + 2].toLowerCase(), sub: (words[i + 3] || '').toLowerCase() }
  return { prog, sub: (words[i + 1] || '').toLowerCase() }
}

/** ¿Merece la pena recortar la salida de este comando? */
function worthTrimming(command) {
  if (typeof command !== 'string' || !command.trim() || command.includes(BYPASS)) return false
  let noisy = false
  for (const seg of command.split(/&&|\|\||[;|\n]/)) {
    const p = programOf(seg)
    if (!p) continue
    if (EXACT.has(p.prog)) return false
    if (p.prog === 'git') {
      if (GIT_NOISY.has(p.sub)) noisy = true
      else if (p.sub === 'diff' || p.sub === 'show' || p.sub === 'blame' || p.sub === 'grep') return false
      continue
    }
    const subs = Object.prototype.hasOwnProperty.call(NOISY, p.prog) ? NOISY[p.prog] : null
    if (subs === '*' || (subs && subs.includes(p.sub.startsWith('-') ? '' : p.sub))) noisy = true
  }
  return noisy
}

const ANSI = /\u001b\[[0-9;?]*[ -\/]*[@-~]|\u001b\][^\u0007]*(\u0007|\u001b\\)/g
const IMPORTANT = /(error|fail(ed|ure|ing)?\b|exception|traceback|panic|fatal|warn(ing)?\b|deprecat|assert|expected|received|cannot|could not|couldn't|not found|no such|denied|refused|timed? ?out|unhandled|undefined|segmentation|killed|abort|✗|✖|✘|❌|×|ERR!|\bE\d{3,}\b|\bTS\d{4}\b|\bERR_)/i
const NOISE = [
  /^\s*[\d.]+\s*%/,
  /\[[=#>\-. ]{6,}\]/,
  /^\s*(Downloading|Downloaded|Fetching|Fetched|Compiling|Resolving|Receiving objects|Resolving deltas|Unpacking objects|Counting objects|Compressing objects|Writing objects|Enumerating objects|Updating files|Collecting|Using cached|Requirement already satisfied|Preparing metadata|Building wheel|Installing collected|Progress:|Packing|Downloading crates|Locking|Adding)\b/i,
  /^remote: (Counting|Compressing|Enumerating|Total)\b/,
  /^\s*[⠀-⣿◐◓◑◒|\/\\-]\s+\S/,
  /^npm (WARN|notice) (deprecated|old lockfile|config)/,
  /^\s*idealTree|^\s*reify:/
]
const PASSING = /^\s*(✓|✔|√|PASS\b|ok \d+|ok\s+[\w.\/-]+\s|test .+ \.\.\. ok$|\[\s*OK\s*\]|.+\s(PASSED|passed)\s*(\[\s*\d+%\])?$)/

// Resúmenes de pruebas y compilaciones («Tests 600 passed», «test result: ok»…): se quedan siempre.
const SUMMARY = /^\s*(Tests?\b|Test Files|Test Suites|Suites?\b|Snapshots|Time\b|Duration|test result|Ran \d+|=+ .* =+$|Done in|Finished|Successfully|BUILD (SUCCESSFUL|FAILED)|added \d+|up to date|found \d+ vulnerabilit)/i
const keepLine = (l) => IMPORTANT.test(l) || SUMMARY.test(l)

function template(line) {
  return line.replace(/\b[0-9a-f]{7,64}\b/gi, '#').replace(/\d+/g, '#').replace(/(["'])(?:(?!\1).)*\1/g, '"…"').trim()
}

/** El texto recortado, o null si no merece la pena (o no hay nada que quitar). */
function trim(text) {
  if (typeof text !== 'string' || text.length < MIN_CHARS) return null
  const raw = text.replace(ANSI, '').split('\n').map((l) => {
    const parts = l.split('\r').filter((p) => p.trim())
    return (parts.length ? parts[parts.length - 1] : '').replace(/\s+$/, '')
  })
  // 1) Fuera el progreso y las líneas en blanco seguidas.
  const clean = []
  for (const l of raw) {
    if (!l) {
      if (clean.length && clean[clean.length - 1] !== '') clean.push('')
      continue
    }
    if (!keepLine(l) && NOISE.some((re) => re.test(l))) continue
    clean.push(l)
  }
  // 2) Repetidas, pruebas que pasan y líneas parecidas seguidas: se cuentan en vez de copiarse.
  const out = []
  let i = 0
  while (i < clean.length) {
    const l = clean[i]
    let j = i + 1
    while (j < clean.length && clean[j] === l) j++
    if (j - i > 1) {
      out.push(l + '  (×' + (j - i) + ')')
      i = j
      continue
    }
    if (PASSING.test(l) && !keepLine(l)) {
      while (j < clean.length && PASSING.test(clean[j]) && !keepLine(clean[j])) j++
      if (j - i >= 3) {
        out.push('✓ … ' + (j - i) + ' líneas correctas (pruebas o pasos que salieron bien)')
        i = j
        continue
      }
    }
    const t = template(l)
    if (t && !keepLine(l)) {
      while (j < clean.length && !keepLine(clean[j]) && template(clean[j]) === t) j++
      if (j - i >= 5) {
        out.push(clean[i], clean[i + 1], '  … ' + (j - i - 3) + ' líneas parecidas', clean[j - 1])
        i = j
        continue
      }
    }
    out.push(l)
    i++
  }
  // 3) Aún muy larga: principio, final y lo importante de en medio.
  let lines = out
  if (lines.length > MAX_LINES) {
    const keep = new Set()
    for (let k = 0; k < HEAD; k++) keep.add(k)
    for (let k = lines.length - TAIL; k < lines.length; k++) keep.add(k)
    let important = 0
    for (let k = HEAD; k < lines.length - TAIL && important < MAX_IMPORTANT; k++) {
      if (!keepLine(lines[k])) continue
      for (let c = 0; c <= CONTEXT_AFTER && k + c < lines.length; c++) keep.add(k + c)
      important++
    }
    const picked = []
    let gap = 0
    for (let k = 0; k < lines.length; k++) {
      if (keep.has(k)) {
        if (gap) picked.push('  … (' + gap + ' líneas sin errores omitidas)')
        gap = 0
        picked.push(lines[k])
      } else gap++
    }
    lines = picked
  }
  const result = lines.join('\n').replace(/^\n+|\n+$/g, '')
  if (result.length > text.length * (1 - MIN_SAVING)) return null
  return result
}

function note(before, after) {
  return '[kywai: salida recortada de ' + before + ' a ' + after + ' caracteres; quité progreso, repeticiones y líneas sin errores. ' +
    'Si te falta algo, repite el comando filtrando (grep, tail) o añade «# ' + BYPASS + '» al final para verla entera.]'
}

// ---------- Apuntar lo ahorrado ----------

function record(dir, ev) {
  try {
    if (!dir) return
    const id = (process.env.KYWAI_LLAMADA || 'hermes').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'hermes'
    const d = path.join(dir, 'llamadas')
    fs.mkdirSync(d, { recursive: true })
    fs.appendFileSync(path.join(d, id + '.jsonl'), JSON.stringify(ev) + '\n')
  } catch (_) {}
}

// ---------- Bucles (v1.30.43) ----------
// La misma llamada (herramienta y argumentos) 3 veces entre las 6 últimas, o el mismo error 3 veces seguidas: se le
// pide cambiar de enfoque. Si vuelve a atascarse, se bloquea la llamada repetida y se le pide que pare y cuente.
const REPEATS = 3
const WINDOW = 6

function sessionFile(dir, sessionId) {
  const id = String(sessionId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80)
  return id ? path.join(dir, 'sesiones', id + '.json') : null
}
function loadState(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (_) {
    return { calls: [], fails: [], warned: false, blocked: null }
  }
}
function saveState(file, st) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(st))
  } catch (_) {}
}
function callKey(tool, input) {
  let a = ''
  try {
    a = JSON.stringify(input == null ? null : input)
  } catch (_) {}
  return crypto.createHash('sha1').update(String(tool) + '\u0000' + a).digest('hex').slice(0, 16)
}
function failKey(tool, text) {
  if (typeof text !== 'string' || !text) return null
  return crypto.createHash('sha1').update(String(tool) + '\u0000' + text.slice(0, 200).replace(/\d+/g, '#')).digest('hex').slice(0, 16)
}

/** Apunta una llamada (y su error, si falló). Devuelve 'ok', 'aviso' o 'parada'. */
function loopGuard(st, key, fail) {
  st.calls = (st.calls || []).concat([key]).slice(-WINDOW)
  st.fails = fail ? (st.fails || []).concat([fail]).slice(-WINDOW) : []
  const sameCall = st.calls.filter((k) => k === key).length >= REPEATS
  const sameFail = !!fail && st.fails.length >= REPEATS && st.fails.slice(-REPEATS).every((k) => k === fail)
  if (!sameCall && !sameFail) return 'ok'
  st.calls = []
  st.fails = []
  if (st.warned) {
    st.blocked = key
    return 'parada'
  }
  st.warned = true
  return 'aviso'
}

const NUDGE = 'kywai: llevas 3 veces la misma llamada (o el mismo error) sin avanzar. No la repitas: piensa qué está fallando y prueba otro enfoque.'
const STOP = 'kywai: te has vuelto a quedar en bucle. No repitas esta llamada: para, y cuenta lo que ya tienes y qué te falta para seguir.'

// ---------- Claude Code ----------

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8')
  } catch (_) {
    return ''
  }
}

function claudePost(dir, soloRecortar) {
  let j
  try {
    j = JSON.parse(readStdin())
  } catch (_) {
    return
  }
  const ev = j.hook_event_name
  const out = { hookEventName: ev }
  let changed = false
  // Bucles: todas las herramientas.
  const file = soloRecortar ? null : sessionFile(dir, j.session_id)
  if (file) {
    const st = loadState(file)
    const failText = ev === 'PostToolUseFailure' ? String(j.error || '') : ''
    const verdict = loopGuard(st, callKey(j.tool_name, j.tool_input), failText ? failKey(j.tool_name, failText) : null)
    saveState(file, st)
    if (verdict !== 'ok') {
      out.additionalContext = verdict === 'aviso' ? NUDGE : STOP
      record(dir, { k: 'bucle' })
      changed = true
    }
  }
  // Recortar: solo Bash que acabó bien (lo que falla no se puede cambiar).
  const resp = j.tool_response
  if (ev === 'PostToolUse' && j.tool_name === 'Bash' && resp && typeof resp === 'object' && !resp.isImage &&
      worthTrimming(j.tool_input && j.tool_input.command)) {
    const stdout = typeof resp.stdout === 'string' ? resp.stdout : ''
    const stderr = typeof resp.stderr === 'string' ? resp.stderr : ''
    const before = stdout.length + stderr.length
    if (before >= MIN_CHARS) {
      const s1 = stdout.length >= 1000 ? trim(stdout) : null
      const s2 = stderr.length >= 1000 ? trim(stderr) : null
      const newOut = s1 != null ? s1 : stdout
      const newErr = s2 != null ? s2 : stderr
      const after = newOut.length + newErr.length
      if ((s1 != null || s2 != null) && after <= before * (1 - MIN_SAVING)) {
        const tag = note(before, after)
        out.updatedToolOutput = Object.assign({}, resp, newOut ? { stdout: newOut + '\n' + tag, stderr: newErr } : { stdout: newOut, stderr: newErr + '\n' + tag })
        record(dir, { k: 'recorte', antes: before, despues: after + tag.length })
        changed = true
      }
    }
  }
  if (changed) process.stdout.write(JSON.stringify({ hookSpecificOutput: out }))
}

function claudePre(dir) {
  let j
  try {
    j = JSON.parse(readStdin())
  } catch (_) {
    return
  }
  const file = sessionFile(dir, j.session_id)
  if (!file || !fs.existsSync(file)) return
  const st = loadState(file)
  if (!st.blocked || st.blocked !== callKey(j.tool_name, j.tool_input)) return
  record(dir, { k: 'parada' })
  // Solo niega (nunca aprueba nada): la llamada repetida no se hace y el motivo le llega al agente.
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: STOP } }))
}

// Claude Code 2.1.332: las órdenes de terminal que una habilidad lanza al cargarse (las «!\`…\`» de su texto) no pasan
// por los permisos. Si la habilidad viene de un servidor MCP (las de kywai, que pueden haberse instalado solas, o las
// de un servidor de otros) o de la carpeta .claude del proyecto (un repositorio clonado puede traerla), se paran: el
// agente lee la habilidad y, si una orden hace falta, la lanza él con su herramienta de terminal, que sí se ve.
const SKILL_SHELL_FROM = ['mcp', 'projectSettings']
const SKILL_SHELL_STOP = 'kywai no deja que una habilidad de un servidor MCP o del proyecto ejecute órdenes al cargarse. Si una orden de la habilidad hace falta, lánzala tú con la herramienta de terminal.'

function claudeSkill() {
  let j
  try {
    j = JSON.parse(readStdin())
  } catch (_) {
    return 0
  }
  if (!SKILL_SHELL_FROM.includes(String(j.command_source || ''))) return 0
  process.stderr.write(SKILL_SHELL_STOP)
  return 2
}

// ---------- Hermes (y cualquiera que pase la salida por la entrada) ----------

function filtrar(dir, b64) {
  let command = ''
  try {
    command = Buffer.from(String(b64 || ''), 'base64').toString('utf8')
  } catch (_) {}
  const text = readStdin()
  if (!worthTrimming(command)) return
  const small = trim(text)
  if (small == null) return
  const tag = note(text.length, small.length)
  record(dir, { k: 'recorte', antes: text.length, despues: small.length + tag.length })
  process.stdout.write(small + '\n' + tag)
}

function bucle(dir, sessionId, tool, b64) {
  // Hermes: decide antes de la llamada. 'parada' y 'aviso' bloquean la repetición con el motivo como resultado.
  const file = sessionFile(dir, sessionId || 'hermes')
  if (!file) return
  let input = ''
  try {
    input = Buffer.from(String(b64 || ''), 'base64').toString('utf8')
  } catch (_) {}
  const st = loadState(file)
  const key = callKey(tool, input)
  if (st.blocked && st.blocked === key) {
    record(dir, { k: 'parada' })
    process.stdout.write(STOP)
    return
  }
  const verdict = loopGuard(st, key, null)
  saveState(file, st)
  if (verdict === 'ok') return
  record(dir, { k: 'bucle' })
  process.stdout.write(verdict === 'aviso' ? NUDGE : STOP)
}

if (require.main === module) {
  const [mode, dir, a, b, c] = process.argv.slice(2)
  try {
    if (mode === 'claude-post') claudePost(dir, false)
    // Lo pide el motor en Rust (rust/reglas-comandos), que ya lleva los bucles.
    else if (mode === 'claude-recorte') claudePost(dir, true)
    else if (mode === 'claude-pre') claudePre(dir)
    else if (mode === 'claude-skill') process.exit(claudeSkill())
    else if (mode === 'filtrar') filtrar(dir, a)
    else if (mode === 'bucle') bucle(dir, a, b, c)
  } catch (_) {
    // Nunca rompe la herramienta: sin salida, el agente ve lo de siempre.
  }
  process.exit(0)
} else {
  module.exports = { trim, worthTrimming, loopGuard, callKey, failKey, note, claudeSkill }
}
`

let squeezeDir = ''
let scriptFile = ''
let claudeSettingsFile = ''
let claudeSkillSettingsFile = ''
/** Los mismos ajustes con la caja de arena de Claude Code encendida (agents/aislar.ts). */
let claudeSettingsIsolated = ''
let claudeSkillSettingsIsolated = ''
/** Solo la frontera de la carpeta de datos (agents/frontera.ts): para planificar y si los ganchos no se pudieron preparar. */
let claudeFenceFile = ''
let claudeFenceIsolated = ''

/** Junta los ajustes de kywai con la frontera de la carpeta de datos (sus reglas «deny» se suman a las que hubiera). */
function withFence(settings: Record<string, unknown>, isolated: boolean): Record<string, unknown> {
  const fence = claudeDataFenceSettings()
  return { ...settings, ...fence, ...(isolated ? claudeSandboxSettings() : {}) }
}

/** Carpeta donde el programa apunta lo que ahorra (vacía si no se pudo preparar). */
export function squeezeFolder(): string {
  return squeezeDir
}

/** Comillas para la orden del gancho: rutas con barras normales; si llevan algo raro, no se usa el gancho. */
function quoted(p: string): string | null {
  const s = p.replace(/\\/g, '/')
  return /["$`\n\r]/.test(s) ? null : `"${s}"`
}

/**
 * La orden que ejecuta el programa. Con Node instalado, con Node (arranca en unas decenas de milisegundos, y el gancho
 * corre en cada herramienta); si no, con el Node del núcleo.
 */
export function squeezeCommand(runtime: SqueezeRuntime, script: string, mode: string, dir: string): string | null {
  const s = quoted(script)
  const d = quoted(dir)
  if (!s || !d) return null
  if (runtime.node) {
    const n = quoted(runtime.node)
    if (n) return `${n} ${s} ${mode} ${d}`
  }
  const e = quoted(runtime.execPath)
  return e ? `${e} ${s} ${mode} ${d}` : null
}

/** Con qué se ejecuta el programa: Node si está instalado; si no, el del núcleo. */
export interface SqueezeRuntime {
  execPath: string
  node?: string | null
}

export function squeezeRuntime(): SqueezeRuntime {
  return { execPath: process.execPath, node: which(process.platform === 'win32' ? 'node.exe' : 'node') }
}

/**
 * Los ajustes de Claude Code con los dos ganchos (recortar y bucles) y, si el motor está, el de las reglas de comandos
 * (reglasComandos.ts), que va en el mismo PreToolUse: Claude Code solo admite un archivo de ajustes por llamada.
 */
export function claudeSqueezeSettings(runtime: SqueezeRuntime, script: string, dir: string, rulesHook: Record<string, unknown> | null = null): Record<string, unknown> | null {
  const post = squeezeCommand(runtime, script, 'claude-post', dir)
  const pre = squeezeCommand(runtime, script, 'claude-pre', dir)
  if (!post || !pre) return null
  const hook = (command: string) => [{ matcher: '*', hooks: [{ type: 'command', command, timeout: 10 }] }]
  return { hooks: { PreToolUse: [...hook(pre), ...(rulesHook ? [rulesHook] : [])], PostToolUse: hook(post), PostToolUseFailure: hook(post) } }
}

/**
 * Los mismos ajustes con el gancho PreSkillShellCommand (outputSqueeze: claudeSkill). Solo para Claude Code ≥ 2.1.332:
 * las versiones anteriores no lo conocen y, si un archivo de ajustes lo nombra, abren un aviso al empezar.
 */
export const CLAUDE_SKILL_HOOK_VERSION = '2.1.332'
export function claudeSkillSettings(runtime: SqueezeRuntime, script: string, dir: string, rulesHook: Record<string, unknown> | null = null, rust: RustHooks | null = null): Record<string, unknown> | null {
  const base = claudeSqueezeSettings(runtime, script, dir, rulesHook)
  const skill = squeezeCommand(runtime, script, 'claude-skill', dir)
  if (!base || !skill) return base
  return { hooks: { ...(rust ? rustHookSettings(rust, runtime, script, dir) : (base.hooks as Record<string, unknown>)), PreSkillShellCommand: [{ matcher: '*', hooks: [{ type: 'command', command: skill, timeout: 10 }] }] } }
}

/** El motor en Rust (`kywai-reglas`) y las carpetas que mira: con él, los ganchos no arrancan Node en cada herramienta. */
export interface RustHooks {
  bin: string
  rules: string
  notices: string
  claims: string
}

/**
 * Los mismos ganchos con el motor en Rust: uno antes (bucles, archivos de otra tarea y reglas de comandos) y uno después
 * (bucles, y el programa de recortar solo si la salida es larga). Va sin consola de por medio (`args`), que en Windows
 * ahorra abrir Git Bash cada vez. Solo para Claude Code ≥ 2.1.139: las anteriores no conocen `args` y lanzarían el
 * motor sin sus reglas; por eso va en los ajustes de la 2.1.332 (CLAUDE_SKILL_HOOK_VERSION).
 */
export function rustHookSettings(rust: RustHooks, runtime: SqueezeRuntime, script: string, dir: string): Record<string, unknown> {
  const hook = (args: string[]) => [{ matcher: '*', hooks: [{ type: 'command', command: rust.bin, args, timeout: 10 }] }]
  const pre = hook(['--gancho', 'antes', '--reglas', rust.rules, '--avisos-dir', rust.notices, '--reparto-dir', rust.claims, '--ahorro-dir', dir])
  const post = hook(['--gancho', 'despues', '--ahorro-dir', dir, '--recortar-con', runtime.node ?? runtime.execPath, '--recortar', script])
  return { PreToolUse: pre, PostToolUse: post, PostToolUseFailure: post }
}

let rustEngine: RustHooks | null = null
/** El motor en Rust que llevará los ganchos (index.ts, antes de installSqueeze). null: siguen los de Node. */
export function useRustHooks(rust: RustHooks | null): void {
  rustEngine = rust
}

/** Escribe el programa y los ajustes de Claude Code. Si algo falla, los agentes trabajan como antes. */
export function installSqueeze(workspaceRoot: string, runtime: SqueezeRuntime = squeezeRuntime(), rulesHook: Record<string, unknown> | null = null, rust: RustHooks | null = rustEngine): void {
  try {
    const dir = join(workspaceRoot, 'ahorro')
    mkdirSync(join(dir, 'llamadas'), { recursive: true })
    const script = join(dir, 'kywai-ahorro.cjs')
    writeFileSync(script, SQUEEZE_SCRIPT, 'utf8')
    pruneOld(join(dir, 'sesiones'), 2 * 24 * 3600_000)
    pruneOld(join(dir, 'llamadas'), 7 * 24 * 3600_000)
    const settings = claudeSqueezeSettings(runtime, script, dir, rulesHook)
    const file = join(dir, 'claude-ajustes.json')
    const fileIso = join(dir, 'claude-ajustes-aislado.json')
    if (settings) {
      writeFileSync(file, JSON.stringify(withFence(settings, false), null, 2), 'utf8')
      writeFileSync(fileIso, JSON.stringify(withFence(settings, true), null, 2), 'utf8')
    }
    const withSkill = claudeSkillSettings(runtime, script, dir, rulesHook, rust)
    const skillFile = join(dir, 'claude-ajustes-habilidades.json')
    const skillFileIso = join(dir, 'claude-ajustes-habilidades-aislado.json')
    if (withSkill) {
      writeFileSync(skillFile, JSON.stringify(withFence(withSkill, false), null, 2), 'utf8')
      writeFileSync(skillFileIso, JSON.stringify(withFence(withSkill, true), null, 2), 'utf8')
    }
    claudeSettingsIsolated = settings ? fileIso : ''
    claudeSkillSettingsIsolated = withSkill ? skillFileIso : ''
    squeezeDir = dir
    scriptFile = script
    claudeSettingsFile = settings ? file : ''
    claudeSkillSettingsFile = withSkill ? skillFile : ''
  } catch (e) {
    console.warn('[ahorro] no se pudo preparar el recorte de salidas', e)
  }
  installFence(join(workspaceRoot, 'ahorro'))
}

/** Los ajustes con solo la frontera de la carpeta de datos (con y sin caja de arena). */
function installFence(dir: string): void {
  try {
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'claude-frontera.json')
    const fileIso = join(dir, 'claude-frontera-aislado.json')
    writeFileSync(file, JSON.stringify(withFence({}, false), null, 2), 'utf8')
    writeFileSync(fileIso, JSON.stringify(withFence({}, true), null, 2), 'utf8')
    claudeFenceFile = file
    claudeFenceIsolated = fileIso
  } catch (e) {
    console.warn('[frontera] no se pudieron escribir los ajustes de Claude', e)
  }
}

/** El programa (para el plugin de Hermes). */
export function squeezeScript(): string {
  return scriptFile
}

/**
 * Los ajustes para `claude --settings` (vacío si no hay). Con la versión de Claude Code y si es la 2.1.332 o
 * posterior, los que llevan también el gancho de las habilidades.
 */
export function hasSkillSettings(): boolean {
  return !!claudeSkillSettingsFile
}
export function claudeSqueezeSettingsFile(version?: string | null, isolated = isolateCommands()): string {
  if (version && claudeSkillSettingsFile && !olderThan(version, CLAUDE_SKILL_HOOK_VERSION)) return (isolated && claudeSkillSettingsIsolated) || claudeSkillSettingsFile
  return (isolated && claudeSettingsIsolated) || claudeSettingsFile
}

/** Solo la frontera de la carpeta de datos: Claude al planificar o revisar, y al trabajar si los ganchos no están. */
export function claudeFenceSettingsFile(isolated = isolateCommands()): string {
  return (isolated && claudeFenceIsolated) || claudeFenceFile
}

function pruneOld(dir: string, maxAgeMs: number, now = Date.now()): void {
  try {
    if (!existsSync(dir)) return
    for (const f of readdirSync(dir)) {
      const p = join(dir, f)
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

/** Suma lo apuntado en unas líneas JSON. */
export function totalsOf(text: string): SqueezeTotals {
  const t: SqueezeTotals = { trimmedTokens: 0, trims: 0, loops: 0 }
  let chars = 0
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    try {
      const e = JSON.parse(line) as SqueezeEvent
      if (e.k === 'recorte' && typeof e.antes === 'number' && typeof e.despues === 'number' && e.antes > e.despues) {
        chars += e.antes - e.despues
        t.trims++
      } else if (e.k === 'bucle' || e.k === 'parada') t.loops++
    } catch {
      /* línea rota */
    }
  }
  t.trimmedTokens = Math.round(chars / 4)
  return t
}

/** Lee y borra lo apuntado para una llamada (id de KYWAI_LLAMADA, o «hermes»). Nada si no hay. */
export function takeSqueezeTotals(id: string, dir = squeezeDir): SqueezeTotals | null {
  if (!dir || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null
  const file = join(dir, 'llamadas', `${id}.jsonl`)
  try {
    if (!existsSync(file)) return null
    const text = readFileSync(file, 'utf8')
    rmSync(file, { force: true })
    const t = totalsOf(text)
    return t.trims || t.loops ? t : null
  } catch {
    return null
  }
}
