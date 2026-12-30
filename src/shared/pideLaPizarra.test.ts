import { describe, expect, it } from 'vitest'
import { pideLaPizarra } from './pideLaPizarra'

describe('pideLaPizarra', () => {
  it('reconoce los mensajes que hablan de la pizarra de kywai Colab', () => {
    expect(pideLaPizarra('Revisa la pizarra kywai en colab i dime que tareas hay en proceso ahora')).toBe(true)
    expect(pideLaPizarra('ordena el tablero Kywai')).toBe(true)
    expect(pideLaPizarra('Pon esto en la Pizarra')).toBe(true)
    expect(pideLaPizarra('abre el lienzo de ideas')).toBe(true)
  })
  it('no salta con otros mensajes', () => {
    expect(pideLaPizarra('arregla el botón de ajustes')).toBe(false)
    expect(pideLaPizarra('explícame qué es un colaborador')).toBe(false)
    expect(pideLaPizarra(undefined)).toBe(false)
  })
})
