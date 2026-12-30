import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cleanSoul, coordinatorIdentity, learnPrompt, readSoul, shouldLearn, soulSection, styleSignal, writeSoul, LEARN_EVERY, SOUL_MAX } from './coordinatorSoul'

describe('alma del coordinador', () => {
  it('la identidad es la misma para cualquier agente que coordine', () => {
    expect(coordinatorIdentity('Codex').join('\n')).toContain('Eres Codex, el asistente principal')
    expect(coordinatorIdentity('Hermes').join('\n')).toContain('navaja suiza')
  })

  it('aprende en cuanto dices cómo lo quieres, o cada pocas peticiones', () => {
    for (const s of ['hazlo más corto', 'prefiero que me des opciones', 'demasiado largo', 'al grano por favor', 'too long, shorter']) expect(styleSignal(s)).toBe(true)
    expect(styleSignal('arregla el login')).toBe(false)
    expect(shouldLearn(1, 'arregla el login')).toBe(false)
    expect(shouldLearn(LEARN_EVERY, 'arregla el login')).toBe(true)
    expect(shouldLearn(0, 'más detallado, por favor')).toBe(true)
  })

  it('solo guarda una ficha de verdad, con tope, y la lee para los encargos', () => {
    const root = mkdtempSync(join(tmpdir(), 'aicw-soul-'))
    expect(writeSoul(root, 'PLAN')).toBe('')
    expect(writeSoul(root, 'SIN CAMBIOS')).toBe('')
    expect(readSoul(root)).toBe('')
    expect(soulSection('')).toEqual([])
    const soul = writeSoul(root, '```markdown\n### Estilo\n- Respuestas cortas, al grano\n```')
    expect(soul).toBe('### Estilo\n- Respuestas cortas, al grano')
    expect(readSoul(root)).toBe(soul)
    expect(soulSection(soul).join('\n')).toContain('## Cómo es tu usuario')
    expect(cleanSoul(`### Estilo\n${'- algo largo\n'.repeat(400)}`).length).toBeLessThanOrEqual(SOUL_MAX)
  })

  it('el encargo de aprender lleva la ficha, las valoraciones y la conversación', () => {
    const p = learnPrompt({ name: 'Claude', language: 'español', current: '### Estilo\n- corto', conversation: ['Tú: más corto'], ratings: ['- 👎 a «un texto larguísimo»'] })
    expect(p).toContain('### Estilo\n- corto')
    expect(p).toContain('👎')
    expect(p).toContain('Tú: más corto')
    expect(p).toContain('SIN CAMBIOS')
  })
})
