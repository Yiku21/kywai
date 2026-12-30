// «Hablar con kywai» de principio a fin con una conexión, un micro y un altavoz de mentira: la voz conversa, lo que
// pides llega al orquestador con tus palabras exactas sin cortar la charla, y lo que él contesta se lee después.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ api: {} as Record<string, unknown> }))
vi.mock('./api', () => ({ api: h.api }))

import type { ChatMessage, InboxItem } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { liveArrived, liveFinished, nivelVozAvatar, readLiveOptions, startLiveVoice, stopLiveVoice, toggleLiveTalk, useLiveVoice } from './liveVoice'

class FakeSocket {
  static last: FakeSocket
  static all = 0
  readyState = 1
  sent: Record<string, any>[] = []
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: string }) => void) | null = null
  onclose: ((ev: { code: number; reason: string }) => void) | null = null
  constructor() {
    FakeSocket.last = this
    FakeSocket.all++
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data))
  }
  close(): void {
    this.readyState = 3
  }
  get asked(): string[] {
    return this.sent.filter((m) => m.clientContent).map((m) => m.clientContent.turns[0].parts[0].text)
  }
}

let mic: (lv: number) => void
class FakeAudio {
  static altavoz: FakeAudio
  salida = 0
  createAnalyser() {
    FakeAudio.altavoz = this
    return {
      fftSize: 0,
      getFloatTimeDomainData: (x: Float32Array) => x.fill(this.salida),
      disconnect: () => {}
    }
  }
  sampleRate = 16000
  currentTime = 0
  state = 'suspended'
  destination = {}
  createMediaStreamSource = () => ({ connect: () => {} })
  createGain = () => ({ gain: { value: 0 }, connect: () => {} })
  createScriptProcessor = () => {
    const proc = { onaudioprocess: null as ((ev: unknown) => void) | null, connect: () => {}, disconnect: () => {} }
    mic = (lv) => proc.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(2048).fill(lv) } })
    return proc
  }
  createBuffer = (_c: number, n: number, rate: number) => ({ duration: n / rate, copyToChannel: () => {} })
  createBufferSource = () => {
    const node = { buffer: { duration: 0 }, onended: null as (() => void) | null, connect: () => {}, stop: () => node.onended?.(), start: () => void setTimeout(() => node.onended?.(), node.buffer.duration * 1000) }
    return node
  }
  close = async () => {}
}

const sendMessage = vi.fn(async (_: Record<string, unknown>) => ({ runId: 'r1' }))
const saveLiveTranscript = vi.fn(async (_: { lines: { who: string; text: string }[] }) => undefined)
const actInbox = vi.fn(async (_id: string, _action: string) => ({ item: {} as InboxItem, message: 'Permitido una vez: Claude sigue' }))

/** Pasa el tiempo con el micro abierto y en silencio (la llamada se mueve con él). */
async function pass(ms: number): Promise<void> {
  for (let i = 0; i < ms; i += 100) {
    await vi.advanceTimersByTimeAsync(100)
    mic(0)
  }
}
const server = async (msg: unknown): Promise<void> => {
  FakeSocket.last.onmessage?.({ data: JSON.stringify(msg) })
  await vi.advanceTimersByTimeAsync(0)
}
const content = (serverContent: unknown): Promise<void> => server({ serverContent })
const audio = { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: btoa('\x00\x10'.repeat(2400)) } }] } }
const reply = (id: string, text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id, projectId: 'p', runId: 'r1', author: { type: 'agent', agentId: 'hermes' }, coordinated: true, text, createdAt: 1, ...extra })
/** Lo que se ha pedido leer suena y termina. */
const plays = async (text: string): Promise<void> => {
  await content({ outputTranscription: { text }, ...audio })
  await content({ turnComplete: true })
  await pass(200)
}

const says = (text: string): Promise<void> => content({ inputTranscription: { text } })
/** La voz contesta por su cuenta. */
const answers = async (text: string): Promise<void> => {
  await plays(text)
  await pass(1300)
}
let n = 0
/** La voz usa una herramienta; devuelve lo que la app le contesta. */
const uses = async (name: string, args = {}): Promise<Record<string, unknown>> => {
  const id = `t${++n}`
  await server({ toolCall: { functionCalls: [{ id, name, args }] } })
  await pass(100)
  return FakeSocket.last.sent.findLast((m) => m.toolResponse?.functionResponses[0].id === id)?.toolResponse.functionResponses[0].response
}
const permission = { id: 'i1', kind: 'permission', title: 'Claude pide permiso para usar la terminal', projectId: 'p', createdAt: 1, actions: [{ id: 'perm-deny', label: 'Denegar' }, { id: 'perm-once', label: 'Permitir' }] } as InboxItem

async function call(): Promise<FakeSocket> {
  await startLiveVoice()
  FakeSocket.last.onopen?.()
  await server({ setupComplete: {} })
  return FakeSocket.last
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  useLiveVoice.getState().setListen('open')
  useLiveVoice.getState().setPttKey('F8')
  useLiveVoice.getState().setOptions(readLiveOptions(null))
  sendMessage.mockClear()
  actInbox.mockClear()
  saveLiveTranscript.mockClear()
  Object.assign(h.api, {
    sendMessage,
    actInbox,
    saveLiveTranscript,
    liveVoiceTicket: async () => ({ url: 'wss://voz.test/ws', model: 'm', source: 'kywai' }),
    liveVoiceStatus: async () => ({ ready: true, source: 'kywai' }),
    liveVoiceUsage: async () => undefined
  })
  vi.stubGlobal('WebSocket', FakeSocket)
  vi.stubGlobal('AudioContext', FakeAudio)
  vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [], getAudioTracks: () => [] }) } })
  useCowork.setState((s) => ({ inbox: [], live: { ...s.live, project: { id: 'p', name: 'Web' } as never, messages: [], tasks: {} } }))
})
afterEach(() => {
  stopLiveVoice()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('hablar con quien coordina', () => {
  it('al abrir la llamada toma el ajuste guardado después de cargar la vista y no envía audio sin pulsar', async () => {
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    // El hilo ya estaba abierto cuando se eligió el modo en Ajustes, en la ventana principal.
    localStorage.setItem('aicowork.voz-en-vivo.escucha', 'ptt')
    localStorage.setItem('aicowork.voz-en-vivo.tecla', 'Alt+Z')
    localStorage.setItem('aicowork.voz-en-vivo.opciones', JSON.stringify({ unaVez: true }))
    const ws = await call()
    mic(0.4)
    expect(ws.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(0)
    expect(ws.sent[0].setup.realtimeInputConfig.automaticActivityDetection.disabled).toBe(true)
    expect(useLiveVoice.getState()).toMatchObject({ listen: 'ptt', pttKey: 'Alt+Z', options: { unaVez: true } })

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', altKey: true }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ', altKey: true }))
    mic(0.4)
    expect(useLiveVoice.getState().talking).toBe(true)
    expect(ws.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(400)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', altKey: true }))
    mic(0.4)
    expect(useLiveVoice.getState().talking).toBe(false)
    expect(ws.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(1)
  })

  it('cambiar a pulsar para hablar desde otra vista cierra el micro de una llamada abierta', async () => {
    await call()
    localStorage.setItem('aicowork.voz-en-vivo.escucha', 'ptt')
    localStorage.setItem('aicowork.voz-en-vivo.tecla', 'Alt+Z')
    localStorage.setItem('aicowork.voz-en-vivo.opciones', JSON.stringify({ unaVez: true }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'aicowork.voz-en-vivo.escucha', newValue: 'ptt', storageArea: localStorage }))
    const before = FakeSocket.last.sent.filter((m) => m.realtimeInput?.audio).length
    mic(0.4)
    expect(FakeSocket.last.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(before)
    expect(useLiveVoice.getState()).toMatchObject({ listen: 'ptt', pttKey: 'Alt+Z', talking: false, options: { unaVez: true } })
    await vi.advanceTimersByTimeAsync(0)
    const ws = FakeSocket.last
    ws.onopen?.()
    await server({ setupComplete: {} })
    expect(ws.sent[0].setup.realtimeInputConfig.automaticActivityDetection.disabled).toBe(true)
  })

  it('cambiar la tecla desde otra vista termina la pulsación anterior y solo acepta la nueva', async () => {
    useLiveVoice.getState().setListen('ptt')
    const ws = await call()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F8' }))
    mic(0.4)
    expect(ws.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(1)
    localStorage.setItem('aicowork.voz-en-vivo.tecla', 'Alt+Z')
    window.dispatchEvent(new StorageEvent('storage', { key: 'aicowork.voz-en-vivo.tecla', newValue: 'Alt+Z', storageArea: localStorage }))
    expect(useLiveVoice.getState().talking).toBe(false)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F8' }))
    mic(0.4)
    expect(ws.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(1)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', altKey: true }))
    mic(0.4)
    expect(ws.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(2)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ', altKey: true }))
    mic(0.4)
    expect(useLiveVoice.getState().talking).toBe(false)
    expect(ws.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(2)
  })

  it('sin acceso al almacén conserva Pulsar para hablar durante la sesión', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('sin almacén') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('sin almacén') })
    useLiveVoice.getState().setListen('ptt')
    useLiveVoice.getState().setPttKey('Alt+Z')
    useLiveVoice.getState().setOptions({ unaVez: true })
    const ws = await call()
    mic(0.4)
    expect(ws.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(0)
    expect(useLiveVoice.getState()).toMatchObject({ listen: 'ptt', pttKey: 'Alt+Z', options: { unaVez: true } })
  })

  it('si el almacén se puede leer pero está lleno no sustituye el modo elegido por el antiguo', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('sin espacio', 'QuotaExceededError') })
    useLiveVoice.getState().setListen('ptt')
    useLiveVoice.getState().setPttKey('Alt+Z')
    useLiveVoice.getState().setOptions({ unaVez: true })
    const ws = await call()
    mic(0.4)
    expect(ws.sent.filter((m) => m.realtimeInput?.audio)).toHaveLength(0)
    expect(useLiveVoice.getState()).toMatchObject({ listen: 'ptt', pttKey: 'Alt+Z', options: { unaVez: true } })
  })

  it('solo articula lo que suena, aunque ya haya otro paquete en cola', async () => {
    await call()
    await content(audio)
    await content(audio)
    expect(useLiveVoice.getState().outLevel).toBeGreaterThan(0)
    expect(nivelVozAvatar()).toBe(0)
    const altavoz = FakeAudio.altavoz
    altavoz.state = 'running'
    expect(nivelVozAvatar()).toBe(0)
    altavoz.salida = -0.25
    expect(nivelVozAvatar()).toBeCloseTo(2.048)
    altavoz.salida = 0
    expect(nivelVozAvatar()).toBe(0)
    altavoz.salida = 0.125
    stopLiveVoice()
    expect(nivelVozAvatar()).toBe(0)
  })

  it('la charla la contesta la voz: no va al orquestador, y queda guardada al colgar', async () => {
    await call()
    await says('Hola, ¿qué tal?')
    await content({ outputTranscription: { text: '¡Muy bien!' }, ...audio })
    expect(useLiveVoice.getState().phase).toBe('speaking')
    await content({ turnComplete: true })
    await pass(1500)
    expect(sendMessage).not.toHaveBeenCalled()
    expect(useLiveVoice.getState()).toMatchObject({ phase: 'listening', jobs: 0 })
    stopLiveVoice()
    expect(saveLiveTranscript.mock.calls[0][0].lines).toEqual([{ who: 'user', text: 'Hola, ¿qué tal?' }, { who: 'voice', text: '¡Muy bien!' }])
  })

  it('una orden va con tus palabras exactas, la voz contesta ya y se puede seguir hablando mientras piensa', async () => {
    const ws = await call()
    await says('Estoy con la web nueva')
    await answers('Genial, cuéntame.')
    await says('Dile a Claude que ')
    await says('revise la portada')
    expect(await uses('encargar_al_equipo', { encargo: 'otra cosa' })).toMatchObject({ result: expect.stringContaining('NO está hecho') })
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ projectId: 'p', text: 'Dile a Claude que revise la portada', spoken: true }))
    // Lo hablado antes ya está en el chat cuando llega el encargo.
    expect(saveLiveTranscript.mock.calls[0][0].lines).toHaveLength(2)
    expect(saveLiveTranscript.mock.invocationCallOrder[0]).toBeLessThan(sendMessage.mock.invocationCallOrder[0])
    await answers('Vale, me pongo con ello.')
    expect(sendMessage).toHaveBeenCalledTimes(1)
    expect(useLiveVoice.getState()).toMatchObject({ phase: 'listening', jobs: 1, waiting: false })
    // El orquestador contesta mientras hablas de otra cosa: espera a que acabéis.
    await says('¿Tú qué color pondrías?')
    liveArrived(reply('m1', '**Claude** ya está con la portada.'), [])
    await pass(300)
    expect(ws.asked).toEqual([])
    await answers('Yo, azul.')
    expect(ws.asked).toEqual(['[LEER] Claude ya está con la portada.'])
    await plays('Claude ya está con la portada.')
    // El final de la petición con la misma respuesta no se lee dos veces.
    liveFinished([reply('m1', '**Claude** ya está con la portada.')], 'r1')
    await pass(500)
    expect(ws.asked).toHaveLength(1)
    expect(useLiveVoice.getState().jobs).toBe(0)
  })

  it('opciones: sin muletillas, con la nota de estilos, el idioma y tus palabras', async () => {
    useLiveVoice.getState().setOptions({ palabras: 'Taskflow', interpretar: true, estilos: ['correo'], idioma: 'en' })
    const ws = await call()
    const setup = JSON.stringify(ws.sent[0].setup)
    expect(setup).toContain('Taskflow')
    expect(setup).toContain('Habla siempre en inglés')
    await says('Eh, escribe un correo a a Ana sobre el el Taskflow')
    await uses('encargar_al_equipo')
    const sent = sendMessage.mock.calls[0][0]
    expect(sent.text).toBe('Escribe un correo a a Ana sobre el Taskflow')
    expect(sent.voiceNote).toContain('Taskflow')
    expect(sent.voiceNote).toContain('Un correo:')
    stopLiveVoice()
    sendMessage.mockClear()
    useLiveVoice.getState().setOptions({ limpiar: false, palabras: '', estilos: [], idioma: '' })
    await call()
    await says('Eh, revisa la portada')
    await uses('encargar_al_equipo')
    expect(sendMessage.mock.calls[0][0]).toMatchObject({ text: 'Eh, revisa la portada' })
    expect(sendMessage.mock.calls[0][0]).not.toHaveProperty('voiceNote')
    useLiveVoice.getState().setOptions(readLiveOptions(null))
  })

  it('interpretar lo que digo: va reescrito, por orden, con lo dicho en la nota; si falla, va lo dicho', async () => {
    let write: (s: string) => void = () => {}
    const interpretarVoz = vi.fn((_: { text: string }) => new Promise<string>((r) => (write = r)))
    Object.assign(h.api, { interpretarVoz })
    useLiveVoice.getState().setOptions({ interpretar: true })
    await call()
    await says('Quiero que la web cargue más rápido pero sin tocar los colores')
    await uses('encargar_al_equipo')
    await answers('Vale, me pongo con ello.')
    // Una respuesta corta no se reescribe, y espera a la anterior.
    await says('Usa el azul')
    await uses('encargar_al_equipo')
    await pass(1000)
    expect(sendMessage).not.toHaveBeenCalled()
    write('Objetivo: que la web cargue más rápido. Límite: no cambiar los colores.')
    await pass(100)
    expect(interpretarVoz).toHaveBeenCalledTimes(1)
    expect(sendMessage.mock.calls.map((c) => c[0].text)).toEqual(['Objetivo: que la web cargue más rápido. Límite: no cambiar los colores.', 'Usa el azul'])
    expect(sendMessage.mock.calls[0][0].voiceNote).toContain('«Quiero que la web cargue más rápido pero sin tocar los colores»')
    expect(sendMessage.mock.calls[1][0]).not.toHaveProperty('voiceNote')
    await answers('Vale.')
    interpretarVoz.mockRejectedValueOnce(new Error('sin agente'))
    await says('Dile a Claude que revise la portada')
    await uses('encargar_al_equipo')
    await pass(100)
    expect(sendMessage.mock.calls[2][0].text).toBe('Dile a Claude que revise la portada')
    delete (h.api as Record<string, unknown>).interpretarVoz
    useLiveVoice.getState().setOptions(readLiveOptions(null))
  })

  it('pulsar una vez: la primera abre el micro, la segunda envía, y sola a los 3 minutos', async () => {
    useLiveVoice.getState().setListen('ptt')
    useLiveVoice.getState().setOptions({ unaVez: true })
    const ws = await call()
    const marks = (): string[] => ws.sent.flatMap((m) => Object.keys(m.realtimeInput ?? {})).filter((k) => k !== 'audio')
    toggleLiveTalk()
    toggleLiveTalk() // la misma pulsación, vista por la ventana y por el motor
    expect(useLiveVoice.getState().talking).toBe(true)
    window.dispatchEvent(new Event('blur'))
    expect(useLiveVoice.getState().talking).toBe(true)
    await pass(1000)
    toggleLiveTalk()
    expect(useLiveVoice.getState().talking).toBe(false)
    expect(marks()).toEqual(['activityStart', 'activityEnd'])
    await pass(500)
    toggleLiveTalk()
    await pass(181_000)
    expect(useLiveVoice.getState().talking).toBe(false)
    useLiveVoice.getState().setListen('open')
    useLiveVoice.getState().setOptions(readLiveOptions(null))
  })

  it('lee el aviso de un hilo que terminó o que te necesita, y no los demás avisos del sistema', async () => {
    const ws = await call()
    const notice = (id: string, text: string, hilos?: ChatMessage['hilos']): ChatMessage => ({ ...reply(id, text), author: { type: 'system' }, hilos })
    liveArrived(notice('s1', 'Hilo abierto', [{ conversationId: 'c1' }]), [])
    liveArrived(notice('s2', 'Otro aviso'), [])
    await pass(300)
    expect(ws.asked).toEqual([])
    liveArrived(notice('s3', 'El hilo «Hacer la web» te necesita.', [{ conversationId: 'c1', done: 'espera' }]), [])
    await pass(300)
    expect(ws.asked).toHaveLength(1)
    expect(ws.asked[0]).toContain('El hilo «Hacer la web» te necesita.')
  })

  it('no espera a que el chat acepte el mensaje; si luego falla, lo dice', async () => {
    const ws = await call()
    let fail = (_: Error): void => {}
    sendMessage.mockImplementationOnce(() => new Promise((_, no) => (fail = no)))
    await says('Haz la web')
    await uses('encargar_al_equipo')
    await pass(600)
    expect(ws.sent.findLast((m) => m.toolResponse)?.toolResponse.functionResponses[0].response.result).toContain('Se está enviando')
    await answers('Vale, me pongo.')
    fail(new Error('No hay un proyecto abierto'))
    await pass(200)
    expect(ws.asked).toEqual(['[LEER] No hay un proyecto abierto'])
    expect(useLiveVoice.getState().jobs).toBe(0)
  })

  it('si la voz dice «me pongo» sin mandarlo, lo manda la llamada, una sola vez', async () => {
    await call()
    await says('Cambia el logo por el nuevo')
    await answers('Vale, me pongo con ello.')
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: 'Cambia el logo por el nuevo' }))
  })

  it('si la voz dice que va a lanzar un agente y no lanza nada, lo manda la llamada', async () => {
    await call()
    await says('Revisa los precios de la web')
    await answers('Ok, voy a lanzar un agente para eso.')
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: 'Revisa los precios de la web' }))
  })

  it('dice que el cuadro seguro ya está abierto y no hay ninguno: lo pide la llamada; si lo hay, no', async () => {
    await call()
    await says('No veo que me estés dando el cuadro seguro')
    await answers('Ya está el cuadro seguro abierto en tu pantalla. Ahí es donde puedes meter los datos.')
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: 'No veo que me estés dando el cuadro seguro' }))
    sendMessage.mockClear()
    useCowork.setState({ inbox: [{ id: 'k', kind: 'secret', title: 'Clave', projectId: useCowork.getState().live.project?.id, createdAt: 1, actions: [{ id: 'secret-save', label: 'Guardar' }] } as never] })
    await says('¿Y ahora?')
    await answers('Ya está el cuadro seguro abierto en tu pantalla.')
    expect(sendMessage).not.toHaveBeenCalled()
  })

  it('con otra tarea en marcha, insistir en el cuadro lo pide otra vez y un encargo no se pierde', async () => {
    useCowork.setState((s) => ({ live: { ...s.live, tasks: { t: { id: 't', title: 'Portada', status: 'running', agentId: 'claude', createdAt: 1 } as never } } }))
    await call()
    await says('Ábreme el cuadro seguro')
    await answers('Ya está el cuadro seguro en tu pantalla.')
    expect(sendMessage).toHaveBeenCalledTimes(1)
    useLiveVoice.setState({ jobs: 0 })
    await says('No me sale el cuadro seguro')
    await answers('Ya está el cuadro seguro en tu pantalla.')
    expect(sendMessage).toHaveBeenCalledTimes(2)
    await says('Revisa los precios de la web')
    await answers('Vale, voy a lanzar un agente. Y tienes el cuadro seguro en tu pantalla.')
    expect(sendMessage).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'Revisa los precios de la web' }))
  })

  it('mira algo y lo cuenta: no se manda; si tras mirar promete un agente, sí', async () => {
    await call()
    await says('¿Quién está trabajando?')
    await uses('ver_equipo')
    await answers('Voy a mirarlo. Nadie está trabajando ahora mismo.')
    expect(sendMessage).not.toHaveBeenCalled()
    await says('Pues revisa la portada')
    await uses('ver_equipo')
    await answers('Nadie está con eso; voy a lanzar un agente.')
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: 'Pues revisa la portada' }))
  })

  it('«te aviso cuando termine» con el equipo trabajando es verdad: no se manda otra vez', async () => {
    useCowork.setState((s) => ({ live: { ...s.live, tasks: { t: { id: 't', title: 'Portada', status: 'running', agentId: 'claude', createdAt: 1 } as never } } }))
    await call()
    await says('Vale, gracias')
    await answers('Te aviso cuando termine.')
    expect(sendMessage).not.toHaveBeenCalled()
  })

  it('si la voz no entiende dos veces seguidas, lo manda al orquestador en vez de seguir preguntando', async () => {
    await call()
    await says('Y no quiero ponerle ninguna piqui')
    await answers('No te he entendido bien, ¿a qué te refieres con eso?')
    expect(sendMessage).not.toHaveBeenCalled()
    await says('No quiero poner la piki de Cloud, ¿qué opción tenemos?')
    await answers('No te he entendido bien, ¿podrías repetirme esa parte en una frase breve?')
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: 'No quiero poner la piki de Cloud, ¿qué opción tenemos?' }))
    // Y el orquestador ve también lo de antes.
    expect(saveLiveTranscript.mock.calls[0][0].lines[0].text).toContain('ninguna piqui')
  })

  it('si le cortas a mitad, tu frase no pierde el principio', async () => {
    await call()
    await says('Haz una web')
    await content({ outputTranscription: { text: 'Vale' }, ...audio })
    await content({ interrupted: true })
    await content({ turnComplete: true })
    await says('para mi cafetería')
    await uses('encargar_al_equipo')
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: 'Haz una web para mi cafetería' }))
  })

  it('un permiso se lee y tu «sí» lo da, también si la voz se olvida de hacerlo', async () => {
    const ws = await call()
    useCowork.setState({ inbox: [{ ...permission, id: 'otro', projectId: 'otro' }, permission] })
    expect(ws.asked).toEqual([expect.stringMatching(/^\[LEER\] Claude pide permiso para usar la terminal\.\n¿Lo permito\?$/)])
    await plays('¿Lo permito?')
    await says('Sí.')
    await answers('Vale.')
    expect(actInbox).toHaveBeenCalledExactlyOnceWith('i1', 'perm-once')
    expect(sendMessage).not.toHaveBeenCalled()
  })

  it('la voz no puede aprobar nada que no hayas dicho', async () => {
    await call()
    useCowork.setState({ inbox: [permission] })
    await plays('¿Lo permito?')
    expect(await uses('resolver_pendiente', { accion: 'perm-once' })).toHaveProperty('error')
    await says('No')
    expect(await uses('resolver_pendiente', { accion: 'perm-once' })).toHaveProperty('error')
    expect(actInbox).not.toHaveBeenCalled()
    expect(await uses('resolver_pendiente', { accion: 'perm-deny' })).toHaveProperty('result')
    expect(actInbox).toHaveBeenCalledExactlyOnceWith('i1', 'perm-deny')
  })

  it('si hablas de otra cosa y la voz intenta aprobar, la app te lo pregunta antes', async () => {
    const ws = await call()
    useCowork.setState({ inbox: [permission] })
    await plays('¿Lo permito?')
    await says('Vale, luego lo miro. ¿Qué tiempo hace?')
    expect(await uses('resolver_pendiente', { accion: 'perm-once' })).toMatchObject({ result: expect.stringContaining('Aún no está hecho') })
    await answers('Ahora te lo digo.')
    expect(actInbox).not.toHaveBeenCalled()
    expect(ws.asked).toHaveLength(2)
    await plays('¿Lo permito?')
    await says('Sí')
    await uses('resolver_pendiente', { accion: 'perm-once' })
    expect(actInbox).toHaveBeenCalledExactlyOnceWith('i1', 'perm-once')
  })

  it('un «sí» dicho antes de oír la pregunta no da el permiso', async () => {
    await call()
    await says('Sí')
    useCowork.setState({ inbox: [permission] })
    await answers('Genial.')
    expect(actInbox).not.toHaveBeenCalled()
  })

  it('«adiós» se despide y cuelga sin mandar nada', async () => {
    await call()
    await says('Vale, gracias, adiós')
    await answers('¡Hasta luego!')
    expect(sendMessage).not.toHaveBeenCalled()
    expect(useLiveVoice.getState().phase).toBe('off')
  })

  it('con el equipo trabajando se recoge a los 45 s de silencio y vuelve para leer el resultado', async () => {
    const ws = await call()
    await says('Haz la web')
    await uses('encargar_al_equipo')
    await answers('Me pongo.')
    await pass(30_000)
    expect(useLiveVoice.getState().waiting).toBe(false)
    await pass(17_000)
    expect(useLiveVoice.getState().waiting).toBe(true)
    liveFinished([reply('m2', 'La web está lista.')], 'r1')
    await pass(200)
    expect(useLiveVoice.getState().waiting).toBe(false)
    expect(ws.asked.at(-1)).toBe('[LEER] La web está lista.')
  })

  it('si la petición falla, dice el motivo', async () => {
    const ws = await call()
    liveFinished([reply('e', 'No hay agentes disponibles.', { author: { type: 'system' }, tone: 'error' })], 'r1')
    expect(ws.asked).toEqual(['[LEER] No hay agentes disponibles.'])
  })
})
