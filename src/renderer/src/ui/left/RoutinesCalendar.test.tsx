import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Routine } from '@shared/types'
import { RoutinesCalendar } from './RoutinesCalendar'

const NOW = new Date(2026, 10, 29, 10, 0).getTime() // domingo 29 de noviembre de 2026
const base = { createdAt: 1, updatedAt: 1, scheduleFrom: 1, runs: [] }
const routines: Routine[] = [
  { ...base, id: 'a', name: 'Dependencias', request: 'x', enabled: true, trigger: { type: 'weekly', days: [1, 2, 3, 4, 5], time: '08:30' } },
  { ...base, id: 'b', name: 'Informe del lunes', request: 'x', enabled: false, trigger: { type: 'weekly', days: [1], time: '09:00' } },
  { ...base, id: 'c', name: 'Revisar PR', request: 'x', enabled: true, trigger: { type: 'webhook' } },
  { ...base, id: 'd', name: 'Ayer', request: 'x', enabled: true, trigger: { type: 'webhook' }, runs: [{ at: new Date(2026, 10, 27, 9, 0).getTime(), status: 'failed', reason: 'webhook' }] }
]

let root: Root
let host: HTMLDivElement
const button = (label: string): HTMLButtonElement => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(label) || b.getAttribute('aria-label') === label) as HTMLButtonElement

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => root.render(<RoutinesCalendar routines={routines} now={NOW} />))
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

describe('calendario de rutinas', () => {
  it('dibuja el mes con 6 semanas y marca hoy', () => {
    expect(host.querySelectorAll('thead th')).toHaveLength(7)
    expect(host.querySelectorAll('tbody tr')).toHaveLength(6)
    expect(host.querySelectorAll('tbody td')).toHaveLength(42)
    expect(host.querySelector('td[class*="today"]')?.textContent).toContain('29')
  })

  it('pone cada hora programada en su día, con su nombre; lo ya pasado, con su estado', () => {
    const cells = [...host.querySelectorAll('tbody td')]
    // El lunes 30 de noviembre: la diaria a las 8:30 y la apagada del lunes a las 9:00.
    const monday = cells.find((c) => c.querySelector('[class*="num"]')?.textContent === '30' && !c.className.includes('outside'))!
    expect(monday.textContent).toContain('Dependencias')
    expect(monday.textContent).toContain('Informe del lunes')
    expect(monday.querySelector('li[title*="apagada"]')).toBeTruthy()
    // Hoy (domingo) no hay nada programado y el viernes 27 salió una ejecución que falló.
    const friday = cells.find((c) => c.querySelector('[class*="num"]')?.textContent === '27' && !c.className.includes('outside'))!
    expect(friday.textContent).toContain('Ayer')
    expect(friday.querySelector('li[title*="Falló"]')).toBeTruthy()
    // Las de webhook no tienen hora: salen debajo.
    expect(host.textContent).toContain('Sin hora fija')
    expect(host.textContent).toContain('Revisar PR')
  })

  it('cambia de mes y vuelve a hoy', async () => {
    const title = (): string => host.querySelector('[aria-live="polite"]')!.textContent ?? ''
    expect(title().toLowerCase()).toContain('2026')
    const first = title()
    await act(async () => button('Mes siguiente').click())
    expect(title()).not.toBe(first)
    await act(async () => button('Hoy').click())
    expect(title()).toBe(first)
  })
})
