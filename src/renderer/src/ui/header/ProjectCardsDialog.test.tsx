import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectCard } from '@shared/projectCard'

const fixture = vi.hoisted(() => ({ cards: [] as unknown[], opened: [] as string[], loaded: [] as unknown[] }))
vi.mock('@/lib/api', () => ({
  isWeb: false,
  api: {
    getProjectCards: async () => fixture.cards,
    newConversation: async (id: string) => {
      fixture.opened.push(id)
      return { project: { id, name: id }, conversation: { id: 'c-nuevo', title: 'Nuevo', createdAt: 0 } }
    }
  }
}))

import { useCowork } from '@/store/cowork'
import { useComposer } from '../left/composerStore'
import { ProjectCardsDialog, removeCommand } from './ProjectCardsDialog'

let root: Root
let host: HTMLDivElement
const NOW = Date.now()

function card(over: Partial<ProjectCard>): ProjectCard {
  return {
    projectId: 'p1',
    name: 'Tienda',
    status: 'active',
    lastActivityAt: NOW,
    lastActivityFrom: 'commit',
    isGit: true,
    defaultBranch: 'main',
    currentBranch: 'main',
    dirtyFiles: 0,
    hanging: [],
    folders: [],
    cleanable: [],
    rules: [],
    rulesFrom: [],
    ...over
  }
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fixture.opened = []
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  useComposer.setState({ text: '' })
  vi.spyOn(useCowork.getState(), 'loadProjectState').mockImplementation(() => undefined)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

async function show(onClose = (): void => undefined): Promise<void> {
  await act(async () => {
    root.render(<ProjectCardsDialog onClose={onClose} />)
  })
  await act(async () => {
    await Promise.resolve()
  })
}

const text = (): string => document.body.textContent ?? ''

describe('ficha de estado de cada proyecto (ventana)', () => {
  it('enseña estado, lo que está a medias, las carpetas que se pueden quitar y las reglas', async () => {
    fixture.cards = [
      card({
        hanging: [{ name: 'feat/pagos', ahead: 3, lastAt: NOW, subject: 'Añade Stripe' }],
        dirtyFiles: 2,
        cleanable: [{ path: '/repos/tienda-hecho', branch: 'feat/hecho', merged: true, clean: true }],
        folders: [{ path: '/repos/tienda-hecho', branch: 'feat/hecho', merged: true, clean: true }],
        rules: ['Nunca subas código al repositorio público.'],
        rulesFrom: ['AGENTS.md']
      })
    ]
    await show()
    expect(text()).toContain('Tienda')
    expect(text()).toContain('Activo')
    expect(text()).toContain('feat/pagos')
    expect(text()).toContain('3 commits sin fusionar')
    expect(text()).toContain('2 archivos con cambios sin guardar')
    expect(text()).toContain('/repos/tienda-hecho')
    expect(text()).toContain('Nunca subas código al repositorio público.')
    expect(removeCommand('/repos/tienda-hecho')).toBe('git worktree remove "/repos/tienda-hecho"')
  })

  it('busca y filtra por estado', async () => {
    fixture.cards = [card({ projectId: 'a', name: 'Tienda' }), card({ projectId: 'b', name: 'Vieja', status: 'dormant' })]
    await show()
    expect(text()).toContain('Vieja')
    const chip = [...host.ownerDocument.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Activo')) as HTMLButtonElement
    await act(async () => chip.click())
    expect(text()).toContain('Tienda')
    expect(text()).not.toContain('Vieja')
  })

  it('«Continuar» abre un chat nuevo del proyecto y deja el texto escrito sin enviarlo', async () => {
    fixture.cards = [card({ hanging: [{ name: 'feat/pagos', ahead: 1, lastAt: NOW, subject: 'x' }] })]
    const closed = vi.fn()
    await show(closed)
    const go = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Continuar')) as HTMLButtonElement
    await act(async () => go.click())
    expect(fixture.opened).toEqual(['p1'])
    expect(useComposer.getState().text).toContain('Quiero seguir con «Tienda».')
    expect(useComposer.getState().text).toContain('feat/pagos')
    expect(useComposer.getState().pendingSend).toBeNull()
    expect(closed).toHaveBeenCalled()
  })
})
