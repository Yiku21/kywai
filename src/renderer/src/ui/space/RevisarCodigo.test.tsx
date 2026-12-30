// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrDetalle, PrLista } from '@shared/revisarPr'

const h = vi.hoisted(() => ({ api: {} as Record<string, unknown> }))
vi.mock('@/lib/api', () => ({ api: h.api, isWeb: false, isEscritorio: false, isNubeEnLaApp: false, clientBridge: null, hasBackend: true, myAccountUrl: () => null, nubeClienteApi: () => null }))
import { RevisarCodigo } from './RevisarCodigo'

const SHA = 'a'.repeat(40)
const pr: PrDetalle = {
  repo: 'yo/tienda', number: 7, title: 'Pagar con tarjeta', url: 'https://github.com/yo/tienda/pull/7', author: 'yo', branch: 'pago', base: 'main', draft: false, state: 'abierto', add: 3, del: 1, updatedAt: Date.now(), ci: 'verde', grupos: ['tuyos'],
  body: 'Añade el pago.', headSha: SHA, checks: [{ name: 'pruebas', estado: 'bien' }], revision: 'no-hace-falta', conflictos: 'no', bloqueado: false, atrasado: false, metodos: ['squash'],
  archivos: [{ path: 'src/pago.ts', status: 'M', add: 3, del: 1, patch: '@@ -1 +1 @@\n-a\n+b' }], totalArchivos: 1, commits: [], totalCommits: 0, comentarios: []
}
let detalle: PrDetalle
let lista: PrLista
let root: Root
let caja: HTMLElement
const boton = (texto: string): HTMLButtonElement | undefined => [...caja.querySelectorAll('button')].find((b) => b.textContent?.includes(texto))
const pulsar = (texto: string): Promise<void> => act(async () => boton(texto)!.click())
const pintar = async (): Promise<void> => {
  await act(async () => root.render(<RevisarCodigo />))
  await act(async () => undefined)
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.matchMedia ??= ((): MediaQueryList => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList)
  detalle = pr
  lista = { login: 'yo', prs: [pr] }
  Object.assign(h.api, {
    prLista: vi.fn(async () => lista),
    prDetalle: vi.fn(async () => detalle),
    prAccion: vi.fn(async () => undefined),
    prConexion: vi.fn(async () => ({ estado: 'nada' })),
    prConectar: vi.fn(async () => ({ estado: 'codigo', codigo: 'ABCD-1234', url: 'https://github.com/login/device' })),
    onEvent: () => () => undefined
  })
  caja = document.body.appendChild(document.createElement('div'))
  root = createRoot(caja)
})
afterEach(() => {
  act(() => root.unmount())
  caja.remove()
})

describe('RevisarCodigo', () => {
  it('no fusiona hasta que se confirma, y solo el commit que se ve', async () => {
    await pintar()
    expect(caja.textContent).toContain('Listo para fusionar')
    await pulsar('Fusionar')
    expect(h.api.prAccion).not.toHaveBeenCalled()
    await pulsar('Sí, fusionar en main')
    expect(h.api.prAccion).toHaveBeenCalledWith(expect.objectContaining({ repo: 'yo/tienda', number: 7 }), 'fusionar', SHA)
  })
  it('una rama atrasada no se fusiona: se pone al día', async () => {
    detalle = { ...pr, atrasado: true }
    await pintar()
    expect(caja.textContent).toContain('Falta una cosa para poder fusionarlo')
    expect([...caja.querySelectorAll('button')].some((b) => b.textContent === 'Fusionar')).toBe(false)
    await pulsar('Poner la rama al día')
    expect(h.api.prAccion).toHaveBeenCalledWith(expect.anything(), 'actualizar', SHA)
  })
  it('el piloto automático se enciende con su interruptor y no deja encargar dos veces lo mismo', async () => {
    detalle = { ...pr, conflictos: 'si' }
    h.api.prPiloto = vi.fn(async () => ({ on: false, prs: {} }))
    h.api.setPrPiloto = vi.fn(async () => ({ on: true, prs: { 'yo/tienda#7': { estado: 'arreglando', intentos: 1 } } }))
    await pintar()
    expect(boton('Que lo arregle el equipo')).toBeDefined()
    await act(async () => caja.querySelector<HTMLButtonElement>('[role=switch]')!.click())
    expect(h.api.setPrPiloto).toHaveBeenCalledWith(true)
    expect(caja.textContent).toContain('El equipo lo está arreglando.')
    expect(boton('Que lo arregle el equipo')).toBeUndefined()
  })
  it('los de otras personas salen en «Para aprobar», con quién los subió', async () => {
    lista = { login: 'yo', prs: [pr, { ...pr, number: 8, title: 'Arreglo de otra persona', author: 'ana', grupos: ['aprobar'] }] }
    await pintar()
    await pulsar('Para aprobar')
    const filas = caja.textContent!
    expect(filas).toContain('Arreglo de otra persona')
    expect(filas).toContain('ana')
    expect(boton('Pagar con tarjeta')).toBeUndefined()
  })
  it('sin cuenta de GitHub ofrece conectarla en vez de una lista vacía', async () => {
    lista = { login: '', prs: [], problema: 'cuenta' }
    await pintar()
    await pulsar('Conectar')
    expect(h.api.prConectar).toHaveBeenCalled()
    expect(caja.textContent).toContain('ABCD-1234')
  })
})
