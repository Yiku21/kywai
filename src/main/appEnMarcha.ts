// Pone en marcha el servidor del proyecto un momento para ver su página de verdad, con datos y todo, al juntar las partes
// de un trabajo repartido. Antes la abría suelta, sin su servidor, y se le pedía a la persona que la mirara (29 dic 2026).
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, normalize } from 'node:path'
import { agentEnv } from './agents/frontera'
import { killTree } from './agents/spawn'

const MAIN = ['server.mjs', 'server.js', 'server.cjs', 'index.mjs', 'index.js', 'app.mjs', 'app.js', 'src/server.mjs', 'src/server.js', 'src/index.mjs', 'src/index.js']
const START_TIMEOUT_MS = 8_000

const read = (file: string): string => {
  try {
    return statSync(file).size < 500_000 ? readFileSync(file, 'utf8') : ''
  } catch {
    return ''
  }
}

/**
 * El archivo de Node que arranca el servidor: el de «start» en package.json o el de siempre. Solo vale si deja elegir el
 * puerto (process.env.PORT): si no, podría chocar con algo que la persona tenga abierto.
 */
export function serverFile(dir: string): string | null {
  let start = ''
  try {
    start = String(JSON.parse(read(join(dir, 'package.json'))).scripts?.start ?? '')
  } catch {
    // Sin package.json o mal escrito: los nombres de siempre.
  }
  const named = /^\s*node\s+(?:\.\/)?([\w./-]+\.[cm]?js)\s*$/.exec(start)?.[1]
  const files = [...(named && !normalize(named).startsWith('..') && !named.startsWith('/') ? [named] : []), ...MAIN]
  return files.find((f) => existsSync(join(dir, f)) && /\benv\b[\s\S]{0,40}\bPORT\b/.test(read(join(dir, f)))) ?? null
}

function freePort(): Promise<number> {
  return new Promise((ok, ko) => {
    const s = createServer()
    s.once('error', ko)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number }
      s.close(() => ok(port))
    })
  })
}

/** La página de inicio del servidor, si responde con HTML. */
async function homePage(url: string, signal: AbortSignal): Promise<boolean | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(2_000)]) })
    await r.arrayBuffer()
    return r.ok && /text\/html/i.test(r.headers.get('content-type') ?? '')
  } catch {
    return null
  }
}

/**
 * Arranca el servidor del proyecto en un puerto libre, llama a `use` con la dirección de su página y lo cierra siempre.
 * null si no hay servidor que kywai sepa arrancar, no contesta a tiempo o su inicio no es una página.
 */
export async function withAppRunning<T>(dir: string, signal: AbortSignal, use: (url: string) => Promise<T>): Promise<T | null> {
  const file = serverFile(dir)
  if (!file || signal.aborted) return null
  const port = await freePort()
  const child = spawn('node', [file], {
    cwd: dir,
    windowsHide: true,
    detached: process.platform !== 'win32',
    // Lo que ejecuta lo acaban de escribir los agentes: como a ellos, sin las claves del equipo.
    env: { ...agentEnv(), PORT: String(port), NO_COLOR: '1' },
    stdio: 'ignore'
  })
  let gone = false
  child.once('exit', () => (gone = true))
  child.once('error', () => (gone = true))
  const url = `http://127.0.0.1:${port}/`
  try {
    const until = Date.now() + START_TIMEOUT_MS
    while (!gone && !signal.aborted && Date.now() < until) {
      const page = await homePage(url, signal)
      if (page === false) return null
      if (page) return await use(url)
      await new Promise((r) => setTimeout(r, 150))
    }
    return null
  } finally {
    if (!gone) killTree(child)
  }
}
