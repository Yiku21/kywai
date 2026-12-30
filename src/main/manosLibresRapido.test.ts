import { describe, expect, it } from 'vitest'
import { MAX_LABELS, normalize, quickCommand } from './manosLibresRapido'

describe('Manos libres: órdenes al momento, sin el modelo (ideas de OpenSky)', () => {
  it('quita lo que sobra al hablar', () => {
    expect(normalize('¡Oye kywai, abre una pestaña nueva, por favor!')).toBe('abre una pestana nueva')
  })

  it('las órdenes fijas son un atajo de teclado', () => {
    expect(quickCommand('Pestaña nueva')).toMatchObject({ kind: 'tecla', tecla: 'cmd+t' })
    expect(quickCommand('ábreme una pestaña nueva')).toMatchObject({ tecla: 'cmd+t' })
    expect(quickCommand('cierra la pestaña')).toMatchObject({ tecla: 'cmd+w' })
    expect(quickCommand('atrás')).toMatchObject({ tecla: 'alt+izquierda' })
    expect(quickCommand('baja un poco más')).toMatchObject({ tecla: 'avpag' })
    expect(quickCommand('Recarga la página.')).toMatchObject({ tecla: 'cmd+r' })
  })

  it('lo que necesita pensar va al modelo', () => {
    expect(quickCommand('abre Chrome con mi perfil y busca vuelos a Madrid')).toBeNull()
    expect(quickCommand('pestaña nueva y entra en gmail')).toBeNull()
    expect(quickCommand('¿qué hora es?')).toBeNull()
  })

  it('números: enseñarlos y pulsar uno (en cifra o en palabra)', () => {
    expect(quickCommand('enséñame los números')).toEqual({ kind: 'numeros' })
    expect(quickCommand('Muestra los números')).toEqual({ kind: 'numeros' })
    expect(quickCommand('clic en el 3')).toEqual({ kind: 'clic', numero: 3, doble: false })
    expect(quickCommand('pulsa el siete')).toEqual({ kind: 'clic', numero: 7, doble: false })
    expect(quickCommand('doble clic en el 2')).toEqual({ kind: 'clic', numero: 2, doble: true })
    expect(quickCommand(`clic en el ${MAX_LABELS + 1}`)).toBeNull()
  })
})
