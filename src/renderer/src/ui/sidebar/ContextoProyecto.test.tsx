import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReposDeCuenta } from '@shared/reposDeProyecto'
import type { ProjectSummary } from '@shared/types'

const h = vi.hoisted(() => ({ api: {} as Record<string, unknown> }))
vi.mock('@/lib/api', async (original) => ({ ...(await original<object>()), api: h.api }))
import { NewProjectDialog } from './NewProjectDialog'

const proyecto = { id: 'p1', name: 'Tienda', createdAt: 1, updatedAt: 1, dir: '/d', repos: [{ repo: 'ana/web', estado: 'error', error: 'sin acceso' }] } as unknown as ProjectSummary
let cuenta: ReposDeCuenta
let root: Root
let host: HTMLElement
const botones = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>('[role=dialog] button')]
const boton = (x: string): HTMLButtonElement => {
  const b = botones().find((e) => e.textContent?.includes(x) || e.getAttribute('aria-label') === x)
  if (!b) throw new Error(`No está el botón «${x}»: ${botones().map((e) => e.textContent).join(' | ')}`)
  return b
}
const pulsar = (x: string): Promise<void> => act(async () => boton(x).click())
const escribir = (sel: string, valor: string): Promise<void> =>
  act(async () => {
    const el = document.querySelector(sel) as HTMLInputElement | HTMLTextAreaElement
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, valor)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
const pintar = (p?: ProjectSummary): Promise<void> => act(async () => root.render(<NewProjectDialog project={p} onClose={() => undefined} />))

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  cuenta = { repos: [{ repo: 'ana/web', privado: true, descripcion: 'La tienda', subido: 2 }, { repo: 'ana/api', privado: false, descripcion: '', subido: 1 }] }
  for (const k of Object.keys(h.api)) delete h.api[k]
  Object.assign(h.api, {
    onEvent: () => () => undefined,
    reposDeCuenta: vi.fn(async () => cuenta),
    prConexion: vi.fn(async () => ({ estado: 'nada' })),
    createProject: vi.fn(async (name: string) => ({ ...proyecto, name })),
    proyectoContexto: vi.fn(async () => ({ about: 'Vender', documentos: [] })),
    proyectoRepoAnadir: vi.fn(async () => proyecto),
    proyectoRepoQuitar: vi.fn(async () => ({ ...proyecto, repos: [] })),
    renameProject: vi.fn(async () => proyecto),
    setInstructions: vi.fn(async () => undefined)
  })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

describe('contexto de un proyecto', () => {
  it('al crear: elige repositorios de la cuenta o pega uno, y el nombre sale del primero', async () => {
    await pintar()
    await pulsar('Añadir')
    await pulsar('ana/web')
    expect(boton('ana/web').getAttribute('aria-pressed')).toBe('true')
    await escribir('[aria-label="Busca o pega la dirección de un repositorio"]', 'https://github.com/otra/cosa')
    await pulsar('otra/cosa')
    await pulsar('Listo')
    await pulsar('Crear proyecto')
    expect(h.api.createProject).toHaveBeenCalledWith('web', { repos: ['ana/web', 'otra/cosa'] })
  })

  it('sin sesión de GitHub ofrece conectarla ahí mismo', async () => {
    cuenta = { repos: [], problema: 'cuenta' }
    await pintar()
    await pulsar('Añadir')
    expect(document.querySelector('[role=dialog]')?.textContent).toContain('Conecta tu cuenta de GitHub')
  })

  it('en un proyecto que ya existe se aplica al momento y solo guarda lo que cambió', async () => {
    await pintar(proyecto)
    expect(document.querySelector('[role=dialog]')?.textContent).toContain('sin acceso')
    await pulsar('Reintentar')
    expect(h.api.proyectoRepoAnadir).toHaveBeenCalledWith('p1', 'ana/web')
    await pulsar('Quitar ana/web')
    expect(h.api.proyectoRepoQuitar).toHaveBeenCalledWith('p1', 'ana/web')
    await escribir('[role=dialog] textarea', 'Vender más')
    await pulsar('Guardar')
    expect(h.api.setInstructions).toHaveBeenCalledWith('p1', 'Vender más')
    expect(h.api.renameProject).not.toHaveBeenCalled()
  })
})
