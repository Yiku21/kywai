import { describe, expect, it } from 'vitest'
import type { LocalExtraTools } from './agents/localTools'
import { SETTLE_MS, STEP_MS, fromScale, fromZoom, parsePoint, pngSize, scaledDefs, withVisionScale, zoomBox } from './manosLibresVision'

/** Un PNG mínimo de w×h (solo la cabecera, que es lo que se lee). */
function png(w: number, h: number): string {
  const b = Buffer.alloc(33)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0)
  b.writeUInt32BE(13, 8)
  b.write('IHDR', 12, 'latin1')
  b.writeUInt32BE(w, 16)
  b.writeUInt32BE(h, 20)
  return b.toString('base64')
}

function fake(w = 1440, h = 900): { tools: LocalExtraTools; calls: [string, Record<string, unknown>][] } {
  const calls: [string, Record<string, unknown>][] = []
  const tools: LocalExtraTools = {
    defs: ['ordenador_captura', 'ordenador_clic', 'ordenador_tecla', 'ordenador_senalar'].map((name) => ({ name, description: 'x', inputSchema: {} })),
    vision: true,
    run: async (name, args) => {
      calls.push([name, args])
      if (name === 'ordenador_captura') return { text: `Pantalla de ${w}×${h}`, image: { data: png(w, h), mimeType: 'image/png' } }
      return 'Hecho. Haz una captura para comprobar el resultado.'
    }
  }
  return { tools, calls }
}

describe('Manos libres con el modelo con visión', () => {
  it('lee el tamaño de un PNG', () => {
    expect(pngSize(png(1440, 900))).toEqual({ width: 1440, height: 900 })
    expect(pngSize(Buffer.from('hola, esto no es un png ni de lejos, de verdad').toString('base64'))).toBeNull()
  })

  it('pasa la escala 0–1000 a píxeles de la captura', () => {
    expect(fromScale(500, 1440)).toBe(720)
    expect(fromScale(0, 1440)).toBe(0)
    expect(fromScale(1000, 1440)).toBe(1439)
    expect(fromScale(1500, 900)).toBe(899)
    expect(fromScale('nada', 900)).toBeUndefined()
  })

  it('explica las coordenadas en la escala del modelo', () => {
    const d = scaledDefs(fake().tools.defs)
    expect(d.find((x) => x.name === 'ordenador_clic')?.description).toContain('0–1000')
  })

  it('el clic va a los píxeles de la última captura y devuelve la pantalla nueva', async () => {
    const { tools, calls } = fake()
    const t = withVisionScale(tools, async () => {})
    await t.run('ordenador_captura', {})
    const out = await t.run('ordenador_clic', { x: 250, y: 500, motivo: 'm' })
    expect(calls[1]).toEqual(['ordenador_clic', { x: 360, y: 450, motivo: 'm' }])
    expect(calls[2][0]).toBe('ordenador_captura')
    expect(typeof out).not.toBe('string')
    expect((out as { text: string }).text).not.toContain('Haz una captura')
  })

  it('sin captura previa, hace una antes del clic para saber el tamaño', async () => {
    const { tools, calls } = fake(1000, 500)
    const t = withVisionScale(tools, async () => {})
    await t.run('ordenador_clic', { x: 100, y: 100, motivo: 'm' })
    // Captura para saber el tamaño, el clic y luego la pantalla nueva (aquí no cambia nunca: mira hasta el tope).
    expect(calls.slice(0, 3).map((c) => c[0])).toEqual(['ordenador_captura', 'ordenador_clic', 'ordenador_captura'])
    expect(calls.slice(2).every((c) => c[0] === 'ordenador_captura')).toBe(true)
    const c = SETTLE_MS.ordenador_clic
    expect(calls.length).toBe(3 + Math.ceil((c.max - c.min) / STEP_MS))
    expect(calls[1][1]).toMatchObject({ x: 100, y: 50 })
  })

  it('tras una tecla también llega la pantalla', async () => {
    const { tools, calls } = fake()
    const out = await withVisionScale(tools, async () => {}).run('ordenador_tecla', { tecla: 'cmd+t', motivo: 'm' })
    expect(calls.map((c) => c[0])).toEqual(['ordenador_tecla', 'ordenador_captura'])
    expect(typeof out).not.toBe('string')
  })
})

describe('Manos libres: mirar de cerca y esperar lo justo (ideas de DeskDive)', () => {
  it('la zona de cerca rodea el punto y no se sale de la pantalla', () => {
    expect(zoomBox(720, 450, 1440, 900)).toEqual({ left: 504, top: 315, width: 432, height: 270 })
    expect(zoomBox(1430, 5, 1440, 900)).toEqual({ left: 1008, top: 0, width: 432, height: 270 })
  })

  it('pasa el punto del recorte a la pantalla entera', () => {
    expect(fromZoom({ x: 0, y: 0 }, { left: 100, top: 50, width: 401, height: 201 })).toEqual({ x: 100, y: 50 })
    expect(fromZoom({ x: 1000, y: 500 }, { left: 100, top: 50, width: 401, height: 201 })).toEqual({ x: 500, y: 150 })
  })

  it('lee el punto de la respuesta del modelo', () => {
    expect(parsePoint('{"x": 912, "y": 40}')).toEqual({ x: 912, y: 40 })
    expect(parsePoint('<think>mmm</think> x=10, y=20')).toEqual({ x: 10, y: 20 })
    expect(parsePoint('[300, 700]')).toEqual({ x: 300, y: 700 })
    expect(parsePoint('{"x":null}')).toBeNull()
  })

  it('afina el clic mirando de cerca lo que dice el motivo', async () => {
    const { tools, calls } = fake()
    const asked: string[] = []
    const t = withVisionScale(tools, async () => {}, {
      crop: async () => 'recorte',
      refine: async (img, target) => {
        asked.push(`${img.data}|${target}`)
        return { x: 1000, y: 0 }
      }
    })
    await t.run('ordenador_captura', {})
    await t.run('ordenador_clic', { x: 500, y: 500, motivo: 'la X de cerrar' })
    expect(asked).toEqual(['recorte|la X de cerrar'])
    // La zona de 432×270 alrededor de (720, 450): su esquina de arriba a la derecha.
    expect(calls[1][1]).toMatchObject({ x: 935, y: 315 })
  })

  it('si el modelo no lo ve de cerca, vale el primer punto', async () => {
    const { tools, calls } = fake()
    const t = withVisionScale(tools, async () => {}, { crop: async () => 'recorte', refine: async () => null })
    await t.run('ordenador_captura', {})
    await t.run('ordenador_senalar', { forma: 'circulo', x: 500, y: 500, texto: 'aquí' })
    expect(calls[1][1]).toMatchObject({ x: 720, y: 450 })
  })

  it('tras el clic, mira otra vez solo mientras la pantalla siga igual', async () => {
    let n = 0
    const calls: string[] = []
    const waits: number[] = []
    const tools: LocalExtraTools = {
      defs: [],
      vision: true,
      run: async (name) => {
        calls.push(name)
        if (name !== 'ordenador_captura') return 'Hecho.'
        n++
        // Igual las dos primeras veces (antes del clic y justo después); luego cambia.
        return { text: 'p', image: { data: n <= 2 ? png(1440, 900) : png(1441, 900), mimeType: 'image/png' } }
      }
    }
    const t = withVisionScale(tools, async (ms) => void waits.push(ms))
    await t.run('ordenador_captura', {})
    await t.run('ordenador_tecla', { tecla: 'cmd+t' })
    expect(calls).toEqual(['ordenador_captura', 'ordenador_tecla', 'ordenador_captura', 'ordenador_captura'])
    expect(waits).toEqual([SETTLE_MS.ordenador_clic.min, STEP_MS])
  })
})

describe('Manos libres: la pantalla mirada mientras hablas (idea de OpenSky)', () => {
  it('la captura que va con el encargo sirve para el primer clic, sin otra captura antes', async () => {
    const { tools, calls } = fake(1000, 500)
    const t = withVisionScale({ ...tools, initialImage: async () => ({ data: png(1000, 500), mimeType: 'image/png' }) }, async () => {})
    expect(await t.initialImage?.()).not.toBeNull()
    await t.run('ordenador_clic', { x: 100, y: 100, motivo: 'm' })
    expect(calls[0]).toEqual(['ordenador_clic', { x: 100, y: 50, motivo: 'm' }])
  })
})

describe('Manos libres con Dexter', () => {
  function withDexter(fail?: Error): ReturnType<typeof fake> {
    const f = fake()
    const run = f.tools.run
    f.tools.run = async (name, args) => {
      if (name === 'ordenador_dexter') {
        f.calls.push([name, args])
        if (fail) throw fail
        return 'Hecho con Dexter en 900 ms. Haz una captura para comprobar el resultado.'
      }
      return run(name, args)
    }
    return f
  }

  it('el clic con objetivo lo hace Dexter, sin coordenadas, y devuelve la pantalla nueva', async () => {
    const { tools, calls } = withDexter()
    const t = withVisionScale(tools, async () => {}, { dexter: true })
    await t.run('ordenador_captura', {})
    const out = await t.run('ordenador_clic', { x: 250, y: 500, motivo: 'enviar', objetivo: 'the "Send" button' })
    expect(calls[1]).toEqual(['ordenador_dexter', { objetivo: 'the "Send" button', boton: undefined, doble: undefined, motivo: 'enviar' }])
    expect(calls.some(([n]) => n === 'ordenador_clic')).toBe(false)
    expect((out as { text: string }).text).toContain('Así ha quedado la pantalla')
  })

  it('si Dexter falla, el clic va por las coordenadas (y sin «objetivo»)', async () => {
    const { tools, calls } = withDexter(new Error('DEXTER:arrancando: Dexter se está preparando'))
    const t = withVisionScale(tools, async () => {}, { dexter: true })
    await t.run('ordenador_captura', {})
    await t.run('ordenador_clic', { x: 250, y: 500, motivo: 'm', objetivo: 'the "Send" button' })
    expect(calls.find(([n]) => n === 'ordenador_clic')).toEqual(['ordenador_clic', { x: 360, y: 450, motivo: 'm' }])
    // «arrancando» se arregla solo: el siguiente clic vuelve a probar Dexter.
    await t.run('ordenador_clic', { x: 250, y: 500, motivo: 'm', objetivo: 'x' })
    expect(calls.filter(([n]) => n === 'ordenador_dexter')).toHaveLength(2)
  })

  it('sin Dexter en este sistema no se vuelve a probar en la charla', async () => {
    const { tools, calls } = withDexter(new Error('DEXTER:sistema: Dexter aún no va en este sistema'))
    const t = withVisionScale(tools, async () => {}, { dexter: true })
    await t.run('ordenador_captura', {})
    await t.run('ordenador_clic', { x: 1, y: 1, objetivo: 'x' })
    await t.run('ordenador_clic', { x: 1, y: 1, objetivo: 'x' })
    expect(calls.filter(([n]) => n === 'ordenador_dexter')).toHaveLength(1)
  })

  it('si la persona coge el ratón, se para todo', async () => {
    const { tools } = withDexter(new Error('DEXTER:persona: user took control'))
    const t = withVisionScale(tools, async () => {}, { dexter: true })
    await expect(t.run('ordenador_clic', { x: 1, y: 1, objetivo: 'x' })).rejects.toThrow(/ratón/)
  })

  it('sin Dexter encendido, ni lo intenta', async () => {
    const { tools, calls } = withDexter()
    const t = withVisionScale(tools, async () => {})
    await t.run('ordenador_captura', {})
    await t.run('ordenador_clic', { x: 250, y: 500, objetivo: 'x' })
    expect(calls.some(([n]) => n === 'ordenador_dexter')).toBe(false)
  })

  it('al modelo se le pide el objetivo en inglés', () => {
    const d = scaledDefs(fake().tools.defs).find((x) => x.name === 'ordenador_clic')
    expect((d?.inputSchema as { properties: Record<string, unknown> }).properties.objetivo).toBeTruthy()
  })
})

it('el recorte sin objetivo cancela el clic y no acepta coordenadas vacías', async () => {
  const { tools, calls } = fake()
  const api = withVisionScale(tools, async () => {}, { refine: async () => null, crop: async () => 'imagen', dexter: true })
  await api.run('ordenador_captura', {})
  await expect(api.run('ordenador_clic', { x: 50, y: 80, motivo: 'primero', objetivo: 'último' })).rejects.toThrow()
  expect(calls.map((c) => c[0])).toEqual(['ordenador_captura'])
  expect(fromScale(null, 900)).toBeUndefined()
  expect(parsePoint('{"x":-10,"y":75}')).toBeNull()
})

it('un fallo incierto de Dexter no produce un clic duplicado', async () => {
  const { tools, calls } = fake()
  const api = withVisionScale(
    {
      ...tools,
      run: async (n, a) => {
        if (n === 'ordenador_dexter') throw new Error('DEXTER:fallo: tiempo agotado')
        return tools.run(n, a)
      }
    },
    async () => {},
    { dexter: true }
  )
  await expect(api.run('ordenador_clic', { x: 100, y: 100, objetivo: 'X' })).rejects.toThrow()
  expect(calls).toEqual([])
})
