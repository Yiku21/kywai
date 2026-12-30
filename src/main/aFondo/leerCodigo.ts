// Lo que «Investigación» sabe de un código sin preguntar a ningún agente: qué archivos hay, cuántas líneas tienen y cuáles usan
// a cuáles (por sus import, require, include…). Con eso salen el índice, el mapa y el material de cada página.
import { execFile } from 'node:child_process'
import { promises as fsp } from 'node:fs'
import { extname, join, posix, relative, resolve, sep } from 'node:path'
import { isCodePath } from '../projectMap'
import { esPrivada } from '../rutasPrivadas'

export interface ArchivoLeido {
  ruta: string
  lineas: number
  codigo: boolean
  /** Rutas de los archivos de este código que usa. */
  usa: string[]
}

/** Tope de archivos: con más, el resto no se mira (y el mapa seguiría sin caber en una pantalla). */
export const MAX_ARCHIVOS = 8000
const MAX_BYTES = 1024 * 1024
export const SALTAR = new Set(['node_modules', 'dist', 'build', 'out', 'release', 'target', 'coverage', 'vendor', '__pycache__', 'venv', 'graphify-out', 'Pods', 'DerivedData'])
const TEXTO = new Set(['md', 'mdx', 'rst', 'txt', 'json', 'jsonc', 'yml', 'yaml', 'toml', 'ini', 'cfg', 'xml', 'html', 'css', 'scss', 'sass', 'less', 'gradle', 'properties', 'proto', 'graphql', 'gql', 'prisma', 'cmake', 'mk', 'bat', 'cmd', 'plist', 'ino', 'csproj', 'sln', 'astro', 'ipynb', 'csv'])
const SIN_EXTENSION = /^(dockerfile|makefile|rakefile|gemfile|procfile|justfile|readme|license|cmakelists\.txt)$/i
const RUIDO = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|cargo\.lock|composer\.lock|gemfile\.lock|go\.sum)$|\.min\.(js|css)$|\.(map|snap)$/i
/** Nunca se leen ni se mandan a un agente: suelen llevar claves. */
const CLAVES = /(^|\/)(\.env(\.(?!example$|sample$|template$)[^/]*)?|\.npmrc|\.netrc|\.pypirc|id_(rsa|dsa|ecdsa|ed25519)[^/]*|[^/]*\.(pem|key|p12|pfx|jks|keystore|kdbx)|credentials(\.json)?|service-account[^/]*\.json|secrets?\.(json|ya?ml|toml))$/i

/** ¿Vale este archivo para explicarlo? (texto, sin claves ni archivos generados). */
export function sirve(ruta: string): boolean {
  if (CLAVES.test(ruta) || RUIDO.test(ruta)) return false
  const nombre = posix.basename(ruta)
  return isCodePath(ruta) || TEXTO.has(extname(nombre).slice(1).toLowerCase()) || SIN_EXTENSION.test(nombre)
}

function git(args: string[], cwd: string): Promise<string | null> {
  return new Promise((done) =>
    execFile('git', ['-c', 'core.fsmonitor=false', ...args], { cwd, timeout: 30_000, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (e, out) => done(e ? null : out))
  )
}

/** El commit de la carpeta (corto), o undefined si no es de git. */
export async function commitDe(raiz: string): Promise<string | undefined> {
  return (await git(['rev-parse', '--short', 'HEAD'], raiz))?.trim() || undefined
}

async function listar(raiz: string): Promise<string[]> {
  // Con git se respeta su .gitignore; sin él, se recorre la carpeta saltando lo que no es del proyecto.
  const deGit = await git(['ls-files', '-co', '--exclude-standard', '-z'], raiz)
  if (deGit) return [...new Set(deGit.split('\0'))].filter((r) => r && !r.split('/').slice(0, -1).some((p) => SALTAR.has(p)))
  const out: string[] = []
  const ver = async (dir: string): Promise<void> => {
    const entradas = await fsp.readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const e of entradas) {
      if (out.length >= MAX_ARCHIVOS * 3) return
      if (e.isDirectory()) {
        if (!e.name.startsWith('.') && !SALTAR.has(e.name)) await ver(join(dir, e.name))
      } else if (e.isFile()) out.push(relative(raiz, join(dir, e.name)).split(sep).join('/'))
    }
  }
  await ver(raiz)
  return out
}

/**
 * El texto de un archivo de dentro de la raíz, o null. Un enlace simbólico que apunte fuera no se sigue: un repositorio
 * ajeno podría traer uno a tus claves.
 */
export async function leerTexto(raiz: string, ruta: string): Promise<string | null> {
  if (!sirve(ruta)) return null
  try {
    const base = await fsp.realpath(raiz)
    const real = await fsp.realpath(resolve(base, ruta))
    if (!real.startsWith(base.endsWith(sep) ? base : base + sep)) return null
    // Lo privado de kywai (claves, código de acceso) tampoco, aunque se pida explicar su carpeta de datos o la que la contiene.
    if (esPrivada(real)) return null
    const st = await fsp.stat(real)
    if (!st.isFile() || st.size > MAX_BYTES) return null
    const texto = await fsp.readFile(real, 'utf8')
    return texto.includes('\0') ? null : texto.replace(/\r\n?/g, '\n')
  } catch {
    return null
  }
}

export const contarLineas = (texto: string): number => (texto ? texto.split('\n').length - (texto.endsWith('\n') ? 1 : 0) : 0)

/** Lee la carpeta entera (o solo un archivo) y saca quién usa a quién. */
export async function leerCodigo(raiz: string, solo?: string): Promise<ArchivoLeido[]> {
  const rutas = (solo ? [solo] : await listar(raiz)).filter(sirve).sort().slice(0, MAX_ARCHIVOS)
  const textos = new Map<string, string>()
  for (let i = 0; i < rutas.length; i += 64) {
    await Promise.all(
      rutas.slice(i, i + 64).map(async (r) => {
        const x = await leerTexto(raiz, r)
        if (x !== null) textos.set(r, x)
      })
    )
  }
  const usa = enlazar(textos)
  return rutas.flatMap((ruta) => {
    const x = textos.get(ruta)
    return x === undefined ? [] : [{ ruta, lineas: contarLineas(x), codigo: isCodePath(ruta), usa: usa.get(ruta) ?? [] }]
  })
}

// --- Quién usa a quién -------------------------------------------------------------------------------------------

const JS = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts|vue|svelte|astro)$/i
const JS_EXT = ['.ts', '.tsx', '.d.ts', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.vue', '.svelte', '.astro', '.json', '.css', '.scss']
const JS_IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"\n]+)['"]/g

/** Un JSON con comentarios y comas de más (los tsconfig). */
function jsonLaxo(texto: string): Record<string, unknown> {
  const limpio = texto.replace(/("(?:[^"\\\n]|\\.)*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_t, cadena?: string) => cadena ?? '').replace(/,(\s*[}\]])/g, '$1')
  try {
    const v = JSON.parse(limpio) as unknown
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Para cada archivo, los demás que nombra en sus import. Solo lo que se puede resolver a un archivo de aquí. */
export function enlazar(textos: Map<string, string>): Map<string, string[]> {
  const hay = (r: string): string | undefined => (textos.has(r) ? r : undefined)
  const norm = (...p: string[]): string => {
    const x = posix.normalize(posix.join(...p))
    return x === '.' ? '' : x
  }

  const alias: { desde: string; patron: string; destinos: string[] }[] = []
  const paquetes: { nombre: string; dir: string }[] = []
  const modulosGo: { nombre: string; dir: string }[] = []
  const porClase = new Map<string, string>()
  const porCola = new Map<string, string | null>()
  const primeroGo = new Map<string, string>()
  for (const [ruta, texto] of textos) {
    const dir = posix.dirname(ruta)
    const nombre = posix.basename(ruta)
    if (/^tsconfig.*\.json$|^jsconfig\.json$/.test(nombre)) {
      const c = jsonLaxo(texto).compilerOptions as { baseUrl?: unknown; paths?: unknown } | undefined
      const base = norm(dir, typeof c?.baseUrl === 'string' ? c.baseUrl : '.')
      if (c?.paths && typeof c.paths === 'object')
        for (const [patron, destinos] of Object.entries(c.paths as Record<string, unknown>))
          if (Array.isArray(destinos)) alias.push({ desde: dir === '.' ? '' : `${dir}/`, patron, destinos: destinos.filter((d): d is string => typeof d === 'string').map((d) => norm(base, d)) })
    } else if (nombre === 'package.json') {
      const n = jsonLaxo(texto).name
      if (typeof n === 'string' && n && dir !== '.') paquetes.push({ nombre: n, dir })
    } else if (nombre === 'go.mod') {
      const m = /^module\s+(\S+)/m.exec(texto)
      if (m) modulosGo.push({ nombre: m[1], dir: dir === '.' ? '' : dir })
    } else if (/\.(java|kt|scala)$/.test(ruta)) {
      const p = /^\s*package\s+([\w.]+)/m.exec(texto)?.[1]
      if (p) porClase.set(`${p}.${nombre.replace(/\.\w+$/, '')}`, ruta)
    } else if (/\.go$/.test(ruta) && !/_test\.go$/.test(ruta) && !primeroGo.has(dir)) primeroGo.set(dir, ruta)
    if (/\.(h|hh|hpp|hxx|inc|ino|c|cc|cpp)$/.test(ruta)) porCola.set(nombre, porCola.has(nombre) ? null : ruta)
  }
  // El alias más concreto primero («@/lib/*» antes que «@/*»), y el tsconfig más cercano antes que el de la raíz.
  alias.sort((a, b) => b.desde.length - a.desde.length || b.patron.length - a.patron.length)
  paquetes.sort((a, b) => b.nombre.length - a.nombre.length)

  const js = (base: string): string | undefined => {
    if (hay(base)) return base
    for (const e of JS_EXT) if (hay(base + e)) return base + e
    // En TypeScript con módulos de Node se escribe «./x.js» y el archivo es x.ts.
    const sin = base.replace(/\.(m|c)?jsx?$/, '')
    if (sin !== base) for (const e of ['.ts', '.tsx', '.mts', '.cts']) if (hay(sin + e)) return sin + e
    for (const e of JS_EXT) if (hay(norm(base, `index${e}`))) return norm(base, `index${e}`)
    return undefined
  }
  const resolverJs = (de: string, ref: string): string | undefined => {
    const x = ref.replace(/[?#].*$/, '')
    if (x.startsWith('.')) return js(norm(posix.dirname(de), x))
    for (const a of alias) {
      if (!de.startsWith(a.desde)) continue
      const [ini, fin] = a.patron.split('*')
      const comodin = a.patron.includes('*')
      if (comodin ? !x.startsWith(ini) || !x.endsWith(fin ?? '') : x !== a.patron) continue
      const medio = comodin ? x.slice(ini.length, x.length - (fin ?? '').length) : ''
      for (const d of a.destinos) {
        const r = js(norm(d.replace('*', medio)))
        if (r) return r
      }
    }
    const p = paquetes.find((q) => x === q.nombre || x.startsWith(`${q.nombre}/`))
    if (!p) return undefined
    const resto = x.slice(p.nombre.length + 1)
    return resto ? (js(norm(p.dir, resto)) ?? js(norm(p.dir, 'src', resto))) : (js(norm(p.dir, 'src')) ?? js(p.dir) ?? hay(`${p.dir}/package.json`))
  }
  const python = (base: string): string | undefined => hay(`${base}.py`) ?? hay(`${base}/__init__.py`)

  const refs = (ruta: string, x: string): (string | undefined)[] => {
    const dir = posix.dirname(ruta)
    const de = dir === '.' ? '' : dir
    const todos = (re: RegExp): string[] => [...x.matchAll(re)].map((m) => m[1])
    // Sin import: páginas que cargan sus <script> y extensiones o workers que nombran el archivo entre comillas.
    const nombrados = (re: RegExp): (string | undefined)[] => todos(re).map((r) => hay(norm(de, r)) ?? hay(r))
    if (JS.test(ruta)) return [...todos(JS_IMPORT).map((r) => resolverJs(ruta, r)), ...nombrados(/['"`]([\w./-]+\.(?:m?js|html))['"`]/g)]
    if (/\.html?$/.test(ruta)) return nombrados(/\b(?:src|href)\s*=\s*["']([^"'?#]+)/g)
    if (/\.(css|scss|sass|less)$/.test(ruta)) return todos(/@(?:import|use)\s+(?:url\()?['"]([^'"]+)['"]/g).map((r) => js(norm(de, r)))
    if (/\.py$/.test(ruta)) {
      // Las carpetas de encima, de la más cercana a la raíz: el paquete puede colgar de cualquiera («src/», «backend/»…).
      const encima = [de]
      for (let d = de; d; ) encima.push((d = posix.dirname(d) === '.' ? '' : posix.dirname(d)))
      const buscar = (mod: string): string | undefined => {
        const p = mod.replace(/\./g, '/')
        for (const d of [...encima, 'src']) {
          const r = python(norm(d, p))
          if (r) return r
        }
        return undefined
      }
      const out = todos(/^[ \t]*import[ \t]+([\w.]+)/gm).map(buscar)
      for (const m of x.matchAll(/^[ \t]*from[ \t]+(\.*)([\w.]*)[ \t]+import[ \t]+(\([^)]*\)|[^\n#]+)/gm)) {
        const nombres = m[3].replace(/[()\\]/g, ' ').split(',').map((n) => n.trim().split(/\s+/)[0]).filter((n) => /^\w+$/.test(n))
        const base = m[1] ? norm(de, '../'.repeat(m[1].length - 1), m[2].replace(/\./g, '/')) : ''
        const hijos = nombres.map((n) => (m[1] ? python(norm(base, n)) : buscar(`${m[2]}.${n}`))).filter(Boolean)
        out.push(...(hijos.length ? hijos : [m[1] ? python(base) : buscar(m[2])]))
      }
      return out
    }
    if (/\.go$/.test(ruta))
      return todos(/"([^"\n]+\/[^"\n]+)"/g).map((r) => {
        const m = modulosGo.find((g) => r === g.nombre || r.startsWith(`${g.nombre}/`))
        return m && primeroGo.get(norm(m.dir, r.slice(m.nombre.length + 1) || '.') || '.')
      })
    if (/\.rs$/.test(ruta)) {
      const propio = /^(mod|lib|main)\.rs$/.test(posix.basename(ruta)) ? de : ruta.replace(/\.rs$/, '')
      const crate = /^(.*?\/)?src\//.exec(ruta)?.[0] ?? (de && `${de}/`)
      const rust = (base: string): string | undefined => hay(`${base}.rs`) ?? hay(`${base}/mod.rs`)
      return [
        ...todos(/^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/gm).map((m) => rust(norm(propio, m))),
        ...todos(/\bcrate::([\w:]+)/g).map((p) => {
          const partes = p.split('::').filter(Boolean)
          for (let n = partes.length; n > 0; n--) {
            const r = rust(norm(crate, partes.slice(0, n).join('/')))
            if (r) return r
          }
          return undefined
        })
      ]
    }
    if (/\.(java|kt|kts|scala)$/.test(ruta)) return todos(/^\s*import\s+(?:static\s+)?([\w.]+)/gm).map((c) => porClase.get(c) ?? porClase.get(c.replace(/\.\w+$/, '')))
    if (/\.(c|h|cc|cpp|hpp|hh|hxx|ino|m|mm)$/.test(ruta)) return todos(/^\s*#\s*(?:include|import)\s+"([^"]+)"/gm).map((r) => hay(norm(de, r)) ?? porCola.get(posix.basename(r)) ?? undefined)
    if (/\.rb$/.test(ruta)) return todos(/^\s*require_relative\s+['"]([^'"]+)['"]/gm).map((r) => hay(norm(de, r)) ?? hay(norm(de, `${r}.rb`)))
    if (/\.php$/.test(ruta)) return todos(/\b(?:require|include)(?:_once)?\s*\(?\s*(?:__DIR__\s*\.\s*)?['"]\/?([^'"]+)['"]/g).map((r) => hay(norm(de, r)))
    if (/\.dart$/.test(ruta)) return todos(/^\s*(?:import|export|part)\s+['"]([^'"]+)['"]/gm).map((r) => (r.startsWith('package:') ? hay(norm('lib', r.replace(/^package:[^/]+\//, ''))) : hay(norm(de, r))))
    if (/\.(sh|bash)$/.test(ruta)) return todos(/^\s*(?:source|\.)\s+["']?(?:\$\{?\w+\}?\/)?([\w./-]+)/gm).map((r) => hay(norm(de, r)))
    return []
  }

  const out = new Map<string, string[]>()
  for (const [ruta, x] of textos) {
    const v = [...new Set(refs(ruta, x))].filter((r): r is string => !!r && r !== ruta)
    if (v.length) out.set(ruta, v)
  }
  return out
}
