import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  __forgetManualsForChecks,
  activeManual,
  addStep,
  buildManual,
  currentStepOfRun,
  directOpen,
  endManual,
  isFinishPhrase,
  manualHtml,
  manualTitle,
  markedShotHtml,
  parseManualRequest,
  pngSize,
  recordShot,
  shotCaption,
  startManual,
  stepFinished,
  stepPrompt,
  jpegSize
} from './manual'

// Sin navegador, como en el servidor de pruebas: en un equipo con Edge o Chrome saldría también el PDF.
vi.mock('./htmlShot', async (orig) => ({ ...(await orig<typeof import('./htmlShot')>()), htmlFileToPdf: async () => false }))

// PNG de 2×1 píxeles (lo justo para que la cabecera diga su tamaño).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwnwEIGBgAJ/ID/ZZbeY4AAAAASUVORK5CYII=', 'base64')

describe('/manual: lo que se escribe', () => {
  it('distingue empezar, terminar, cancelar y ver cómo va', () => {
    expect(parseManualRequest('/manual abre midominio.com')).toEqual({
      kind: 'start',
      rest: 'abre midominio.com'
    })
    expect(parseManualRequest('/manual')).toEqual({ kind: 'start', rest: '' })
    expect(parseManualRequest('/tutorial entra en Ajustes')).toEqual({
      kind: 'start',
      rest: 'entra en Ajustes'
    })
    expect(parseManualRequest('/manual fin Cómo crear un contacto')).toEqual({
      kind: 'finish',
      title: 'Cómo crear un contacto'
    })
    expect(parseManualRequest('/manual terminar: «Alta de clientes»')).toEqual({
      kind: 'finish',
      title: 'Alta de clientes'
    })
    expect(parseManualRequest('/manual listo')).toEqual({
      kind: 'finish',
      title: ''
    })
    expect(parseManualRequest('/manual cancelar')).toEqual({ kind: 'cancel' })
    expect(parseManualRequest('/manual estado')).toEqual({ kind: 'status' })
    expect(parseManualRequest('/manuales')).toEqual({
      kind: 'start',
      rest: ''
    })
    expect(parseManualRequest('/manualidades')).toBeNull()
    expect(parseManualRequest('hazme un manual')).toBeNull()
  })

  it('se puede pedir con palabras, sin la orden', () => {
    expect(parseManualRequest('guía paso a paso de cómo dejar conectado en Microsoft Teams esta app')).toEqual({
      kind: 'start',
      rest: 'cómo dejar conectado en Microsoft Teams esta app'
    })
    expect(parseManualRequest('Hazme un manual paso a paso para dar de alta un cliente')).toEqual({ kind: 'start', rest: 'dar de alta un cliente' })
    expect(parseManualRequest('graba un tutorial de cómo publicar en Instagram')).toEqual({ kind: 'start', rest: 'cómo publicar en Instagram' })
    expect(parseManualRequest('Necesito una guía paso a paso')).toEqual({ kind: 'start', rest: '' })
    // Sin «paso a paso» ni «graba» no es grabar un manual: puede ser pedir una explicación.
    expect(parseManualRequest('hazme una guía de estilo para la marca')).toBeNull()
    expect(parseManualRequest('¿me explicas paso a paso cómo se hace?')).toBeNull()
  })

  it('por voz, termina solo si nombra el manual o el documento', () => {
    expect(isFinishPhrase('termina el manual')).toEqual({ title: '' })
    expect(isFinishPhrase('finish the manual')).toEqual({ title: '' })
    expect(isFinishPhrase('termina o manual')).toEqual({ title: '' })
    expect(isFinishPhrase('ya está, genera el manual')).toEqual({ title: '' })
    expect(isFinishPhrase('termina el manual con el título Alta de clientes')).toEqual({ title: 'Alta de clientes' })
    expect(isFinishPhrase('fin del manual')).toEqual({ title: '' })
    expect(isFinishPhrase('pulsa Listo')).toBeNull()
    expect(isFinishPhrase('termina de rellenar el formulario')).toBeNull()
  })

  it('en el PC, el encargo pide mirar la ventana y no habla del navegador de kywai', () => {
    const p = stepPrompt({ n: 2, ask: 'abre Teams', lang: 'español', previous: ['entra en Ajustes'], url: '', pc: true })
    expect(p).toContain('en SU PC')
    expect(p).toContain('## Paso 2')
    expect(p).toContain('get_window_state')
    expect(p).not.toContain('navegador_leer')
  })

  it('lee el tamaño de una captura JPEG', () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x20, 0x05, 0x00, 0x03, 0x00, 0x00])
    expect(jpegSize(jpg)).toEqual({ w: 1280, h: 800 })
    expect(jpegSize(Buffer.from('no'))).toBeNull()
  })

  it('abrir una dirección lo hace kywai solo', () => {
    expect(directOpen('abre midominio.com')).toBe('https://midominio.com/')
    expect(directOpen('Abre la página de ejemplo.org/precios')).toBe('https://ejemplo.org/precios')
    expect(directOpen('ve a https://app.gohighlevel.com/login en el navegador de kywai')).toBe('https://app.gohighlevel.com/login')
    expect(directOpen('open site.io.')).toBe('https://site.io/')
    expect(directOpen('abre el menú de Ajustes')).toBeNull()
    expect(directOpen('entra en Ajustes')).toBeNull()
    expect(directOpen('abre javascript:alert(1)')).toBeNull()
  })
})

describe('/manual: la grabación', () => {
  let root: string
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'kywai-manual-'))
    __forgetManualsForChecks()
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('graba los pasos, sigue tras reiniciar y monta el documento con las marcas', async () => {
    const s = startManual({
      projectId: 'p1',
      conversationId: 'c1',
      root,
      lang: 'español',
      now: new Date(2026, 10, 18, 23, 50).getTime()
    })
    expect(s.dir).toBe('manuales/manual-20261118-2350')
    const step = addStep(s, 'entra en Ajustes', 'run-1')
    expect(currentStepOfRun('run-1')?.step.n).toBe(1)
    const rel = await recordShot(
      s,
      step,
      {
        png: PNG,
        view: { w: 1280, h: 800 },
        box: { x: 1100, y: 20, w: 120, h: 36 },
        label: 'Ajustes',
        url: 'https://app.ejemplo.com/inicio',
        title: 'Ejemplo | Panel'
      },
      { action: 'clic' }
    )
    expect(rel).toBe('manuales/manual-20261118-2350/capturas/paso-01-1.png')
    // Fuera de Electron no se dibuja la marca: la captura se copia tal cual (en el documento va con CSS).
    expect(existsSync(join(root, rel!))).toBe(true)
    expect(existsSync(join(root, s.dir, '.capturas/paso-01-1.png'))).toBe(true)
    expect(stepFinished('run-1', 'Pulsa «Ajustes», arriba a la derecha.', true)?.step.note).toBe('Pulsa «Ajustes», arriba a la derecha.')
    expect(currentStepOfRun('run-1')).toBeNull()

    // Tras reiniciar kywai, la grabación de ese chat sigue.
    __forgetManualsForChecks()
    const again = activeManual('p1', 'c1', root)
    expect(again?.steps).toHaveLength(1)
    expect(activeManual('p1', 'otro-chat', root)).toBeNull()

    const built = await buildManual(again!, 'Cómo entrar en Ajustes')
    expect(built).toMatchObject({ steps: 1, shots: 1, pdf: null })
    expect(built.html).toBe('manuales/manual-20261118-2350/como-entrar-en-ajustes.html')
    const html = readFileSync(join(root, built.html), 'utf8')
    expect(html).toContain('<title>Cómo entrar en Ajustes</title>')
    expect(html).toContain('Pulsa «Ajustes», arriba a la derecha.')
    expect(html).toContain('Haz clic en «Ajustes»')
    expect(html).toContain('data:image/png;base64,')
    expect(html).toContain('class="mk-ring"')
    expect(html).toContain('app.ejemplo.com/inicio')
    endManual(again!)
    __forgetManualsForChecks()
    expect(activeManual('p1', 'c1', root)).toBeNull()
  })

  it('un paso que falla sin capturas no sale en el documento', async () => {
    const s = startManual({
      projectId: 'p1',
      conversationId: 'c1',
      root,
      lang: 'español'
    })
    const a = addStep(s, 'abre ejemplo.com')
    await recordShot(
      s,
      a,
      {
        png: PNG,
        view: { w: 1280, h: 800 },
        url: 'https://ejemplo.com/',
        title: 'Ejemplo'
      },
      { action: 'abrir' }
    )
    addStep(s, 'pulsa el botón que no existe', 'run-2')
    stepFinished('run-2', 'NO PUDE: no hay ningún botón así.', true)
    expect(s.steps[1].failed).toBe(true)
    const html = manualHtml(s, () => 'data:image/png;base64,AAAA')
    expect(html).toContain('Abre ejemplo.com')
    expect(html).not.toContain('no hay ningún botón así')
    expect(manualTitle(s)).toBe('Cómo usar Ejemplo')
  })
})

describe('/manual: imágenes y textos', () => {
  it('lee el tamaño del PNG', () => {
    expect(pngSize(PNG)).toEqual({ w: 2, h: 1 })
    expect(pngSize(Buffer.from('no'))).toBeNull()
  })

  it('cada acción tiene su frase', () => {
    expect(shotCaption({ action: 'clic', label: 'Guardar', url: '' })).toBe('Haz clic en «Guardar»')
    expect(
      shotCaption({
        action: 'escribir',
        label: 'Nombre',
        text: 'Ana',
        url: ''
      })
    ).toBe('Escribe «Ana» en «Nombre»')
    expect(shotCaption({ action: 'tecla', key: 'Enter', url: '' })).toBe('Pulsa la tecla Intro')
    expect(shotCaption({ action: 'abrir', url: 'https://www.ejemplo.com/' })).toBe('Abre ejemplo.com')
  })

  it('la marca va en el sitio del elemento, en % de lo visible, y escala con la imagen retina', () => {
    const html = markedShotHtml(
      'data:x',
      {
        raw: 'r',
        action: 'clic',
        label: 'Guardar',
        box: { x: 640, y: 400, w: 100, h: 40 },
        view: { w: 1280, h: 800 },
        url: 'u',
        title: 't',
        at: 0
      },
      3,
      { w: 2560, h: 1600 }
    )
    expect(html).toContain('left:49.531%;top:49.250%')
    expect(html).toContain('>3</div>')
    expect(html).toContain('border-width:6px')
    expect(html).toContain('Haz clic en «Guardar»')
  })

  it('el encargo de cada paso pide hacerlo en el navegador de kywai y contestar el texto del manual', () => {
    const p = stepPrompt({
      n: 2,
      ask: 'entra en Ajustes',
      lang: 'español',
      previous: ['abre ejemplo.com'],
      url: 'https://ejemplo.com/'
    })
    expect(p).toContain('## Paso 2')
    expect(p).toContain('«entra en Ajustes»')
    expect(p).toContain('navegador_clic')
    expect(p).toContain('NO PUDE:')
    expect(p).toContain('- abre ejemplo.com')
  })
})
