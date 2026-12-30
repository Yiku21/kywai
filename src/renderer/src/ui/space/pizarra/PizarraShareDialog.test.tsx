// «Compartir la pizarra» (kywai Cloud): el dueño invita a un amigo con un permiso (colaborar o solo ver).
// Los agentes no se invitan (D22): los de cada usuario entran solos con el permiso de su usuario.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FriendsState } from '@shared/friends'
import type { Pizarra, PizarraMiembro } from '@shared/pizarras'

const fixture = vi.hoisted(() => ({
  invitados: [] as Array<{ id: string; clave: string; permiso: string }>,
  agents: [] as Array<{ id: string; name: string; enabled: boolean }>
}))

vi.mock('@/lib/api', () => ({
  isWeb: true,
  api: {
    pizarrasState: async () => ({}),
    friendsState: async (): Promise<FriendsState> => ({
      available: true,
      yo: { codigo: 'ABCD-EFGH', clave: 'ABCDEFGH', nombre: 'Yo' },
      amigos: [{ codigo: 'JKLM-NPQR', clave: 'JKLMNPQR', nombre: 'Ana' }],
      recibidas: [],
      enviadas: [],
      pendientes: 0
    }),
    getConfig: async () => ({ agents: fixture.agents }),
    pizarrasInvite: async (id: string, clave: string, permiso: string) => {
      fixture.invitados.push({ id, clave, permiso })
      return { ok: true, aviso: 'Invitación enviada. Cuando la acepte, podrá entrar a la pizarra.' }
    },
    pizarrasSetPermiso: async () => ({ ok: true, aviso: '' }),
    pizarrasRemove: async () => ({ ok: true, aviso: '' }),
    pizarrasAct: async () => ({ ok: true, aviso: '' })
  }
}))

import { PizarraShareDialog } from './PizarraShareDialog'

const miembro = (extra: Partial<PizarraMiembro>): PizarraMiembro => ({
  codigo: 'K3X9-PQ2M',
  clave: 'K3X9PQ2M',
  nombre: '',
  permiso: 'colaborar',
  estado: 'dentro',
  ...extra
})

const pizarra: Pizarra = {
  id: 'abc123def456',
  nombre: 'Plan del curso',
  plantilla: '',
  creado: 1,
  soy: 'dueno',
  permiso: 'colaborar',
  estado: 'dentro',
  dueno: { codigo: 'ABCD-EFGH', clave: 'ABCDEFGH', nombre: 'Yo' },
  miembros: []
}

/** Deja que se resuelvan las promesas de carga (amigos, agentes). */
const tick = async (veces = 16): Promise<void> => {
  await act(async () => {
    for (let i = 0; i < veces; i++) await Promise.resolve()
  })
}

// El diálogo se pinta en <body> (toBody): se consulta todo el documento.
const texto = (): string => document.body.textContent ?? ''
const labels = (con: string): HTMLLabelElement[] =>
  Array.from(document.querySelectorAll('label')).filter((l) => (l.textContent ?? '').includes(con)) as HTMLLabelElement[]
const botones = (con: string): HTMLButtonElement[] =>
  Array.from(document.querySelectorAll('button')).filter((b) => (b.textContent ?? '').includes(con)) as HTMLButtonElement[]

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fixture.invitados = []
  fixture.agents = [
    { id: 'claude', name: 'Claude', enabled: true },
    { id: 'codex', name: 'Codex', enabled: true }
  ]
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const abrir = (p: Pizarra = pizarra): void => {
  act(() => root.render(<PizarraShareDialog pizarra={p} alCambiar={async () => undefined} onClose={() => undefined} />))
}

describe('PizarraShareDialog', () => {
  it('el dueño ve a sus amigos como candidatos y NO le ofrece invitar a sus agentes', async () => {
    abrir()
    await tick()
    expect(texto()).toContain('Ana')
    expect(Array.from(document.querySelectorAll('h3')).map((h) => h.textContent)).not.toContain('Tus agentes')
    expect(labels('Claude').length).toBe(0)
    expect(labels('Codex').length).toBe(0)
    // Explica el permiso: vale también para los agentes de esa persona.
    expect(texto()).toContain('sus agentes pueden editar la pizarra')
  })

  it('invitar a un amigo manda su clave y el permiso elegido', async () => {
    abrir()
    await tick()
    const radio = labels('Ana')[0]?.querySelector('input') as HTMLInputElement
    await act(async () => {
      radio.click()
    })
    await act(async () => {
      botones('Invitar').find((b) => b.getAttribute('role') !== 'tab')!.click()
    })
    await tick()
    expect(fixture.invitados).toEqual([{ id: 'abc123def456', clave: 'JKLMNPQR', permiso: 'colaborar' }])
    expect(texto()).toContain('Invitación enviada')
  })

  it('un invitado con permiso de solo ver ve su permiso y puede salir', async () => {
    abrir({ ...pizarra, soy: 'miembro', permiso: 'ver', dueno: { codigo: 'ABCD-EFGH', clave: 'ABCDEFGH', nombre: 'Marta' } })
    await tick()
    expect(texto()).toContain('Marta te invitó a esta pizarra.')
    expect(texto()).toContain('Solo ver')
    expect(botones('Salir de la pizarra').length).toBe(1)
  })
})

describe('PizarraShareDialog: pestañas como Miro', () => {
  const buscar = async (texto: string): Promise<void> => {
    const input = document.querySelector('input[aria-label="Escribe el nombre o el ID de un colaborador"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, texto)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  it('el buscador filtra a los amigos por nombre o ID, sin acentos', async () => {
    abrir()
    await tick()
    expect(labels('Ana').length).toBe(1)
    await buscar('zzz')
    expect(labels('Ana').length).toBe(0)
    expect(texto()).toContain('Ningún colaborador coincide con eso.')
    await buscar('jklm')
    expect(labels('Ana').length).toBe(1)
  })

  it('la pestaña Acceso lista al propietario y a quienes están dentro, y no ofrece un enlace público que no existe', async () => {
    abrir({ ...pizarra, miembros: [miembro({ nombre: 'Marta', permiso: 'ver', estado: 'dentro' })] })
    await tick()
    await act(async () => {
      botones('Acceso').find((b) => b.getAttribute('role') === 'tab')!.click()
    })
    expect(texto()).toContain('Yo (tú)')
    expect(texto()).toContain('Propietario')
    expect(texto()).toContain('Marta')
    expect(texto()).not.toContain('Cualquiera con el enlace')
    // Y se puede cambiar su permiso o quitarla desde ahí.
    expect(document.querySelector('select[aria-label="Permiso de Marta"]')).not.toBeNull()
    expect(document.querySelector('button[aria-label="Quitar a Marta de la pizarra"]')).not.toBeNull()
  })
})
