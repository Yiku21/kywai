// @vitest-environment jsdom
// «Hablar en vivo» desde el logo de la barra de kywai Colab en la web: la conexión con Gemini Live sale por el portal, la
// voz solo tiene las herramientas de una pizarra y lo que encarga llega a la barra de la pizarra abierta.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registrarPizarraParaLaVoz } from '@/ui/space/pizarra/encargoVoz'
import { canTalkLive, startLiveVoice, stopLiveVoice, useLiveVoice } from './liveVoice'
import { useCowork } from './store'

const json = (cuerpo: unknown, status = 200): Response => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

class FakeSocket {
  static todos: FakeSocket[] = []
  readyState = 1
  enviados: Record<string, unknown>[] = []
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: unknown }) => void) | null = null
  onerror: (() => void) | null = null
  onclose: ((ev: { code: number; reason: string }) => void) | null = null
  cerrado = false
  constructor(public url: string) {
    FakeSocket.todos.push(this)
    queueMicrotask(() => this.onopen?.())
  }
  send(d: string): void {
    this.enviados.push(JSON.parse(d) as Record<string, unknown>)
  }
  close(): void {
    this.cerrado = true
  }
  recibe(m: unknown): void {
    this.onmessage?.({ data: JSON.stringify(m) })
  }
}

let pistaParada = 0
const pausa = (ms = 5): Promise<void> => new Promise((r) => setTimeout(r, ms))

function falsoAudio(): void {
  const nodo = (): Record<string, unknown> => ({ connect: vi.fn(), disconnect: vi.fn(), gain: { value: 0 } })
  class FakeAudioContext {
    sampleRate = 48000
    currentTime = 0
    destination = {}
    createMediaStreamSource = nodo
    createScriptProcessor = nodo
    createGain = nodo
    createBuffer = (_c: number, n: number) => ({ duration: n / 24000, copyToChannel: vi.fn() })
    createBufferSource = () => ({ ...nodo(), start: vi.fn(), stop: vi.fn(), buffer: null, onended: null })
    close = vi.fn(async () => undefined)
  }
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('WebSocket', FakeSocket)
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: () => void pistaParada++ }] })) }
  })
}

interface Llamadas {
  rutas: string[]
  cuerpos: unknown[]
}

/** El portal «responde»: estado de la voz, ticket y uso. */
function falsoPortal(estado: unknown = { ok: true, listo: true, fuente: 'cloud', limite: 60 }): Llamadas {
  const llamadas: Llamadas = { rutas: [], cuerpos: [] }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.rutas.push(`${init?.method ?? 'GET'} ${url}`)
      if (init?.body) llamadas.cuerpos.push(JSON.parse(String(init.body)))
      if (url === '/api/pizarras-voz') return json(estado)
      if (url === '/api/pizarras-voz/ticket') return json({ ok: true, url: 'wss://generativelanguage.googleapis.com/ws/x?access_token=t1', model: 'gemini-3.8-live', expiresAt: 0, source: 'cloud' })
      return json({ ok: true })
    })
  )
  return llamadas
}

const avisos: string[] = []
const encargos: string[] = []

beforeEach(() => {
  avisos.length = 0
  encargos.length = 0
  FakeSocket.todos = []
  pistaParada = 0
  falsoAudio()
  registrarPizarraParaLaVoz({
    nombre: 'Plan del curso',
    encargar: async (t) => {
      encargos.push(t)
      return true
    },
    avisar: (t) => void avisos.push(t)
  })
  useCowork.setState({ live: { project: { id: 'p1', name: 'P' }, conversation: null, activeRunIds: [] } })
})

afterEach(() => {
  stopLiveVoice()
  registrarPizarraParaLaVoz(null)
  vi.unstubAllGlobals()
})

async function conectar(): Promise<FakeSocket> {
  await startLiveVoice()
  await pausa()
  const ws = FakeSocket.todos[0]
  ws.recibe({ setupComplete: {} })
  await pausa()
  return ws
}

describe('hablar en vivo desde el logo de la barra (web)', () => {
  it('se puede hablar si el navegador tiene micrófono, audio y WebSocket', () => {
    expect(canTalkLive()).toBe(true)
  })

  it('abre la conversación con el ticket del portal, la voz guardada y solo las herramientas de una pizarra', async () => {
    localStorage.setItem('aicowork.voz-en-vivo.voz', 'Puck')
    const portal = falsoPortal()
    const ws = await conectar()
    expect(portal.rutas).toEqual(['GET /api/pizarras-voz', 'POST /api/pizarras-voz/ticket'])
    expect(ws.url).toBe('wss://generativelanguage.googleapis.com/ws/x?access_token=t1')
    const setup = ws.enviados[0].setup as { model: string; generationConfig: { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: string } } } }; tools: { functionDeclarations: { name: string }[] }[]; systemInstruction: { parts: { text: string }[] } }
    expect(setup.model).toBe('models/gemini-3.8-live')
    expect(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe('Puck')
    expect(setup.tools[0].functionDeclarations.map((f) => f.name)).toEqual(['encargar_al_equipo', 'colgar_llamada'])
    expect(setup.systemInstruction.parts[0].text).toContain('«Plan del curso»')
    expect(useLiveVoice.getState().phase).toBe('listening')
    localStorage.removeItem('aicowork.voz-en-vivo.voz')
  })

  it('lo que la voz encarga llega a la pizarra abierta y la voz recibe que está enviado, no hecho', async () => {
    falsoPortal()
    const ws = await conectar()
    ws.recibe({ toolCall: { functionCalls: [{ id: 'c1', name: 'encargar_al_equipo', args: { encargo: 'Ordena las notas por tema' } }] } })
    await pausa()
    expect(encargos).toEqual(['Ordena las notas por tema'])
    const respuesta = ws.enviados.find((m) => m.toolResponse) as { toolResponse: { functionResponses: { id: string; response: { result?: string } }[] } }
    expect(respuesta.toolResponse.functionResponses[0].id).toBe('c1')
    expect(respuesta.toolResponse.functionResponses[0].response.result).toContain('NO está hecho')
  })

  it('un encargo que no sale, o una herramienta que no existe, se le dicen a la voz como error', async () => {
    falsoPortal()
    registrarPizarraParaLaVoz({ nombre: 'X', encargar: async () => false, avisar: () => undefined })
    const ws = await conectar()
    ws.recibe({
      toolCall: {
        functionCalls: [
          { id: 'a', name: 'encargar_al_equipo', args: { encargo: 'Haz algo' } },
          { id: 'b', name: 'ver_pendientes', args: {} },
          { id: 'c', name: 'encargar_al_equipo', args: { encargo: '  ' } }
        ]
      }
    })
    await pausa()
    const r = (ws.enviados.find((m) => m.toolResponse) as { toolResponse: { functionResponses: { response: { error?: string } }[] } }).toolResponse.functionResponses
    expect(r.map((x) => !!x.response.error)).toEqual([true, true, true])
  })

  it('al terminar los agentes lo que se encargó, la voz recibe un aviso para contarlo', async () => {
    falsoPortal()
    const ws = await conectar()
    ws.recibe({ toolCall: { functionCalls: [{ id: 'c1', name: 'encargar_al_equipo', args: { encargo: 'Resume' } }] } })
    await pausa()
    useCowork.setState((s) => ({ live: { ...s.live, activeRunIds: ['espacio'] } }))
    useCowork.setState((s) => ({ live: { ...s.live, activeRunIds: [] } }))
    const aviso = ws.enviados.find((m) => m.clientContent) as { clientContent: { turns: { parts: { text: string }[] }[] } }
    expect(aviso.clientContent.turns[0].parts[0].text).toContain('[Aviso de kywai]')
  })

  it('colgar cierra la conexión, suelta el micrófono y apunta los segundos hablados', async () => {
    const portal = falsoPortal()
    const ws = await conectar()
    await pausa(1100)
    stopLiveVoice()
    expect(useLiveVoice.getState().phase).toBe('off')
    expect(ws.cerrado).toBe(true)
    expect(pistaParada).toBe(1)
    const i = portal.rutas.indexOf('POST /api/pizarras-voz/uso')
    expect(i).toBeGreaterThan(-1)
    expect((portal.cuerpos[portal.cuerpos.length - 1] as { segundos: number }).segundos).toBeGreaterThanOrEqual(1)
  })

  it('la voz puede colgar sola con colgar_llamada cuando termina de despedirse', async () => {
    falsoPortal()
    const ws = await conectar()
    ws.recibe({ toolCall: { functionCalls: [{ id: 'h', name: 'colgar_llamada', args: {} }] } })
    await pausa()
    ws.recibe({ serverContent: { turnComplete: true } })
    await pausa()
    expect(useLiveVoice.getState().phase).toBe('off')
    expect(ws.cerrado).toBe(true)
  })

  it('sin voz configurada no abre el micrófono: avisa de lo que falta', async () => {
    falsoPortal({ ok: true, listo: false, fuente: null, limite: null, error: 'Falta la clave de Gemini' })
    await startLiveVoice()
    expect(FakeSocket.todos).toHaveLength(0)
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled()
    expect(avisos[0]).toContain('Gemini')
    expect(useLiveVoice.getState().phase).toBe('off')
  })

  it('con los minutos del mes gastados lo dice con las dos salidas', async () => {
    falsoPortal({ ok: true, listo: false, fuente: 'cloud', limite: 60, error: '' })
    await startLiveVoice()
    expect(avisos[0]).toContain('minutos de voz')
  })

  it('sin permiso de micrófono avisa y vuelve a «apagada»', async () => {
    falsoPortal()
    ;(navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'))
    await startLiveVoice()
    expect(avisos[0]).toContain('micrófono')
    expect(useLiveVoice.getState().phase).toBe('error')
    expect(FakeSocket.todos).toHaveLength(0)
  })

  it('si el portal no da el ticket, sale el motivo y no se queda el micrófono abierto', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url === '/api/pizarras-voz' ? json({ ok: true, listo: true }) : json({ ok: false, error: 'Falta la clave de Gemini: ponla en Ajustes' }, 409)))
    )
    await startLiveVoice()
    await pausa()
    expect(avisos[0]).toContain('clave de Gemini')
    expect(pistaParada).toBe(1)
    expect(useLiveVoice.getState().phase).toBe('error')
  })
})
