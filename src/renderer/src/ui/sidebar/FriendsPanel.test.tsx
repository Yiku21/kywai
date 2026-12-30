import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FriendGroup, FriendPerson, FriendsState } from '@shared/friends'

const person = (clave: string, nombre: string, extra: Partial<FriendPerson> = {}): FriendPerson => ({ codigo: clave.slice(0, 4) + '-' + clave.slice(4), clave, nombre, ...extra })
const fixture = vi.hoisted(() => ({ state: null as unknown, asked: [] as string[], called: [] as string[], current: null as unknown, groupAsked: [] as string[], created: [] as unknown[], named: [] as string[], added: [] as string[], messages: null as unknown }))
vi.mock('@/lib/api', () => ({
  isWeb: true,
  api: {
    friendsState: async () => fixture.state,
    friendsMessages: async (clave: string) => {
      fixture.asked.push(clave)
      return fixture.messages ?? [{ id: 1, mio: false, texto: 'hola', creado: 1_700_000_000 }]
    },
    sharedState: async () => ({ proyectos: [] }),
    friendsGroupMessages: async (id: string) => {
      fixture.groupAsked.push(id)
      return [{ id: 1, mio: false, texto: 'buenas a todos', creado: 1_700_000_000, de: { codigo: 'JKLM-NPQR', clave: 'JKLMNPQR', nombre: 'Ana' } }]
    },
    friendsGroupCreate: async (name: string, codes: string[]) => {
      fixture.created.push([name, codes])
      const grupo = { id: 'ff00ff00ff', nombre: name, admin: true, miembros: [], creado: 500, sin_leer: 0 }
      ;(fixture.state as FriendsState).grupos!.push(grupo)
      return { ok: true, aviso: 'Grupo creado.', grupo }
    },
    friendsName: async (name: string) => {
      fixture.named.push(name)
      ;(fixture.state as FriendsState).yo!.nombre = name
      // El portal contesta en el idioma de la cuenta de la web (aquí, inglés): el panel usa el de la app.
      return { ok: true, aviso: 'Saved. Your friends now see the new name.' }
    },
    friendsAdd: async (code: string) => {
      fixture.added.push(code)
      if (code === 'ZZZZ-ZZZZ') return { ok: false, aviso: 'No encontramos a nadie con ese ID.' }
      ;(fixture.state as FriendsState).enviadas.push(person(code.replace('-', ''), '', { codigo: code }))
      return { ok: true, aviso: 'Request sent. Once they accept, they’ll appear in your friends list.' }
    },
    friendsGroupSend: async () => ({}),
    friendsGroupAct: async () => ({ ok: true, aviso: '' }),
    friendsCallStart: async (clave: string) => {
      fixture.called.push(clave)
      fixture.current = { id: 'ab12cd34ef56ab12cd34ef56', estado: 'sonando', entrante: false, amigo: { clave, codigo: 'x', nombre: 'Cai' }, creado: 1 }
      return fixture.current
    },
    // El portal sigue contando la llamada que suena (si no, la app la daría por terminada).
    friendsCallPoll: async () => ({ llamada: fixture.current, senales: [] }),
    friendsCallAct: async () => ({})
  }
}))

import { chatItems, chatsOf, chatTime, FriendsPanel } from './FriendsPanel'
import { t } from '@/lib/i18n'
import { hangUp } from '@/lib/friendCall'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fixture.asked = []
  fixture.called = []
  fixture.current = null
  fixture.groupAsked = []
  fixture.created = []
  fixture.named = []
  fixture.added = []
  fixture.messages = null
  fixture.state = {
    available: true,
    yo: person('ABCDEFGH', 'Yo'),
    avisos: true,
    amigos: [
      person('JKLMNPQR', 'Ana', { ultimo: { texto: 'nos vemos', creado: 100, mio: false }, sin_leer: 2 }),
      person('STUVWXYZ', 'Bea', { ultimo: { texto: '', creado: 300, mio: true, archivo: 'nota-de-voz-1-4s.webm', audio: true } }),
      person('23456789', 'Cai')
    ],
    grupos: [
      {
        id: 'ab12cd34ef',
        nombre: 'Equipo',
        admin: false,
        creado: 50,
        sin_leer: 3,
        miembros: [],
        ultimo: { texto: 'quedamos a las 5', creado: 200, mio: false, de: 'Leo' }
      }
    ] satisfies FriendGroup[],
    recibidas: [person('3456789A', 'Dani')],
    enviadas: [],
    pendientes: 6
  } satisfies FriendsState
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await hangUp()
  act(() => root.unmount())
  host.remove()
})

const show = async (): Promise<void> => {
  await act(async () => root.render(<FriendsPanel />))
  await act(async () => {})
}
const tab = (name: RegExp): HTMLButtonElement => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) => name.test(b.textContent ?? ''))!

describe('chatsOf', () => {
  it('solo los que ya hablaron, el último movimiento primero', () => {
    const list = chatsOf(fixture.state ? (fixture.state as FriendsState).amigos : [])
    expect(list.map((x) => x.nombre)).toEqual(['Bea', 'Ana'])
  })
  it('un amigo con mensajes sin leer pero sin último mensaje también sale', () => {
    expect(chatsOf([person('JKLMNPQR', 'Ana', { sin_leer: 1 }), person('23456789', 'Cai')]).map((x) => x.nombre)).toEqual(['Ana'])
  })
})

describe('chatItems', () => {
  it('mezcla amigos y grupos por lo último que se movió; un grupo nuevo cuenta desde que se creó', () => {
    const friends = (fixture.state as FriendsState).amigos
    const groups = (fixture.state as FriendsState).grupos!
    const fresh: FriendGroup = { id: 'cd34ef56ab', nombre: 'Nuevo', admin: true, creado: 400, sin_leer: 0, miembros: [] }
    const names = chatItems(friends, [...groups, fresh]).map((x) => (x.kind === 'group' ? x.group.nombre : x.friend.nombre))
    expect(names).toEqual(['Nuevo', 'Bea', 'Equipo', 'Ana'])
  })
})

describe('chatTime', () => {
  it('hoy la hora; ayer «ayer»; antes el día', () => {
    const now = new Date(2026, 10, 27, 12, 0, 0)
    expect(chatTime(new Date(2026, 10, 27, 9, 5).getTime() / 1000, now)).toMatch(/\d/)
    expect(chatTime(new Date(2026, 10, 26, 23, 0).getTime() / 1000, now)).toBe('ayer')
    expect(chatTime(new Date(2026, 10, 20, 9, 0).getTime() / 1000, now)).not.toBe('ayer')
  })
})

describe('FriendsPanel', () => {
  it('abre en «Chats» con las conversaciones ordenadas y el número de sin leer', async () => {
    await show()
    expect(tab(/Chats/).getAttribute('aria-selected')).toBe('true')
    const rows = [...host.querySelectorAll('button')].filter((b) => /Bea|Ana/.test(b.textContent ?? '') && !b.getAttribute('role'))
    expect(rows.map((r) => r.querySelector('strong')?.textContent)).toEqual(['Bea', 'Ana'])
    expect(rows[0].textContent).toContain('Nota de voz')
    expect(rows[1].textContent).toContain('nos vemos')
    expect(tab(/Chats/).textContent).toContain('5')
    expect(host.textContent).not.toContain('Cai')
  })

  it('«Amigos» lista a todos, se puede buscar y abre la conversación', async () => {
    await show()
    await act(async () => tab(/Colaboradores/).click())
    expect(host.textContent).toContain('Cai')
    const search = host.querySelector<HTMLInputElement>('input[aria-label]')!
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(search, 'cai')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(host.textContent).not.toContain('Ana')
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Cai/.test(b.textContent ?? ''))!.click())
    await act(async () => {})
    expect(fixture.asked).toEqual(['23456789'])
    expect(host.textContent).toContain('hola')
    expect(host.querySelector('textarea')).not.toBeNull()
  })

  it('el icono de llamar está arriba a la derecha de la conversación y llama a ese amigo', async () => {
    // Sin micrófono o sin WebRTC (jsdom) no se enseña.
    await show()
    await act(async () => tab(/Colaboradores/).click())
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Cai/.test(b.textContent ?? ''))!.click())
    await act(async () => {})
    expect(host.querySelector('button[aria-label="Llamar a Cai"]')).toBeNull()
    vi.stubGlobal('RTCPeerConnection', class {})
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({}) }, configurable: true })
    await show()
    await act(async () => {})
    const call = host.querySelector<HTMLButtonElement>('button[aria-label="Llamar a Cai"]')
    expect(call).not.toBeNull()
    await act(async () => call!.click())
    expect(fixture.called).toEqual(['23456789'])
    // Con una llamada en marcha no se puede empezar otra.
    expect(host.querySelector<HTMLButtonElement>('button[aria-label="Llamar a Cai"]')!.disabled).toBe(true)
  })

  it('una foto del chat se abre en grande dentro de kywai, con Descargar y Cerrar, y la tarjeta no se sale de la burbuja', async () => {
    fixture.messages = [
      { id: 7, mio: true, texto: 'mira se me quedó así', creado: 1_700_000_000, archivo: { nombre: 'image.png', tamano: 22_000, tipo: 'image/png', imagen: true, disponible: true } }
    ]
    await show()
    await act(async () => tab(/Colaboradores/).click())
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Cai/.test(b.textContent ?? ''))!.click())
    await act(async () => {})
    // Ya no es un enlace que abre otra página.
    expect(host.querySelector('a[target="_blank"]')).toBeNull()
    const thumb = host.querySelector<HTMLButtonElement>('button[aria-label="Ver image.png en grande"]')
    expect(thumb).not.toBeNull()
    await act(async () => thumb!.click())
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"][aria-label="image.png"]')
    expect(dialog).not.toBeNull()
    expect(dialog!.querySelector('img')!.getAttribute('src')).toBe('/api/amigos-archivo/23456789/7?ver=1')
    const down = dialog!.querySelector<HTMLAnchorElement>('a[aria-label="Descargar"]')!
    expect(down.getAttribute('href')).toBe('/api/amigos-archivo/23456789/7')
    expect(down.getAttribute('download')).toBe('image.png')
    // Esc lo cierra.
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(document.body.querySelector('[role="dialog"][aria-label="image.png"]')).toBeNull()
    // Pulsar fuera de la foto también.
    await act(async () => thumb!.click())
    await act(async () => document.body.querySelector<HTMLElement>('[role="dialog"][aria-label="image.png"]')!.click())
    expect(document.body.querySelector('[role="dialog"][aria-label="image.png"]')).toBeNull()
  })

  it('un .md del chat se ve dentro de kywai (Markdown pintado), no abre «Guardar como»; la flecha es la que descarga', async () => {
    fixture.messages = [
      { id: 60, mio: true, texto: 'mira', creado: 1_700_000_000, archivo: { nombre: 'plan-kywai-agencias.md', tamano: 15_000, tipo: 'text/markdown', imagen: false, disponible: true } }
    ]
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url)
      return new Response('# Plan para agencias\n\n- Primer punto', { status: 200, headers: { 'content-type': 'application/octet-stream' } })
    })
    await show()
    await act(async () => tab(/Colaboradores/).click())
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Cai/.test(b.textContent ?? ''))!.click())
    await act(async () => {})
    // La tarjeta ya no es entera un enlace de descarga: el nombre abre y la flecha descarga.
    const down = host.querySelector<HTMLAnchorElement>('a[aria-label="Descargar: plan-kywai-agencias.md"]')!
    expect(down.getAttribute('href')).toBe('/api/amigos-archivo/23456789/60')
    expect(down.getAttribute('download')).toBe('plan-kywai-agencias.md')
    const open = host.querySelector<HTMLButtonElement>('button[aria-label="Ver plan-kywai-agencias.md"]')!
    expect(open.closest('a')).toBeNull()
    await act(async () => open.click())
    await act(async () => {})
    await act(async () => {})
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"][aria-label="plan-kywai-agencias.md"]')!
    expect(dialog).not.toBeNull()
    expect(asked).toEqual(['/api/amigos-archivo/23456789/60'])
    await vi.waitFor(() => expect(dialog.querySelector('h1')?.textContent).toBe('Plan para agencias'))
    expect(dialog.querySelector('li')?.textContent).toBe('Primer punto')
    expect(dialog.querySelector<HTMLAnchorElement>('a[aria-label="Descargar"]')!.getAttribute('download')).toBe('plan-kywai-agencias.md')
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('el clip deja elegir varios archivos, quitar alguno y mandarlos seguidos con un solo envío', async () => {
    const posted: { url: string; file: File }[] = []
    let n = 100
    class FakeXhr {
      upload: { onprogress: ((e: unknown) => void) | null } = { onprogress: null }
      status = 200
      responseText = ''
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      withCredentials = false
      private url = ''
      open(_method: string, url: string) {
        this.url = url
      }
      send(file: File) {
        posted.push({ url: this.url, file })
        this.responseText = JSON.stringify({ mensaje: { id: n++, mio: true, texto: '', creado: 1_700_000_100 } })
        queueMicrotask(() => this.onload?.())
      }
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    await show()
    await act(async () => tab(/Colaboradores/).click())
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Cai/.test(b.textContent ?? ''))!.click())
    await act(async () => {})
    const picker = host.querySelector<HTMLInputElement>('input[type="file"]')!
    expect(picker.multiple).toBe(true)
    const files = ['uno.md', 'dos.md', 'tres.md'].map((name) => new File(['x'], name))
    // Como en Chromium: la lista de archivos del selector es «viva» y se vacía al poner value = '' (regresión: el clip no adjuntaba nada).
    Object.defineProperty(picker, 'files', { value: files, configurable: true })
    Object.defineProperty(picker, 'value', { get: () => '', set: () => void (files.length = 0), configurable: true })
    await act(async () => {
      picker.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(host.textContent).toContain('uno.md')
    expect(host.textContent).toContain('dos.md')
    expect(host.textContent).toContain('tres.md')
    // Se quita «dos.md» antes de mandar.
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label$="dos.md"]')!.click())
    expect(host.textContent).not.toContain('dos.md')
    const box = host.querySelector<HTMLTextAreaElement>('textarea')!
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
      set.call(box, 'mira')
      box.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Enviar"]')!.click())
    await act(async () => {})
    await act(async () => {})
    expect(posted.map((p) => p.file.name)).toEqual(['uno.md', 'tres.md'])
    // El texto va con el primero.
    expect(new URL(posted[0].url, 'http://x').searchParams.get('texto')).toBe('mira')
    expect(new URL(posted[1].url, 'http://x').searchParams.get('texto')).toBeNull()
    expect(host.textContent).not.toContain('uno.md · ')
    vi.unstubAllGlobals()
  })

  it('el «⋯» lleva un punto cuando hay solicitudes por responder', async () => {
    await show()
    const more = host.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!
    expect(more.querySelector('span')).not.toBeNull()
  })

  const typeInto = async (input: HTMLInputElement, value: string): Promise<void> => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const openMenu = async (): Promise<void> => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click())
  }

  it('desde el «⋯» se cambia el nombre que ven los amigos, y el aviso sale en el idioma de la app', async () => {
    await show()
    await openMenu()
    const name = document.body.querySelector<HTMLInputElement>('#friend-name')!
    const save = [...document.body.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Guardar')!
    expect(name.value).toBe('Yo')
    expect(save.disabled).toBe(true)
    await typeInto(name, '  Noa  ')
    expect(save.disabled).toBe(false)
    await act(async () => save.click())
    await act(async () => {})
    expect(fixture.named).toEqual(['Noa'])
    expect(document.body.textContent).toContain('Guardado. Tus colaboradores ya ven el nombre nuevo.')
    expect(document.body.textContent).not.toContain('Saved.')
    expect(document.body.querySelector<HTMLInputElement>('#friend-name')!.value).toBe('Noa')
  })

  it('dejar el nombre vacío lo quita, y un nombre rechazado enseña el aviso del portal', async () => {
    await show()
    await openMenu()
    const name = document.body.querySelector<HTMLInputElement>('#friend-name')!
    await typeInto(name, '')
    await act(async () => [...document.body.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Guardar')!.click())
    await act(async () => {})
    expect(fixture.named).toEqual([''])
    expect(document.body.textContent).toContain('Tus colaboradores verán tu ID en lugar de un nombre.')
  })

  it('al añadir a alguien, «Solicitud enviada» sale en español aunque el portal conteste en inglés', async () => {
    await show()
    await openMenu()
    await typeInto(document.body.querySelector<HTMLInputElement>('#friend-code')!, 'WXYZ-2345')
    await act(async () => document.body.querySelector<HTMLInputElement>('#friend-code')!.closest('form')!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click())
    await act(async () => {})
    expect(fixture.added).toEqual(['WXYZ-2345'])
    expect(document.body.textContent).toContain('Solicitud enviada. Cuando la acepte, aparecerá en tu lista de colaboradores.')
    expect(document.body.textContent).not.toContain('Request sent')
    expect(t('Solicitud enviada. Cuando la acepte, aparecerá en tu lista de colaboradores.')).toContain('Solicitud enviada')
  })

  it('un ID que no existe enseña el aviso del portal tal cual', async () => {
    await show()
    await openMenu()
    await typeInto(document.body.querySelector<HTMLInputElement>('#friend-code')!, 'ZZZZ-ZZZZ')
    await act(async () => document.body.querySelector<HTMLInputElement>('#friend-code')!.closest('form')!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click())
    await act(async () => {})
    expect(document.body.textContent).toContain('No encontramos a nadie con ese ID.')
  })

  it('fuera de kywai Cloud lo dice y no enseña botones', async () => {
    fixture.state = { available: false, amigos: [], recibidas: [], enviadas: [], pendientes: 0 }
    await show()
    expect(host.querySelector('[role="tab"]')).toBeNull()
    expect(host.textContent).toContain('kywai Cloud')
  })

  it('los grupos salen en «Chats» con su sin leer y se abren con el nombre de quien escribe', async () => {
    await show()
    await act(async () => tab(/Chats/).click())
    const row = [...host.querySelectorAll('button')].find((b) => /Equipo/.test(b.textContent ?? '') && !b.getAttribute('role'))!
    expect(row.textContent).toContain('Leo: quedamos a las 5')
    expect(row.textContent).toContain('3')
    // El número de «Chats» suma los amigos (2) y los grupos (3).
    expect(tab(/Chats/).textContent).toContain('5')
    await act(async () => row.click())
    await act(async () => {})
    expect(fixture.groupAsked).toEqual(['ab12cd34ef'])
    expect(host.textContent).toContain('buenas a todos')
    expect(host.querySelector('.' + CSS.escape('author') + ', strong[class*="author"]')?.textContent).toBe('Ana')
    expect(host.querySelector('textarea')).not.toBeNull()
  })

  it('«Nuevo grupo» pide nombre y amigos y crea el grupo', async () => {
    await show()
    await act(async () => tab(/Chats/).click())
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Nuevo grupo/.test(b.textContent ?? ''))!.click())
    const create = (): HTMLButtonElement => [...host.querySelectorAll<HTMLButtonElement>('button[type="submit"]')].find((b) => /Crear grupo/.test(b.textContent ?? ''))!
    expect(create().disabled).toBe(true)
    await act(async () => {
      const name = host.querySelector<HTMLInputElement>('input[maxlength="40"]')!
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, 'Los de siempre')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => host.querySelector<HTMLButtonElement>('button[role="checkbox"]')!.click())
    expect(create().disabled).toBe(false)
    await act(async () => create().click())
    await act(async () => {})
    expect(fixture.created).toEqual([['Los de siempre', [expect.stringMatching(/^[2-9A-Z]{8}$/)]]])
    // El grupo recién creado se abre.
    expect(fixture.groupAsked.at(-1)).toBe('ff00ff00ff')
  })
})
