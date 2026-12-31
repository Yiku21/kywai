// Lo común de las pruebas de pantalla de kywai: abrir la app compilada (out/) como la abre la ventana de escritorio (el
// núcleo en Node, sin pantalla, y su interfaz en un navegador) en una carpeta de datos vacía y sin agentes reales,
// recoger los errores de su consola y dejar una captura si algo falla.
//   npm run build && npx playwright-core install chromium
// El navegador es el Chromium de Playwright; KYWAI_CHROMIUM=<ruta> usa otro.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = join(AQUI, '..', '..')
export const CAPTURAS = join(AQUI, 'capturas')
// Mensajes de consola que no son fallos de kywai (Chromium sin GPU en la máquina de pruebas).
export const RUIDO = [/GPU|WebGL|gl_|Autofill\./i]

// Los núcleos que ha abierto esta prueba y siguen vivos. Al salir de la prueba, por lo que sea (acaba, falla, la cancela
// GitHub o se pasa de tiempo), se cierran a la fuerza. Además el núcleo se cierra solo si este proceso muere sin avisar
// (KYWAI_PRUEBA_PADRE, ver src/main/modoPrueba.ts).
const vivos = new Set()
function matarTodos() {
  for (const nucleo of vivos) { try { nucleo.kill('SIGKILL') } catch {} }
  vivos.clear()
}
process.on('exit', matarTodos)
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(senal, () => { matarTodos(); process.exit(128 + ({ SIGHUP: 1, SIGINT: 2, SIGTERM: 15 })[senal]) })
}

const puertoLibre = () => new Promise((listo, mal) => {
  const s = createServer()
  s.once('error', mal)
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => listo(port)) })
})

/** Para el núcleo por las buenas (guarda lo pendiente); si en 20 s sigue vivo, a la fuerza. */
async function pararNucleo(nucleo) {
  if (nucleo.exitCode === null && nucleo.signalCode === null) {
    const muerto = new Promise((listo) => nucleo.once('exit', listo))
    nucleo.kill('SIGTERM')
    const reloj = setTimeout(() => nucleo.kill('SIGKILL'), 20_000)
    await muerto
    clearTimeout(reloj)
  }
  vivos.delete(nucleo)
}

/** Cierra la app: la ventana y luego el núcleo, como hace la ventana de escritorio. */
export async function cerrar(app) {
  if (!app) return
  await app.navegador?.close().catch(() => {})
  await pararNucleo(app.nucleo)
}

/**
 * Una carpeta de datos nueva. La app compilada guarda parte de sus datos en <carpeta de la app>/workspace: para empezar
 * de cero sin tocar el repo, se abre una «copia» hecha de enlaces a todo menos workspace/, dentro de una carpeta
 * temporal. Devuelve la carpeta y cómo borrarla al acabar.
 */
export function casaNueva() {
  const casa = mkdtempSync(join(tmpdir(), 'kywai-app-'))
  const copia = join(casa, 'app')
  mkdirSync(copia)
  for (const nombre of readdirSync(RAIZ)) {
    if (!['workspace', '.git', 'scripts'].includes(nombre)) symlinkSync(join(RAIZ, nombre), join(copia, nombre), 'junction')
  }
  return { casa, copia, borrar: () => { try { rmSync(casa, { recursive: true, force: true, maxRetries: 5 }) } catch {} } }
}

/** Arranca el núcleo como src-tauri/src/lib.rs y espera a que deje su código de acceso y conteste. */
async function arrancarNucleo({ casa, copia }, puerto) {
  const datos = join(casa, 'datos')
  let salida = ''
  const nucleo = spawn(process.execPath, [join(RAIZ, 'out', 'nucleo', 'index.js'), '--headless'], {
    cwd: copia,
    stdio: ['ignore', 'pipe', 'pipe'],
    // PATH sin los CLIs de agentes que pueda tener la máquina (claude, codex…): la prueba no debe usar cuentas reales.
    env: { ...process.env, PATH: process.platform === 'win32' ? process.env.PATH : '/usr/bin:/bin', HOME: casa, XDG_CONFIG_HOME: join(casa, '.config'), APPDATA: join(casa, 'AppData'), KYWAI_TAURI: '1', KYWAI_HEADLESS: '1', KYWAI_REPO: copia, KYWAI_PUERTO: String(puerto), KYWAI_APPDATA_PRUEBAS: datos, LANG: 'es_ES.UTF-8', KYWAI_PRUEBA_PADRE: String(process.pid) }
  })
  vivos.add(nucleo)
  const apuntar = (b) => { salida = (salida + b).slice(-4000) }
  nucleo.stdout.on('data', apuntar)
  nucleo.stderr.on('data', apuntar)
  const acceso = join(datos, 'AI Cowork', 'acceso-servidor.txt')
  const url = `http://127.0.0.1:${puerto}/`
  for (const fin = Date.now() + 90_000; Date.now() < fin;) {
    if (nucleo.exitCode !== null || nucleo.signalCode !== null) break
    if (existsSync(acceso) && await fetch(url).then(() => true, () => false)) return { nucleo, entrada: `${url}?t=${readFileSync(acceso, 'utf8').trim()}` }
    await new Promise((r) => setTimeout(r, 200))
  }
  await pararNucleo(nucleo)
  throw new Error('El núcleo no arrancó. Lo último que dijo:\n' + salida)
}

/**
 * Arranca el núcleo en el puerto de `sitio`. La primera vez se busca uno libre, pero otro programa de la máquina de pruebas
 * puede quedárselo antes de que el núcleo lo abra: entonces se prueba con otro. Cuando el sitio ya abrió una vez, su puerto
 * no cambia (la dirección guarda lo que recuerda la interfaz) y encontrarlo ocupado sí es un fallo.
 */
async function arrancarEnPuertoLibre(sitio) {
  if (sitio.puerto) return arrancarNucleo(sitio, sitio.puerto)
  for (let intento = 1; ; intento++) {
    const puerto = await puertoLibre()
    try {
      const abierto = await arrancarNucleo(sitio, puerto)
      sitio.puerto = puerto
      return abierto
    } catch (error) {
      if (intento === 3 || !error.message.includes('EADDRINUSE')) throw error
    }
  }
}

/**
 * Abre la app con la carpeta de datos de `sitio` (lo que devuelve casaNueva). `opciones` son argumentos de más para
 * Chromium (por ejemplo, para probar un equipo que no puede abrir el 3D). Devuelve la app, la ventana y los errores
 * que salgan en ella: `errores` (consola y excepciones, sin el ruido de la tarjeta gráfica) y `excepciones` (solo lo
 * que nadie recogió). Al volver a abrirla en el mismo sitio, la dirección y el perfil del navegador son los mismos,
 * como en la ventana de escritorio: lo que la interfaz guarda en este equipo sigue ahí.
 */
export async function abrir(sitio, opciones = []) {
  const { nucleo, entrada } = await arrancarEnPuertoLibre(sitio)
  const app = { nucleo, navegador: null }
  try {
    app.navegador = await chromium.launchPersistentContext(join(sitio.casa, 'perfil'), {
      ...(process.env.KYWAI_CHROMIUM ? { executablePath: process.env.KYWAI_CHROMIUM } : { channel: 'chromium' }),
      headless: true, args: opciones, locale: 'es-ES', viewport: { width: 1400, height: 850 }
    })
    const ventana = app.navegador.pages()[0] ?? await app.navegador.newPage()
    const errores = []
    const excepciones = []
    ventana.on('pageerror', (e) => { excepciones.push(e.message); errores.push(e.message) })
    ventana.on('console', (m) => { if (m.type() === 'error' && !RUIDO.some((r) => r.test(m.text()))) errores.push(m.text()) })
    await ventana.goto(entrada, { waitUntil: 'domcontentloaded' })
    return { app, ventana, errores, excepciones }
  } catch (error) {
    // Arrancó pero no llegó a enseñar la ventana: nadie más tiene la app para cerrarla.
    await cerrar(app)
    throw error
  }
}

/** Corre `cuerpo`; si falla deja una captura. Siempre cierra la app (la siguiente usa el mismo puerto y la misma carpeta). */
export async function conCaptura(nombre, abierta, cuerpo) {
  try {
    await cuerpo()
  } catch (error) {
    mkdirSync(CAPTURAS, { recursive: true })
    await abierta()?.ventana?.screenshot({ path: join(CAPTURAS, nombre + '.png') }).catch(() => {})
    throw error
  } finally {
    await cerrar(abierta()?.app)
  }
}

/**
 * Sale de kywai como lo hace una persona: se cierra la ventana (avisando a la página, que guarda lo pendiente) y luego
 * el núcleo. Para volver a abrirla después en la misma carpeta.
 */
export async function salir(app) {
  for (const pagina of app.navegador.pages()) {
    const cerrada = pagina.waitForEvent('close', { timeout: 10_000 }).catch(() => {})
    await pagina.close({ runBeforeUnload: true })
    await cerrada
  }
  await cerrar(app)
}

/**
 * La caja para escribir que se ve ahora. kywai abre en Inicio, con su propia caja grande, y el cuadro del chat sigue en
 * la página pero oculto: por eso no vale la primera `textarea` a secas.
 */
export const cajaDeEscribir = (ventana) => ventana.locator('textarea:visible').first()

/** «Te damos la bienvenida a kywai»: lo primero que se ve en una instalación recién hecha, para iniciar sesión en kywai Cloud. */
export const bienvenidaDe = (ventana) => ventana.getByRole('dialog', { name: /Te damos la bienvenida a kywai|Welcome to kywai/ })

/** Elige en la bienvenida quedarse en este equipo, como una persona, y espera a que la app quede lista para pedir algo. */
export async function quedarseEnEsteEquipo(ventana) {
  const bienvenida = bienvenidaDe(ventana)
  await bienvenida.waitFor({ state: 'visible', timeout: 30_000 })
  await bienvenida.getByRole('button', { name: /Prefiero alojar kywai en mi propio ordenador|host kywai on my own computer/ }).click()
  await bienvenida.waitFor({ state: 'hidden', timeout: 10_000 })
  await cajaDeEscribir(ventana).waitFor({ state: 'visible', timeout: 10_000 })
}

/** Deja la app lista para usar, sea o no la primera vez: si sale la bienvenida, se queda en este equipo. */
export async function entrar(ventana) {
  await cajaDeEscribir(ventana).waitFor({ state: 'visible', timeout: 30_000 })
  if (await bienvenidaDe(ventana).waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false)) await quedarseEnEsteEquipo(ventana)
}

/**
 * Pasa a Espacio de trabajo (antes «Chats») con los botones de arriba, como una persona, y espera al cuadro del
 * chat. La barra lateral, el espacio del equipo y el chat viven ahí; kywai abre en Inicio.
 */
export async function irAChats(ventana) {
  await ventana.getByRole('navigation', { name: /Secciones|Sections/ }).getByRole('button', { name: /^(Espacio de trabajo|Workspace)$/ }).click()
  await ventana.locator('textarea[data-composer]:visible').first().waitFor({ state: 'visible', timeout: 15_000 })
}

/**
 * Abre el espacio del equipo (el 3D o el 2D, al lado del chat), como una persona: Espacio de trabajo y luego la pestaña «Espacio
 * digital» del borde. Si ya está abierto, no toca nada.
 */
export async function irAlEspacio(ventana) {
  const modo = ventana.getByRole('radiogroup', { name: /3D o en 2D|3D or 2D/ })
  if (await modo.isVisible()) return
  await irAChats(ventana)
  const reabrir = ventana.getByRole('button', { name: /Mostrar el espacio 3D|Show the 3D space/ })
  if (await reabrir.isVisible()) await reabrir.click()
  await modo.waitFor({ state: 'visible', timeout: 15_000 })
}
