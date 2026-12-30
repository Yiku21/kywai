import { describe, expect, it } from 'vitest'
import {
  availableState,
  cleanChoices,
  defaultChoices,
  expressionPrompt,
  isLookFile,
  LOOK_COMBINATIONS,
  LOOK_EXTRAS,
  LOOK_SHAPES,
  lookPrompt,
  lookStateFor,
  randomChoices
} from './agentLook'

describe('Crea tu agente', () => {
  it('da muchas opciones', () => {
    expect(LOOK_SHAPES.length).toBeGreaterThanOrEqual(20)
    expect(LOOK_EXTRAS.length).toBeGreaterThanOrEqual(16)
    expect(LOOK_COMBINATIONS).toBeGreaterThan(3_000_000)
  })

  it('cada agente empieza con su aspecto, siempre el mismo', () => {
    expect(defaultChoices('Claude')).toEqual(defaultChoices('claude '))
    const many = new Set(['Claude', 'Gemini', 'Codex', 'Qwen', 'Kimi', 'Auggie', 'OpenHands', 'Hermes'].map((n) => JSON.stringify(defaultChoices(n))))
    expect(many.size).toBe(8)
  })

  it('cleanChoices cambia lo desconocido por la primera opción y recorta «Algo más»', () => {
    const c = cleanChoices({ shape: 'nope', color: 'menta', eyes: 'anime', mouth: 'gato', pattern: 'x', extra: 'corona', detail: 'con\nun rayo   ' + 'x'.repeat(300) })
    expect(c?.shape).toBe('redonda')
    expect(c?.color).toBe('menta')
    expect(c?.pattern).toBe('liso')
    expect(c?.detail?.startsWith('con un rayo x')).toBe(true)
    expect(c?.detail?.length).toBe(160)
    expect(cleanChoices(null)).toBeNull()
  })

  it('el encargo a Meshy describe las piezas y el estilo', () => {
    const p = lookPrompt({ shape: 'estrella', color: 'menta', eyes: 'grandes', mouth: 'abierta', pattern: 'liso', extra: 'corona' })
    expect(p).toContain('star')
    expect(p).toContain('mint green')
    expect(p).toContain('golden crown')
    expect(p).toContain('translucent liquid jelly')
    expect(p).not.toContain(', ,')
    expect(expressionPrompt('duerme')).toContain('Keep EXACTLY the same character')
  })

  it('«Sorpréndeme» da elecciones válidas', () => {
    let i = 0
    const seq = [0, 0.99, 0.5, 0.3, 0.7, 0.2, 0.9]
    const c = randomChoices(() => seq[i++ % seq.length])
    expect(cleanChoices(c)).toEqual(c)
  })

  it('pose → expresión, y la de reposo si falta', () => {
    expect(lookStateFor('espera')).toBe('piensa')
    expect(lookStateFor('celebra')).toBe('celebra')
    expect(lookStateFor('rara')).toBe('reposo')
    expect(availableState({ states: ['reposo', 'trabaja'] }, 'duerme')).toBe('reposo')
    expect(availableState({ states: ['reposo', 'trabaja'] }, 'trabaja')).toBe('trabaja')
  })

  it('solo se sirven sus archivos', () => {
    expect(isLookFile('reposo.png')).toBe(true)
    expect(isLookFile('modelo.glb')).toBe(true)
    expect(isLookFile('../config.json')).toBe(false)
    expect(isLookFile('otra.png')).toBe(false)
  })
})
