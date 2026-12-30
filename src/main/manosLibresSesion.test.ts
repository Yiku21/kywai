import { beforeEach, describe, expect, it, vi } from 'vitest'

const runs: { prompt: string; signal: AbortSignal; resolve: (t: string) => void }[] = []
const states: string[] = []
const said: string[] = []
const tools: [string, Record<string, unknown>][] = []

vi.mock('./sistema', () => ({ app: { getPath: () => '/tmp' },  }))
vi.mock('./agents', () => ({
  runAgent: (o: { prompt: string; signal: AbortSignal }) =>
    new Promise((ok) => {
      const r = { prompt: o.prompt, signal: o.signal, resolve: (t: string) => ok({ ok: true, text: t, usage: { input: 0, output: 0 } }) }
      runs.push(r)
      o.signal.addEventListener('abort', () => ok({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'cancelled' }))
    })
}))
vi.mock('./computerControl', () => ({
  isRisky: (...texts: string[]) => texts.some((t) => /enviar|contraseña/i.test(t)),
  messageOrigin: vi.fn(() => undefined),
  computerVisibleTools: () => [],
  computerTool: vi.fn(async (_c: unknown, name: string, args: Record<string, unknown>) => {
    tools.push([name, args])
    if (args.op === 'leer') return JSON.stringify({ token: 'vista', app: 'prueba', controls: [{ id: 1, name: 'Enviar', role: 'button', group: 1 }] })
    return 'Hecho.'
  }),
  computerState: async (_p: string, t: string) => void states.push(t),
  computerSay: async (_p: string, t: string) => void said.push(t)
}))
vi.mock('./config', () => ({ getConfig: () => ({ agents: [{ id: 'k', name: 'Agente kywai', provider: 'kywai' }], agentAccess: 'ask' }) }))
vi.mock('./projects', () => ({ workRoot: () => '/tmp' }))

import { computerTool, messageOrigin } from './computerControl'
import { deviceBridge } from './deviceBridge'
import { fastIntent, addressedToMe, endHandsFree, handsFreeSay, handsFreeHold, isConfirmation, isHandsFreeTurn, stepText, turnPrompt } from './manosLibresSesion'

const tick = () => new Promise((r) => setTimeout(r, 0))

describe('Manos libres: una sesión de voz fuera del chat', () => {
  beforeEach(() => {
    runs.length = 0
    states.length = 0
    said.length = 0
  })

  it('cuenta lo que ya pasó para que «no, el de abajo» se entienda', () => {
    const p = turnPrompt('no, el de abajo', [{ said: 'abre el correo', steps: ['abriste chrome', 'clic (Gmail)'], answer: '', cut: true }])
    expect(p).toContain('«no, el de abajo»')
    expect(p).toContain('Dijo «abre el correo» → hiciste: abriste chrome; clic (Gmail) (te cortó a mitad')
  })

  it('reconoce un «sí» para lo que pidió confirmar', () => {
    for (const s of ['sí, envíalo', 'Vale', 'hazlo', 'Adelante']) expect(isConfirmation(s)).toBe(true)
    for (const s of ['abre el correo', 'simplemente cierra eso']) expect(isConfirmation(s)).toBe(false)
  })

  it('cuenta cada paso en una frase', () => {
    expect(stepText('ordenador_tecla', { tecla: 'cmd+t' }).state).toBe('Pulsando cmd+t')
  })

  it('lo nuevo corta lo de antes (no se quedan dos a la vez) y la respuesta sale en pantalla', async () => {
    const a = await handsFreeSay('p1', 'abre el correo en Chrome')
    await tick()
    expect(runs).toHaveLength(1)
    const b = await handsFreeSay('p1', 'no, cierra el navegador')
    await tick()
    expect(runs[0].signal.aborted).toBe(true)
    expect(runs).toHaveLength(2)
    expect(runs[1].prompt).toContain('te cortó a mitad')
    expect(a && isHandsFreeTurn(a)).toBe(false)
    runs[1].resolve('Listo, cerrado.')
    await tick()
    await tick()
    expect(said).toEqual(['Listo, cerrado.'])
    expect(b && isHandsFreeTurn(b)).toBe(false)
  })

  it('«para» corta y no empieza nada', async () => {
    await handsFreeSay('p2', 'abre la calculadora')
    await tick()
    expect(await handsFreeSay('p2', 'para')).toBeNull()
    expect(runs[0].signal.aborted).toBe(true)
    expect(runs).toHaveLength(1)
    expect(states).toContain('Parado')
  })

  it('una negación corta la acción y una corrección no autoriza un envío', async () => {
    tools.length = 0
    await handsFreeSay('voz-es', 'abre la calculadora')
    await handsFreeSay('voz-es', 'No pulses Buscar.')
    expect(runs[0].signal.aborted).toBe(true)
    expect(runs).toHaveLength(1)
    await handsFreeSay('voz-es', 'Pursa el botón de Enviar')
    expect(said.at(-1)).toContain('¿Confirmas')
    await handsFreeSay('voz-es', 'No quiero que pulses enviar')
    expect(tools.some(([, a]) => a.op === 'pulsar')).toBe(false)
    expect(runs).toHaveLength(1)
    endHandsFree('voz-es')
  })

  it('un nombre duplicado o una orden recuperada sin destino no pasan al modelo ni hacen clic', async () => {
    tools.length = 0
    const controls = [1, 2].map(id => ({ id, name: 'Vista previa', group: 1, role: 'button' }))
    vi.mocked(computerTool)
      .mockResolvedValueOnce(JSON.stringify({ token: 'vista', app: 'prueba', controls }))
      .mockResolvedValueOnce('')
    await handsFreeSay('sin-destino', 'Pulsa Vista previa.')
    await handsFreeSay('sin-destino', 'Puesa buscar.')
    expect(said).toHaveLength(2)
    expect(tools).toHaveLength(0)
    expect(runs).toHaveLength(0)
    endHandsFree('sin-destino')
  })

  it('cada uso empieza de cero: al apagar se olvida lo hablado (18 dic 2026)', async () => {
    await handsFreeSay('p3', 'abre el correo')
    await tick()
    runs[0].resolve('Abierto.')
    await tick()
    await tick()
    endHandsFree('p3')
    await handsFreeSay('p3', 'cierra eso')
    await tick()
    expect(runs).toHaveLength(2)
    expect(runs[1].prompt).not.toContain('abre el correo')
  })
})

describe('Manos libres: escuchar solo a quien le habla (18 dic 2026)', () => {
  it('lo corto («no», «espera», «el otro») siempre va con el agente, sin preguntar', async () => {
    const ask = vi.fn(async () => 'NO')
    expect(await addressedToMe('no, espera', 'abre Chrome', ask)).toBe(true)
    expect(ask).not.toHaveBeenCalled()
  })

  it('una charla de fondo no corta lo que está haciendo', async () => {
    expect(await addressedToMe('oye mamá, ¿has visto mis llaves en la cocina?', 'abre Chrome', async () => 'NO')).toBe(false)
    expect(await addressedToMe('pero entra con el perfil mío, no con ese', 'abre Chrome', async () => 'SI')).toBe(true)
  })

  it('si el modelo no contesta, se toma como que le habla (mejor cortar que no escuchar)', async () => {
    expect(
      await addressedToMe('pero entra con el perfil mío', 'abre Chrome', async () => {
        throw new Error('sin red')
      })
    ).toBe(true)
  })
})

describe('Manos libres: órdenes rápidas sin el modelo (18 dic 2026)', () => {
  it.each([['mismo', 1], ['otro', 2]] as const)('primera frase desde el %s equipo al terminar la lectura anticipada', async (origin, count) => {
    const devices = vi.spyOn(deviceBridge, 'computerDevices').mockReturnValue([{ id: 'mismo', name: 'PC' }])
    vi.stubEnv('KYWAI_CLOUD', '1')
    try {
      tools.length = 0
      handsFreeHold('primera', true)
      vi.mocked(messageOrigin).mockReturnValueOnce(origin)
      await handsFreeSay('primera', 'Pulsa enviar')
      expect(tools.filter(([, args]) => args.op === 'leer')).toHaveLength(count)
      expect(tools.some(([, args]) => args.op === 'pulsar')).toBe(false)
    } finally {
      endHandsFree('primera')
      devices.mockRestore()
      vi.unstubAllEnvs()
    }
  })

  it('en Cloud no pone avisos en la cola delante de la pulsación ni manda progreso después de acabar', async () => {
    vi.useFakeTimers()
    vi.stubEnv('KYWAI_CLOUD', '1')
    try {
      states.length = 0
      tools.length = 0
      await handsFreeSay('puente', 'Pestaña nueva')
      await vi.advanceTimersByTimeAsync(500)
      expect(tools.map(([name]) => name)).toEqual(['ordenador_tecla'])
      expect(states).toEqual(['Hecho'])
    } finally {
      vi.useRealTimers()
      vi.unstubAllEnvs()
    }
  })

  it('«pestaña nueva» pulsa el atajo al momento, sin preguntar al modelo', async () => {
    runs.length = 0
    tools.length = 0
    expect(await handsFreeSay('p9', 'Pestaña nueva, por favor')).toBeNull()
    expect(runs).toHaveLength(0)
    expect(tools).toEqual([['ordenador_tecla', { tecla: 'cmd+t', motivo: 'Pestaña nueva' }]])
  })

  it('«clic en el 3» sin números puestos lo explica en pantalla y no pulsa nada', async () => {
    tools.length = 0
    said.length = 0
    await handsFreeSay('p10', 'clic en el 3')
    expect(tools).toHaveLength(0)
    expect(said.at(-1)).toContain('enséñame los números')
  })
})

describe('Seguridad del turno de voz', () => {
  it('la confirmación caduca con otra orden y nunca se concede por prefijo', async () => {
    tools.length = 0
    expect(isConfirmation('sí, pero espera')).toBe(false)
    expect(isConfirmation('vale, no lo envíes')).toBe(false)
    await handsFreeSay('confirm', 'Pulsa enviar')
    expect(said.at(-1)).toContain('¿Confirmas')
    await handsFreeSay('confirm', 'sí, bórralo')
    expect(tools.some(([, a]) => a.op === 'pulsar')).toBe(false)
    await handsFreeSay('confirm', 'Pulsa enviar')
    await handsFreeSay('confirm', 'vale, no lo envíes')
    await handsFreeSay('confirm', 'sí')
    expect(tools.some(([, a]) => a.op === 'pulsar')).toBe(false)
    await handsFreeSay('confirm', 'Pulsa enviar')
    await handsFreeSay('confirm', 'sí')
    await handsFreeSay('confirm', 'sí')
    expect(tools.filter(([, a]) => a.op === 'pulsar')).toHaveLength(1)
    endHandsFree('confirm')
  })
  it('un atajo nuevo espera el final de una entrada ya enviada', async () => {
    tools.length = 0
    let release!: () => void
    vi.mocked(computerTool).mockImplementationOnce(
      () =>
        new Promise<string>((r) => {
          release = () => r('ok')
        })
    )
    const a = handsFreeSay('cola', 'pestaña nueva')
    await tick()
    const b = handsFreeSay('cola', 'atrás')
    await new Promise((r) => setTimeout(r, 460))
    expect(tools.map((t) => t[0])).toEqual(['ordenador_cancelar'])
    release()
    await Promise.all([a, b])
    expect(tools.at(-1)?.[1].tecla).toBe('alt+izquierda')
    endHandsFree('cola')
  })
  it('búsqueda en un solo paso y sin perder acentos', () => {
    expect(fastIntent('Abre una pestaña nueva y busca montañas de Asturias.')).toMatchObject({
      kind: 'web',
      url: 'https://www.google.com/search?q=monta%C3%B1as%20de%20Asturias'
    })
    expect(fastIntent('Abre el correo. Y el primer mensaje.')).toMatchObject({ kind: 'web', first: true })
    expect(fastIntent('Busca mi contraseña')).toBeNull()
    expect(fastIntent('Busca en Google mi contraseña')).toBeNull()
    expect(fastIntent('Busca mis archivos')).toBeNull()
    expect(fastIntent('Busca en Google montañas')).toMatchObject({ kind: 'web' })
  })
})
