import { describe, expect, it } from 'vitest'
import { OBJETOS, OBJETO_NOMBRE, objetoColor, objetoEyeColor, objetoFor, objetoState, parseAcabado } from './objetos'
import { cleanFigure } from '@shared/agentFigure'
import { parseSkin } from '@/scene/agentSkin'

// 13 dic 2026: «Objetos» (open-bot-avatar) como aspecto nuevo de los agentes, junto al peluche.
describe('aspecto «Objetos»', () => {
  it('trae los objetos del paquete y de la galería', () => {
    expect(Object.keys(OBJETOS).length).toBeGreaterThanOrEqual(20)
    for (const id of ['mug', 'chat', 'brain', 'rocket', 'ghost']) expect(OBJETOS[id]).toBeTruthy()
  })

  it('cada motor tiene su objeto y los demás uno fijo por su id', () => {
    expect(objetoFor({ name: 'Claude', provider: 'claude' }).id).toBe('brain')
    expect(objetoFor({ name: 'kywai' }, 'cotorra').id).toBe('chat')
    expect(objetoFor({ name: 'Hermes', provider: 'hermes' }).id).toBe('chat')
    const a = objetoFor({ id: 'mi-agente', name: 'Mi agente' })
    expect(objetoFor({ id: 'mi-agente', name: 'Mi agente' }).id).toBe(a.id)
  })

  it('lo que hace el agente cambia la cara del objeto', () => {
    expect(objetoState('trabaja').state).toBe('working')
    expect(objetoState('piensa').state).toBe('thinking')
    expect(objetoState('te-necesita').state).toBe('blocked')
    expect(objetoState('duerme').state).toBe('waiting')
    expect(objetoState('error').state).toBe('blocked')
    expect(objetoState('celebra')).toEqual({ state: 'done', mood: 'happy' })
    expect(objetoState(undefined).state).toBe('idle')
  })

  it('ojos que se ven sobre cualquier color', () => {
    expect(objetoEyeColor('#111111')).not.toBe('#151515')
    expect(objetoEyeColor('#ffd34d')).toBe('#151515')
  })

  it('se guarda el aspecto y el acabado; peluche sigue de fábrica', () => {
    expect(parseSkin('objetos')).toBe('objetos')
    expect(parseSkin(null)).toBe('peluche')
    expect(parseAcabado('cristal')).toBe('cristal')
    expect(parseAcabado('raro')).toBe('afelpado')
  })

  // 13 dic 2026: «aquí es donde deberías poder elegir la forma y color de cada uno».
  it('cada agente puede llevar su objeto, su color y su acabado', () => {
    const figure = cleanFigure({ shape: 'cubo', objeto: 'rocket', color: '#e85aa6', objetoAcabado: 'cristal' })
    expect(figure).toMatchObject({ objeto: 'rocket', color: '#e85aa6', objetoAcabado: 'cristal' })
    const agent = { id: 'x', name: 'Claude', provider: 'claude' as const, color: '#d97757', figure: figure! }
    expect(objetoFor(agent).id).toBe('rocket')
    expect(objetoColor(agent)).toBe('#e85aa6')
    expect(cleanFigure({ shape: 'cubo', objetoAcabado: 'oro' })).toBeNull()
    expect(cleanFigure({ shape: 'cubo', objeto: '<script>' })).toBeNull()
  })

  it('todos los objetos tienen nombre', () => {
    for (const id of Object.keys(OBJETOS)) expect(OBJETO_NOMBRE[id]).toBeTruthy()
  })
})
