import { describe, expect, it } from 'vitest'
import { escuchaAvatar, sentimientoDe, useVozAvatar } from './vozAvatar'

describe('cara animada de «Hablar con kywai»', () => {
  it('solo muestra las ondas mientras puede oírte', () => {
    const micro = { phase: 'listening', listen: 'open', talking: false, muted: false, waiting: false, dormant: false } as const
    expect(escuchaAvatar(micro)).toBe(true)
    expect(escuchaAvatar({ ...micro, listen: 'ptt' })).toBe(false)
    expect(escuchaAvatar({ ...micro, listen: 'ptt', talking: true })).toBe(true)
    expect(escuchaAvatar({ ...micro, phase: 'hearing', muted: true })).toBe(false)
    expect(escuchaAvatar({ ...micro, dormant: true })).toBe(false)
    expect(escuchaAvatar({ ...micro, waiting: true })).toBe(false)
    expect(escuchaAvatar({ ...micro, phase: 'speaking' })).toBe(false)
  })

  it('viene encendida y apagarla se guarda en el dispositivo', () => {
    expect(useVozAvatar.getState().on).toBe(true)
    useVozAvatar.getState().set(false)
    expect(localStorage.getItem('kywai.voz.avatar.v1')).toBe('0')
    useVozAvatar.getState().set(true)
    expect(localStorage.getItem('kywai.voz.avatar.v1')).toBeNull()
  })

  it('pone cara según lo que dice kywai', () => {
    expect(sentimientoDe('¡Listo, ya está hecho!')).toBe('delighted')
    expect(sentimientoDe('¿Quieres que lo suba ahora?')).toBe('curious')
    expect(sentimientoDe('Lo siento, no pude abrir el archivo.')).toBe('unsure')
    expect(sentimientoDe('Te cuento cómo va el trabajo.')).toBe('warm')
    expect(sentimientoDe('   ')).toBeNull()
  })
})
