import { describe, expect, it } from 'vitest'
import { BUILTIN_COMMANDS } from '@shared/chatCommands'
import { PLANNED, PLANNED_COMMANDS, commandNeeds, commandRule } from './plannedCommands'

describe('las órdenes que lanza quien coordina, cada una con su ficha', () => {
  it('son órdenes de kywai de verdad y cada frase empieza por la orden que explica', () => {
    // Las de vídeo, imagen y publicar se quitaron el 15 dic 2026 (kywai es para desarrolladores).
    expect(PLANNED_COMMANDS).toEqual(['presentacion', 'diseno', 'juego', 'sprite', 'imprimir3d', 'probar', 'puedo', 'equipos', 'instalar', 'seguridad'])
    for (const c of PLANNED) {
      expect(BUILTIN_COMMANDS.some((b) => b.name === c.name)).toBe(true)
      expect(c.usage.startsWith(`«/${c.name}`)).toBe(true)
      expect(c.short.length).toBeGreaterThan(0)
    }
  })

  it('cuando llega incompleta, dice qué le falta a cada una', () => {
    expect(commandNeeds('presentacion')).toBe('el tema o un documento adjunto')
    expect(commandNeeds('sprite')).toContain('qué personaje')
    // Una orden sin requisitos o desconocida no deja la frase a medias.
    expect(commandNeeds('equipos')).toBe('algo')
    expect(commandNeeds('video')).toBe('algo')
    expect(commandNeeds(null)).toBe('algo')
  })

  it('el encargo explica enteras solo las órdenes de las que se habla, y nombra las demás', () => {
    const juego = commandRule((re) => re.test('hazme un juego de naves'))
    expect(juego).toContain('«/juego [móvil] <de qué va>»')
    expect(juego).not.toContain('«/imprimir3d')
    expect(juego).toMatch(/También lanzas tú, si las pide: \/presentacion, \/diseno, .*\/seguridad\./)
    expect(juego).toContain('Las demás órdenes (rutinas, arreglar código, extensiones…) las lanza el usuario')
    expect(juego).not.toMatch(/\/video|\/editar|\/publicar|\/miniatura/)
  })

  it('si no se habla de ninguna, una línea corta con lo que puede lanzar', () => {
    const nada = commandRule(() => false)
    expect(nada.startsWith('- "command": [] (solo si pide algo que hace una de las órdenes de kywai que lanzas tú: una presentación')).toBe(true)
    expect(nada).toContain('una auditoría de seguridad).')
    expect(nada.length).toBeLessThan(500)
  })
})
