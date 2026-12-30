// Pruebas de pantalla de las vistas del equipo, una a una, en la app compilada (out/): el espacio en 3D, las cinco
// escenas del 2D, los personajes animados (sprites) y la cotorra coordinadora, primero en reposo y luego con el equipo
// trabajando (modo demo). Y su red de seguridad: en un equipo que no puede abrir el 3D, kywai enseña el 2D y lo dice,
// en vez de dejar la ventana en blanco.
//   npm run build && npx playwright-core install chromium && node --test scripts/e2e/vistas.e2e.mjs
// Si una prueba falla, deja una captura en scripts/e2e/capturas/.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { RUIDO, abrir, cajaDeEscribir, casaNueva, conCaptura, entrar, irAlEspacio, quedarseEnEsteEquipo, salir } from './comun.mjs'

// En Linux la máquina de pruebas no tiene tarjeta gráfica: el 3D se dibuja por programa. En macOS y Windows, con la
// tarjeta de verdad, que es lo que tiene quien usa kywai.
const CON_3D = process.platform === 'linux' ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] : []
// Un equipo que no puede abrir el 3D (sin tarjeta gráfica disponible, escritorio remoto, el sistema la desactivó).
const SIN_3D = ['--disable-gpu', '--disable-software-rasterizer', '--disable-3d-apis']
const ESCENAS = ['flujo', 'mesa', 'aldea', 'tren', 'tema', 'cristal']

let sitio
before(() => { sitio = casaNueva() })
after(() => sitio.borrar())

// El espacio del equipo: su panel y, con el cristal puesto (lo de serie), el 3D y sus etiquetas detrás de toda la
// ventana ([data-mundo], ver App.tsx).
const espacio = (ventana) => ventana.locator('[data-tour="espacio"], [data-mundo]')
const vista = (ventana, cual) => ventana.getByRole('radiogroup', { name: /3D o en 2D|3D or 2D/ }).getByRole('radio', { name: cual, exact: true })
const escena = (ventana, i) => ventana.getByRole('radiogroup', { name: /Escena del espacio 2D|2D space scene/ }).getByRole('radio').nth(i)
const elegido = (ventana) => ventana.evaluate(() => localStorage.getItem('aicowork.espacio.modo'))
const hayWebGL = (ventana) => ventana.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) })

/**
 * El lienzo del 3D (el de three.js, que lleva `data-engine`; el fondo de ondas es un canvas 2D y no lo lleva). Puede ir
 * dentro del panel del espacio o, con el cristal puesto (lo de serie), detrás de toda la ventana.
 */
const lienzo3D = (ventana) => ventana.locator('canvas[data-engine]')

/**
 * ¿El lienzo del 3D enseña una escena y no un rectángulo liso? Cuenta los colores distintos de una captura del lienzo,
 * con lo que la interfaz pone encima (etiquetas, botones, el chat) escondido mientras se hace.
 */
async function coloresDel3D(ventana) {
  const lienzo = lienzo3D(ventana).first()
  await lienzo.waitFor({ state: 'visible', timeout: 30_000 })
  // Esconde, en cada nivel desde el lienzo hasta <body>, todo lo que no sea su rama; y al acabar lo deja como estaba.
  const tapar = (si) => ventana.evaluate((si) => {
    if (!si) {
      for (const el of document.querySelectorAll('[data-e2e-tapado]')) { el.style.visibility = el.dataset.e2eTapado; delete el.dataset.e2eTapado }
      return
    }
    let rama = document.querySelector('canvas[data-engine]')
    while (rama && rama !== document.body) {
      for (const el of rama.parentElement?.children ?? []) {
        if (el !== rama && el instanceof HTMLElement && !('e2eTapado' in el.dataset)) { el.dataset.e2eTapado = el.style.visibility; el.style.visibility = 'hidden' }
      }
      rama = rama.parentElement
    }
  }, si)
  await tapar(true)
  try {
    const png = await lienzo.screenshot()
    return await ventana.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
      const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0)
      const d = g.getImageData(0, 0, img.width, img.height).data
      const vistos = new Set()
      for (let i = 0; i < d.length; i += 4 * 7) vistos.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4))
      return vistos.size
    }, png.toString('base64'))
  } finally {
    await tapar(false)
  }
}

/** Espera a que el 3D dibuje una escena de verdad (los modelos tardan un poco en cargar) y dice cuántos colores tiene. */
async function el3DDibuja(ventana, que) {
  let colores = 0
  for (let i = 0; i < 12 && colores < 24; i++) {
    if (i) await ventana.waitForTimeout(1500)
    colores = await coloresDel3D(ventana)
  }
  assert.ok(colores >= 24, `${que}: el lienzo del 3D sale liso (${colores} colores distintos)`)
  return colores
}

/** Lo que enseña el 2D ahora mismo: la escena, sus imágenes, la cotorra, cada agente y las hojas de animación. */
const estado2D = (ventana) => ventana.evaluate(async () => {
  const st = document.querySelector('[data-tour="espacio"] [data-scene]')
  if (!st) return null
  const imgs = [...st.querySelectorAll('img')]
  const cotorra = st.querySelector('[data-mood]')
  const fondo = (el) => /url\("?([^")]+)"?\)/.exec(getComputedStyle(el).backgroundImage)?.[1]
  // Las hojas de animación (12×8) solo existen con los personajes de antes; el peluche que lleva un encargo
  // ([data-walker]) es un dibujo suelto: de ese solo se mira que cargue.
  const hojas = [...new Set([...st.querySelectorAll('[data-row]')].map(fondo).filter(Boolean))]
  const sueltos = [...new Set([...st.querySelectorAll('[data-walker] span')].map(fondo).filter(Boolean))]
  const mide = (lista) => Promise.all(lista.map((src) => new Promise((ok) => {
    const i = new Image()
    i.onload = () => ok([i.naturalWidth, i.naturalHeight])
    i.onerror = () => ok(null)
    i.src = src
  })))
  const medidas = await mide(hojas)
  const dibujos = await mide(sueltos)
  return {
    escena: st.dataset.scene,
    rotas: imgs.filter((i) => !(i.complete && i.naturalWidth > 0)).length,
    escondidas: imgs.filter((i) => i.style.visibility === 'hidden').length,
    // Desde la 1.26.4 la cotorra es su peluche (un dibujo con los ojos en SVG); antes, una imagen.
    cotorra: cotorra ? { cargada: cotorra.tagName === 'IMG' ? cotorra.complete && cotorra.naturalWidth > 0 : !!cotorra.querySelector('[role="img"] svg'), animo: cotorra.dataset.mood } : null,
    agentes: [...st.querySelectorAll('button[data-pose]')].map((b) => ({
      quien: b.getAttribute('aria-label'),
      pose: b.dataset.pose,
      fila: b.querySelector('[data-row]')?.dataset.row ?? null,
      dibujo: !!b.querySelector('[data-row]') || [...b.querySelectorAll('img')].some((i) => i.complete && i.naturalWidth > 0) || !!b.querySelector('svg'),
      animado: [...b.querySelectorAll('*')].some((e) => getComputedStyle(e).animationName !== 'none')
    })),
    hojas: medidas,
    sueltos: dibujos
  }
})

/** Comprueba una escena del 2D entera. Devuelve su estado. */
async function la2DEstaEntera(ventana, que) {
  // El 2D se carga aparte la primera vez, y sus imágenes un instante después: se espera a que terminen (bien o mal).
  await espacio(ventana).locator('[data-scene]').waitFor({ timeout: 20_000 }).catch(() => {})
  await ventana.waitForFunction(() => [...document.querySelectorAll('[data-tour="espacio"] [data-scene] img')].every((i) => i.complete), null, { timeout: 15_000 }).catch(() => {})
  const e = await estado2D(ventana)
  assert.ok(e, `${que}: no hay escenario 2D`)
  assert.equal(e.rotas, 0, `${que}: hay imágenes que no cargaron`)
  assert.equal(e.escondidas, 0, `${que}: kywai tuvo que esconder imágenes rotas`)
  assert.ok(e.cotorra?.cargada, `${que}: la cotorra coordinadora no se ve`)
  assert.ok(e.cotorra.animo, `${que}: la cotorra no dice cómo está`)
  assert.ok(e.agentes.length >= 4, `${que}: faltan agentes (${e.agentes.length})`)
  for (const a of e.agentes) assert.ok(a.dibujo, `${que}: ${a.quien} no tiene dibujo`)
  for (const m of e.sueltos) assert.ok(m, `${que}: el dibujo de un agente que lleva un encargo no cargó`)
  for (const m of e.hojas) {
    assert.ok(m, `${que}: una hoja de animación no cargó`)
    assert.ok(m[0] % 12 === 0 && m[1] % 8 === 0 && m[0] / 12 === m[1] / 8, `${que}: una hoja de animación no es de 12 cuadros por 8 filas (${m.join('×')})`)
  }
  return e
}

/** Enciende el modo demo como lo haría una persona: Ajustes → Avanzado → Pruebas → «Modo demo». */
async function encenderDemo(ventana) {
  await ventana.getByRole('button', { name: /Ajustes y más opciones|Settings and more options/ }).first().click()
  await ventana.getByRole('menuitem', { name: /Todos los ajustes|All settings/ }).click()
  await ventana.getByRole('tab', { name: /^(Avanzado|Advanced)$/ }).click()
  const demo = ventana.getByRole('switch', { name: /^(Modo demo|Demo mode)$/ })
  // «Pruebas» es un desplegable: se abre solo si está cerrado (pulsarlo abierto lo cierra).
  const pruebas = ventana.getByRole('button', { name: /^(Pruebas|Tests)/ })
  await pruebas.waitFor({ state: 'visible', timeout: 10_000 })
  if ((await pruebas.getAttribute('aria-expanded')) !== 'true') await pruebas.click()
  await demo.click()
  await ventana.locator('[data-tour="espacio"][data-demo="true"]').waitFor({ timeout: 10_000 })
  await ventana.keyboard.press('Escape')
  await ventana.getByRole('tab', { name: /^(Avanzado|Advanced)$/ }).waitFor({ state: 'hidden', timeout: 10_000 })
}

test('el 3D, las seis escenas del 2D, los personajes y la cotorra se ven enteros, en reposo y con el equipo trabajando', async (t) => {
  const abierta = await abrir(sitio, CON_3D)
  const { ventana, errores } = abierta
  await conCaptura('vistas', () => abierta, async () => {
    await quedarseEnEsteEquipo(ventana)
    await irAlEspacio(ventana)
    // Desde la 1.26.4 el único aspecto es «Peluche»: cada agente es su peluche, que respira y cambia de cara.
    const webgl = await hayWebGL(ventana)

    // 1. El 3D: lo que se abre sin elegir nada, si el equipo puede con él.
    if (webgl) {
      assert.equal(await vista(ventana, '3D').getAttribute('aria-checked'), 'true', 'sin elegir nada se abre el 3D')
      t.diagnostic(`El 3D dibuja al abrir: ${await el3DDibuja(ventana, 'al abrir')} colores distintos en el lienzo.`)
      for (const agente of ['Claude', 'Codex', 'Gemini']) await espacio(ventana).getByText(agente, { exact: true }).first().waitFor({ timeout: 15_000 })
    } else {
      t.diagnostic('Este equipo no puede abrir WebGL: se comprueba que kywai abre el 2D por su cuenta y no se prueba el 3D.')
      assert.equal(await vista(ventana, '2D').getAttribute('aria-checked'), 'true', 'sin WebGL kywai abre el 2D por su cuenta')
    }

    // 2. El 2D, escena a escena, con el equipo en reposo.
    await vista(ventana, '2D').click()
    await espacio(ventana).locator('[data-scene]').waitFor({ timeout: 15_000 })
    assert.equal(await lienzo3D(ventana).count(), 0, 'en 2D no queda ningún lienzo del 3D')
    let equipo = 0
    for (let i = 0; i < ESCENAS.length; i++) {
      await escena(ventana, i).click()
      await espacio(ventana).locator(`[data-scene="${ESCENAS[i]}"]`).waitFor({ timeout: 10_000 })
      await ventana.waitForTimeout(1200)
      const e = await la2DEstaEntera(ventana, `escena ${ESCENAS[i]}`)
      if (!i) {
        equipo = e.agentes.length
        // Cada agente es su peluche animado, no un dibujo quieto.
        assert.ok(e.agentes.some((a) => a.animado), 'ningún peluche se mueve')
      }
      assert.equal(e.agentes.length, equipo, `escena ${ESCENAS[i]}: no están todos los agentes`)
    }
    await escena(ventana, 0).click()
    await espacio(ventana).locator('[data-scene="flujo"]').waitFor({ timeout: 10_000 })

    // 3. Con el equipo trabajando (modo demo): cada agente cambia de pose, su personaje usa la fila de esa pose, alguien
    //    nadie se va de su puesto y la cotorra deja el reposo.
    await encenderDemo(ventana)
    await ventana.waitForFunction(() => [...document.querySelectorAll('[data-scene] button[data-pose]')].some((b) => ['trabaja', 'piensa'].includes(b.dataset.pose)), null, { timeout: 45_000 })
    const trabajando = await la2DEstaEntera(ventana, 'con el equipo trabajando')
    for (const a of trabajando.agentes.filter((x) => x.fila)) {
      const esperada = { trabaja: 'trabaja', piensa: 'piensa', espera: 'duda', error: 'duda', celebra: 'celebra', 'te-necesita': 'saluda' }[a.pose] ?? 'reposo'
      assert.equal(a.fila, esperada, `${a.quien}: su personaje no hace lo que dice su estado`)
    }
    // Cada agente se queda en su puesto (pedido del equipo, 24 nov 2026): nadie se levanta a llevar un encargo andando, los
    // envíos viajan solos como sobres.
    await ventana.waitForTimeout(8000)
    assert.equal(await espacio(ventana).locator('[data-walker]').count(), 0, 'un agente se ha ido andando de su puesto')
    await la2DEstaEntera(ventana, 'con el equipo trabajando, cada uno en su puesto')
    await ventana.waitForFunction(() => { const m = document.querySelector('[data-scene] [data-mood]')?.dataset.mood; return !!m && m !== 'reposo' && m !== 'duerme' }, null, { timeout: 45_000 })

    // 4. De vuelta al 3D, con el equipo trabajando.
    if (webgl) {
      await vista(ventana, '3D').click()
      t.diagnostic(`El 3D dibuja al volver del 2D: ${await el3DDibuja(ventana, 'al volver del 2D')} colores distintos en el lienzo.`)
      await ventana.waitForTimeout(3000)
      assert.equal(await espacio(ventana).locator('[data-view-notice]').count(), 0, 'sale el aviso de fallo sin que el 3D haya fallado')
    }
    assert.deepEqual(errores, [], 'errores en la consola de la app')
  })
})

test('la vista elegida se recuerda al volver a abrir la app, aunque se cierre justo después de elegirla', async () => {
  let abierta = await abrir(sitio, CON_3D)
  await conCaptura('vista-recordada', () => abierta, async () => {
    let { app, ventana } = abierta
    // kywai siempre abre en Inicio: lista para escribir y, luego, al espacio del equipo.
    const lista = async () => { await cajaDeEscribir(ventana).waitFor({ state: 'visible', timeout: 30_000 }); await irAlEspacio(ventana) }
    await entrar(ventana)
    await irAlEspacio(ventana)

    // Elige el 3D (pasando antes por el 2D, para que sea un cambio) y sale AL MOMENTO, sin dar tiempo al repaso de
    // cada segundo que copia los ajustes al disco.
    await vista(ventana, '2D').click()
    await espacio(ventana).locator('[data-scene]').waitFor({ timeout: 15_000 })
    await vista(ventana, '3D').click()
    await lienzo3D(ventana).waitFor({ timeout: 30_000 })
    assert.equal(await elegido(ventana), '3d')
    await salir(app)

    abierta = await abrir(sitio, CON_3D)
    ;({ app, ventana } = abierta)
    await lista()
    await lienzo3D(ventana).waitFor({ timeout: 30_000 })
    assert.equal(await vista(ventana, '3D').getAttribute('aria-checked'), 'true')

    // Y al revés. Esto es lo que fallaba: el 2D recién elegido no llegaba al disco y, como al abrir manda la copia
    // del disco, kywai volvía a abrirse en 3D (se vio en el Mac mini, donde el 2D aparece en un instante).
    await vista(ventana, '2D').click()
    await espacio(ventana).locator('[data-scene]').waitFor({ timeout: 15_000 })
    assert.equal(await elegido(ventana), '2d')
    await salir(app)

    abierta = await abrir(sitio, CON_3D)
    ;({ app, ventana } = abierta)
    await lista()
    await espacio(ventana).locator('[data-scene]').waitFor({ timeout: 30_000 })
    assert.equal(await vista(ventana, '2D').getAttribute('aria-checked'), 'true')
    assert.equal(await lienzo3D(ventana).count(), 0)

    // Lo mismo con la escena del 2D (y con cualquier otro ajuste). Primero una escena que llega al disco con calma;
    // luego, con la ventana ya tranquila (es cuando el repaso de cada segundo no llega a tiempo), otra y a salir.
    const [primera, segunda] = [1, 3]
    await escena(ventana, primera).click()
    await espacio(ventana).locator(`[data-scene="${ESCENAS[primera]}"]`).waitFor({ timeout: 15_000 })
    await ventana.waitForTimeout(4000)
    await escena(ventana, segunda).click()
    await espacio(ventana).locator(`[data-scene="${ESCENAS[segunda]}"]`).waitFor({ timeout: 15_000 })
    await salir(app)

    abierta = await abrir(sitio, CON_3D)
    ;({ ventana } = abierta)
    await lista()
    await espacio(ventana).locator('[data-scene]').waitFor({ timeout: 30_000 })
    assert.equal(await espacio(ventana).locator('[data-scene]').getAttribute('data-scene'), ESCENAS[segunda], 'la escena elegida justo antes de salir')
    assert.equal(await escena(ventana, segunda).getAttribute('aria-checked'), 'true')
    assert.deepEqual(abierta.errores, [], 'errores en la consola de la app')
  })
})

test('en un equipo que no puede abrir el 3D, kywai enseña el 2D y lo dice en vez de quedarse en blanco', async (t) => {
  let abierta = await abrir(sitio, SIN_3D)
  await conCaptura('sin-3d', () => abierta, async () => {
    let { app, ventana } = abierta
    const chat = () => cajaDeEscribir(ventana)
    await entrar(ventana)
    await irAlEspacio(ventana)
    if (await hayWebGL(ventana)) {
      t.skip('aquí no se puede simular un equipo sin 3D')
      return
    }
    // El aviso va en el panel del espacio. Por el rol: al moverse el panel queda un momento su copia que se va
    // (playGhost, oculta para los lectores de pantalla) con otro aviso dentro; esa no cuenta.
    const aviso = () => ventana.getByRole('region', { name: /^(Espacio digital|Digital space)$/ }).locator('[data-view-notice]')

    // La persona pulsa «3D» en un equipo que no puede: antes la ventana entera se quedaba en blanco.
    await vista(ventana, '3D').click()
    await aviso().waitFor({ timeout: 20_000 })
    assert.equal(await aviso().getAttribute('data-view-notice'), 'fallo-3d')
    await la2DEstaEntera(ventana, 'tras fallar el 3D')
    await chat().fill('sigo pudiendo escribir')
    assert.equal(await chat().inputValue(), 'sigo pudiendo escribir')
    assert.equal(await elegido(ventana), '3d', 'lo elegido no cambia: la próxima vez se vuelve a intentar')

    // Y al volver a abrirla (el 3D sigue elegido y sigue sin poder): antes, en blanco para siempre.
    await salir(app)
    abierta = await abrir(sitio, SIN_3D)
    ;({ ventana } = abierta)
    await chat().waitFor({ state: 'visible', timeout: 30_000 })
    await irAlEspacio(ventana)
    await aviso().waitFor({ timeout: 20_000 })
    assert.equal(await aviso().getAttribute('data-view-notice'), 'sin-webgl')
    await la2DEstaEntera(ventana, 'al abrir sin poder con el 3D')

    // «Probar el 3D otra vez» lo intenta, falla y vuelve al 2D; «Quedarme en 2D» lo deja elegido y quita el aviso.
    await aviso().getByRole('button').first().click()
    await espacio(ventana).locator('[data-view-notice="fallo-3d"]').waitFor({ timeout: 20_000 })
    await aviso().getByRole('button').nth(1).click()
    await aviso().waitFor({ state: 'detached', timeout: 10_000 })
    assert.equal(await elegido(ventana), '2d')
    await la2DEstaEntera(ventana, 'tras quedarse en 2D')
    // Que el 3D no pueda crearse es justo lo que se simula: lo demás que nadie recogiera sí es un fallo.
    assert.deepEqual(abierta.excepciones.filter((e) => !RUIDO.some((r) => r.test(e))), [], 'la app tuvo fallos que nadie recogió')
  })
})
