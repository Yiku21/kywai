import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }) } }))
vi.mock('./computerOverlay', () => ({ stopComputer: vi.fn() }))

import { handsFreeBrief, handsFreeEnded, isHandsFree, markHandsFree, TAKEOVER_PX, userTookOver } from './manosLibres'
import { isStopPhrase } from '@shared/manosLibres'

describe('Manos libres en el motor', () => {
  it('recuerda qué peticiones son de manos libres hasta que terminan', () => {
    markHandsFree('r1')
    expect(isHandsFree('r1')).toBe(true)
    expect(isHandsFree('r2')).toBe(false)
    expect(isHandsFree(undefined)).toBe(false)
    handsFreeEnded('r1')
    expect(isHandsFree('r1')).toBe(false)
  })

  it('para si la persona aleja el ratón de donde lo dejó el agente (no mientras aún llega)', () => {
    const agent = { x: 100, y: 100, at: 1000 }
    expect(userTookOver({ x: 100 + TAKEOVER_PX + 10, y: 100 }, agent, null, 1200)).toBe(false)
    expect(userTookOver({ x: 105, y: 102 }, agent, null, 5000)).toBe(false)
    expect(userTookOver({ x: 400, y: 300 }, agent, null, 5000)).toBe(true)
  })

  it('antes de que el agente lo mueva, tocar el ratón no corta la orden', () => {
    expect(userTookOver({ x: 10, y: 10 }, null, { x: 0, y: 0 }, 0)).toBe(false)
    expect(userTookOver({ x: 200, y: 0 }, null, { x: 0, y: 0 }, 0)).toBe(false)
    expect(userTookOver({ x: 200, y: 0 }, null, null, 0)).toBe(false)
  })

  it('el encargo lleva lo dicho y pide mirar la pantalla y mover el ratón', () => {
    const b = handsFreeBrief('abre la calculadora')
    expect(b).toContain('«abre la calculadora»')
    expect(b).toContain('ordenador_captura')
    expect(b).toContain('ordenador_clic')
  })

  it('pide atajos antes que clics (una pestaña nueva es cmd+t, no ir a los ajustes)', () => {
    const b = handsFreeBrief('abre una pestaña nueva en Google')
    expect(b).toContain('pestaña nueva = cmd+t')
    expect(b).toMatch(/no abras menús, ajustes ni extensiones/)
    expect(b.indexOf('ordenador_tecla')).toBeLessThan(b.indexOf('3) ordenador_clic'))
  })

  it('«para» solo cuenta como orden suelta', () => {
    for (const s of ['para', 'Para.', '¡Para!', 'detente', '¡Detente! ¡Qué!', 'Stop', 'basta', 'para ya']) expect(isStopPhrase(s)).toBe(true)
    for (const s of ['para abrir el correo', 'abre Chrome', 'parada de autobús', 'detente que tengo una duda']) expect(isStopPhrase(s)).toBe(false)
  })
})
