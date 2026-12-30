// El lienzo, de humo: se monta, se crea una nota con la herramienta, aparece en el documento y en el
// DOM, se borra con el teclado y, en solo-lectura, no se puede crear nada. La sync es un doble (un Y.Doc
// de verdad, sin WebSocket).
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { agregarItem, agregarMarco, crearDoc, leerComentarios, leerItems, leerMarcos, leerVotacion, leerVotos, type PizarraDoc } from '@/lib/pizarraDoc'

const fake = vi.hoisted(() => {
  let ultimo: { doc: PizarraDoc } | null = null
  class PizarraSyncFalsa {
    doc = crearDoc()
    completo = true
    guardando = true
    constructor(private cfg: { onEstado?: (e: { conectado: boolean; error?: string }) => void } = {}) {
      ultimo = this
    }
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
  return { PizarraSyncFalsa, get ultimo() { return ultimo } }
})

vi.mock('@/lib/pizarraSync', () => ({ PizarraSync: fake.PizarraSyncFalsa }))

import { PizarraView } from './PizarraView'
import { pizarraParaLaVoz } from './encargoVoz'
import { registrarChatBarra } from './chatBarra'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const pizarra = {
  id: 'abc123def456',
  nombre: 'Prueba de humo',
  colab: 'http://colab.test:8090',
  acceso: 'u.e.f',
  permiso: 'colaborar' as const,
  soy: 'dueno' as const,
  plantilla: ''
}
const yo = { uid: 'ana', nombre: 'Ana', color: '#207efe' }

function puntero(el: Element, tipo: string, x: number, y: number, button = 0, mayus = false): void {
  el.dispatchEvent(new PointerEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, button, pointerId: 1, shiftKey: mayus }))
}

describe('PizarraView', () => {
  it('se monta con su cabecera, herramientas y zoom', () => {
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    expect(host.textContent).toContain('Prueba de humo')
    expect(host.querySelector('[aria-label="Seleccionar (V)"]')).not.toBeNull()
    expect(host.querySelector('[aria-label="Nota (N)"]')).not.toBeNull()
    expect(host.querySelector('[aria-label="Dibujar a mano (P)"]')).not.toBeNull()
    expect(host.textContent).toContain('En vivo')
  })

  it('con la herramienta de notas, un clic crea la nota en el documento y en el lienzo', async () => {
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    const nota = host.querySelector('[aria-label="Nota (N)"]') as HTMLElement
    await act(async () => {
      nota.click()
    })
    const lienzo = host.querySelector('[data-pizarra-lienzo]') as HTMLElement
    await act(async () => {
      puntero(lienzo, 'pointerdown', 200, 200)
      puntero(lienzo, 'pointerup', 200, 200)
    })
    const doc = fake.ultimo!.doc
    const items = leerItems(doc)
    expect(items.length).toBe(1)
    expect(items[0].kind).toBe('stickyNote')
    expect(items[0].creadoPor).toBe('ana')
    expect(host.querySelector('[data-pizarra-item]')).not.toBeNull()
  })

  it('la tecla Supr borra lo seleccionado y Escape deselecciona', async () => {
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    const nota = host.querySelector('[aria-label="Nota (N)"]') as HTMLElement
    await act(async () => {
      nota.click()
    })
    const lienzo = host.querySelector('[data-pizarra-lienzo]') as HTMLElement
    await act(async () => {
      puntero(lienzo, 'pointerdown', 200, 200)
      puntero(lienzo, 'pointerup', 200, 200)
    })
    expect(leerItems(fake.ultimo!.doc).length).toBe(1)
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
    })
    expect(leerItems(fake.ultimo!.doc).length).toBe(0)
    // Se crea otra (la herramienta volvió a «seleccionar» tras la primera) y Escape la deselecciona.
    await act(async () => {
      nota.click()
    })
    await act(async () => {
      puntero(lienzo, 'pointerdown', 200, 200)
      puntero(lienzo, 'pointerup', 200, 200)
    })
    expect(host.querySelector('[data-pizarra-item]')).not.toBeNull()
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(leerItems(fake.ultimo!.doc).length).toBe(1)
  })

  it('en solo ver no se crea nada', async () => {
    act(() => root.render(<PizarraView pizarra={{ ...pizarra, permiso: 'ver' }} yo={yo} onVolver={() => undefined} />))
    expect(host.textContent).toContain('Solo ver')
    const nota = host.querySelector('[aria-label="Nota (N)"]') as HTMLElement
    await act(async () => {
      nota.click()
    })
    const lienzo = host.querySelector('[data-pizarra-lienzo]') as HTMLElement
    await act(async () => {
      puntero(lienzo, 'pointerdown', 200, 200)
      puntero(lienzo, 'pointerup', 200, 200)
    })
    expect(leerItems(fake.ultimo!.doc).length).toBe(0)
    expect(host.querySelector('[data-pizarra-item]')).toBeNull()
  })
})

describe('PizarraView: clic derecho, copiar y pegar, deshacer (como Miro)', () => {
  async function conUnaNota(): Promise<HTMLElement> {
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    await act(async () => {
      ;(host.querySelector('[aria-label="Nota (N)"]') as HTMLElement).click()
    })
    const lienzo = host.querySelector('[data-pizarra-lienzo]') as HTMLElement
    await act(async () => {
      puntero(lienzo, 'pointerdown', 200, 200)
      puntero(lienzo, 'pointerup', 200, 200)
    })
    return lienzo
  }
  const derecho = (el: Element): void => {
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 150, clientY: 150, button: 2 }))
  }
  const opciones = (): string[] => Array.from(host.querySelectorAll('[role="menuitem"]')).map((b) => b.textContent ?? '')
  const opcion = (texto: string): HTMLButtonElement =>
    Array.from(host.querySelectorAll('[role="menuitem"]')).find((b) => (b.textContent ?? '').includes(texto)) as HTMLButtonElement

  it('el clic derecho sobre una nota abre su menú (y no el del sistema)', async () => {
    await conUnaNota()
    const nota = host.querySelector('[data-pizarra-item]') as HTMLElement
    let evitado = false
    // React atiende los eventos en la raíz: se mira después, cuando ya los ha manejado.
    const alFinal = (e: Event): void => {
      evitado = e.defaultPrevented
    }
    document.body.addEventListener('contextmenu', alFinal)
    await act(async () => derecho(nota))
    document.body.removeEventListener('contextmenu', alFinal)
    expect(evitado).toBe(true)
    const o = opciones().join('|')
    for (const esperado of ['Copiar', 'Cortar', 'Duplicar', 'Borrar', 'Editar el texto', 'Copiar estilo', 'Pegar estilo', 'Ordenar', 'Bloquear']) expect(o).toContain(esperado)
  })

  it('Duplicar y Borrar del menú actúan sobre la nota', async () => {
    await conUnaNota()
    const nota = host.querySelector('[data-pizarra-item]') as HTMLElement
    await act(async () => derecho(nota))
    await act(async () => opcion('Duplicar').click())
    expect(leerItems(fake.ultimo!.doc).length).toBe(2)
    const otra = host.querySelector('[data-pizarra-item]') as HTMLElement
    await act(async () => derecho(otra))
    await act(async () => opcion('Borrar').click())
    expect(leerItems(fake.ultimo!.doc).length).toBe(1)
    expect(host.querySelector('[role="menu"]')).toBeNull()
  })

  it('Copiar y luego Pegar desde el menú del lienzo crea una copia', async () => {
    const lienzo = await conUnaNota()
    const nota = host.querySelector('[data-pizarra-item]') as HTMLElement
    await act(async () => derecho(nota))
    await act(async () => opcion('Copiar').click())
    await act(async () => derecho(lienzo))
    expect(opciones().join('|')).toContain('Añadir una nota aquí')
    await act(async () => opcion('Pegar').click())
    expect(leerItems(fake.ultimo!.doc).length).toBe(2)
  })

  it('Ordenar → Enviar al fondo cambia el apilamiento', async () => {
    const lienzo = await conUnaNota()
    await act(async () => derecho(lienzo))
    await act(async () => opcion('Añadir una nota aquí').click())
    const antes = leerItems(fake.ultimo!.doc)
    expect(antes.length).toBe(2)
    const ultima = antes[1]
    const el = host.querySelector(`[data-pizarra-item="${ultima.id}"]`) as HTMLElement
    await act(async () => derecho(el))
    await act(async () => opcion('Ordenar').click())
    await act(async () => opcion('Enviar al fondo').click())
    const despues = leerItems(fake.ultimo!.doc)
    expect(despues[0].id).toBe(ultima.id)
  })

  it('el submenú de Ordenar no se cierra al ir con el ratón hacia él, y sí al irse de verdad', async () => {
    await conUnaNota()
    const nota = host.querySelector('[data-pizarra-item]') as HTMLElement
    await act(async () => derecho(nota))
    await act(async () => opcion('Ordenar').click())
    expect(opciones().join('|')).toContain('Enviar al fondo')
    const fila = opcion('Ordenar').parentElement as HTMLElement
    const evento = (tipo: string): PointerEvent => new PointerEvent(tipo, { bubbles: true, cancelable: true, relatedTarget: document.body, pointerId: 1 })
    // El ratón sale un instante de la fila (el hueco hacia el submenú) y vuelve: sigue abierto.
    await act(async () => fila.dispatchEvent(evento('pointerout')))
    await act(async () => new Promise((r) => setTimeout(r, 100)))
    await act(async () => fila.dispatchEvent(evento('pointerover')))
    await act(async () => new Promise((r) => setTimeout(r, 450)))
    expect(opciones().join('|')).toContain('Enviar al fondo')
    // Si se va de verdad, se cierra pasado un momento.
    await act(async () => fila.dispatchEvent(evento('pointerout')))
    await act(async () => new Promise((r) => setTimeout(r, 450)))
    expect(opciones().join('|')).not.toContain('Enviar al fondo')
  })

  it('Ctrl+Z deshace lo último que hiciste y Ctrl+Mayús+Z lo rehace', async () => {
    await conUnaNota()
    expect(leerItems(fake.ultimo!.doc).length).toBe(1)
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }))
    })
    expect(leerItems(fake.ultimo!.doc).length).toBe(0)
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true, bubbles: true }))
    })
    expect(leerItems(fake.ultimo!.doc).length).toBe(1)
  })

  it('en solo ver el menú solo deja copiar y no cambiar nada', async () => {
    // Una nota ya existente (la crea otro): se monta en solo ver.
    act(() => root.render(<PizarraView pizarra={{ ...pizarra, permiso: 'ver' }} yo={yo} onVolver={() => undefined} />))
    const { agregarItem } = await import('@/lib/pizarraDoc')
    await act(async () => {
      agregarItem(fake.ultimo!.doc, { kind: 'stickyNote', x: 50, y: 50, w: 220, h: 220, rotation: 0, z: 1, locked: false, data: { texto: 'hola', color: '#fff3bf' }, creadoPor: 'otro', creado: 1 })
    })
    const nota = host.querySelector('[data-pizarra-item]') as HTMLElement
    await act(async () => derecho(nota))
    expect(opcion('Copiar').disabled).toBe(false)
    for (const t of ['Cortar', 'Duplicar', 'Borrar', 'Editar el texto']) expect(opcion(t).disabled).toBe(true)
  })
})

describe('PizarraView: lo de Miro (selección múltiple, comentarios, votos, marcos, formato)', () => {
  const montar = (): HTMLElement => {
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    return host.querySelector('[data-pizarra-lienzo]') as HTMLElement
  }
  const herramienta = async (nombre: string): Promise<void> => {
    await act(async () => {
      ;(host.querySelector(`[aria-label="${nombre}"]`) as HTMLElement).click()
    })
  }
  const nota = async (lienzo: HTMLElement, x: number, y: number): Promise<void> => {
    await herramienta('Nota (N)')
    await act(async () => {
      puntero(lienzo, 'pointerdown', x, y)
      puntero(lienzo, 'pointerup', x, y)
    })
  }
  const teclado = async (init: KeyboardEventInit): Promise<void> => {
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }))
    })
  }
  const boton = (etiqueta: string): HTMLButtonElement => host.querySelector(`[aria-label="${etiqueta}"]`) as HTMLButtonElement
  const escribir = async (input: HTMLInputElement, texto: string): Promise<void> => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, texto)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  it('Ctrl+A selecciona todo y Supr borra todo lo seleccionado', async () => {
    const lienzo = montar()
    await nota(lienzo, 200, 200)
    await nota(lienzo, 500, 300)
    expect(leerItems(fake.ultimo!.doc).length).toBe(2)
    await teclado({ key: 'a', ctrlKey: true })
    expect(host.textContent).toContain('2 seleccionados')
    await teclado({ key: 'Delete' })
    expect(leerItems(fake.ultimo!.doc).length).toBe(0)
  })

  it('Mayús+arrastrar en vacío dibuja un cuadro de selección y coge lo que toca', async () => {
    const lienzo = montar()
    await nota(lienzo, 200, 200)
    await nota(lienzo, 900, 900)
    await teclado({ key: 'Escape' })
    await act(async () => {
      puntero(lienzo, 'pointerdown', 0, 0, 0, true)
      puntero(lienzo, 'pointermove', 400, 400, 0, true)
      puntero(lienzo, 'pointerup', 400, 400, 0, true)
    })
    // Solo la primera nota (centrada en 200,200) cae dentro del cuadro; la de 900 no.
    expect(host.querySelector('[data-seleccionado="true"]') ?? host.textContent).toBeTruthy()
    await teclado({ key: 'Delete' })
    expect(leerItems(fake.ultimo!.doc).length).toBe(1)
  })

  it('como en Miro: arrastrar el fondo con el clic izquierdo selecciona lo que toca y no mueve la pizarra', async () => {
    const lienzo = montar()
    await nota(lienzo, 200, 200)
    await teclado({ key: 'Escape' })
    const mundo = host.querySelector('[class*="mundo"]') as HTMLElement
    // Al cargar, la pizarra se encaja en la ventana en el siguiente fotograma: se espera a que pase para
    // comparar solo lo que hace el arrastre.
    await act(async () => { await new Promise((r) => window.requestAnimationFrame(() => r(null))) })
    const antes = mundo.style.transform
    await act(async () => {
      puntero(lienzo, 'pointerdown', 0, 0)
      puntero(lienzo, 'pointermove', 400, 400)
      puntero(lienzo, 'pointerup', 400, 400)
    })
    expect(mundo.style.transform).toBe(antes)
    // Quedó seleccionada: Supr la borra.
    await teclado({ key: 'Delete' })
    expect(leerItems(fake.ultimo!.doc).length).toBe(0)
  })

  it('como en Miro: Tab sobre una nota crea otra a su derecha unida con una flecha', async () => {
    const lienzo = montar()
    await nota(lienzo, 200, 200)
    await teclado({ key: 'Escape' })
    await teclado({ key: 'a', ctrlKey: true })
    await teclado({ key: 'Tab' })
    const lista = leerItems(fake.ultimo!.doc)
    expect(lista.map((i) => i.kind).sort()).toEqual(['arrow', 'stickyNote', 'stickyNote'])
    const [a, b] = lista.filter((i) => i.kind === 'stickyNote').sort((x, y) => x.x - y.x)
    expect(b.x).toBeGreaterThan(a.x + a.w)
    expect(b.y).toBe(a.y)
  })

  it('como en Miro: una votación da votos limitados y al terminar enseña los resultados', async () => {
    const lienzo = montar()
    await nota(lienzo, 200, 200)
    await teclado({ key: 'Escape' })
    const pulsa = async (sel: string): Promise<void> => {
      const b = host.querySelector(sel) as HTMLElement
      expect(b).not.toBeNull()
      await act(async () => { b.click() })
    }
    await pulsa('[aria-label="Reunión"]')
    await pulsa('[aria-label="Menos votos"]')
    await pulsa('[aria-label="Menos votos"]')
    const empezar = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Empezar la votación')) as HTMLElement
    await act(async () => { empezar.click() })
    expect(leerVotacion(fake.ultimo!.doc)?.porPersona).toBe(1)
    await pulsa('[class*="votoSesion"] [aria-label="Votar"]')
    const votar = host.querySelector('[class*="votoSesion"] [aria-label="Votar"]') as HTMLButtonElement
    expect(votar.disabled).toBe(true)
    expect(leerVotos(fake.ultimo!.doc).filter((v) => v.tipo.startsWith('sesion:')).length).toBe(1)
    const terminar = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Terminar') as HTMLElement
    await act(async () => { terminar.click() })
    expect(host.textContent).toContain('Resultados de la votación')
    expect(host.textContent).toContain('1 votos')
  })

  it('como en Miro: un Talktrack se ve como tal y el menú Reunión deja grabar uno', async () => {
    montar()
    await act(async () => {
      agregarItem(fake.ultimo!.doc, { kind: 'file', x: 50, y: 50, w: 260, h: 88, rotation: 0, z: 1, locked: false, data: { src: 'abc', nombre: 't.webm', tipo: 'audio/webm', talktrack: [{ t: 0, cx: 0, cy: 0, zoom: 1 }], duracion: 65000, autorNombre: 'Ana' }, creadoPor: 'otro', creado: 1 })
    })
    expect(host.textContent).toContain('Talktrack de Ana')
    expect(host.textContent).toContain('1:05')
    await act(async () => { (host.querySelector('[aria-label="Reunión"]') as HTMLElement).click() })
    expect(host.textContent).toContain('Grabar con cámara y voz')
    expect(host.textContent).toContain('Grabar solo la voz')
  })

  it('como en Miro: un objeto enlazado a un marco enseña un botón que lleva a ese marco', async () => {
    montar()
    const doc = fake.ultimo!.doc
    let idMarco = ''
    await act(async () => {
      idMarco = agregarMarco(doc, { nombre: 'Pantalla 2', x: 2000, y: 2000, w: 400, h: 300, orden: 1 } as never)
      agregarItem(doc, { kind: 'stickyNote', x: 50, y: 50, w: 220, h: 220, rotation: 0, z: 1, locked: false, data: { texto: 'botón', enlaceMarco: idMarco }, creadoPor: 'otro', creado: 1 })
    })
    const mundo = host.querySelector('[class*="mundo"]') as HTMLElement
    const antes = mundo.style.transform
    const ir = host.querySelector('[aria-label="Ir a Pantalla 2"]') as HTMLElement
    expect(ir).not.toBeNull()
    await act(async () => { ir.click() })
    expect(mundo.style.transform).not.toBe(antes)
  })

  it('arrastrar con el clic derecho mueve la pizarra y no abre el menú contextual', async () => {
    const lienzo = montar()
    await nota(lienzo, 200, 200)
    await teclado({ key: 'Escape' })
    const mundo = host.querySelector('[class*="mundo"]') as HTMLElement
    const antes = mundo.style.transform
    await act(async () => {
      puntero(lienzo, 'pointerdown', 700, 700, 2)
      puntero(lienzo, 'pointermove', 760, 740, 2)
      puntero(lienzo, 'pointerup', 760, 740, 2)
      lienzo.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 760, clientY: 740, button: 2 }))
    })
    expect(mundo.style.transform).not.toBe(antes)
    expect(host.querySelector('[role="menuitem"]')).toBeNull()
    expect(leerItems(fake.ultimo!.doc).length).toBe(1)
  })

  it('con dos objetos seleccionados, Alinear → A la izquierda los pone en la misma x', async () => {
    const lienzo = montar()
    await nota(lienzo, 200, 200)
    await nota(lienzo, 500, 300)
    await teclado({ key: 'a', ctrlKey: true })
    const primero = host.querySelector('[data-pizarra-item]') as HTMLElement
    await act(async () => {
      primero.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 150, clientY: 150, button: 2 }))
    })
    const op = (txt: string): HTMLButtonElement => Array.from(host.querySelectorAll('[role="menuitem"]')).find((b) => (b.textContent ?? '').includes(txt)) as HTMLButtonElement
    await act(async () => op('Alinear').click())
    await act(async () => op('A la izquierda').click())
    const xs = leerItems(fake.ultimo!.doc).map((i) => i.x)
    expect(new Set(xs).size).toBe(1)
  })

  it('la herramienta de comentario deja un comentario con su hilo', async () => {
    const lienzo = montar()
    await herramienta('Comentario (C)')
    await act(async () => {
      puntero(lienzo, 'pointerdown', 300, 250)
      puntero(lienzo, 'pointerup', 300, 250)
    })
    const input = host.querySelector('input[placeholder="Escribe un comentario…"]') as HTMLInputElement
    expect(input).not.toBeNull()
    await escribir(input, '¿Seguimos con esto?')
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    const cs = leerComentarios(fake.ultimo!.doc)
    expect(cs.length).toBe(1)
    expect(cs[0]).toMatchObject({ texto: '¿Seguimos con esto?', autor: 'ana', resuelto: false, objeto: '' })
    // Se abre el hilo: se puede responder y resolver.
    expect(host.querySelector('[role="dialog"][aria-label="Comentario"]')).not.toBeNull()
    const resp = host.querySelector('input[placeholder="Responder…"]') as HTMLInputElement
    await escribir(resp, 'Sí')
    await act(async () => {
      resp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(leerComentarios(fake.ultimo!.doc)[0].respuestas.map((r) => r.texto)).toEqual(['Sí'])
    await act(async () => boton('Resolver').click())
    expect(leerComentarios(fake.ultimo!.doc)[0].resuelto).toBe(true)
  })

  it('votar un objeto suma tu voto y se ve debajo; volver a votar lo quita', async () => {
    const lienzo = montar()
    await nota(lienzo, 200, 200)
    expect(boton('Votar')).not.toBeNull()
    await act(async () => boton('Votar').click())
    expect(leerVotos(fake.ultimo!.doc).map((v) => v.uid)).toEqual(['ana'])
    expect(host.querySelector('[aria-label="Votos: 1"]')).not.toBeNull()
    await act(async () => boton('Votar').click())
    expect(leerVotos(fake.ultimo!.doc)).toEqual([])
  })

  it('un marco se dibuja arrastrando, y con marcos aparece Presentar', async () => {
    const lienzo = montar()
    expect(boton('Presentar los marcos')).toBeNull()
    await herramienta('Marco (F)')
    await act(async () => {
      puntero(lienzo, 'pointerdown', 100, 100)
      puntero(lienzo, 'pointermove', 500, 400)
      puntero(lienzo, 'pointerup', 500, 400)
    })
    const marcos = leerMarcos(fake.ultimo!.doc)
    expect(marcos.length).toBe(1)
    expect(marcos[0].nombre).toBe('Marco 1')
    await act(async () => boton('Presentar los marcos').click())
    expect(host.textContent).toContain('1 / 1')
    await teclado({ key: 'Escape' })
    expect(host.textContent).not.toContain('1 / 1')
  })

  it('el marco se coge por la hoja (no solo por el título) y se mueve con todas sus fichas, como en Miro', async () => {
    const lienzo = montar()
    await herramienta('Marco (F)')
    await act(async () => {
      puntero(lienzo, 'pointerdown', 100, 100)
      puntero(lienzo, 'pointermove', 500, 400)
      puntero(lienzo, 'pointerup', 500, 400)
    })
    const doc = fake.ultimo!.doc
    const antes = leerMarcos(doc)[0]
    await act(async () => {
      // Una ficha que sobresale un poco por la derecha también es del marco (su centro está dentro).
      agregarItem(doc, { kind: 'text', x: antes.x + antes.w - 120, y: antes.y + 40, w: 200, h: 120, rotation: 0, z: 1, locked: false, data: { texto: '## Ficha', documento: true }, creadoPor: 'ana', creado: 1 })
    })
    const hoja = host.querySelector(`[data-pizarra-marco="${antes.id}"]`) as HTMLElement
    expect(hoja.style.background).toMatch(/^(#d6dbe2|rgb\(214, 219, 226\))$/)
    const fichaAntes = leerItems(doc)[0]
    await act(async () => {
      puntero(hoja, 'pointerdown', 150, 350)
      puntero(lienzo, 'pointermove', 250, 400)
      puntero(lienzo, 'pointerup', 250, 400)
    })
    const despues = leerMarcos(doc)[0]
    const ficha = leerItems(doc)[0]
    expect(despues.x - antes.x).toBeGreaterThan(0)
    expect(despues.y - antes.y).toBeGreaterThan(0)
    expect(ficha.x - fichaAntes.x).toBeCloseTo(despues.x - antes.x, 0)
    expect(ficha.y - fichaAntes.y).toBeCloseTo(despues.y - antes.y, 0)
  })

  it('el formato del texto: letra más grande y negrita se guardan en la nota', async () => {
    const lienzo = montar()
    await nota(lienzo, 200, 200)
    await act(async () => boton('Letra más grande').click())
    await act(async () => boton('Negrita').click())
    expect(leerItems(fake.ultimo!.doc)[0].data).toMatchObject({ tamano: 16, negrita: true })
  })
})

describe('PizarraView: añadir, plantillas, pegatinas y tablas', () => {
  const montar = (): HTMLElement => {
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    return host.querySelector('[data-pizarra-lienzo]') as HTMLElement
  }
  const boton = (etiqueta: string): HTMLButtonElement => host.querySelector(`[aria-label="${etiqueta}"]`) as HTMLButtonElement
  const item = (texto: string): HTMLButtonElement =>
    Array.from(host.querySelectorAll('[role="menuitem"]')).find((b) => (b.textContent ?? '').includes(texto)) as HTMLButtonElement

  it('«Añadir» pone una plantilla en el lienzo (la matriz son 4 marcos) y la deja seleccionada', async () => {
    montar()
    await act(async () => boton('Añadir a la pizarra').click())
    expect(host.querySelector('[role="menu"][aria-label="Añadir a la pizarra"]')).not.toBeNull()
    await act(async () => item('Matriz de prioridades').click())
    expect(leerMarcos(fake.ultimo!.doc).map((m) => m.nombre)).toEqual(['Hacer ya', 'Planificar', 'Delegar', 'Eliminar'])
    expect(host.querySelector('[role="menu"][aria-label="Añadir a la pizarra"]')).toBeNull()
  })

  it('la tabla se pone de «Añadir» y se edita con doble clic', async () => {
    montar()
    await act(async () => boton('Añadir a la pizarra').click())
    await act(async () => item('Tabla').click())
    const items = leerItems(fake.ultimo!.doc)
    expect(items.length).toBe(1)
    expect(items[0].kind).toBe('table')
    const el = host.querySelector('[data-pizarra-item]') as HTMLElement
    await act(async () => {
      el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
    })
    const celdas = Array.from(host.querySelectorAll('input[data-i]')) as HTMLInputElement[]
    expect(celdas.length).toBe(16)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(celdas[5], 'Hola')
      celdas[5].dispatchEvent(new Event('input', { bubbles: true }))
    })
    // Al salir de la tabla (el foco se va) se guarda todo.
    await act(async () => {
      celdas[5].dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }))
    })
    const guardado = leerItems(fake.ultimo!.doc)[0].data.celdas as string[][]
    expect(guardado[1][1]).toBe('Hola')
    expect(guardado[0][0]).toBe('Columna 1')
  })

  it('la galería busca por nombre y pone la plantilla elegida', async () => {
    montar()
    await act(async () => boton('Plantillas').click())
    const dialogo = host.querySelector('[role="dialog"][aria-label="Plantillas"]')
    expect(dialogo).not.toBeNull()
    const buscar = host.querySelector('input[aria-label="Buscar plantillas por nombre o categoría"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(buscar, 'retro')
      buscar.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const tarjetas = Array.from(dialogo!.querySelectorAll('button[aria-label]')).filter((b) => ['Retrospectiva', 'Kanban'].some((n) => b.getAttribute('aria-label')!.includes(n)))
    expect(tarjetas.map((b) => b.getAttribute('aria-label'))).toEqual(['Retrospectiva'])
    await act(async () => (tarjetas[0] as HTMLElement).click())
    expect(host.querySelector('[role="dialog"][aria-label="Plantillas"]')).toBeNull()
    expect(leerMarcos(fake.ultimo!.doc).map((m) => m.nombre)).toEqual(['Qué salió bien', 'Qué no salió', 'A mejorar'])
    expect(leerItems(fake.ultimo!.doc).length).toBe(6)
  })

  it('el panel de pegatinas busca emoji y pone una pegatina grande en el lienzo', async () => {
    montar()
    await act(async () => boton('Pegatinas').click())
    const buscar = host.querySelector('input[aria-label="Buscar pegatinas y emoji"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(buscar, 'cohete')
      buscar.dispatchEvent(new Event('input', { bubbles: true }))
    })
    // «cohete» está en los dos sitios: en el pack de trabajo (pegatina) y en los emoji.
    const botones = (Array.from(host.querySelectorAll('[role="dialog"][aria-label="Pegatinas"] button')) as HTMLElement[]).filter((b) => b.getAttribute('aria-label') === '🚀')
    expect(botones.length).toBe(2)
    await act(async () => botones[0].click())
    const items = leerItems(fake.ultimo!.doc)
    expect(items.length).toBe(1)
    expect(items[0]).toMatchObject({ kind: 'text', data: { texto: '🚀', pegatina: true, tamano: 84 } })
  })

  it('con permiso de solo ver no se puede añadir ni abrir plantillas', async () => {
    act(() => root.render(<PizarraView pizarra={{ ...pizarra, permiso: 'ver' }} yo={yo} onVolver={() => undefined} />))
    await act(async () => boton('Añadir a la pizarra').click())
    expect(host.querySelector('[role="menu"][aria-label="Añadir a la pizarra"]')).toBeNull()
    await act(async () => boton('Plantillas').click())
    expect(host.querySelector('[role="dialog"][aria-label="Plantillas"]')).toBeNull()
    expect(leerItems(fake.ultimo!.doc).length).toBe(0)
    void agregarItem
  })
})

describe('PizarraView: guardar como plantilla y mis plantillas', () => {
  it('guarda la pizarra como plantilla desde el clic derecho y la vuelve a poner desde «Mis plantillas»', async () => {
    window.localStorage.clear()
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    const lienzo = host.querySelector('[data-pizarra-lienzo]') as HTMLElement
    await act(async () => {
      ;(host.querySelector('[aria-label="Nota (N)"]') as HTMLElement).click()
    })
    await act(async () => {
      puntero(lienzo, 'pointerdown', 200, 200)
      puntero(lienzo, 'pointerup', 200, 200)
    })
    await act(async () => {
      lienzo.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 500, button: 2 }))
    })
    const op = (txt: string): HTMLButtonElement => Array.from(host.querySelectorAll('[role="menuitem"]')).find((b) => (b.textContent ?? '').includes(txt)) as HTMLButtonElement
    await act(async () => op('Guardar como plantilla').click())
    expect(host.querySelector('[role="dialog"][aria-label="Plantillas"]')).not.toBeNull()
    const nombre = host.querySelector('input[aria-label="Nombre de la plantilla"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(nombre, 'Mi tablero')
      nombre.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const guardar = Array.from(host.querySelectorAll('button')).find((b) => (b.textContent ?? '').includes('Guardar esta pizarra como plantilla')) as HTMLButtonElement
    await act(async () => guardar.click())
    expect(host.textContent).toContain('Plantilla guardada en Mis plantillas.')
    const tarjeta = host.querySelector('button[aria-label="Mi tablero"]') as HTMLButtonElement
    expect(tarjeta).not.toBeNull()
    await act(async () => tarjeta.click())
    // Ya había una nota; ahora hay otra, copia de la guardada.
    expect(leerItems(fake.ultimo!.doc).length).toBe(2)
    expect(host.querySelector('[role="dialog"][aria-label="Plantillas"]')).toBeNull()
  })
})

describe('PizarraView: el menú del tablero (⋮) como el de Miro', () => {
  const montar = (): HTMLElement => {
    window.localStorage.clear()
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    return host.querySelector('[data-pizarra-lienzo]') as HTMLElement
  }
  const abrir = async (): Promise<void> => {
    await act(async () => (host.querySelector('[aria-label="Menú del tablero"]') as HTMLElement).click())
  }
  const entrada = (texto: string): HTMLButtonElement =>
    Array.from(host.querySelectorAll('[role^="menuitem"]')).find((b) => (b.textContent ?? '').includes(texto)) as HTMLButtonElement
  const nota = async (lienzo: HTMLElement): Promise<void> => {
    await act(async () => (host.querySelector('[aria-label="Nota (N)"]') as HTMLElement).click())
    await act(async () => {
      puntero(lienzo, 'pointerdown', 200, 200)
      puntero(lienzo, 'pointerup', 200, 200)
    })
  }

  it('tiene Tablero, Editar, Ver, Preferencias y Accesibilidad', async () => {
    montar()
    await abrir()
    for (const n of ['Tablero', 'Editar', 'Ver', 'Preferencias', 'Accesibilidad']) expect(entrada(n), n).toBeDefined()
  })

  it('Ver → Comentarios en la pizarra apaga y enciende los globos, y se acuerda', async () => {
    const lienzo = montar()
    await act(async () => (host.querySelector('[aria-label="Comentario (C)"]') as HTMLElement).click())
    await act(async () => {
      puntero(lienzo, 'pointerdown', 300, 250)
      puntero(lienzo, 'pointerup', 300, 250)
    })
    const input = host.querySelector('input[placeholder="Escribe un comentario…"]') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Hola')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(host.querySelector('[aria-label="Comentario de Ana"]')).not.toBeNull()
    await abrir()
    await act(async () => entrada('Ver').click())
    await act(async () => entrada('Comentarios en la pizarra').click())
    expect(host.querySelector('[aria-label="Comentario de Ana"]')).toBeNull()
    expect(JSON.parse(window.localStorage.getItem('kywai.pizarra.prefs')!).comentarios).toBe(false)
    // El menú sigue abierto (es un interruptor): se vuelve a encender.
    await act(async () => entrada('Comentarios en la pizarra').click())
    expect(host.querySelector('[aria-label="Comentario de Ana"]')).not.toBeNull()
  })

  it('Ver → Dimensiones de los objetos enseña el tamaño de lo seleccionado', async () => {
    const lienzo = montar()
    await nota(lienzo)
    expect(host.textContent).not.toContain('220 × 220')
    await abrir()
    await act(async () => entrada('Ver').click())
    await act(async () => entrada('Dimensiones de los objetos').click())
    expect(host.textContent).toContain('220 × 220')
  })

  it('Ver → Botones de deshacer y rehacer los quita de la barra', async () => {
    montar()
    expect(host.querySelector('[aria-label="Deshacer (Ctrl+Z)"]')).not.toBeNull()
    await abrir()
    await act(async () => entrada('Ver').click())
    await act(async () => entrada('Botones de deshacer y rehacer').click())
    expect(host.querySelector('[aria-label="Deshacer (Ctrl+Z)"]')).toBeNull()
  })

  it('Editar → Seleccionar todo y Accesibilidad → Atajos de teclado abren su ventana', async () => {
    const lienzo = montar()
    await nota(lienzo)
    await act(async () => (host.querySelector('[aria-label="Nota (N)"]') as HTMLElement).click())
    await act(async () => {
      puntero(lienzo, 'pointerdown', 600, 400)
      puntero(lienzo, 'pointerup', 600, 400)
    })
    await abrir()
    await act(async () => entrada('Editar').click())
    await act(async () => entrada('Seleccionar todo').click())
    expect(host.textContent).toContain('2 seleccionados')
    await abrir()
    await act(async () => entrada('Accesibilidad').click())
    await act(async () => entrada('Atajos de teclado').click())
    expect(host.querySelector('[role="dialog"][aria-label="Atajos de teclado"]')).not.toBeNull()
    expect(host.textContent).toContain('Ctrl+Z')
  })

  it('con contenido fuera de la pantalla salen las barras de desplazamiento, y se pueden apagar', async () => {
    const lienzo = montar()
    await nota(lienzo)
    const { agregarItem: ag } = await import('@/lib/pizarraDoc')
    await act(async () => {
      ag(fake.ultimo!.doc, { kind: 'stickyNote', x: 5000, y: 4000, w: 220, h: 220, rotation: 0, z: 2, locked: false, data: { texto: 'lejos', color: '#fff3bf' }, creadoPor: 'ana', creado: 1 })
    })
    // jsdom no mide nada: el tamaño del lienzo cae a lo de por defecto (800 × 600) y el contenido ya no cabe.
    expect(host.querySelectorAll('[role="scrollbar"]').length).toBeGreaterThan(0)
    await abrir()
    await act(async () => entrada('Ver').click())
    await act(async () => entrada('Barras de desplazamiento').click())
    expect(host.querySelector('[role="scrollbar"]')).toBeNull()
  })
})

describe('PizarraView: asas, pantalla vacía y retícula', () => {
  const montar = (p: Omit<typeof pizarra, 'permiso'> & { permiso: 'colaborar' | 'ver' } = pizarra): HTMLElement => {
    window.localStorage.clear()
    act(() => root.render(<PizarraView pizarra={p} yo={yo} onVolver={() => undefined} />))
    return host.querySelector('[data-pizarra-lienzo]') as HTMLElement
  }

  it('una pizarra vacía enseña ayuda con plantilla y nota, y desaparece al poner algo', async () => {
    const lienzo = montar()
    expect(host.textContent).toContain('Tu pizarra está vacía')
    await act(async () => {
      Array.from(host.querySelectorAll('button')).find((b) => (b.textContent ?? '').includes('Añadir una nota'))!.click()
    })
    await act(async () => {
      puntero(lienzo, 'pointerdown', 300, 300)
      puntero(lienzo, 'pointerup', 300, 300)
    })
    expect(host.textContent).not.toContain('Tu pizarra está vacía')
  })

  it('en solo ver la pantalla vacía no ofrece nada que hacer', () => {
    montar({ ...pizarra, permiso: 'ver' })
    expect(host.textContent).toContain('Todavía no hay nada en esta pizarra')
    expect(host.textContent).not.toContain('Elegir una plantilla')
  })

  it('un objeto seleccionado tiene 8 asas y arrastrar la de arriba a la izquierda lo agranda sin mover su esquina opuesta', async () => {
    const lienzo = montar()
    await act(async () => (host.querySelector('[aria-label="Nota (N)"]') as HTMLElement).click())
    await act(async () => {
      puntero(lienzo, 'pointerdown', 260, 260)
      puntero(lienzo, 'pointerup', 260, 260)
    })
    const antes = leerItems(fake.ultimo!.doc)[0]
    const asas = host.querySelectorAll('[title="Redimensionar"]')
    expect(asas.length).toBe(8)
    const nw = Array.from(asas).find((a) => /asa_nw/.test(a.className)) as HTMLElement
    expect(nw).toBeDefined()
    // jsdom no mide el lienzo: se lee la vista (traslación y zoom) del propio mundo para pasar de lienzo a pantalla.
    const m = /translate\(([-\d.e]+)px, ([-\d.e]+)px\) scale\(([-\d.e]+)\)/.exec((host.querySelector('[class*="mundo"]') as HTMLElement).style.transform)!
    const aPantalla = (x: number, y: number): [number, number] => [x * Number(m[3]) + Number(m[1]), y * Number(m[3]) + Number(m[2])]
    const [x0, y0] = aPantalla(antes.x, antes.y)
    const [x1, y1] = aPantalla(antes.x - 40, antes.y - 30)
    await act(async () => {
      puntero(nw, 'pointerdown', x0, y0)
      puntero(lienzo, 'pointermove', x1, y1)
      puntero(lienzo, 'pointerup', x1, y1)
    })
    const despues = leerItems(fake.ultimo!.doc)[0]
    expect(despues.w).toBeGreaterThan(antes.w)
    expect(despues.h).toBeGreaterThan(antes.h)
    // La esquina de abajo a la derecha no se movió.
    expect(Math.round(despues.x + despues.w)).toBe(Math.round(antes.x + antes.w))
    expect(Math.round(despues.y + despues.h)).toBe(Math.round(antes.y + antes.h))
  })

  it('la retícula viene encendida y se apaga desde el menú del tablero', async () => {
    montar()
    // La nota hace que haya contenido; la retícula se pinta con su clase aparte.
    expect(host.querySelector('[class*="reticula"]')).not.toBeNull()
    await act(async () => (host.querySelector('[aria-label="Menú del tablero"]') as HTMLElement).click())
    const op = (txt: string): HTMLButtonElement => Array.from(host.querySelectorAll('[role^="menuitem"]')).find((b) => (b.textContent ?? '').includes(txt)) as HTMLButtonElement
    await act(async () => op('Ver').click())
    await act(async () => op('Retícula').click())
    await act(async () => op('Ninguna').click())
    expect(host.querySelector('[class*="reticula"]')).toBeNull()
  })
})

describe('PizarraView: el clip, la herramienta marcada y exportar', () => {
  const montar = (): HTMLElement => {
    window.localStorage.clear()
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    return host.querySelector('[data-pizarra-lienzo]') as HTMLElement
  }
  const boton = (etiqueta: string): HTMLButtonElement => host.querySelector(`[aria-label="${etiqueta}"]`) as HTMLButtonElement

  it('el clip abre el selector de archivos al pulsarlo, sin hacer clic en el lienzo', async () => {
    montar()
    const input = host.querySelector('input[type="file"]:not([data-testid])') as HTMLInputElement
    let abierto = 0
    input.addEventListener('click', () => abierto++)
    await act(async () => boton('Adjuntar un archivo o una imagen (I)').click())
    expect(abierto).toBe(1)
    // No queda «seleccionada» como herramienta: el clip es una acción.
    expect(boton('Adjuntar un archivo o una imagen (I)').getAttribute('aria-pressed')).toBe('false')
    // Y el selector acepta cualquier archivo y varios a la vez.
    expect(input.hasAttribute('accept')).toBe(false)
    expect(input.multiple).toBe(true)
  })

  it('la herramienta elegida queda marcada y el aviso dice cuál es; Esc la suelta', async () => {
    montar()
    expect(boton('Seleccionar (V)').getAttribute('aria-pressed')).toBe('true')
    await act(async () => boton('Nota (N)').click())
    expect(boton('Nota (N)').getAttribute('aria-pressed')).toBe('true')
    expect(boton('Seleccionar (V)').getAttribute('aria-pressed')).toBe('false')
    expect(host.textContent).toContain('Herramienta: Nota (N)')
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(boton('Seleccionar (V)').getAttribute('aria-pressed')).toBe('true')
    expect(host.textContent).not.toContain('Herramienta: Nota (N)')
  })

  it('con doble clic una herramienta queda fija y sigue activa después de usarla', async () => {
    const lienzo = montar()
    await act(async () => {
      boton('Nota (N)').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    })
    expect(host.textContent).toContain('Herramienta fija: Nota (N)')
    for (const x of [200, 400]) {
      await act(async () => {
        puntero(lienzo, 'pointerdown', x, 300)
        puntero(lienzo, 'pointerup', x, 300)
      })
    }
    expect(leerItems(fake.ultimo!.doc).length).toBe(2)
    expect(boton('Nota (N)').getAttribute('aria-pressed')).toBe('true')
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(boton('Nota (N)').getAttribute('aria-pressed')).toBe('false')
  })

  it('exportar ofrece imagen en PNG, JPG y WebP, y documento en PDF, Markdown y JSON', async () => {
    montar()
    await act(async () => boton('Exportar la pizarra').click())
    const textos = Array.from(host.querySelectorAll('[role="menu"] [role="menuitem"]')).map((b) => b.textContent)
    expect(textos).toEqual(['Imagen (PNG)', 'Imagen (JPG)', 'Imagen (WebP)', 'Documento (PDF)', 'Texto (Markdown)', 'Datos (JSON)'])
  })

  it('exportar a Markdown y a JSON descarga un archivo', async () => {
    const lienzo = montar()
    const descargas: string[] = []
    const real = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      descargas.push(this.download)
    }
    ;(URL as unknown as { createObjectURL: () => string }).createObjectURL = () => 'blob:x'
    ;(URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => undefined
    try {
      await act(async () => boton('Nota (N)').click())
      await act(async () => {
        puntero(lienzo, 'pointerdown', 200, 200)
        puntero(lienzo, 'pointerup', 200, 200)
      })
      for (const etiqueta of ['Texto (Markdown)', 'Datos (JSON)']) {
        await act(async () => boton('Exportar la pizarra').click())
        const op = Array.from(host.querySelectorAll('[role="menuitem"]')).find((b) => b.textContent === etiqueta) as HTMLButtonElement
        await act(async () => {
          op.click()
        })
        await act(async () => {
          await new Promise((r) => setTimeout(r, 20))
        })
      }
    } finally {
      HTMLAnchorElement.prototype.click = real
    }
    expect(descargas).toEqual(['Prueba de humo.md', 'Prueba de humo.json'])
  })
})

describe('PizarraView: compartir en el chat desde el clic derecho', () => {
  it('una nota ofrece «Compartir en el chat…» y abre el selector de destino; un marco o el lienzo, no', async () => {
    window.localStorage.clear()
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    const lienzo = host.querySelector('[data-pizarra-lienzo]') as HTMLElement
    await act(async () => (host.querySelector('[aria-label="Nota (N)"]') as HTMLElement).click())
    await act(async () => {
      puntero(lienzo, 'pointerdown', 200, 200)
      puntero(lienzo, 'pointerup', 200, 200)
    })
    const op = (txt: string): HTMLButtonElement | undefined => Array.from(host.querySelectorAll('[role="menuitem"]')).find((b) => (b.textContent ?? '').includes(txt)) as HTMLButtonElement | undefined
    await act(async () => lienzo.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 700, clientY: 500, button: 2 })))
    expect(op('Compartir en el chat')).toBeUndefined()
    await act(async () => {
      ;(host.querySelector('[data-pizarra-item]') as HTMLElement).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 150, clientY: 150, button: 2 }))
    })
    expect(op('Compartir en el chat')).toBeDefined()
    await act(async () => op('Compartir en el chat')!.click())
    expect(host.querySelector('[role="dialog"][aria-label="Compartir en el chat"]')).not.toBeNull()
  })
})

describe('PizarraView: el asistente de kywai', () => {
  const montar = (): void => {
    window.localStorage.clear()
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
  }

  it('sale abajo con sus sugerencias y se oculta desde el menú Ver', async () => {
    montar()
    expect(host.querySelector('[aria-label="Asistente de kywai"]')).not.toBeNull()
    expect(host.textContent).toContain('Resumir la pizarra')
    await act(async () => (host.querySelector('[aria-label="Ocultar el asistente"]') as HTMLButtonElement).click())
    expect(host.querySelector('[aria-label="Asistente de kywai"]')).toBeNull()
  })

  it('sin proyecto abierto avisa en vez de perder la petición', async () => {
    montar()
    const campo = host.querySelector('input[aria-label="Pídele algo a kywai"]') as HTMLInputElement
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      set.call(campo, 'haz un diagrama')
      campo.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => (host.querySelector('[aria-label="Enviar a kywai"]') as HTMLButtonElement).click())
    expect(host.textContent).toContain('Abre o crea un proyecto en kywai')
    expect(campo.value).toBe('haz un diagrama')
  })

  it('el botón del chat solo sale donde la web lo registra, y abre los mensajes de los agentes', async () => {
    montar()
    expect(host.querySelector('button[aria-label="Chat con tus agentes"]')).toBeNull()
    registrarChatBarra({
      cargar: async () => ({ proyecto: 'p1', ocupado: false, mensajes: [{ id: 'm1', autor: 'agente', nombre: 'Claude', texto: 'Agrupé las notas en 3 marcos', fecha: 5, escribiendo: false, error: false, preguntas: { contestada: false, items: [{ pregunta: '¿Qué color?', varias: false, opciones: [{ texto: 'Azul', detalle: '', recomendada: false }] }] } }] }),
      responder: async () => true,
      plan: async () => true,
      permiso: async () => true
    })
    try {
      montar()
      await act(async () => undefined)
      const boton = host.querySelector('button[aria-label="Chat con tus agentes"]') as HTMLButtonElement
      expect(boton).not.toBeNull()
      // un agente espera una respuesta: el botón lo avisa
      expect(boton.title).toContain('espera tu respuesta')
      await act(async () => boton.click())
      await act(async () => undefined)
      expect(host.querySelector('section[aria-label="Chat con tus agentes"]')).not.toBeNull()
      expect(host.textContent).toContain('Agrupé las notas en 3 marcos')
      await act(async () => (host.querySelector('button[aria-label="Cerrar el chat"]') as HTMLButtonElement).click())
      expect(host.querySelector('section[aria-label="Chat con tus agentes"]')).toBeNull()
    } finally {
      registrarChatBarra(null)
    }
  })

  it('presta a la voz en directo su nombre y el camino de la barra, y los quita al cerrarse', async () => {
    montar()
    const p = pizarraParaLaVoz()!
    expect(p.nombre).toBe(pizarra.nombre)
    // Sin proyecto, el encargo de la voz pasa por el mismo aviso que la barra (y se dice que no salió).
    let salio: boolean | undefined
    await act(async () => {
      salio = await p.encargar('ordena todo')
    })
    expect(salio).toBe(false)
    expect(host.textContent).toContain('Abre o crea un proyecto en kywai')
    p.avisar('Prueba de aviso')
    await act(async () => undefined)
    expect(host.textContent).toContain('Prueba de aviso')
    act(() => root.render(<div />))
    expect(pizarraParaLaVoz()).toBeNull()
  })
})

describe('PizarraView: líneas y flechas', () => {
  const montar = (): HTMLElement => {
    window.localStorage.clear()
    act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    return host.querySelector('[data-pizarra-lienzo]') as HTMLElement
  }

  it('los iconos de línea y flecha son una diagonal y una flecha, no un menos y un más', () => {
    montar()
    const linea = host.querySelector('[aria-label="Línea (L)"] svg') as SVGElement
    const flecha = host.querySelector('[aria-label="Flecha (A)"] svg') as SVGElement
    expect(linea.getAttribute('class')).toContain('lucide-slash')
    expect(flecha.getAttribute('class')).toContain('lucide-move-up-right')
  })

  it('una flecha arrastrada hacia arriba y a la izquierda termina donde se suelta el puntero', async () => {
    const lienzo = montar()
    await act(async () => (host.querySelector('[aria-label="Flecha (A)"]') as HTMLElement).click())
    await act(async () => {
      puntero(lienzo, 'pointerdown', 300, 300)
      puntero(lienzo, 'pointermove', 200, 250)
      puntero(lienzo, 'pointerup', 200, 250)
    })
    const it = leerItems(fake.ultimo!.doc)[0]
    expect(it.kind).toBe('arrow')
    expect(it.data.p2).toEqual([-100, -50])
    // La caja es el recuadro de la flecha (con margen) y su viewBox coincide con ella: nada se escala.
    const caja = host.querySelector(`[data-pizarra-item="${it.id}"]`) as HTMLElement
    const svg = caja.querySelector('svg') as SVGElement
    expect(svg.getAttribute('viewBox')).toBe('-112 -62 124 74')
    expect(caja.style.width).toBe('124px')
    expect(caja.style.height).toBe('74px')
    expect(caja.style.left).toBe(`${it.x - 112}px`)
    expect(caja.style.top).toBe(`${it.y - 62}px`)
  })
})

describe('PizarraView: se adapta al tamaño del panel', () => {
  const montarCon = (w: number, h: number): HTMLElement => {
    window.localStorage.clear()
    const dw = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
    const dh = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => w })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => h })
    try {
      act(() => root.render(<PizarraView pizarra={pizarra} yo={yo} onVolver={() => undefined} />))
    } finally {
      if (dw) Object.defineProperty(HTMLElement.prototype, 'clientWidth', dw)
      if (dh) Object.defineProperty(HTMLElement.prototype, 'clientHeight', dh)
    }
    return host.firstElementChild as HTMLElement
  }

  it('en un panel estrecho y bajo marca su escalón en la raíz', () => {
    const raiz = montarCon(400, 500)
    expect(raiz.getAttribute('data-ancho')).toBe('xs')
    expect(raiz.getAttribute('data-alto')).toBe('bajo')
  })

  it('en un panel amplio se queda en grande', () => {
    const raiz = montarCon(1400, 900)
    expect(raiz.getAttribute('data-ancho')).toBe('l')
    expect(raiz.getAttribute('data-alto')).toBe('normal')
  })

  it('los menús de añadir y pegatinas siguen funcionando fuera de la barra de herramientas', async () => {
    montarCon(1400, 900)
    await act(async () => (host.querySelector('[aria-label="Pegatinas"]') as HTMLElement).click())
    const barra = host.querySelector('[role="toolbar"]') as HTMLElement
    expect(host.querySelector('[aria-label="Pegatinas"]')!.getAttribute('aria-expanded')).toBe('true')
    // El panel de pegatinas está en la pizarra, pero no dentro de la barra (que se desplaza y lo recortaría).
    expect(barra.textContent).not.toContain('Emoji')
    expect(host.textContent).toContain('Emoji')
  })
})
