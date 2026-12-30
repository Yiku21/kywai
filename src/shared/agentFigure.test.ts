import { describe, expect, it } from 'vitest'
import { FIGURE_SHAPES, FIGURE_TEXTURES, cleanFigure, figureOf, sanitizeCharacter } from './agentFigure'

describe('aspecto elegido de un agente (forma, color y acabado)', () => {
  it('las formas nuevas no cambian el aspecto de los agentes que no eligieron ninguna', () => {
    const classic = FIGURE_SHAPES.slice(0, 12)
    expect(classic).toEqual(['gota', 'bola', 'capsula', 'cubo', 'osito', 'flecha', 'nube', 'gato', 'conejo', 'flor', 'diamante', 'antena'])
    for (let i = 0; i < 200; i++) expect(classic).toContain(figureOf({ id: `a${i}`, name: `Agente ${i}` }).shape)
  })

  it('hay al menos 16 texturas para el cuerpo y se guardan solo las que existen', () => {
    expect(FIGURE_TEXTURES.length - 1).toBeGreaterThanOrEqual(16)
    expect(cleanFigure({ shape: 'bola', texture: 'galaxia' })).toEqual({ shape: 'bola', texture: 'galaxia' })
    expect(cleanFigure({ shape: 'bola', texture: 'liso' })).toEqual({ shape: 'bola' })
    expect(cleanFigure({ shape: 'bola', texture: 'tartan' })).toBeNull()
    expect(figureOf({ name: 'X', color: '#000000', figure: { shape: 'nube', texture: 'gominola' } })).toEqual({ shape: 'nube', color: '#000000', texture: 'gominola' })
  })

  it('un agente sin forma elegida recibe siempre la misma, sacada de su nombre, con su color', () => {
    const a = figureOf({ id: 'kimi', name: 'Kimi', color: '#E84B6A' })
    expect(a).toEqual(figureOf({ id: 'kimi', name: 'Kimi', color: '#E84B6A' }))
    expect(a.color).toBe('#e84b6a')
    expect(FIGURE_SHAPES).toContain(a.shape)
    expect(figureOf({ name: 'X', color: '#000000', figure: { shape: 'nube' } })).toEqual({ shape: 'nube', color: '#000000' })
  })

  it('solo se guardan formas y personajes válidos', () => {
    expect(cleanFigure({ shape: 'gato', color: '#AABBCC' })).toEqual({ shape: 'gato', color: '#aabbcc' })
    expect(cleanFigure({ shape: 'unicornio' })).toBeNull()
    expect(cleanFigure({ shape: 'gato', color: 'red' })).toBeNull()
    expect(cleanFigure({ shape: 'gato', character: { body: {} , x: 'a'.repeat(30_000) } })).toBeNull()
    expect(cleanFigure({ shape: 'gato', character: [] })).toBeNull()
    expect(cleanFigure(null)).toBeNull()
  })

  it('un personaje de Avatar Lab se rehace solo con sus campos', () => {
    const pip = {
      name: 'Pip',
      body: {
        primary: { type: 'sphere', width: 214, height: 202, depth: 200, roundness: 1 },
        nodes: [
          { surface: { type: 'cone', width: 84, height: 106, depth: 32, roundness: 0, morphRoundness: 0.25, tipRoundness: 0.45, baseRoundness: 0.4 }, position: [-62, -86, -16], rotation: [0, 0, -22] },
          { color: '#ffe9d4', followsHead: true, surface: { type: 'sphere', width: 78, height: 56, depth: 60, roundness: 1 }, position: [-25, 64, 66], rotation: [0, 0, 8] }
        ]
      },
      colors: { body: '#E8742F', eyes: '#1b1410' },
      style: { outline: { enabled: true, color: '#3a1d0b', width: 4, opacity: 1 } },
      face: {
        eyes: { width: 0.85, height: 0.85, gap: 1.15, shiftY: -0.1 },
        nose: { enabled: true, shape: 'inverted-triangle', roundness: 60, width: 18, height: 13, x: 0, y: 30, angle: 0 },
        mouth: { enabled: true, shape: 'curve', curve: 45, width: 22, height: 5, x: 0, y: 48, angle: 0 },
        perspective: 1
      },
      script: 'alert(1)'
    }
    const r = sanitizeCharacter(pip)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.script).toBeUndefined()
    expect((r.value.colors as { body: string }).body).toBe('#e8742f')
    expect(sanitizeCharacter({ ...pip, body: { ...pip.body, nodes: Array(17).fill(pip.body.nodes[0]) } })).toMatchObject({ ok: false })
    expect(sanitizeCharacter({ ...pip, colors: { body: 'red', eyes: '#000000' } })).toMatchObject({ ok: false })
    expect(sanitizeCharacter({ schema: 'viejo' })).toMatchObject({ ok: false })
  })
})
