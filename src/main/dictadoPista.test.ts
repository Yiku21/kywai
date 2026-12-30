import { describe, expect, it } from 'vitest'
import { pickDraftModel } from '@shared/whisperModel'
import { DICTATION_HINT, dropHintEcho } from './voice'

describe('dictado en directo: modelo y pista', () => {
  it('quita la pista repetida, no lo que dice la persona', () => {
    expect(dropHintEcho(DICTATION_HINT)).toBe('')
    expect(dropHintEcho('Claude, Codex, Hermes')).toBe('')
    expect(dropHintEcho('GitHub.')).toBe('GitHub.')
    expect(dropHintEcho('Dile a Claude que use Codex')).toBe('Dile a Claude que use Codex')
  })

  it('el borrador usa «small» donde el equipo puede, y respeta el elegido a mano', () => {
    const gb = 1024 ** 3
    expect(pickDraftModel(12 * gb, 10, 'base')).toBe('small')
    expect(pickDraftModel(2 * gb, 10, 'base')).toBe('base')
    expect(pickDraftModel(12 * gb, 2, 'base')).toBe('base')
    expect(pickDraftModel(64 * gb, 16, 'tiny')).toBe('tiny')
  })
})
