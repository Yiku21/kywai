// kywai Colab en la web: «Hablar en vivo» desde el logo de la barra. Es la misma voz en directo de la app (Gemini Live): el
// micrófono va a Gemini (PCM a 16 kHz), su voz vuelve a trozos que suenan según llegan, y se le puede interrumpir. Lo único
// que cambia es de dónde sale la conexión: el portal le pide al espacio de kywai Cloud de quien habla un permiso de un solo
// uso (la clave de Gemini no sale del espacio) y lleva la cuenta de minutos igual que en la app.
// Lo que la voz sabe hacer aquí es lo que sirve para dar órdenes a los agentes de la pizarra: charlar, encargarles trabajo
// («ordena las notas por tema», «resume lo que hay en el marco azul»…) y colgar. Lo demás de la voz de la app (leer el
// chat, aprobar planes, pulsar para hablar) necesita el motor de la app y no está aquí.
import { create } from 'zustand'
import {
  ASSIGN_TOOL,
  HANGUP_TOOL,
  LIVE_IN_RATE,
  LIVE_OUT_RATE,
  LIVE_RECONNECT_MS,
  base64ToBytes,
  bytesToBase64,
  claimsDone,
  friendlyLiveError,
  fromPcm16,
  isExpiredSession,
  isLanguageError,
  level,
  liveNotice,
  liveSetup,
  liveTools,
  liveVoiceId,
  toPcm16
} from '@shared/liveVoice'
import { lang, t } from '@/lib/i18n'
import { pizarraParaLaVoz } from '@/ui/space/pizarra/encargoVoz'
import { useCowork } from './store'

export type LivePhase = 'off' | 'setup' | 'connecting' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'error'

/** Volumen del micro a partir del cual cuenta como que hablas, y lo que dura el silencio que cierra tu turno. */
const VOICE_LEVEL = 0.07
const SILENCE_MS = 750
/** Sin respuesta en este tiempo, vuelve a «lista» (era ruido, o no había nada que decir). */
const THINKING_MS = 12_000
const THINKING_HEARD_MS = 45_000
const OPEN = 1
/** La voz que se elige en la app se recuerda en cada navegador con esta misma clave (si no hay, la de siempre). */
const VOICE_KEY = 'aicowork.voz-en-vivo.voz'

function savedVoice(): string {
  try {
    return liveVoiceId(localStorage.getItem(VOICE_KEY))
  } catch {
    return liveVoiceId(null)
  }
}

interface LiveState {
  phase: LivePhase
  error: string | null
  /** Volumen de tu voz y de la suya (0–1). */
  micLevel: number
  outLevel: number
}

export const useLiveVoice = create<LiveState>(() => ({ phase: 'off', error: null, micLevel: 0, outLevel: 0 }))

export function canTalkLive(): boolean {
  return typeof WebSocket !== 'undefined' && typeof AudioContext !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
}

interface LiveSocket {
  readyState: number
  send(data: string): void
  close(): void
  onopen: (() => void) | null
  onmessage: ((ev: { data: unknown }) => void) | null
  onerror: (() => void) | null
  onclose: ((ev: { code: number; reason: string }) => void) | null
}

interface LiveServerMessage {
  setupComplete?: unknown
  goAway?: unknown
  sessionResumptionUpdate?: { newHandle?: string; resumable?: boolean }
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] }
    interrupted?: boolean
    turnComplete?: boolean
    inputTranscription?: { text?: string }
    outputTranscription?: { text?: string }
  }
  toolCall?: { functionCalls?: { id?: string; name?: string; args?: Record<string, unknown> }[] }
}

interface Ticket {
  url: string
  model: string
}

const LANG_NAMES: Record<string, string> = { es: 'español', en: 'inglés', fr: 'francés', pt: 'portugués', zh: 'chino', hi: 'hindi' }

/** Lo que sabe la voz: quién es, qué pizarra tiene delante y que sus agentes trabajan dentro con sus herramientas. */
function instructions(board: string): string {
  const idioma = LANG_NAMES[lang()] ?? 'español'
  return [
    `Eres kywai, una app que junta a varios agentes de IA (Claude, Codex, Gemini y otros) en un equipo. Ahora hablas por voz, en directo, con la persona que tiene delante una pizarra de kywai Colab llamada «${board}». Habla siempre en ${idioma}, salvo que te hablen en otro idioma.`,
    'Cómo hablas: frases cortas y naturales, como en una llamada; nada de listas, Markdown, código ni enlaces leídos en voz alta. Si te interrumpen, para y escucha. Si no entiendes algo, pregunta.',
    `Tus agentes trabajan DENTRO de la pizarra: escriben notas, hacen marcos, ordenan, resumen, dibujan, investigan y lo van dejando en el lienzo, y la persona los ve trabajar. Tú no tocas la pizarra: cuando la persona pida algo (crear, mover, ordenar, resumir, dibujar, cambiar, investigar, añadir una imagen…), usa ${ASSIGN_TOOL} con el encargo completo y claro, con todo lo que haya dicho (qué, dónde, cómo), y di en una frase que se lo pasas a los agentes. Las dudas y la charla las contestas tú.`,
    'El encargo NO está hecho al mandarlo: los agentes tardan. Nunca digas que ya está hecho hasta que te llegue un «[Aviso de kywai]» que lo diga; mientras, si te preguntan, di que sigue en marcha y que lo verá aparecer en la pizarra.',
    `Nunca prometas sin hacerlo: si dices «lo hago» o «se lo paso», usa ${ASSIGN_TOOL} en ese mismo turno. Si la herramienta contesta con un error, di qué ha fallado. Si te piden algo que no puedes (leer el chat, aprobar planes de la app), dilo y ofrece pasárselo a los agentes.`,
    `Los mensajes que empiezan por «[Aviso de kywai]» son novedades (los agentes han terminado). Cuéntalas en una frase. Si la persona quiere colgar o se despide, usa ${HANGUP_TOOL} y despídete en una frase.`
  ].join('\n\n')
}

class LiveCall {
  private ws: LiveSocket | null = null
  private stream: MediaStream | null = null
  private micCtx: AudioContext | null = null
  private outCtx: AudioContext | null = null
  private proc: ScriptProcessorNode | null = null
  private playing = new Set<AudioBufferSourceNode>()
  private nextTime = 0
  private resumeHandle: string | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private startedAt = 0
  private closed = false
  private ready = false
  private everReady = false
  private resuming = false
  private freshTries = 0
  private noLanguage = false
  private queued: string[] = []
  private hangup = false
  private jobs = 0
  private voiceStart = 0
  private voiceAt = 0
  private heardText = false
  private thinkingSince = 0
  private turnText = ''
  private unsubscribe: (() => void) | null = null

  get ended(): boolean {
    return this.closed
  }

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
    })
    if (this.closed) return this.release()
    this.outCtx = new AudioContext({ sampleRate: LIVE_OUT_RATE })
    this.micCtx = new AudioContext()
    const src = this.micCtx.createMediaStreamSource(this.stream)
    // ScriptProcessor y no AudioWorklet: el módulo de un worklet no se puede cargar con la política de la página.
    this.proc = this.micCtx.createScriptProcessor(2048, 1, 1)
    this.proc.onaudioprocess = (ev) => this.onMic(ev.inputBuffer.getChannelData(0))
    src.connect(this.proc)
    // Sin salida conectada, Chromium no llama a onaudioprocess; la salida va en silencio (ganancia 0).
    const sink = this.micCtx.createGain()
    sink.gain.value = 0
    this.proc.connect(sink)
    sink.connect(this.micCtx.destination)
    // Cuando los agentes dejan de trabajar tras un encargo hecho por voz, se lo cuenta.
    this.unsubscribe = useCowork.subscribe((s, anterior) => {
      const trabajaba = (anterior.live.activeRunIds?.length ?? 0) > 0
      const trabaja = (s.live.activeRunIds?.length ?? 0) > 0
      if (trabajaba && !trabaja && this.jobs > 0) {
        this.jobs = 0
        this.notify(liveNotice('Los agentes', 'han terminado lo que pediste en la pizarra. Dilo en una frase.'))
      }
    })
    await this.open()
  }

  private async ticket(): Promise<Ticket> {
    const pedir = async (): Promise<Response> => fetch('/api/pizarras-voz/ticket', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    let res = await pedir()
    // Un 502/503/504 es el servidor (o su proxy) que no contestó a tiempo, por ejemplo mientras se actualiza: un segundo intento suele bastar.
    if ([502, 503, 504].includes(res.status)) {
      await new Promise((r) => setTimeout(r, 1500))
      res = await pedir()
    }
    if (res.status === 401) {
      window.location.reload()
      throw new Error('Tu sesión caducó.')
    }
    const d = (await res.json().catch(() => ({}))) as { url?: string; model?: string; error?: string }
    if (!res.ok || !d.url || !d.model) throw new Error(d.error || (res.status >= 500 ? `Error ${res.status}` : 'No se pudo abrir la conversación por voz.'))
    return { url: d.url, model: d.model }
  }

  private setup(model: string): Record<string, unknown> {
    const board = pizarraParaLaVoz()?.nombre ?? ''
    return {
      ...liveSetup({ model, lang: lang(), voice: savedVoice(), project: board, resumeHandle: this.resumeHandle, fixLanguage: !this.noLanguage, selfTools: false }),
      systemInstruction: { parts: [{ text: instructions(board) }] },
      // De las herramientas de la voz, aquí solo las que sirven en una pizarra: encargar trabajo y colgar.
      tools: [
        {
          functionDeclarations: ((liveTools()[0] as { functionDeclarations: { name: string }[] }).functionDeclarations).filter((f) => f.name === ASSIGN_TOOL || f.name === HANGUP_TOOL)
        }
      ]
    }
  }

  private async open(): Promise<void> {
    const ticket = await this.ticket()
    if (this.closed) return
    const ws = new WebSocket(ticket.url) as unknown as LiveSocket
    const previous = this.ws
    this.ws = ws
    this.ready = false
    this.resuming = !!this.resumeHandle
    ws.onopen = () => ws.send(JSON.stringify({ setup: this.setup(ticket.model) }))
    ws.onmessage = (ev) => void this.onMessage(ws, ev.data)
    ws.onerror = () => {
      // Si estaba retomando, decide onclose (puede que solo haya caducado y se empiece de cero).
      if (ws === this.ws && !this.ready && !this.resuming) this.fail(new Error('No se pudo conectar con Gemini Live'))
    }
    ws.onclose = (ev) => {
      if (ws !== this.ws || this.closed) return
      // El modelo no admite fijar el idioma: se vuelve a abrir sin él (las instrucciones ya dicen cuál es).
      if (!this.ready && !this.noLanguage && isLanguageError(ev.reason)) {
        this.noLanguage = true
        return void this.reconnect()
      }
      // Retomar la conversación ha fallado (Gemini ya la había olvidado): se empieza otra sin que lo notes.
      if ((this.resuming && !this.ready) || isExpiredSession(ev.reason)) {
        this.resumeHandle = null
        if (this.freshTries++ < 2) return void this.reconnect()
      }
      if (this.resumeHandle && ev.code !== 1008) void this.reconnect()
      else this.fail(new Error(ev.reason || `La conexión con Gemini Live se cerró (${ev.code})`))
    }
    if (previous) setTimeout(() => previous.close(), 1500)
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = setTimeout(() => void this.reconnect(), LIVE_RECONNECT_MS)
  }

  private async reconnect(): Promise<void> {
    if (this.closed) return
    try {
      await this.open()
    } catch (e) {
      this.fail(e)
    }
  }

  private onMic(samples: Float32Array): void {
    const lv = level(samples)
    useLiveVoice.setState({ micLevel: lv })
    this.turnFromMic(lv)
    const ws = this.ws
    if (!ws || !this.ready || ws.readyState !== OPEN || !this.micCtx) return
    const data = bytesToBase64(new Uint8Array(toPcm16(samples, this.micCtx.sampleRate, LIVE_IN_RATE).buffer))
    ws.send(JSON.stringify({ realtimeInput: { audio: { data, mimeType: `audio/pcm;rate=${LIVE_IN_RATE}` } } }))
  }

  /** Te oye, piensa o está lista, según el volumen del micro (mientras ella habla no cuenta: es el eco de su voz). */
  private turnFromMic(lv: number): void {
    if (!this.ready || this.closed) return
    const now = Date.now()
    const phase = useLiveVoice.getState().phase
    if (phase === 'speaking' || phase === 'connecting') return
    if (lv >= VOICE_LEVEL) {
      this.voiceAt = now
      if (phase !== 'hearing') {
        this.voiceStart = now
        this.heardText = false
        this.setPhase('hearing')
      }
      return
    }
    if (phase === 'hearing' && now - this.voiceAt > SILENCE_MS) {
      if (this.heardText || this.voiceAt - this.voiceStart > 350) {
        this.thinkingSince = now
        this.setPhase('thinking')
      } else this.setPhase('listening')
    } else if (phase === 'thinking' && now - this.thinkingSince > (this.heardText ? THINKING_HEARD_MS : THINKING_MS)) this.setPhase('listening')
  }

  private setPhase(phase: LivePhase): void {
    if (useLiveVoice.getState().phase === phase) return
    if (phase === 'thinking') this.thinkingSince = Date.now()
    useLiveVoice.setState({ phase })
  }

  private async onMessage(ws: LiveSocket, data: unknown): Promise<void> {
    let raw: string
    if (typeof data === 'string') raw = data
    else if (data instanceof Blob) raw = await data.text()
    else if (data instanceof ArrayBuffer) raw = new TextDecoder().decode(data)
    else return
    // La conexión vieja aún puede traer el final de una frase: se oye, pero no manda.
    if (ws !== this.ws && !raw.includes('"serverContent"')) return
    let msg: LiveServerMessage
    try {
      msg = JSON.parse(raw) as LiveServerMessage
    } catch {
      return
    }
    if (msg.setupComplete) {
      this.ready = true
      this.freshTries = 0
      if (useLiveVoice.getState().phase === 'connecting') {
        if (!this.everReady) this.startedAt = Date.now()
        this.everReady = true
        this.setPhase('listening')
      }
      for (const n of this.queued.splice(0)) this.notify(n)
    }
    if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate.newHandle) this.resumeHandle = msg.sessionResumptionUpdate.newHandle
    if (msg.goAway) void this.reconnect()
    const sc = msg.serverContent
    if (sc) {
      if (sc.interrupted) this.flush()
      if (sc.inputTranscription?.text) this.heardText = true
      if (sc.outputTranscription?.text) this.turnText += sc.outputTranscription.text
      for (const part of sc.modelTurn?.parts ?? []) {
        if (part.inlineData?.data && /audio/.test(part.inlineData.mimeType ?? 'audio')) this.play(part.inlineData.data, part.inlineData.mimeType)
      }
      if (sc.turnComplete) {
        // Dice que un encargo ya está hecho, pero los agentes aún no han terminado: se avisa en pantalla.
        if (this.jobs > 0 && claimsDone(this.turnText)) pizarraParaLaVoz()?.avisar(t('Aún en marcha: los agentes no han terminado; te aviso cuando esté.'))
        this.turnText = ''
        if (!this.playing.size && useLiveVoice.getState().phase === 'thinking') this.setPhase('listening')
        if (this.hangup && !this.playing.size) this.endCall()
      }
    }
    if (msg.toolCall?.functionCalls?.length) await this.onTools(ws, msg.toolCall.functionCalls)
  }

  private async onTools(ws: LiveSocket, calls: { id?: string; name?: string; args?: Record<string, unknown> }[]): Promise<void> {
    const responses = []
    for (const c of calls) {
      let result: Record<string, unknown>
      try {
        if (c.name === ASSIGN_TOOL) {
          const text = String(c.args?.encargo ?? '').trim()
          const pizarra = pizarraParaLaVoz()
          if (!text) throw new Error('Falta el encargo')
          if (!pizarra) throw new Error('No hay ninguna pizarra abierta')
          if (!(await pizarra.encargar(text))) throw new Error('No se pudo pasar el encargo a los agentes')
          this.jobs++
          result = {
            result:
              'Encargo ENVIADO, pero NO está hecho: los agentes acaban de empezar y tardan. Di solo, en una frase, que se lo pasas a los agentes. No digas que está terminado ni listo: te llegará un «[Aviso de kywai]» cuando acaben.'
          }
        } else if (c.name === HANGUP_TOOL) {
          this.hangup = true
          // Si no llega a despedirse (o no suena nada), cuelga igual a los pocos segundos.
          setTimeout(() => {
            if (!this.closed && this.hangup && !this.playing.size) this.endCall()
          }, 6000)
          setTimeout(() => this.endCall(), 15_000)
          result = { result: 'La llamada se cuelga en cuanto termines de despedirte. Despídete en una frase corta.' }
        } else result = { error: `No conozco la herramienta ${c.name}` }
      } catch (e) {
        result = { error: e instanceof Error ? e.message : String(e) }
      }
      responses.push({ id: c.id, name: c.name, response: result })
    }
    if (ws.readyState === OPEN) ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }))
  }

  private play(b64: string, mime?: string): void {
    const ctx = this.outCtx
    if (!ctx) return
    const rate = Number(/rate=(\d+)/.exec(mime ?? '')?.[1]) || LIVE_OUT_RATE
    const samples = fromPcm16(base64ToBytes(b64))
    if (!samples.length) return
    const buf = ctx.createBuffer(1, samples.length, rate)
    buf.copyToChannel(samples, 0)
    const node = ctx.createBufferSource()
    node.buffer = buf
    node.connect(ctx.destination)
    const at = Math.max(ctx.currentTime + 0.02, this.nextTime)
    node.start(at)
    this.nextTime = at + buf.duration
    this.playing.add(node)
    if (useLiveVoice.getState().phase !== 'speaking') this.setPhase('speaking')
    useLiveVoice.setState({ outLevel: level(samples) })
    node.onended = () => {
      this.playing.delete(node)
      if (!this.playing.size && !this.closed) {
        useLiveVoice.setState({ outLevel: 0 })
        this.setPhase('listening')
        if (this.hangup) this.endCall()
      }
    }
  }

  /** Le has interrumpido: lo que quedaba por sonar se corta ya. */
  private flush(): void {
    for (const n of this.playing) {
      try {
        n.stop()
      } catch {
        /* ya había terminado */
      }
    }
    this.playing.clear()
    this.nextTime = 0
    if (this.closed) return
    useLiveVoice.setState({ outLevel: 0 })
    if (useLiveVoice.getState().phase === 'speaking') this.setPhase(Date.now() - this.voiceAt < SILENCE_MS ? 'hearing' : 'listening')
  }

  /** Le pasa un aviso para que te lo cuente. */
  private notify(text: string): void {
    const ws = this.ws
    if (!ws || !this.ready || ws.readyState !== OPEN) {
      this.queued.push(text)
      if (this.queued.length > 3) this.queued.shift()
      return
    }
    ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true } }))
  }

  /** Cuelga de verdad (la voz usó «colgar_llamada»). */
  private endCall(): void {
    if (this.closed) return
    if (call === this) stopLiveVoice()
    else this.stop()
  }

  private fail(e: unknown): void {
    if (this.closed) return
    const error = friendlyLiveError(e instanceof Error ? e.message : String(e))
    this.stop()
    useLiveVoice.setState({ phase: 'error', error })
    pizarraParaLaVoz()?.avisar(t(error))
  }

  stop(): void {
    if (this.closed) return
    this.closed = true
    const seconds = this.everReady ? Math.max(0, Date.now() - this.startedAt) / 1000 : 0
    // Los segundos hablados cuentan para los minutos del plan, como en la app.
    if (seconds >= 1) {
      void fetch('/api/pizarras-voz/uso', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ segundos: Math.round(seconds) }) }).catch(() => undefined)
    }
    this.release()
    useLiveVoice.setState({ phase: 'off', micLevel: 0, outLevel: 0 })
    if (call === this) call = null
  }

  private release(): void {
    this.unsubscribe?.()
    this.unsubscribe = null
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.flush()
    this.ws?.close()
    this.ws = null
    this.proc?.disconnect()
    this.stream?.getTracks().forEach((tr) => tr.stop())
    void this.micCtx?.close().catch(() => undefined)
    void this.outCtx?.close().catch(() => undefined)
    this.micCtx = this.outCtx = null
    this.stream = null
  }
}

let call: LiveCall | null = null

/** Lo que dice el portal de si se puede hablar ya (y, si no, qué falta). null: no contesta (se intenta igual y se ve el fallo). */
async function estado(): Promise<{ listo: boolean; fuente: string | null; limite: number | null; error: string } | null> {
  try {
    const res = await fetch('/api/pizarras-voz', { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
    if (res.status === 401) {
      window.location.reload()
      return null
    }
    if (!res.ok) return null
    const d = (await res.json()) as { listo?: boolean; fuente?: string | null; limite?: number | null; error?: string }
    return { listo: !!d.listo, fuente: d.fuente ?? null, limite: d.limite ?? null, error: d.error ?? '' }
  } catch {
    return null
  }
}

/** Falta configurar la voz: en vez de intentar hablar, sale el aviso con lo que toca hacer. */
function motivoSinVoz(st: { fuente: string | null; limite: number | null; error: string }): string {
  if (st.fuente === 'cloud' && !st.error && (st.limite ?? 0) > 0) return t('Se han acabado los minutos de voz de este mes. Compra un paquete en Mi cuenta o pon tu clave de Gemini en kywai.')
  return t('La voz en directo aún no está activada en tu espacio de kywai. Pon tu clave de Gemini (es gratis) en Ajustes → Sonido y voz → «Hablar con kywai» de la app, o activa los minutos de voz en Mi cuenta.')
}

export async function startLiveVoice(): Promise<void> {
  if (call) return
  const pizarra = pizarraParaLaVoz()
  useLiveVoice.setState({ phase: 'connecting', error: null })
  const st = await estado()
  if (st && !st.listo) {
    useLiveVoice.setState({ phase: 'off' })
    pizarra?.avisar(motivoSinVoz(st))
    return
  }
  const c = new LiveCall()
  call = c
  try {
    await c.start()
  } catch (e) {
    if (call === c) call = null
    c.stop()
    const denegado = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
    const error = denegado ? 'Permite el micrófono en el navegador para poder hablar con kywai.' : friendlyLiveError(e instanceof Error ? e.message : String(e))
    useLiveVoice.setState({ phase: 'error', error })
    pizarra?.avisar(t(error))
  }
}

export function stopLiveVoice(): void {
  const c = call
  call = null
  c?.stop()
  if (!c) useLiveVoice.setState({ phase: 'off', micLevel: 0, outLevel: 0 })
}

// Cerrar o recargar la página cuelga la llamada (el micrófono no se queda abierto).
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => stopLiveVoice())
