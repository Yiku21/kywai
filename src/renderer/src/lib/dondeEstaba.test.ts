// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { abrirDondeEstaba, formasDe } from './dondeEstaba'
import { remolinoVistaActual, setRemolinoVista } from '@/ui/space/RemolinoPortada'
import { useCowork } from '@/store/cowork'

const w = window as unknown as { __KYWAI_VENTANA__?: string; __kywaiVentana: () => string }

function caja(html: string): HTMLElement {
  document.body.innerHTML = html
  for (const el of document.querySelectorAll<HTMLElement>('[data-c]')) {
    const [x, y, ancho, alto] = el.dataset.c!.split(',').map(Number)
    el.getBoundingClientRect = () => new DOMRect(x, y, ancho, alto)
  }
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  return document.body.firstElementChild as HTMLElement
}

describe('volver donde estabas al actualizar', () => {
  beforeEach(() => {
    setRemolinoVista('inicio')
    sessionStorage.clear()
    delete w.__KYWAI_VENTANA__
    useCowork.setState({ leftTab: 'chat', friendsOpen: false, liveOpen: false, pizarrasOpen: false })
  })

  it('sin actualizar se abre en Inicio', () => {
    localStorage.setItem('aicowork.remolinoVista', 'colab') // lo que guardaban las versiones anteriores
    abrirDondeEstaba()
    expect(remolinoVistaActual()).toBe('inicio')
  })

  it('al volver de actualizar, en la misma vista y pestaña, una sola vez', () => {
    w.__KYWAI_VENTANA__ = 'grabaciones|tasks||1280,820|'
    abrirDondeEstaba()
    expect(remolinoVistaActual()).toBe('grabaciones')
    expect(useCowork.getState().leftTab).toBe('tasks')
    expect(w.__kywaiVentana()).toMatch(/^grabaciones\|tasks\|\|\d+,\d+\|/)
    // Si la página se recarga después, se queda donde estabas ahora, no donde estabas al actualizar.
    setRemolinoVista('calendario')
    abrirDondeEstaba()
    expect(remolinoVistaActual()).toBe('calendario')
  })

  it('si la página se recarga con kywai abierta, sigue en el chat', async () => {
    abrirDondeEstaba()
    setRemolinoVista('chats')
    vi.resetModules()
    const otra = await import('./dondeEstaba')
    const vista = await import('@/ui/space/RemolinoPortada')
    otra.abrirDondeEstaba()
    expect(vista.remolinoVistaActual()).toBe('chats')
  })

  it('un hilo abierto en el panel (la misma interfaz en un marco) no manda la ventana principal a Inicio', async () => {
    abrirDondeEstaba()
    setRemolinoVista('chats')
    vi.resetModules()
    history.replaceState(null, '', '/?chatProject=p1&chatConversation=c1&embedded=1&hilo=1')
    try {
      const marco = await import('./dondeEstaba')
      marco.abrirDondeEstaba()
    } finally {
      history.replaceState(null, '', '/')
    }
    expect(remolinoVistaActual()).toBe('chats')
  })

  it('otra pestaña de kywai que se abre no cambia la vista de esta', () => {
    abrirDondeEstaba()
    setRemolinoVista('chats')
    localStorage.setItem('aicowork.remolinoVista', 'inicio')
    expect(remolinoVistaActual()).toBe('chats')
  })

  it('algo que no conoce no rompe nada', () => {
    w.__KYWAI_VENTANA__ = 'marte|nada|x|y'
    abrirDondeEstaba()
    expect(remolinoVistaActual()).toBe('inicio')
    expect(useCowork.getState().leftTab).toBe('chat')
  })

  it('dibuja lo que se ve, recortado, y no las ventanas de encima', () => {
    const raiz = caja(`<div data-c="0,0,1000,600">
      <div data-c="0,0,1000,60" style="border-bottom: 1px solid red"></div>
      <div data-c="20,80,200,1000" style="overflow: hidden">
        <div data-c="20,500,200,300" style="background-color: red; border-top-left-radius: 12px"></div>
        <div data-c="20,900,200,50" style="background-color: red"></div>
      </div>
      <div data-c="300,300,300,100" style="background-color: red; display: none"></div>
      <div role="dialog" data-c="300,100,400,400" style="background-color: red"></div>
    </div>`)
    expect(formasDe(raiz, 1000, 600)).toEqual([
      { x: 0, y: 60, w: 1000, h: 0, r: 0 },
      { x: 20, y: 500, w: 200, h: 100, r: 12 }
    ])
  })
})
