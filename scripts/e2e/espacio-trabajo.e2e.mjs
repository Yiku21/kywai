// Panel del chat y Espacio digital, uno u otro (19 dic 2026): con el Espacio digital desplegado, abrir el
// Panel lo recoge y el panel ocupa su sitio; volver a abrir el Espacio digital cierra el de trabajo.
//   npm run build && npx playwright-core install chromium && node --test scripts/e2e/espacio-trabajo.e2e.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { abrir, casaNueva, conCaptura, entrar, irAlEspacio } from './comun.mjs'

let sitio
before(() => { sitio = casaNueva() })
after(() => sitio.borrar())

const modo = (ventana) => ventana.getByRole('radiogroup', { name: /3D o en 2D|3D or 2D/ })
const pestanaTrabajo = (ventana) => ventana.getByRole('button', { name: /^Panel(,|$)/ })
const panelTrabajo = (ventana) => ventana.locator('aside[data-tour="pestanas"]')

test('abrir el Panel recoge el Espacio digital, y al revés', async () => {
  let abierta
  await conCaptura('espacio-trabajo', () => abierta, async () => {
    abierta = await abrir(sitio)
    const { ventana } = abierta
    await entrar(ventana)
    await irAlEspacio(ventana)
    await modo(ventana).waitFor({ state: 'visible', timeout: 15_000 })
    // Con el Espacio digital abierto, el de trabajo está cerrado y su pestaña está en el borde.
    await pestanaTrabajo(ventana).first().click()
    await panelTrabajo(ventana).waitFor({ state: 'visible', timeout: 10_000 })
    await modo(ventana).waitFor({ state: 'hidden', timeout: 10_000 })
    assert.equal(await modo(ventana).isVisible(), false, 'el Espacio digital tenía que recogerse')
    // Volver a abrir el Espacio digital cierra el de trabajo.
    await ventana.getByRole('button', { name: /Mostrar el espacio 3D|Show the 3D space/ }).click()
    await modo(ventana).waitFor({ state: 'visible', timeout: 15_000 })
    await panelTrabajo(ventana).waitFor({ state: 'hidden', timeout: 10_000 })
  })
})
