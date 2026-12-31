import { describe, expect, it } from 'vitest'
import { createSegmenter, END_MS, MAX_UTTERANCE_MS, SPEECH_LEVEL, START_MS, startLevel } from './manosLibres'

/** Pasa niveles al cortador cada 50 ms y devuelve en qué momento salió cada aviso. */
function run(levels: Array<[number, number]>): Array<[number, string]> {
  const seg = createSegmenter()
  const out: Array<[number, string]> = []
  let now = 0
  for (const [level, ms] of levels) {
    for (let t = 0; t < ms; t += 50) {
      const ev = seg.feed(level, now)
      if (ev) out.push([now, ev])
      now += 50
    }
  }
  return out
}

describe('Manos libres: cortar lo que oye en frases', () => {
  it('una frase: empieza al hablar un rato y termina tras un silencio', () => {
    const ev = run([
      [0.01, 500],
      [0.4, 1500],
      [0.01, END_MS + 200]
    ])
    expect(ev.map((e) => e[1])).toEqual(['speech', 'end'])
    expect(ev[0][0]).toBeGreaterThanOrEqual(500 + START_MS)
    expect(ev[1][0]).toBeGreaterThanOrEqual(2000 + END_MS)
  })

  it('un golpe corto o un clic no cuentan como voz', () => {
    expect(
      run([
        [0.01, 300],
        [0.5, 100],
        [0.01, 2000]
      ])
    ).toEqual([])
  })

  it('una pausa corta entre palabras no corta la frase', () => {
    const ev = run([
      [0.4, 800],
      [0.01, 400],
      [0.4, 800],
      [0.01, END_MS + 100]
    ])
    expect(ev.map((e) => e[1])).toEqual(['speech', 'end'])
  })

  it('una frase larga se corta al llegar al máximo y sigue escuchando lo que viene', () => {
    const ev = run([[0.4, MAX_UTTERANCE_MS + 1000]])
    expect(ev.map((e) => e[1])).toEqual(['speech', 'end', 'speech'])
  })

  it('dos frases seguidas salen por separado', () => {
    const ev = run([
      [0.4, 600],
      [0.01, END_MS + 100],
      [0.4, 600],
      [0.01, END_MS + 100]
    ])
    expect(ev.map((e) => e[1])).toEqual(['speech', 'end', 'speech', 'end'])
  })
})

describe('Manos libres: solo quien habla cerca (18 dic 2026)', () => {
  it('con el detector, un ruido fuerte no empieza una frase ni la alarga; una voz lejana tampoco la empieza', () => {
    const seg = createSegmenter()
    let t = 0
    const hear = (level: number, prob: number, ms: number): string[] => {
      const out: string[] = []
      for (const end = t + ms; t < end; t += 32) {
        const ev = seg.feed(level, t, prob)
        if (ev) out.push(ev)
      }
      return out
    }
    expect(hear(0.08, 0.95, 1000)).toEqual([])
    expect(hear(0.2, 0.1, 1000)).toEqual([])
    expect(hear(0.9, 0.95, 1000)).toEqual(['speech'])
    expect(hear(0.9, 0.1, END_MS + 100)).toEqual(['end'])
  })

  it('en silencio vale el listón de siempre; con ruido de fondo, hay que sobresalir de él', () => {
    expect(startLevel(0)).toBe(SPEECH_LEVEL)
    expect(startLevel(0.1)).toBeGreaterThan(0.25)
  })

  it('una voz lejana o la tele (un poco por encima del ruido) no empieza una frase; quien habla al micro, sí', () => {
    const seg = createSegmenter()
    let t = 0
    // La habitación con ruido (la tele): el listón sube.
    for (let i = 0; i < 200; i++) seg.feed(0.1, (t += 60))
    let ev = null
    for (let i = 0; i < 20; i++) ev = seg.feed(0.16, (t += 60)) ?? ev
    expect(ev).toBeNull()
    for (let i = 0; i < 10; i++) ev = seg.feed(0.6, (t += 60)) ?? ev
    expect(ev).toBe('speech')
  })
})

import { handsFreeStream } from './manosLibres'
describe('Audio continuo de Manos libres', () => {
  it('descarta transcripciones anteriores, incluso después de Escape', async () => {
    const pending: ((text: string) => void)[] = []
    const seen: string[] = []
    const stream = handsFreeStream({
      transcribe: () => new Promise((r) => pending.push(r)),
      onText: (x) => {
        seen.push(x)
      },
      onError: (e) => {
        throw e
      },
      onState: () => {}
    })
    let now = 0
    const feed = (level: number, n: number) => {
      for (let i = 0; i < n; i++) stream.feed(new Float32Array(512).fill(level), (now += 32))
    }
    const phrase = () => {
      feed(0.3, 22)
      feed(0, 18)
    }
    phrase()
    phrase()
    await Promise.resolve()
    pending[1]('para')
    pending[0]('abre correo')
    await new Promise((r) => setTimeout(r, 0))
    phrase()
    await Promise.resolve()
    stream.interrupt()
    pending[2]('pulsa')
    await new Promise((r) => setTimeout(r, 0))
    expect(seen).toEqual(['para'])
    stream.stop()
  })
  it('el WAV no crece con las pausas y una frase que continúa invalida el primer texto', async () => {
    const lengths: number[] = []
    const seen: string[] = []
    const stream = handsFreeStream({
      transcribe: async (wav) => {
        lengths.push(wav.length)
        return String(lengths.length)
      },
      onText: (x) => {
        seen.push(x)
      },
      onError: (e) => {
        throw e
      },
      onState: () => {}
    })
    let now = 0
    const feed = (level: number, n: number) => {
      for (let i = 0; i < n; i++) stream.feed(new Float32Array(512).fill(level), (now += 32))
    }
    feed(0, 3000)
    feed(0.4, 22)
    feed(0, 9)
    feed(0.3, 22)
    feed(0, 18)
    await new Promise((r) => setTimeout(r, 0))
    expect(seen).toEqual(['2'])
    expect(lengths[0]).toBeLessThan(55000)
    stream.stop()
  })
})
