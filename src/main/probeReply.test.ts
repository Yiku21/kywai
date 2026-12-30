import { describe, expect, it } from 'vitest'
import { PROBE_PHRASE, cleanProbeReply } from './probeReply'

describe('cleanProbeReply', () => {
  it('quita la cabecera de Aider y su razonamiento, y deja la respuesta', () => {
    const raw = [
      'Aider v0.86.2',
      'Model: openrouter/nvidia/nemotron-3-ultra-550b-a55b:free with ask edit format',
      'Git repo: none',
      'Repo-map: disabled',
      '--------------',
      '►',
      '**THINKING**',
      'The user wants me to reply with a specific Spanish phrase: "Estoy activo y funcionando."',
      '------------',
      '► **ANSWER**',
      'Estoy activo y funcionando.',
      'Tokens: 1.2k sent, 12 received.'
    ].join('\n')
    expect(cleanProbeReply(raw)).toBe(PROBE_PHRASE)
  })

  it('sin ANSWER (cortado), no enseña el razonamiento', () => {
    const raw = 'Aider v0.86.2\nRepo-map: disabled\n---\n► **THINKING**\nThe user wants me to reply in English. The phr'
    expect(cleanProbeReply(raw)).toBe('')
  })

  it('quita <think> y deja otras respuestas tal cual', () => {
    expect(cleanProbeReply('<think>razono en inglés</think>\nHola, sigo aquí.')).toBe('Hola, sigo aquí.')
    expect(cleanProbeReply('Claro: «Estoy activo y funcionando»')).toBe(PROBE_PHRASE)
    expect(cleanProbeReply('Funciono bien, gracias.')).toBe('Funciono bien, gracias.')
  })
})
