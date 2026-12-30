// El panel de Pizarras, de humo: lista tus pizarras y las invitaciones, crea una nueva con plantilla
// y al abrirla se monta el lienzo en vivo (PizarraView). La API es un doble con la misma forma que el portal.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FriendPerson, FriendsState } from '@shared/friends'
import type { Pizarra, PizarraDetalle, PizarrasState } from '@shared/pizarras'
import { crearDoc } from '@/lib/pizarraDoc'

const fixture = vi.hoisted(() => ({
  state: null as unknown,
  detail: ((id: string) => ({ id })) as unknown as (id: string) => PizarraDetalle,
  friends: null as unknown,
  created: [] as string[],
  acts: [] as string[]
}))

vi.mock('@/lib/api', () => ({
  isWeb: true,
  api: {
    pizarrasState: async () => fixture.state,
    pizarrasDetail: async (id: string) => fixture.detail(id),
    pizarrasCreate: async (nombre: string) => {
      fixture.created.push(nombre)
      return { ok: true, aviso: '', id: 'nueva001' }
    },
    pizarrasInvite: async () => ({ ok: true, aviso: '' }),
    pizarrasRename: async () => ({ ok: true, aviso: '' }),
    pizarrasSetPermiso: async () => ({ ok: true, aviso: '' }),
    pizarrasRemove: async () => ({ ok: true, aviso: '' }),
    pizarrasAct: async (id: string, accion: string) => {
      fixture.acts.push(id + ':' + accion)
      return { ok: true, aviso: '' }
    },
    friendsState: async () => fixture.friends
  }
}))

// La sync es un doble: un Y.Doc de verdad, sin WebSocket (igual que en PizarraView.test).
const syncFake = vi.hoisted(() => {
  class PizarraSyncFalsa {
    doc = crearDoc()
    completo = true
    guardando = true
    constructor(private cfg: { onEstado?: (e: { conectado: boolean; error?: string }) => void } = {}) {}
    conectar(): void {
      this.cfg.onEstado?.({ conectado: true })
    }
    desconectar(): void {}
    moverCursor(): void {}
    obtenerPresencia(): [] {
      return []
    }
    suscribirPresencia(): () => void {
      return () => undefined
    }
  }
  return { PizarraSyncFalsa }
})
vi.mock('@/lib/pizarraSync', () => ({ PizarraSync: syncFake.PizarraSyncFalsa }))

import { useCowork } from '@/store/cowork'
import { PizarrasPanel } from './PizarrasPanel'

const persona = (clave: string, nombre: string): PizarraDetalle['dueno'] => ({ codigo: clave.slice(0, 4) + '-' + clave.slice(4), clave, nombre })

const board = (id: string, nombre: string, extra: Partial<Pizarra> = {}): Pizarra => ({
  id,
  nombre,
  plantilla: '',
  creado: 1,
  soy: 'dueno',
  permiso: 'colaborar',
  estado: 'dentro',
  dueno: persona('ABCDEFGH', 'Yo'),
  miembros: [],
  ...extra
})

/** Deja que se resuelvan las promesas de carga (detalle, amigos, sync). */
const tick = async (veces = 12): Promise<void> => {
  await act(async () => {
    for (let i = 0; i < veces; i++) await Promise.resolve()
  })
}

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fixture.created = []
  fixture.acts = []
  fixture.friends = {
    available: true,
    yo: persona('ABCDEFGH', 'Yo') as FriendPerson,
    amigos: [],
    recibidas: [],
    enviadas: [],
    pendientes: 0
  } satisfies FriendsState
  fixture.state = {
    available: true,
    yo: 'ABCDEFGH',
    pizarras: [
      board('abc123', 'Diseño de la app'),
      board('def456', 'La de Ana', { soy: 'miembro', estado: 'invitado', dueno: persona('JKLMNPQR', 'Ana') })
    ],
    invitaciones: 1,
    topes: { pizarras: 3, amigos: 3, usados: 1 },
    colab: 'http://colab.test:8090'
  } satisfies PizarrasState
  fixture.detail = (id: string): PizarraDetalle => ({
    id,
    nombre: id === 'def456' ? 'La de Ana' : 'Diseño de la app',
    plantilla: '',
    soy: id === 'def456' ? 'miembro' : 'dueno',
    permiso: 'colaborar',
    estado: 'dentro',
    dueno: id === 'def456' ? persona('JKLMNPQR', 'Ana') : persona('ABCDEFGH', 'Yo'),
    colab: 'http://colab.test:8090',
    acceso: 'u.e.f',
    puedo_escribir: true
  })
  useCowork.setState({ pizarraActiva: null, pizarraCompartirId: null })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('PizarrasPanel', () => {
  it('lista tus pizarras, las invitaciones y el tope de tu plan', async () => {
    act(() => root.render(<PizarrasPanel />))
    await tick()
    expect(host.textContent).toContain('Diseño de la app')
    expect(host.textContent).toContain('Te invitan a una pizarra')
    expect(host.textContent).toContain('La de Ana')
    expect(host.textContent).toContain('1/3')
    expect(host.textContent).toContain('Nueva pizarra')
  })

  it('abrir una pizarra monta el lienzo en vivo', async () => {
    act(() => root.render(<PizarrasPanel />))
    await tick()
    const abrir = host.querySelector('[aria-label="Abrir la pizarra «Diseño de la app»"]') as HTMLElement
    expect(abrir).not.toBeNull()
    await act(async () => {
      abrir.click()
    })
    await tick()
    expect(host.textContent).toContain('Diseño de la app')
    expect(host.textContent).toContain('En vivo')
    expect(host.querySelector('[data-pizarra-lienzo]')).not.toBeNull()
  })

  it('crear una pizarra la abre en el lienzo', async () => {
    act(() => root.render(<PizarrasPanel />))
    await tick()
    const nueva = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Nueva pizarra') as HTMLButtonElement
    expect(nueva).toBeDefined()
    await act(async () => {
      nueva.click()
    })
    const input = host.querySelector('input') as HTMLInputElement
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setter.call(input, 'Plan del curso')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    await tick(30)
    expect(fixture.created).toEqual(['Plan del curso'])
    expect(host.textContent).toContain('En vivo')
  })

  it('aceptar una invitación abre la pizarra de ese amigo', async () => {
    act(() => root.render(<PizarrasPanel />))
    await tick()
    const aceptar = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Aceptar') as HTMLButtonElement
    expect(aceptar).toBeDefined()
    await act(async () => {
      aceptar.click()
    })
    await tick(30)
    expect(fixture.acts).toContain('def456:aceptar')
    expect(host.textContent).toContain('En vivo')
  })
})
