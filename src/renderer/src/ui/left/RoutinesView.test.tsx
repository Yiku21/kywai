import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Routine, RoutineInput } from '@shared/types'

const fake = vi.hoisted(() => {
  const state = { calls: [] as Array<[string, ...unknown[]]>, runStatus: 'skipped' as string }
  ;(window as unknown as { cowork: unknown }).cowork = new Proxy(
    {
      createRoutine: async (pid: string, input: RoutineInput) => {
        state.calls.push(['createRoutine', pid, input])
        return { ...input, id: 'rnew', enabled: true, createdAt: 1, updatedAt: 1, scheduleFrom: 1, runs: [] }
      },
      recentConversations: async () => [],
      updateRoutine: async (pid: string, id: string, patch: unknown) => {
        state.calls.push(['updateRoutine', pid, id, patch])
        return {}
      },
      runRoutineNow: async (pid: string, id: string) => {
        state.calls.push(['runRoutineNow', pid, id])
        return { at: 1, status: state.runStatus, reason: 'manual' }
      },
      getRoutineWebhook: async (pid: string, id: string, regenerate?: boolean) => {
        state.calls.push(['getRoutineWebhook', pid, id, regenerate])
        return {
          webAccess: true,
          urls: [`http://100.64.0.1:8787/hooks/${pid}/${id}/s3cr3t`],
          bareUrls: [`http://100.64.0.1:8787/hooks/${pid}/${id}`],
          secret: 's3cr3t'
        }
      }
    } as Record<string, unknown>,
    { get: (t, k: string) => t[k] ?? (async () => undefined) }
  )
  return state
})

import { useCowork } from '@/store/cowork'
import { RoutinesView } from './RoutinesView'
import { plantillasRutinas } from './rutinasListas'
import { RemolinoPortada } from '../space/RemolinoPortada'
import { cleanTrigger, MAX_ROUTINE_NAME } from '@shared/routines'

const routines: Routine[] = [
  {
    id: 'r1',
    name: 'Dependencias',
    request: 'Revisa las dependencias',
    enabled: true,
    trigger: { type: 'weekly', days: [1, 2, 3, 4, 5], time: '08:30' },
    createdAt: 1,
    updatedAt: 1,
    scheduleFrom: 1,
    nextAt: new Date(2030, 0, 7, 8, 30).getTime(),
    runs: [
      { at: new Date(2026, 9, 12, 8, 30).getTime(), status: 'ok', reason: 'schedule', runId: 'a' },
      { at: new Date(2026, 9, 13, 8, 30).getTime(), status: 'skipped', reason: 'catchup', note: 'No se lanzó a su hora (2 veces…)' }
    ]
  },
  { id: 'r2', name: 'PR', request: 'Revisa el PR', enabled: false, trigger: { type: 'webhook' }, createdAt: 1, updatedAt: 1, scheduleFrom: 1, hasSecret: true, nextAt: null, runs: [] }
]

let root: Root
let host: HTMLDivElement
const button = (text: string): HTMLButtonElement =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text) || b.getAttribute('aria-label') === text) as HTMLButtonElement
const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string): Promise<void> => {
  await act(async () => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fake.calls.length = 0
  useCowork.setState((s) => ({
    mode: 'live',
    live: { ...s.live, project: { id: 'proyecto-1', name: 'P', dir: '/x', createdAt: 1, updatedAt: 1 }, routines }
  }))
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => root.render(<RoutinesView />))
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

describe('pestaña Rutinas', () => {
  it('enseña cada rutina con su disparador, la próxima hora, la última ejecución y el historial', async () => {
    expect(host.textContent).toContain('Dependencias')
    expect(host.textContent).toContain('De lunes a viernes a las 08:30 · próxima')
    expect(host.textContent).toContain('Al llegar un webhook · desactivada')
    expect(host.textContent).toContain('Última: Saltada')
    await act(async () => button('Historial (2)').click())
    expect(host.textContent).toContain('No se lanzó a su hora (2 veces…)')
    expect(host.textContent).toContain('hora perdida')
    expect(host.textContent).toContain('Hecha')
  })

  it('se puede ver como calendario y volver a la lista', async () => {
    expect(host.querySelector('table')).toBeNull()
    await act(async () => button('En calendario').click())
    expect(host.querySelector('table')).toBeTruthy()
    expect(host.textContent).toContain('Sin hora fija')
    await act(async () => button('En lista').click())
    expect(host.querySelector('table')).toBeNull()
    expect(host.textContent).toContain('De lunes a viernes a las 08:30 · próxima')
  })

  it('activa y desactiva, y «Ejecutar ahora» dice si se saltó', async () => {
    await act(async () => button('Activar la rutina').click())
    expect(fake.calls).toContainEqual(['updateRoutine', 'proyecto-1', 'r2', { enabled: true }])
    await act(async () => button('Ejecutar ahora').click())
    expect(fake.calls).toContainEqual(['runRoutineNow', 'proyecto-1', 'r1'])
    expect(host.textContent).toContain('Saltada: la anterior sigue en marcha')
  })

  it('el webhook se pide al abrirlo (con su secreto) y se puede copiar', async () => {
    expect(fake.calls.some((c) => c[0] === 'getRoutineWebhook')).toBe(false)
    await act(async () => button('Webhook').click())
    expect(fake.calls).toContainEqual(['getRoutineWebhook', 'proyecto-1', 'r2', undefined])
    const url = host.querySelector('input[aria-label="Dirección del webhook"]') as HTMLInputElement
    expect(url.value).toBe('http://100.64.0.1:8787/hooks/proyecto-1/r2/s3cr3t')
    expect(button('Copiar la dirección')).toBeTruthy()
    expect(host.textContent).toContain('X-Cowork-Secret')
  })

  it('crea una rutina de días de la semana', async () => {
    await act(async () => button('Nueva rutina').click())
    await type(host.querySelector('input[placeholder="Revisión de dependencias"]') as HTMLInputElement, 'Resumen')
    await type(host.querySelector('textarea') as HTMLTextAreaElement, 'Prepara el resumen del día')
    const select = host.querySelector('select') as HTMLSelectElement
    await act(async () => {
      select.value = 'weekly'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    // Por defecto de lunes a viernes: se quita el viernes.
    await act(async () => button('viernes').click())
    expect(host.textContent).toContain('Lunes, martes, miércoles y jueves a las 09:00')
    await act(async () => button('Crear rutina').click())
    expect(fake.calls).toContainEqual([
      'createRoutine',
      'proyecto-1',
      { name: 'Resumen', request: 'Prepara el resumen del día', trigger: { type: 'weekly', time: '09:00', days: [1, 2, 3, 4] }, askApproval: false, allowMain: false, observe: true, enabled: true }
    ])
  })
  it('«Objetivo del equipo» crea un objetivo cada 4 horas que actúa (lo grande lo pregunta igual)', async () => {
    await act(async () => button('Objetivo del equipo').click())
    await type(host.querySelector('textarea') as HTMLTextAreaElement, 'Vender 10 camisetas')
    await act(async () => button('Crear rutina').click())
    expect(fake.calls).toContainEqual([
      'createRoutine',
      'proyecto-1',
      { name: 'Objetivo del equipo', request: 'Vender 10 camisetas', trigger: { type: 'interval', hours: 4 }, askApproval: false, allowMain: false, observe: false, goal: true, enabled: true }
    ])
  })
  it('«Equipos listos» rellena el objetivo y no deja guardar hasta cambiar «[escríbelo aquí]»', async () => {
    await act(async () => button('Equipos listos').click())
    expect(host.textContent).toContain('Prevender antes de construir')
    expect(host.textContent).toContain('Agencia de redes')
    const use = [...host.querySelectorAll('button')].filter((b) => b.textContent === 'Usar este equipo')
    expect(use).toHaveLength(4)
    await act(async () => use[0].click())
    const area = host.querySelector('textarea') as HTMLTextAreaElement
    expect(area.value).toContain('[escríbelo aquí]')
    await act(async () => button('Crear rutina').click())
    expect(host.textContent).toContain('por lo tuyo')
    expect(fake.calls.some((c) => c[0] === 'createRoutine')).toBe(false)
    await type(area, area.value.replace('[escríbelo aquí]', 'clínicas dentales'))
    await act(async () => button('Crear rutina').click())
    const made = fake.calls.find((c) => c[0] === 'createRoutine') as unknown[]
    expect(made[2]).toMatchObject({ name: 'Prevender antes de construir', trigger: { type: 'interval', hours: 4 }, goal: true })
    expect((made[2] as { request: string }).request).toContain('clínicas dentales')
  })

  it('«Plantillas» rellena el formulario y la rutina actúa desde el principio (solo mira y cuenta)', async () => {
    expect(button('Informe semanal')).toBeUndefined()
    await act(async () => button('Plantillas').click())
    await act(async () => button('Informe semanal').click())
    expect(fake.calls.some((c) => c[0] === 'createRoutine')).toBe(false)
    await act(async () => button('Crear rutina').click())
    const made = fake.calls.find((c) => c[0] === 'createRoutine') as unknown[]
    expect(made[2]).toMatchObject({ name: 'Informe semanal', trigger: { type: 'weekly', days: [5], time: '18:00' }, observe: false, allowMain: false, enabled: true })
  })
  it('sin rutinas salen todas las plantillas, y sin proyecto se dice qué hacer', async () => {
    await act(async () => useCowork.setState((s) => ({ live: { ...s.live, routines: [] } })))
    expect(host.querySelectorAll('ul[aria-label="Plantillas de rutinas"] button')).toHaveLength(plantillasRutinas().length + 1)
    await act(async () => button('Empezar de cero').click())
    expect((host.querySelector('textarea') as HTMLTextAreaElement).value).toBe('')
    await act(async () => button('Cancelar').click())
    await act(async () => useCowork.setState((s) => ({ live: { ...s.live, project: null } })))
    expect(host.textContent).toContain('Abre o crea un proyecto para programar una rutina.')
  })
  it('las plantillas valen para el motor: disparador correcto, textos dentro del límite e ids únicos', () => {
    const todas = plantillasRutinas()
    expect(new Set(todas.map((p) => p.id)).size).toBe(todas.length)
    for (const p of todas) {
      expect(cleanTrigger(p.cuando)).toEqual(p.cuando)
      expect(p.nombre.length).toBeLessThanOrEqual(MAX_ROUTINE_NAME)
    }
  })
  it('en Inicio salen tres, «Ver todas» abre la ventana con filtros y al pulsar una se abre rellena', async () => {
    await act(async () => root.render(<RemolinoPortada />))
    expect([...host.querySelectorAll('section[data-tour="inicio-rutinas"] li b')].map((b) => b.textContent)).toEqual(['Informe semanal', 'Actualizaciones', 'PR que esperan'])
    expect(host.textContent).not.toContain('Más ideas')
    await act(async () => button('Ver todas las rutinas').click())
    const enVentana = (texto: string): HTMLButtonElement => [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.startsWith(texto)) as HTMLButtonElement
    const nombres = (): Array<string | null> => [...document.querySelectorAll('[role="dialog"] li b')].map((b) => b.textContent)
    expect(nombres()).toHaveLength(plantillasRutinas().length + 1)
    await act(async () => enVentana('Marketing').click())
    expect(nombres()).toContain('Vigilar la competencia')
    expect(nombres()).not.toContain('Actualizaciones')
    await act(async () => enVentana('Código').click())
    await act(async () => enVentana('Actualizaciones').click())
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
    const ventana = document.querySelector('[role="dialog"]') as HTMLElement
    expect((ventana.querySelector('input') as HTMLInputElement).value).toBe('Actualizaciones')
    expect(ventana.querySelector('textarea')?.value).toContain('No actualices nada')
  })

  it('Radar de novedades: trae un tema puesto, se cambia y no deja guardar sin ninguno', async () => {
    await act(async () => button('Plantillas').click())
    await act(async () => button('Radar de novedades').click())
    const temas = [...host.querySelectorAll('input')].find((i) => i.id.endsWith('-radar'))!
    expect(temas.value).toBe('inteligencia artificial')
    await type(temas, ' ')
    await act(async () => button('Crear rutina').click())
    expect(host.textContent).toContain('Escribe al menos un tema.')
    expect(fake.calls.some((c) => c[0] === 'createRoutine')).toBe(false)
    await type(temas, 'IA, Dallas')
    await act(async () => button('Crear rutina').click())
    expect(fake.calls.find((c) => c[0] === 'createRoutine')?.[2]).toMatchObject({ name: 'Radar de novedades', radar: 'IA, Dallas', observe: false, trigger: { type: 'daily', time: '08:00' } })
  })
})
