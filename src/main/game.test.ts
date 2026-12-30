import { describe, expect, it } from 'vitest'
import { gamePrompt, gameSlug, parseGameRequest } from './game'

describe('«/juego»', () => {
  it('lee la orden, sus nombres y el «móvil»', () => {
    expect(parseGameRequest('/juego un zorro que salta entre nubes')).toEqual({ what: 'un zorro que salta entre nubes', mobile: false })
    expect(parseGameRequest('/minijuego móvil, naves que esquivan rocas')).toEqual({ what: 'naves que esquivan rocas', mobile: true })
    expect(parseGameRequest('/game')).toEqual({ what: '', mobile: false })
    expect(parseGameRequest('/juegos de mesa')).toBeNull()
    expect(parseGameRequest('hazme un juego')).toBeNull()
  })

  it('pone el juego en su carpeta, pide que sea original y que el agente lo pruebe jugando', () => {
    expect(gameSlug('Un plataformas con un zorro ágil y muchas nubes')).toBe('un-plataformas-con-un-zorro-agil')
    const p = gamePrompt({ what: 'un zorro que salta', mobile: false }, { attachments: [], lang: 'español', stamp: 'abc' })
    expect(p).toContain('juego/un-zorro-que-salta-abc/index.html')
    expect(p).toContain('nada copiado ni imitado de un juego que existe')
    expect(p).toContain('Pruébalo jugando')
    expect(p).toContain('PRUEBA.md')
    expect(p).toContain('1280×720')
    const q = gamePrompt({ what: '', mobile: true }, { attachments: ['boceto.png'], lang: 'English', stamp: 'x' })
    expect(q).toContain('juego/boceto-x/')
    expect(q).toContain('390×844')
    expect(q).toContain('boceto.png')
  })
})
