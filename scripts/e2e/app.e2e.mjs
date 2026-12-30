// Pruebas de pantalla de kywai: Playwright abre la app compilada (out/), el núcleo y su interfaz, como la abriría una
// persona por primera vez, en una carpeta de datos vacía y sin agentes reales.
//   npm run build && npx playwright-core install chromium && node --test scripts/e2e/app.e2e.mjs
// Si una prueba falla, deja una captura en scripts/e2e/capturas/.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { abrir as abrirEn, bienvenidaDe, cajaDeEscribir, casaNueva, conCaptura, entrar, irAChats, quedarseEnEsteEquipo, salir } from './comun.mjs'

let sitio
before(() => { sitio = casaNueva() })
after(() => sitio.borrar())
const abrir = () => abrirEn(sitio)

test('la primera vez abre sin errores y da la bienvenida', async () => {
  const abierta = await abrir()
  const { ventana, errores } = abierta
  await conCaptura('primera-vez', () => abierta, async () => {
    await ventana.waitForFunction(() => document.title === 'kywai', null, { timeout: 30_000 })
    const bienvenida = bienvenidaDe(ventana)
    await bienvenida.waitFor({ state: 'visible', timeout: 30_000 })
    for (const con of [/Google/, /Microsoft/, /correo|email/i]) await bienvenida.getByRole('button', { name: con }).first().waitFor({ timeout: 10_000 })
    await ventana.waitForTimeout(3000) // lo que tarde en cargar el resto, por si rompe algo
    assert.deepEqual(errores, [], 'errores en la consola de la app')
  })
})

test('quedarse en este equipo deja la app lista para pedir algo, con sus agentes, y al volver a abrirla no lo repite', async () => {
  let abierta = await abrir()
  await conCaptura('quedarse-en-este-equipo', () => abierta, async () => {
    let { app, ventana, errores } = abierta
    await quedarseEnEsteEquipo(ventana)
    const caja = cajaDeEscribir(ventana)
    await caja.fill('Hola, esto es una prueba')
    assert.equal(await caja.inputValue(), 'Hola, esto es una prueba')

    // Ajustes → Todos los ajustes → Agentes → «Configurar agentes…»: ahí están los que se pueden poner a trabajar.
    await irAChats(ventana)
    await ventana.getByRole('button', { name: /Ajustes y más opciones|Settings and more options/ }).first().click()
    await ventana.getByRole('menuitem', { name: /Todos los ajustes|All settings/ }).click()
    await ventana.getByRole('tab', { name: /^(Agentes|Agents)$/ }).click()
    const configurar = ventana.locator('[data-tour="configurar-agentes"]').getByRole('button')
    await configurar.click()
    const agentes = ventana.getByRole('dialog', { name: /Configurar agentes|Set up agents/ })
    for (const agente of ['Hermes', 'Gemini', 'Claude', 'Codex']) await agentes.getByText(agente).first().waitFor({ timeout: 10_000 })
    assert.deepEqual(errores, [], 'errores en la consola de la app')
    await salir(app)

    abierta = await abrir()
    ;({ ventana, errores } = abierta)
    await cajaDeEscribir(ventana).waitFor({ state: 'visible', timeout: 30_000 })
    await ventana.waitForTimeout(2000)
    assert.equal(await bienvenidaDe(ventana).count(), 0, 'la bienvenida vuelve a salir')
    assert.deepEqual(errores, [], 'errores en la consola de la app al volver a abrirla')
  })
})

test('el logo sigue siendo pulsable cuando se une a la barra lateral plegada', async () => {
  const abierta = await abrir()
  const { ventana } = abierta
  await conCaptura('logo-barra-lateral', () => abierta, async () => {
    await entrar(ventana)
    await irAChats(ventana)
    const logo = ventana.locator('[data-kywai-logo]')
    const marca = logo.locator('span')
    const ancho = ventana.getByRole('separator', { name: /Ancho de la barra lateral|Sidebar width/ })

    await ancho.press('Home')
    for (const unido of [true, false, true, false]) {
      await marca.click()
      await ventana.waitForFunction((unido) => document.documentElement.hasAttribute('data-logo-joined') === unido, unido)
      await marca.click({ trial: true })
      // Las dos posiciones, en el mismo instante y cuando acaba de deslizarse.
      await ventana.waitForFunction(() => {
        const boton = document.querySelector('[data-kywai-logo]')
        const dibujo = boton.querySelector('span')
        const quieto = document.getAnimations().every((a) => a.playState !== 'running' || !boton.contains(a.effect?.target))
        return quieto && Math.abs(dibujo.getBoundingClientRect().x - boton.getBoundingClientRect().x) < 1
      }, null, { timeout: 10_000 }).catch(() => assert.fail('el botón acompaña al dibujo del logo'))
      if (unido) {
        const puente = ventana.locator('header:has([data-kywai-logo]) > svg[aria-hidden="true"]')
        const region = await puente.evaluate((elemento) => getComputedStyle(elemento).getPropertyValue('-webkit-app-region'))
        assert.notEqual(region, 'drag', 'el adorno no captura el clic en la barra de título')
      }
    }
  })
})
