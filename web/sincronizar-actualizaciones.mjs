// Pone al día web/actualizaciones.json: todos los cambios de kywai desde el primer día, para la página «Actualizaciones».
//   KYWAI_CODIGO=/ruta/al/codigo node --experimental-strip-types web/sincronizar-actualizaciones.mjs
// Fuentes (todas dentro del código de la app, que no vive en este repositorio):
//   · src/shared/notasDeParche/*.ts y patchNotesAnteriores.ts: las notas de parche, en 6 idiomas (desde el 20 nov 2026).
//   · CHANGELOG.md: el registro de octubre al 13 nov 2026 (solo en español).
//   · git log: los títulos de los cambios del 14 al 19 nov (solo en español; los títulos están escritos para el usuario).
// Lo de antes del 20 nov no cambia nunca: si el código no trae su historial (clon superficial), se conserva lo que ya hay.
// Versión y día de cada nota: los del commit que la llevó a master (la versión de package.json en ese commit y la
// fecha en hora de Chicago). Así cada cambio dice en qué versión salió y el día en que llegó de verdad. Sin historial
// de git se conserva la versión que ya tenía la nota en actualizaciones.json.
// Lo lanza solo el flujo «Historial de cambios» (.github/workflows/historial-de-cambios.yml) en cada despliegue.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const SALIDA = join(AQUI, 'actualizaciones.json')
const CODIGO = process.env.KYWAI_CODIGO
if (!CODIGO || !existsSync(join(CODIGO, 'src/shared/patchNotes.ts'))) {
  console.error('Falta KYWAI_CODIGO (la carpeta del código de kywai)')
  process.exit(1)
}
const previo = existsSync(SALIDA) ? JSON.parse(readFileSync(SALIDA, 'utf8')) : { dias: [] }
const CORTE = '2026-11-20' // desde aquí hay notas de parche; antes, registro y títulos
const MESES = { octubre: 10, noviembre: 11 }
const dos = n => String(n).padStart(2, '0')

// 1. Notas de parche (6 idiomas).
const notas = []
const carpeta = join(CODIGO, 'src/shared/notasDeParche')
for (const archivo of readdirSync(carpeta).filter(f => f.endsWith('.ts'))) notas.push((await import(pathToFileURL(join(carpeta, archivo)))).default)
notas.push(...(await import(pathToFileURL(join(CODIGO, 'src/shared/patchNotesAnteriores.ts')))).NOTAS_ANTERIORES)
const TIPO = { destacado: 'd', mejora: 'm', arreglo: 'a' }

// Qué commit de master trajo cada nota (por id). Las sueltas, por el archivo; las anteriores, por su línea «id:» en patchNotes.ts.
const git = args => execFileSync('git', ['-C', CODIGO, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 })
const llegada = new Map() // id → { sha, cuando }
try {
  const CABEZA = /^@([0-9a-f]{40}) (\S+)$/
  let actual = null
  for (const linea of git(['log', 'HEAD', '--first-parent', '--diff-merges=first-parent', '--reverse', '-p', '--format=@%H %cI', '--', 'src/shared/patchNotes.ts']).split('\n')) {
    const c = CABEZA.exec(linea)
    if (c) { actual = { sha: c[1], cuando: c[2] }; continue }
    const id = /^\+\s+id: '([^']+)'/.exec(linea)
    if (id && actual && !llegada.has(id[1])) llegada.set(id[1], actual)
  }
  actual = null
  for (const linea of git(['log', 'HEAD', '--first-parent', '--diff-merges=first-parent', '--reverse', '--diff-filter=A', '--name-only', '--format=@%H %cI', '--', 'src/shared/notasDeParche']).split('\n')) {
    const c = CABEZA.exec(linea)
    if (c) { actual = { sha: c[1], cuando: c[2] }; continue }
    const archivo = /notasDeParche\/(.+)\.ts$/.exec(linea)
    if (archivo && actual && !llegada.has(archivo[1])) llegada.set(archivo[1], actual)
  }
} catch {
  console.warn('Sin historial de git: las notas conservan la versión que ya tenían')
}
const versiones = new Map()
const versionEn = sha => {
  if (!versiones.has(sha)) {
    let v = null
    try { v = JSON.parse(git(['show', `${sha}:package.json`])).version } catch {}
    versiones.set(sha, /^[1-9]\d*\.\d+\.\d+$/.test(v ?? '') ? v : null)
  }
  return versiones.get(sha)
}
const diaChicago = cuando => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(cuando))
const versionPrevia = new Map() // título en español → versión que ya tenía (para clones sin historial)
for (const dia of previo.dias) for (const e of dia.n) if (e.v && e.ti?.es) versionPrevia.set(e.ti.es, e.v)
const porDia = new Map()
const poner = (fecha, entrada) => { if (!porDia.has(fecha)) porDia.set(fecha, []); porDia.get(fecha).push(entrada) }
const vistos = new Set()
for (const n of notas) {
  if (vistos.has(n.id)) throw Error('Nota repetida: ' + n.id)
  vistos.add(n.id)
  const vino = llegada.get(n.id)
  const v = (vino && versionEn(vino.sha)) || versionPrevia.get(n.titulo.es)
  const dia = vino ? diaChicago(vino.cuando) : n.fecha
  poner(dia >= CORTE ? dia : n.fecha, { t: TIPO[n.tipo], ti: n.titulo, ...(n.texto ? { tx: n.texto } : {}), ...(n.solo ? { so: n.solo } : {}), ...(v ? { v } : {}) })
}

// 2. Antes del corte: lo que ya había (si no se puede rehacer) o el registro + el historial de git.
const antiguo = new Map()
for (const dia of previo.dias) if (dia.f < CORTE) antiguo.set(dia.f, dia.n)
const registro = join(CODIGO, 'CHANGELOG.md')
if (existsSync(registro)) {
  let fecha = null
  const nuevo = new Map()
  for (const linea of readFileSync(registro, 'utf8').split('\n')) {
    const dia = /^#{2,3} (\d{1,2}) de (octubre|noviembre) de 2026/.exec(linea)
    if (dia) { fecha = `2026-${dos(MESES[dia[2]])}-${dos(dia[1])}`; continue }
    const punto = /^- (?:`v([\d.]+)` )?(.+)$/.exec(linea)
    if (!punto || !fecha) continue
    if (!nuevo.has(fecha)) nuevo.set(fecha, [])
    nuevo.get(fecha).push({ t: 'm', ti: { es: punto[2].trim() }, ...(punto[1] ? { v: punto[1] } : {}) })
  }
  for (const [f, n] of nuevo) antiguo.set(f, n)
}
try {
  const crudo = execFileSync('git', ['-C', CODIGO, 'log', '--since=2026-11-13T23:59:00', '--until=2026-11-20T00:00:00', '--no-merges', '--format=%ad\t%s', '--date=short'], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const INTERNO = /^(\[skip\]|Merge|Revert|Pruebas?\b|Manual\b|Documentos?\b|Docs?\b|Revisión\b|AGENTS|Sincroniza)/i
  const nuevo = new Map()
  for (const linea of crudo.split('\n').filter(Boolean)) {
    const [fecha, ...resto] = linea.split('\t')
    const titulo = resto.join('\t').trim()
    if (!titulo || INTERNO.test(titulo) || fecha >= CORTE || fecha <= '2026-11-13') continue
    if (!nuevo.has(fecha)) nuevo.set(fecha, [])
    if (!nuevo.get(fecha).some(e => e.ti.es === titulo)) nuevo.get(fecha).push({ t: 'm', ti: { es: titulo } })
  }
  if (nuevo.size) for (const [f, n] of nuevo) antiguo.set(f, n)
} catch {
  console.warn('Sin historial de git: se conserva el del 14 al 19 de noviembre que ya había')
}
for (const [f, n] of antiguo) porDia.set(f, n)

// 3. Fuera: de la más nueva a la más vieja; dentro de cada día, primero lo destacado y al final los arreglos.
const ORDEN = { d: 0, m: 1, a: 2 }
// Dentro del mismo tipo, la versión más nueva primero.
const numero = v => (v ? v.split('.').reduce((s, x) => s * 10000 + Number(x), 0) : 0)
const dias = [...porDia.keys()].sort().reverse().map(f => ({ f, n: porDia.get(f).map((e, i) => [e, i]).sort((a, b) => ORDEN[a[0].t] - ORDEN[b[0].t] || numero(b[0].v) - numero(a[0].v) || a[1] - b[1]).map(p => p[0]) }))
writeFileSync(SALIDA, JSON.stringify({ dias }) + '\n')
const total = dias.reduce((s, d) => s + d.n.length, 0)
console.log(`actualizaciones.json: ${total} cambios en ${dias.length} días (${dias.at(-1).f} → ${dias[0].f})`)
