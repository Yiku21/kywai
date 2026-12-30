// @vitest-environment jsdom
// El chat de la barra de agentes (web): lo que contestan, lo que preguntan y cómo contestarles.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PizarraChat, avisoDelChat, useChatBarra } from './PizarraChat'
import { esperaTuRespuesta, type ChatBarraApi, type ChatEstado, type ChatMensaje } from './chatBarra'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const msg = (o: Partial<ChatMensaje> & { id: string }): ChatMensaje => ({ autor: 'agente', nombre: 'Claude', texto: '', fecha: 1, escribiendo: false, error: false, ...o })

const preguntas: ChatMensaje = msg({
  id: 'q1',
  nombre: 'Codex',
  texto: '¿Cuál prefieres?',
  fecha: 4,
  preguntas: {
    contestada: false,
    items: [
      { pregunta: '¿Qué color?', varias: false, opciones: [{ texto: 'Azul', detalle: 'El de la marca', recomendada: true }, { texto: 'Verde', detalle: '', recomendada: false }] },
      { pregunta: '¿Qué extras?', varias: true, opciones: [{ texto: 'Marcos', detalle: '', recomendada: false }, { texto: 'Flechas', detalle: '', recomendada: false }] }
    ]
  }
})
const plan = msg({ id: 'p1', nombre: 'Hermes', texto: 'Propongo este plan', fecha: 5, plan: { estado: 'pending', tareas: [{ titulo: 'Agrupar notas', agente: 'Claude' }] } })
const permiso = msg({ id: 'x1', texto: 'Pido permiso', fecha: 6, permiso: { id: 'i1', estado: 'pending', acciones: [{ id: 'perm-once', etiqueta: 'Permitir' }, { id: 'perm-deny', etiqueta: 'Denegar' }] } })

const estado = (mensajes: ChatMensaje[], ocupado = false): ChatEstado => ({ proyecto: 'p1', ocupado, mensajes })

let host: HTMLDivElement
let root: Root
const api = (): ChatBarraApi & { responder: ReturnType<typeof vi.fn>; plan: ReturnType<typeof vi.fn>; permiso: ReturnType<typeof vi.fn>; cargar: ReturnType<typeof vi.fn> } => ({
  cargar: vi.fn(async () => estado([])),
  responder: vi.fn(async () => true),
  plan: vi.fn(async () => true),
  permiso: vi.fn(async () => true)
})

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

const montar = (a: ChatBarraApi, e: ChatEstado | null, extra: Partial<Parameters<typeof PizarraChat>[0]> = {}): void =>
  act(() => root.render(<PizarraChat api={a} estado={e} fallo={false} trabajando={false} refrescar={async () => undefined} alEnviar={async () => true} alCerrar={() => undefined} {...extra} />))

const pulsar = async (el: Element | null | undefined): Promise<void> => {
  expect(el).toBeTruthy()
  await act(async () => (el as HTMLElement).click())
}
const boton = (texto: string): HTMLButtonElement | undefined => Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes(texto))
const escribir = async (el: HTMLInputElement, v: string): Promise<void> => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    set.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('PizarraChat', () => {
  it('enseña lo que contestan los agentes con su nombre, lo tuyo aparte y sin cosas internas', () => {
    montar(api(), estado([msg({ id: 'a', autor: 'yo', nombre: '', texto: 'Ordena las notas' }), msg({ id: 'b', texto: 'Hecho: **12 notas** en 3 marcos.' })]))
    expect(host.textContent).toContain('Ordena las notas')
    expect(host.textContent).toContain('Claude')
    expect(Array.from(host.querySelectorAll('[data-autor="agente"] strong')).map((e) => e.textContent)).toEqual(['12 notas'])
    expect(host.textContent).not.toContain('**')
    expect(host.querySelector('[data-autor="yo"]')).not.toBeNull()
  })

  it('sin mensajes dice cómo empezar, mientras carga gira y si falla deja reintentar', async () => {
    montar(api(), estado([]))
    expect(host.textContent).toContain('Aún no hay mensajes')
    const refrescar = vi.fn(async () => undefined)
    montar(api(), null, { fallo: true, refrescar })
    expect(host.textContent).toContain('No se pudo cargar el chat')
    await pulsar(boton('Reintentar'))
    expect(refrescar).toHaveBeenCalled()
  })

  it('mientras los agentes trabajan lo dice', () => {
    montar(api(), estado([msg({ id: 'a', texto: 'Empiezo' })], true), { trabajando: true })
    expect(host.textContent).toContain('Los agentes están trabajando')
  })

  it('contesta las preguntas: una opción, varias y un texto propio, y avisa para refrescar', async () => {
    const a = api()
    const refrescar = vi.fn(async () => undefined)
    montar(a, estado([preguntas]), { refrescar })
    expect(boton('Enviar respuestas')!.disabled).toBe(true)
    expect(host.textContent).toContain('Recomendada')
    await pulsar(boton('Azul'))
    await pulsar(boton('Marcos'))
    await pulsar(boton('Flechas'))
    await pulsar(boton('Enviar respuestas'))
    expect(a.responder).toHaveBeenCalledWith('p1', 'q1', [{ choice: 0 }, { choices: [0, 1] }])
    expect(refrescar).toHaveBeenCalled()
  })

  it('un texto propio sustituye a la opción elegida y «Omitir» las salta todas', async () => {
    const a = api()
    montar(a, estado([preguntas]))
    await pulsar(boton('Azul'))
    const propias = Array.from(host.querySelectorAll('input[placeholder="Escribe tu propia respuesta…"]')) as HTMLInputElement[]
    await escribir(propias[0], 'Naranja')
    await pulsar(boton('Enviar respuestas'))
    expect(a.responder).toHaveBeenLastCalledWith('p1', 'q1', [{ text: 'Naranja' }, { skipped: true }])
    montar(a, estado([preguntas]))
    await pulsar(boton('Omitir'))
    expect(a.responder).toHaveBeenLastCalledWith('p1', 'q1', [{ skipped: true }, { skipped: true }])
  })

  it('si no se pudo enviar la respuesta lo dice y deja volver a intentarlo', async () => {
    const a = api()
    a.responder.mockResolvedValueOnce(false)
    montar(a, estado([preguntas]))
    await pulsar(boton('Azul'))
    await pulsar(boton('Enviar respuestas'))
    expect(host.textContent).toContain('No se pudo enviar')
    expect(boton('Enviar respuestas')!.disabled).toBe(false)
  })

  it('unas preguntas ya contestadas se quedan como «Contestado»', () => {
    montar(api(), estado([{ ...preguntas, preguntas: { ...preguntas.preguntas!, contestada: true } }]))
    expect(host.textContent).toContain('Contestado')
    expect(boton('Enviar respuestas')).toBeUndefined()
  })

  it('el plan se aprueba o se descarta; uno ya decidido solo dice cómo quedó', async () => {
    const a = api()
    montar(a, estado([plan]))
    expect(host.textContent).toContain('Agrupar notas')
    await pulsar(boton('Aprobar y empezar'))
    expect(a.plan).toHaveBeenCalledWith('p1', 'p1', 'aprobar')
    await pulsar(boton('Descartar'))
    expect(a.plan).toHaveBeenLastCalledWith('p1', 'p1', 'rechazar')
    montar(a, estado([{ ...plan, plan: { ...plan.plan!, estado: 'approved' } }]))
    expect(host.textContent).toContain('Plan aprobado')
    expect(boton('Aprobar y empezar')).toBeUndefined()
  })

  it('un permiso pendiente enseña sus acciones y se contesta; uno resuelto no enseña nada', async () => {
    const a = api()
    montar(a, estado([permiso]))
    await pulsar(boton('Permitir'))
    expect(a.permiso).toHaveBeenCalledWith('p1', 'i1', 'perm-once')
    montar(a, estado([{ ...permiso, permiso: { ...permiso.permiso!, estado: 'allow' } }]))
    expect(boton('Permitir')).toBeUndefined()
  })

  it('lo que escribes sale tal cual a los agentes y se vacía; si falla, avisa y no pierde el texto', async () => {
    const alEnviar = vi.fn(async () => true)
    montar(api(), estado([]), { alEnviar })
    const campo = host.querySelector('input[aria-label="Escribe a tus agentes…"]') as HTMLInputElement
    await escribir(campo, 'Azul, por favor')
    await pulsar(host.querySelector('button[aria-label="Enviar"]'))
    expect(alEnviar).toHaveBeenCalledWith('Azul, por favor')
    expect(campo.value).toBe('')
    alEnviar.mockResolvedValueOnce(false)
    await escribir(campo, 'Otra vez')
    await pulsar(host.querySelector('button[aria-label="Enviar"]'))
    expect(host.textContent).toContain('No se pudo enviar')
    expect(campo.value).toBe('Otra vez')
  })
})

describe('avisos del chat', () => {
  it('lo que espera tu respuesta y los mensajes nuevos desde la última vez', () => {
    expect(esperaTuRespuesta(preguntas)).toBe(true)
    expect(esperaTuRespuesta(plan)).toBe(true)
    expect(esperaTuRespuesta(permiso)).toBe(true)
    expect(esperaTuRespuesta(msg({ id: 'z', texto: 'hola' }))).toBe(false)
    expect(avisoDelChat(null, 0)).toEqual({ necesita: false, nuevos: 0 })
    const e = estado([msg({ id: 'a', fecha: 2 }), msg({ id: 'b', fecha: 8 }), msg({ id: 'c', autor: 'yo', fecha: 9 })])
    expect(avisoDelChat(e, 5)).toEqual({ necesita: false, nuevos: 1 })
    expect(avisoDelChat(estado([preguntas]), 99)).toEqual({ necesita: true, nuevos: 0 })
  })
})

describe('useChatBarra', () => {
  function Sonda({ a, abierto, trabaja, alLeer }: { a: ChatBarraApi | null; abierto: boolean; trabaja: boolean; alLeer: (e: ChatEstado | null, fallo: boolean) => void }) {
    const { estado: e, fallo } = useChatBarra(a, abierto, trabaja)
    alLeer(e, fallo)
    return null
  }

  it('lee al abrirse y cada pocos segundos mientras está abierto, y no hace nada sin api', async () => {
    vi.useFakeTimers()
    const a = api()
    a.cargar.mockResolvedValue(estado([msg({ id: 'a', texto: 'hola' })]))
    let ultimo: ChatEstado | null = null
    await act(async () => root.render(<Sonda a={a} abierto trabaja={false} alLeer={(e) => (ultimo = e)} />))
    expect(a.cargar).toHaveBeenCalledTimes(1)
    expect(ultimo!.mensajes[0].texto).toBe('hola')
    await act(async () => void vi.advanceTimersByTime(3100))
    expect(a.cargar).toHaveBeenCalledTimes(2)
    const b = api()
    await act(async () => root.render(<Sonda a={null} abierto trabaja={false} alLeer={() => undefined} />))
    await act(async () => void vi.advanceTimersByTime(60_000))
    expect(b.cargar).not.toHaveBeenCalled()
  })

  it('cerrado y sin trabajo mira poco, y al terminar el trabajo lee otra vez', async () => {
    vi.useFakeTimers()
    const a = api()
    await act(async () => root.render(<Sonda a={a} abierto={false} trabaja alLeer={() => undefined} />))
    const inicial = a.cargar.mock.calls.length
    await act(async () => void vi.advanceTimersByTime(5100))
    expect(a.cargar.mock.calls.length).toBe(inicial + 1)
    await act(async () => root.render(<Sonda a={a} abierto={false} trabaja={false} alLeer={() => undefined} />))
    const alTerminar = a.cargar.mock.calls.length
    await act(async () => void vi.advanceTimersByTime(2600))
    expect(a.cargar.mock.calls.length).toBeGreaterThan(alTerminar)
    const antes = a.cargar.mock.calls.length
    await act(async () => void vi.advanceTimersByTime(20_000))
    expect(a.cargar.mock.calls.length).toBe(antes)
  })

  it('si no se puede leer, lo marca como fallo', async () => {
    const a = api()
    a.cargar.mockResolvedValue(null)
    let fallo = false
    await act(async () => root.render(<Sonda a={a} abierto trabaja={false} alLeer={(_e, f) => (fallo = f)} />))
    expect(fallo).toBe(true)
  })
})
