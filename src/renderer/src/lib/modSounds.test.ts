import { describe, expect, it } from 'vitest'
import type { ModInfo } from '@shared/extensions'
import { pickModSounds, playModSound, sayDuration } from './modSounds'

const mod = (name: string, over: Partial<ModInfo> = {}): ModInfo => ({ name, title: name, description: '', source: '', enabled: true, commands: [], hooks: [], panels: [], themes: [], sounds: [], permissions: [], hooksAllowed: false, shadowed: [], ...over })

describe('sonidos de los mods', () => {
  it('gana el primer mod encendido que cambia cada aviso', () => {
    const map = pickModSounds([
      mod('apagado', { enabled: false, sounds: [{ on: 'message', say: 'no' }] }),
      mod('risa', { sounds: [{ on: 'message', say: 'ajajajaj' }] }),
      mod('otro', { sounds: [{ on: 'message', say: 'tarde' }, { on: 'error', say: 'uy' }] }),
      { ...mod('viejo'), sounds: undefined } as unknown as ModInfo
    ])
    expect(map.get('message')).toEqual({ on: 'message', say: 'ajajajaj', mod: 'risa' })
    expect(map.get('error')?.mod).toBe('otro')
    expect(map.size).toBe(2)
  })

  it('sin mod suena el de kywai; con el volumen a cero, nada', () => {
    const map = pickModSounds([mod('risa', { sounds: [{ on: 'message', say: 'ajajajaj' }] })])
    expect(playModSound(map, 'taskStart', 1)).toBeNull()
    expect(playModSound(map, 'message', 0)).toBe(0)
  })

  it('una frase larga dura más, con tope', () => {
    expect(sayDuration('ja')).toBeLessThan(sayDuration('ajajajajajajajaja'))
    expect(sayDuration('x'.repeat(500))).toBe(6)
  })
})
