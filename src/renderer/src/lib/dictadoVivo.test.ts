import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dictationStream, insertDictated, QUIET_STOP_MS, toRate16k, type DictationPass } from './dictadoVivo'

const FRAME = 512
const frames = (seconds: number): number => Math.round((seconds * 16000) / FRAME)
const voice = (): Float32Array => Float32Array.from({ length: FRAME }, (_, i) => 0.3 * Math.sin(i / 3))
const hush = (): Float32Array => new Float32Array(FRAME)
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

function setup() {
  const calls: { pass: DictationPass; bytes: number; ok(text: string): void; fail(e: unknown): void }[] = []
  const shown: string[] = []
  const errors: unknown[] = []
  const onQuiet = vi.fn()
  const s = dictationStream({
    transcribe: (wav, pass) => new Promise((ok, fail) => void calls.push({ pass, bytes: wav.length, ok, fail })),
    onText: (t) => void shown.push(t),
    onError: (e) => void errors.push(e),
    onQuiet
  })
  const hear = (make: () => Float32Array, seconds: number): void => {
    for (let i = 0; i < frames(seconds); i++) s.feed(make())
  }
  return { s, calls, shown, errors, onQuiet, hear }
}

describe('dictado en directo', () => {
  it('mientras hablas sale un borrador y, al cerrar el trozo, el repaso lo corrige', async () => {
    const { s, calls, shown, hear } = setup()
    hear(voice, 1)
    await tick()
    expect(calls.map((c) => c.pass)).toEqual(['borrador'])
    calls[0].ok(' ola que tal ')
    await tick()
    expect(shown).toEqual(['ola que tal'])
    hear(hush, 2.6)
    await tick()
    const last = calls.at(-1)!
    expect(last.pass).toBe('frase')
    last.ok('Hola, ¿qué tal?')
    await tick()
    expect(s.text()).toBe('Hola, ¿qué tal?')
  })

  it('solo hay un borrador a la vez, y uno que llega tarde no pisa el repaso', async () => {
    const { s, calls, hear } = setup()
    hear(voice, 5)
    await tick()
    expect(calls).toHaveLength(1)
    s.stop()
    await tick()
    calls[1].ok('El bueno.')
    await tick()
    calls[0].ok('el borrador')
    await tick()
    expect(s.text()).toBe('El bueno.')
  })

  it('una pausa corta no parte la frase, salvo que el trozo ya sea largo; nunca pasa de 28 segundos', async () => {
    const { calls, hear } = setup()
    const finals = (): number => calls.filter((c) => c.pass === 'frase').length
    hear(voice, 4)
    hear(hush, 0.8)
    await tick()
    expect(finals()).toBe(0)
    hear(voice, 9)
    hear(hush, 0.8)
    await tick()
    expect(finals()).toBe(1)
    hear(voice, 29)
    await tick()
    expect(finals()).toBe(2)
    // Cabe en la petición de 1 MB del servidor (src/main/webServer.ts).
    expect(Math.max(...calls.map((c) => c.bytes))).toBeLessThan(1024 * 1024)
  })

  it('con el detector, un ruido fuerte no abre un trozo ni lo alarga, y la voz sí lo abre', async () => {
    const { s, calls, hear } = setup()
    const finals = (): number => calls.filter((c) => c.pass === 'frase').length
    const noise = (seconds: number): void => {
      for (let i = 0; i < frames(seconds); i++) s.feed(voice(), 0.1)
    }
    noise(3)
    hear(hush, 2)
    await tick()
    expect(calls).toHaveLength(0)
    for (let i = 0; i < frames(1); i++) s.feed(voice(), 0.9)
    // Se acaba de hablar, pero el teclado sigue sonando.
    noise(1.8)
    await tick()
    expect(finals()).toBe(1)
  })

  it('una orden corta se cierra con una pausa más corta y avisa', async () => {
    const onPhrase = vi.fn()
    const s = dictationStream({ transcribe: async () => 'Acórtalo.', onText: () => {}, onError: () => {}, pauseMs: 1300, onPhrase })
    for (let i = 0; i < frames(1); i++) s.feed(voice())
    for (let i = 0; i < frames(1.2); i++) s.feed(hush())
    expect(onPhrase).not.toHaveBeenCalled()
    for (let i = 0; i < frames(0.2); i++) s.feed(hush())
    expect(onPhrase).toHaveBeenCalledTimes(1)
    await s.finish()
    expect(s.text()).toBe('Acórtalo.')
  })

  it('el silencio y un clic no llegan a Whisper, y al rato avisa para apagar el micrófono', async () => {
    const { calls, onQuiet, hear } = setup()
    hear(hush, 2)
    hear(voice, 0.04)
    hear(hush, QUIET_STOP_MS / 1000 + 1)
    await tick()
    expect(calls).toEqual([])
    expect(onQuiet).toHaveBeenCalledTimes(1)
  })

  it('sin borradores en este equipo, el texto sale igual al terminar', async () => {
    const { s, calls, errors, hear } = setup()
    hear(voice, 1)
    await tick()
    calls[0].fail(new Error('sin modelo rápido'))
    await tick()
    hear(voice, 3)
    await tick()
    expect(calls).toHaveLength(1)
    const done = s.finish()
    await tick()
    calls[1].ok('Hola.')
    await done
    expect(s.text()).toBe('Hola.')
    expect(errors).toEqual([])
  })

  it('si falla el repaso, se queda el borrador; sin borrador, avisa', async () => {
    const a = setup()
    a.hear(voice, 1)
    await tick()
    a.calls[0].ok('hola')
    await tick()
    const done = a.s.finish()
    await tick()
    a.calls[1].fail(new Error('x'))
    await done
    expect([a.s.text(), a.errors.length]).toEqual(['hola', 0])
    const b = setup()
    b.hear(voice, 0.5)
    const end = b.s.finish()
    await tick()
    b.calls[0].fail(new Error('x'))
    await end
    expect([b.s.text(), b.errors.length]).toEqual(['', 1])
  })

  it('al soltarlo, lo que ya se veía no cambia y lo que faltaba por salir no se pierde', async () => {
    const { s, calls, hear } = setup()
    hear(voice, 1)
    await tick()
    calls[0].ok('primero')
    await tick()
    hear(hush, 2.6)
    hear(voice, 0.5)
    expect(s.missing()).toBe(true)
    s.release()
    await tick()
    expect(s.text()).toBe('')
    for (const c of calls.slice(1, -1)) c.ok('Primero.')
    calls.at(-1)!.ok('Segundo.')
    await tick()
    expect(s.text()).toBe('Segundo.')
    expect(s.missing()).toBe(false)
  })

  it('descartado, nada vuelve a escribir', async () => {
    const { s, calls, shown, hear } = setup()
    hear(voice, 1)
    await tick()
    s.cancel()
    calls[0].ok('tarde')
    await tick()
    expect(shown).toEqual([])
  })

  describe('al enviar', () => {
    beforeEach(() => void vi.useFakeTimers())
    afterEach(() => void vi.useRealTimers())

    it('lo ya escrito espera al repaso un tope; lo que no ha salido, siempre', async () => {
      const { s, calls, hear } = setup()
      hear(voice, 1)
      await vi.advanceTimersByTimeAsync(0)
      calls[0].ok('hola')
      await vi.advanceTimersByTimeAsync(0)
      let done = false
      void s.finish(4000).then(() => (done = true))
      await vi.advanceTimersByTimeAsync(3900)
      expect(done).toBe(false)
      await vi.advanceTimersByTimeAsync(200)
      expect(done).toBe(true)

      const b = setup()
      b.hear(voice, 0.5)
      let end = false
      void b.s.finish(4000).then(() => (end = true))
      await vi.advanceTimersByTimeAsync(60_000)
      expect(end).toBe(false)
      b.calls[0].ok('Sí.')
      await vi.advanceTimersByTimeAsync(0)
      expect([end, b.s.text()]).toEqual([true, 'Sí.'])
    })
  })
})

describe('dónde entra lo dictado', () => {
  it('en el cursor, con sus espacios', () => {
    expect(insertDictated('', 'Hola', '')).toEqual({ text: 'Hola', caret: 4 })
    expect(insertDictated('Mira:', 'esto', 'aquí')).toEqual({ text: 'Mira: esto aquí', caret: 10 })
    expect(insertDictated('/video ', 'un gato', '.')).toEqual({ text: '/video un gato.', caret: 14 })
    expect(insertDictated('a', '', 'b')).toEqual({ text: 'ab', caret: 1 })
  })
})

it('pasa el audio de 48 kHz a 16 kHz', () => {
  expect([...toRate16k(Float32Array.from([0, 3, 6, 1, 1, 1]), 48000)]).toEqual([3, 1])
})
