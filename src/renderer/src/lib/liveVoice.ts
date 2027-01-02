import { create } from 'zustand'
import type { ChatMessage, InboxItem, LiveTranscriptLine } from '@shared/types'
import {
  ACT_TOOL,
  AGENDA_TOOL,
  ASSIGN_TOOL,
  HANGUP_TOOL,
  PENDING_TOOL,
  READ_TOOL,
  SEARCH_TOOL,
  SELF_TOOLS,
  WEATHER_TOOL,
  WEB_TOOL,
  claimsDone,
  liveNow,
  pendingForVoice,
  pendingLines,
  pickPending,
  LIVE_IN_RATE,
  LIVE_OUT_RATE,
  resolveTicketUrl,
  LIVE_RECONNECT_MS,
  base64ToBytes,
  bytesToBase64,
  friendlyLiveError,
  fromPcm16,
  isExpiredSession,
  isLanguageError,
  isSetupError,
  level,
  liveSetupNeed,
  liveVoiceId,
  openPending,
  toPcm16,
  type LiveVoiceStatus,
  type LiveVoiceTicket
} from '@shared/liveVoice'
import { finalAnswerOf, isSpokenAnswer, spokenText } from '@shared/readAloud'
import { emptyPromise, promisesAgent } from '@shared/promesas'
import { secretAsking, wantsBox } from '@shared/cuadroPrometido'
import { READ_TAG, TEAM_TOOL, asksAgain, callText, chatText, orchestratorSetup, promisesToSend, saysNothing, mayResolve, spokenDecision, teamStatus, wantsHangup } from '@shared/vozOrquestador'
import { PTT_IDLE_MS, isPttDown, isPttUp, liveListenMode, pttKey, pttKeyLabel, type LiveListenMode, type PttWatchStatus } from '@shared/pushToTalk'
import { INTERPRETAR_MS, valeInterpretar } from '@shared/interpretarVoz'
import { MAX_PALABRAS, MAX_REGLA_PROPIA, estilosValidos, idiomaVoz, notaDeVoz, sinMuletillas, type EstiloVozId } from '@shared/opcionesVoz'
import { isSfxMuted } from './audio'
import { api } from './api'
import { lang, t } from './i18n'
import { stopReading } from './readAloud'
import { useCowork } from '@/store/cowork'

import { paneTarget } from '@/ui/pane/paneTarget'

/**
 * «Hablar con kywai»: conversar con quien coordina el equipo (22 dic 2026). La voz contesta la charla al momento y,
 * en cuanto pides algo, tus palabras exactas van al orquestador como un mensaje tuyo del chat; mientras él piensa se
 * puede seguir hablando, y lo que contesta se lee tal cual en la misma llamada (READ_TAG). Lo que no depende del
 * navegador está en shared/vozOrquestador.ts. El micrófono va a 16 kHz, la voz vuelve a trozos de 24 kHz que suenan
 * según llegan y, si le interrumpes, se calla. La clave de Gemini no llega nunca aquí.
 */

/** El idioma de la llamada: el elegido en Ajustes o el de kywai. */
const talkLang = (): string => useLiveVoice.getState().options.idioma || lang()

/** La zona horaria del navegador (la de la persona), p. ej. «America/Chicago». */
function timeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined
  } catch {
    return undefined
  }
}

/** La ciudad de la zona horaria («America/Chicago» → «Chicago»), para el tiempo sin lugar. */
function tzCity(): string | null {
  const city = timeZone()?.split('/').pop()?.replace(/_/g, ' ')
  return city && city !== 'UTC' ? city : null
}

/**
 * - listening: lista para escuchar (puedes hablar cuando quieras).
 * - hearing: te está oyendo hablar.
 * - thinking: has terminado de hablar y prepara la respuesta.
 * - speaking: está hablando (le puedes interrumpir).
 * - setup: aún no se puede hablar (falta la clave o el modo elegido no está listo): sale el aviso con los pasos.
 */
export type LivePhase = 'off' | 'setup' | 'connecting' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'error'

/** Volumen del micro a partir del cual cuenta como que hablas, y lo que dura el silencio que cierra tu turno. */
const VOICE_LEVEL = 0.07
const SILENCE_MS = 750
/** Sin respuesta en este tiempo, vuelve a «lista» (era ruido, o no había nada que decir). */
const THINKING_MS = 12_000
/** Si llegó el texto de lo que dijiste, sí hay algo que contestar: se espera más. */
const THINKING_HEARD_MS = 45_000
/** Una lectura pedida que no empieza a sonar en este tiempo se da por perdida. */
const READ_START_MS = 8000
/** La llamada a una herramienta puede llegar un momento después del fin del turno. */
const BOX_ORDER_MS = 45_000
const LATE_TOOL_MS = 1200
/** Lo que se espera a que el chat acepte un mensaje antes de seguir hablando (si luego falla, se dice). */
const SEND_WAIT_MS = 600
/** Con el equipo trabajando y sin que nadie hable en este tiempo, la llamada se recoge (no gasta minutos). */
const FOLD_MS = 45_000

export interface LiveLine {
  who: 'user' | 'voice' | 'team'
  text: string
}

const VOICE_KEY = 'aicowork.voz-en-vivo.voz'
/** «Cómo te escucha», la tecla de hablar y si vale con kywai en segundo plano: se recuerdan en cada dispositivo. */
const LISTEN_KEY = 'aicowork.voz-en-vivo.escucha'
const PTT_KEY = 'aicowork.voz-en-vivo.tecla'
/** La conversación de la llamada, desplegada para leerla (22 dic 2026). */
const TALK_KEY = 'aicowork.voz-en-vivo.leer'
/** Opciones de Ajustes → «Hablar con kywai» (22 dic 2026), en cada equipo. */
const OPTIONS_KEY = 'aicowork.voz-en-vivo.opciones'
/** «Hablar bajito»: cuánto se sube el micrófono. */
const QUIET_GAIN = 3
/** Con «pulsar una vez», lo máximo que se queda el micrófono abierto si se te olvida cerrarlo. */
const TOGGLE_MAX_MS = 180_000
/** Con kywai delante, la tecla puede llegar dos veces (la ventana y el motor): la segunda no cuenta. */
const TOGGLE_GAP_MS = 250

export interface LiveOptions {
  /** En qué idioma te escucha y te habla ('' = el de kywai). */
  idioma: string
  palabras: string
  /** «Interpretar lo que digo»: el encargo va reescrito, no tal cual. Los estilos y la regla propia dicen cómo. */
  interpretar: boolean
  estilos: EstiloVozId[]
  propia: string
  /** Quita «eh», «mmm» y los tropiezos de lo que se manda al equipo. */
  limpiar: boolean
  /** «Hablar bajito»: sube el micrófono y no filtra los susurros como ruido. */
  bajito: boolean
  /** Pulsar para hablar: una pulsación empieza y otra envía, sin mantener la tecla. */
  unaVez: boolean
}

export function readLiveOptions(raw: string | null): LiveOptions {
  let o: Partial<Record<keyof LiveOptions, unknown>> = {}
  try {
    const v = JSON.parse(raw ?? '{}') as unknown
    if (v && typeof v === 'object') o = v as typeof o
  } catch {
    /* guardado estropeado: lo de fábrica */
  }
  const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
  return {
    idioma: idiomaVoz(o.idioma),
    palabras: text(o.palabras, MAX_PALABRAS),
    interpretar: o.interpretar === true,
    estilos: estilosValidos(o.estilos),
    propia: text(o.propia, MAX_REGLA_PROPIA),
    limpiar: o.limpiar !== false,
    bajito: o.bajito === true,
    unaVez: o.unaVez === true
  }
}
const PTT_BG_KEY = 'aicowork.voz-en-vivo.segundo-plano'
/** Un almacén lleno puede seguir devolviendo el ajuste antiguo: durante la sesión manda la última elección. */
const sessionStored = new Map<string, string>()

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
    sessionStored.delete(key)
  } catch {
    sessionStored.set(key, value)
  }
}

function readVoice(): string {
  return liveVoiceId(readStored(VOICE_KEY))
}

interface LiveState {
  phase: LivePhase
  error: string | null
  lines: LiveLine[]
  /** Volumen de tu voz y de la suya (0–1), para el anillo que late. */
  micLevel: number
  outLevel: number
  /** Micrófono en silencio (la llamada sigue: ella puede seguir hablando y contándote avisos). */
  muted: boolean
  /** La conversación, abierta para leerla entera sin colgar (se recuerda para la próxima llamada). */
  talkOpen: boolean
  setTalkOpen(open: boolean): void
  voice: string
  setVoice(voice: string): void
  /** Con phase «setup»: lo que dice el motor (qué motor, qué falta) para enseñar los pasos que tocan. */
  setup: LiveVoiceStatus | null
  /**
   * El equipo trabaja y hace rato que nadie habla: la llamada se recoge (micro cerrado, la conexión de la voz en pausa)
   * hasta que llega algo que leerte o pulsas «Hablar».
   */
  waiting: boolean
  /** Peticiones hechas por voz que aún no han terminado. */
  jobs: number
  /** Micrófono abierto (como siempre) o «Pulsar para hablar»: solo te oye mientras mantienes la tecla. */
  listen: LiveListenMode
  setListen(mode: LiveListenMode): void
  /** La tecla (o combinación) de hablar, en el formato de los atajos de Electron («F8», «Control+Shift+K»). */
  pttKey: string
  setPttKey(key: string): void
  /** La tecla vale también con kywai en segundo plano (solo la app de escritorio). */
  pttBackground: boolean
  setPttBackground(on: boolean): void
  /** Estás manteniendo la tecla (o el botón «Mantén para hablar»). */
  talking: boolean
  /**
   * Pulsar para hablar: nadie habla ni pulsa, así que la conexión con la voz está en pausa (no gasta minutos). Vuelve
   * sola al pulsar la tecla o cuando llega algo que contarte.
   */
  dormant: boolean
  options: LiveOptions
  setOptions(patch: Partial<LiveOptions>): void
  /** Lo que dijo el motor sobre la tecla en segundo plano durante esta llamada (null si no se pidió). */
  background: PttWatchStatus | null
}

export const useLiveVoice = create<LiveState>((set) => ({
  phase: 'off',
  error: null,
  lines: [],
  micLevel: 0,
  outLevel: 0,
  muted: false,
  talkOpen: readStored(TALK_KEY) === '1',
  setTalkOpen(open) {
    store(TALK_KEY, open ? '1' : '0')
    set({ talkOpen: open })
  },
  voice: readVoice(),
  setup: null,
  waiting: false,
  jobs: 0,
  listen: liveListenMode(readStored(LISTEN_KEY)),
  pttKey: pttKey(readStored(PTT_KEY)),
  pttBackground: readStored(PTT_BG_KEY) !== '0',
  talking: false,
  dormant: false,
  background: null,
  options: readLiveOptions(readStored(OPTIONS_KEY)),
  setOptions(patch) {
    const before = useLiveVoice.getState().options
    const options = { ...before, ...patch }
    store(OPTIONS_KEY, JSON.stringify(options))
    set({ options })
    if (options.bajito !== before.bajito) call?.quietChanged()
    // Al dejar «pulsar una vez» con el micrófono abierto, nadie va a soltar la tecla: se envía ya.
    if (options.unaVez !== before.unaVez) releaseLiveTalk()
  },
  setVoice(voice) {
    const v = liveVoiceId(voice)
    store(VOICE_KEY, v)
    set({ voice: v })
  },
  setListen(mode) {
    const m = liveListenMode(mode)
    store(LISTEN_KEY, m)
    set({ listen: m })
    call?.listenChanged()
    watchKeys()
    void syncBackground()
  },
  setPttKey(key) {
    const k = pttKey(key)
    releaseLiveTalk()
    store(PTT_KEY, k)
    set({ pttKey: k })
    watchKeys()
    void syncBackground()
  },
  setPttBackground(on) {
    store(PTT_BG_KEY, on ? '1' : '0')
    set({ pttBackground: on })
    void syncBackground()
  }
}))

/** Los hilos y los chats sueltos cargan su propia copia del estado, pero comparten los ajustes guardados. */
function syncStoredVoiceSettings(): void {
  let saved
  try {
    saved = {
      listen: liveListenMode(sessionStored.get(LISTEN_KEY) ?? localStorage.getItem(LISTEN_KEY)),
      key: pttKey(sessionStored.get(PTT_KEY) ?? localStorage.getItem(PTT_KEY)),
      background: (sessionStored.get(PTT_BG_KEY) ?? localStorage.getItem(PTT_BG_KEY)) !== '0',
      options: readLiveOptions(sessionStored.get(OPTIONS_KEY) ?? localStorage.getItem(OPTIONS_KEY))
    }
  } catch {
    return // Sin almacén, se conservan los ajustes elegidos para esta sesión.
  }
  const st = useLiveVoice.getState()
  // Los setters actualizan también la conexión, el micrófono y los atajos de una llamada que ya esté abierta.
  // Guardar el mismo valor no genera otro evento «storage» en las demás vistas.
  if (saved.listen !== st.listen) st.setListen(saved.listen)
  if (saved.key !== st.pttKey) st.setPttKey(saved.key)
  if (saved.background !== st.pttBackground) st.setPttBackground(saved.background)
  if (JSON.stringify(saved.options) !== JSON.stringify(st.options)) st.setOptions(saved.options)
}

if (typeof window !== 'undefined') window.addEventListener('storage', (e) => {
  if (e.storageArea === localStorage && (e.key === null || [LISTEN_KEY, PTT_KEY, PTT_BG_KEY, OPTIONS_KEY].includes(e.key))) syncStoredVoiceSettings()
})

/** El sitio de la llamada en el «Espacio de trabajo» (null con el panel cerrado): ahí no tapa el chat. */
export const useLiveDock = create<{ el: HTMLElement | null }>(() => ({ el: null }))
export const setLiveDock = (el: HTMLElement | null): void => useLiveDock.setState({ el })

/** Lo que ocupa la llamada abajo en la columna de la derecha (0: nada). App.tsx encoge esa columna para que se vean las dos. */
export const useLiveHalf = create<{ h: number }>(() => ({ h: 0 }))

export function canTalkLive(): boolean {
  return !!api?.liveVoiceTicket && typeof WebSocket !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
}

export const liveActive = (): boolean => {
  const p = useLiveVoice.getState().phase
  return p !== 'off' && p !== 'error' && p !== 'setup'
}

const cleanError = (e: unknown): string => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e))

/** Añade texto a la última línea si es del mismo que habla (las transcripciones llegan a trozos). */
function addLine(who: LiveLine['who'], text: string, join: boolean): void {
  if (!text) return
  useLiveVoice.setState((s) => {
    const last = s.lines[s.lines.length - 1]
    if (join && last && last.who === who) return { lines: [...s.lines.slice(0, -1), { who, text: last.text + text }] }
    return { lines: [...s.lines, { who, text: text.trimStart() }].slice(-300) }
  })
}

// ---------- El transporte ----------

/** Lo que la llamada usa de un WebSocket (Gemini Live). */
interface LiveSocket {
  readyState: number
  send(data: string): void
  close(): void
  onopen: ((ev: unknown) => void) | null
  onmessage: ((ev: { data: unknown }) => void) | null
  onclose: ((ev: { code: number; reason: string }) => void) | null
  onerror: ((ev: unknown) => void) | null
}

const OPEN = 1

// ---------- La llamada ----------

/** Sin audio y sin turnComplete durante este tiempo, su turno se da por acabado (por si turnComplete no llega). */
const TURN_GAP_MS = 12_000

/** Un turno de la charla: lo que has dicho y lo que contestó la voz. */
interface Turn {
  heard: string
  voice: string
  /** La voz hizo algo de verdad con ello (mandarlo, resolver un aviso, colgar). */
  acted: boolean
  /** Usó una herramienta que solo mira (buscar, leer, ver el equipo): su «voy a mirarlo» ya está cumplido. */
  looked?: boolean
  /** Ya está en el chat como mensaje tuyo. */
  sent: boolean
  /** El aviso que se le había leído cuando habló: un «sí» suelto es para él. */
  asked?: string | null
}
const newTurn = (): Turn => ({ heard: '', voice: '', acted: false, sent: false })

class LiveCall {
  private ws: LiveSocket | null = null
  private stream: MediaStream | null = null
  private micCtx: AudioContext | null = null
  private proc: ScriptProcessorNode | null = null
  private outCtx: AudioContext | null = null
  private medidorVoz: AnalyserNode | null = null
  private muestrasVoz = new Float32Array(512) // 21 ms a 24 kHz
  private playing = new Set<AudioBufferSourceNode>()
  private nextTime = 0
  private resumeHandle: string | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private startedAt = Date.now()
  private closed = false
  /** El que habla cambia: la próxima transcripción empieza línea nueva. */
  private lastWho: LiveLine['who'] | null = null
  private turn = newTurn()
  /** El último turno acabado: una herramienta que llega tarde es de él. */
  private lastTurn: { turn: Turn; at: number } | null = null
  /** Lo hablado que aún no está en el chat (se guarda antes de mandar algo y al colgar). */
  private talk: Turn[] = []
  /** Veces seguidas que la voz ha dicho que no entiende. */
  private lost = 0
  /** Has cortado a la voz: el fin de turno que llega después es del suyo, no del tuyo. */
  private cut = false
  private inputAt = 0
  /** Respuestas del equipo por leer, y la que se está leyendo. */
  private reads: { text: string; ask?: string }[] = []
  private reading: { at: number; started: boolean } | null = null
  /** El chat donde empezó la llamada (si cambias de chat, lo hablado sigue yendo a ese). */
  private chat: { projectId: string; conversationId?: string } | null = null
  private ready = false
  /** La conexión en curso intenta retomar la conversación con resumeHandle. */
  private resuming = false
  /** Reintentos seguidos de empezar de cero (se ponen a 0 al conectar bien). */
  private freshTries = 0
  /** Google no admite fijar el idioma con este modelo: las siguientes conexiones van sin él. */
  private noLanguage = false
  /** Cuándo empezaste a hablar y cuándo se oyó tu voz por última vez (para «te escucho» y «pensando»). */
  private voiceStart = 0
  private voiceAt = 0
  private heardText = false
  private thinkingSince = 0
  /** Ya conectó alguna vez (al volver de una pausa no se reinicia la cuenta de minutos). */
  private everReady = false
  /** Cuándo fue lo último que se dijo, se leyó o se mandó (para recoger la llamada). */
  private lastActive = Date.now()
  /** El permiso que se acaba de leer: un «sí» o un «no» sueltos son para él. */
  private asked: string | null = null
  private inboxOff: (() => void) | null = null
  /** Pidió colgar: la llamada se cierra en cuanto termine de despedirse. */
  private hangup = false
  /**
   * Su turno sigue abierto (aún no llegó turnComplete). Entre frase y frase puede quedarse un momento sin audio (la voz
   * de kywai genera frase a frase): eso no es que haya terminado, así que no se vuelve a «te escucho» ni suena el aviso.
   */
  private turnOpen = false
  private turnOpenTimer: ReturnType<typeof setTimeout> | null = null
  /** Tiempo en pausa: no cuenta como minutos de voz. */
  private pausedAt = 0
  private pausedMs = 0
  /**
   * La conexión en curso tiene su permiso aún sin apuntar. Cada conexión (cada reconexión, la vuelta de una pausa o una
   * que no llegó a abrirse) pide un permiso, y kywai Cloud lo deja abierto hasta que se apunta: si solo se apuntaba al
   * colgar, se quedaban abiertos y salía «Hay conversaciones de voz sin cerrar» sin tener ninguna.
   */
  private ticketOpen = false
  /** Lo ya apuntado de esta llamada (ms): al colgar solo se apunta lo de la última conexión. */
  private reportedMs = 0
  /** Pulsar para hablar en la conexión abierta (Gemini sin detección automática de voz). */
  private ptt = false
  /** Ya se dijo «empiezo» (activityStart) en esta pulsación, por esta conexión. */
  private pttStarted = false
  /** Lo que dices mientras la conexión se abre (al pulsar con la llamada en pausa): se manda en cuanto está lista. */
  private pttBuffer: string[] = []
  /** Soltaste la tecla antes de que la conexión estuviera lista: se cierra el turno al mandar lo guardado. */
  private pttEndPending = false
  /** Cuándo empezó esta pulsación (con «pulsar una vez», para no dejar el micrófono abierto sin querer). */
  private talkSince = 0
  private micGain: GainNode | null = null
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  /** La llamada ya se cerró (colgada o con un fallo). */
  get ended(): boolean {
    return this.closed
  }

  async start(): Promise<void> {
    stopReading()
    const live = useCowork.getState().live
    this.chat = live.project ? { projectId: live.project.id, ...(live.conversation?.id ? { conversationId: live.conversation.id } : {}) } : null
    useLiveVoice.setState({ phase: 'connecting', error: null, lines: [], muted: false, setup: null, waiting: false, jobs: 0, talking: false, dormant: false })
    const quiet = useLiveVoice.getState().options.bajito
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: !quiet, autoGainControl: true, channelCount: 1 }
    })
    if (this.closed) return this.release()
    this.outCtx = new AudioContext({ sampleRate: LIVE_OUT_RATE })
    this.medidorVoz = this.outCtx.createAnalyser()
    this.medidorVoz.fftSize = this.muestrasVoz.length
    this.micCtx = new AudioContext()
    const src = this.micCtx.createMediaStreamSource(this.stream)
    // ScriptProcessor y no AudioWorklet: el módulo de un worklet no se puede cargar con la política de la página.
    this.proc = this.micCtx.createScriptProcessor(2048, 1, 1)
    this.proc.onaudioprocess = (ev) => this.onMic(ev.inputBuffer.getChannelData(0))
    this.micGain = this.micCtx.createGain()
    this.micGain.gain.value = quiet ? QUIET_GAIN : 1
    src.connect(this.micGain)
    this.micGain.connect(this.proc)
    // Sin salida conectada, Chromium no llama a onaudioprocess; la salida va en silencio (ganancia 0).
    const sink = this.micCtx.createGain()
    sink.gain.value = 0
    this.proc.connect(sink)
    sink.connect(this.micCtx.destination)
    this.watchInbox()
    await this.open()
  }

  /** «Hablar bajito» cambiado a mitad de llamada: vale desde ya. */
  quietChanged(): void {
    const quiet = useLiveVoice.getState().options.bajito
    if (this.micGain) this.micGain.gain.value = quiet ? QUIET_GAIN : 1
    for (const track of this.stream?.getAudioTracks() ?? []) {
      void track.applyConstraints?.({ echoCancellation: true, noiseSuppression: !quiet, autoGainControl: true }).catch(() => undefined)
    }
  }

  private async open(): Promise<void> {
    const a = api
    if (!a?.liveVoiceTicket) throw new Error('liveVoiceTicket')
    // Antes de pedir otro permiso, se cierra el de la conexión anterior con lo hablado en ella.
    await this.report()
    // Un 502/503/504 es el servidor (o su proxy) que no contestó a tiempo, por ejemplo mientras se actualiza: un
    // segundo intento suele bastar.
    const ticket: LiveVoiceTicket = await a.liveVoiceTicket().catch(async (e: unknown) => {
      if (!/^Error 50[234]$/.test(cleanError(e))) throw e
      await new Promise((r) => setTimeout(r, 1500))
      return a.liveVoiceTicket!()
    })
    this.ticketOpen = true
    if (this.closed) return void this.report()
    // La voz de kywai llega por un puente del propio espacio (dirección relativa); Gemini, directo.
    const ws = new WebSocket(resolveTicketUrl(ticket.url, typeof location === 'undefined' ? null : location)) as unknown as LiveSocket
    const previous = this.ws
    this.ws = ws
    this.ready = false
    this.ptt = useLiveVoice.getState().listen === 'ptt'
    this.pttStarted = false
    this.resuming = !!this.resumeHandle
    ws.onopen = () => ws.send(JSON.stringify({ setup: this.setup(ticket) }))
    ws.onmessage = (ev) => void this.onMessage(ws, ev.data)
    ws.onerror = () => {
      // Si estaba retomando, decide onclose (puede que solo haya caducado y se empiece de cero).
      if (ws === this.ws && !this.ready && !this.resuming) this.fail(new Error(ticket.source === 'kywai' ? 'No se pudo conectar con la voz de kywai' : 'No se pudo conectar con Gemini Live'))
    }
    ws.onclose = (ev) => {
      if (ws !== this.ws || this.closed) return
      // El modelo no admite fijar el idioma: se vuelve a abrir sin él (las instrucciones ya dicen cuál es).
      if (!this.ready && !this.noLanguage && isLanguageError(ev.reason)) {
        this.noLanguage = true
        return void this.reconnect()
      }
      // Retomar la conversación ha fallado («session not found or expired»: Gemini ya la había olvidado). Se empieza
      // otra sin que lo notes, con lo último del chat como contexto; no se cuelga ni sale un error.
      if ((this.resuming && !this.ready) || isExpiredSession(ev.reason)) {
        this.resumeHandle = null
        if (this.freshTries++ < 2) return void this.reconnect()
      }
      // Se cierra sin pedirlo: si se puede, se reabre y se sigue donde iba; si no, se dice por qué.
      if (this.resumeHandle && ev.code !== 1008) void this.reconnect()
      else this.fail(new Error(ev.reason || `La conexión con Gemini Live se cerró (${ev.code})`))
    }
    if (previous) setTimeout(() => previous.close(), 1500)
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = setTimeout(() => this.renew(), LIVE_RECONNECT_MS)
  }

  /** Toca abrir otra conexión (la actual caduca): mejor cuando nadie habla, para no cortar una frase. */
  private renew(tries = 8): void {
    const st = useLiveVoice.getState()
    if (tries > 0 && !st.waiting && (this.playing.size || this.readsLeft || st.phase === 'hearing' || st.talking)) {
      this.reconnectTimer = setTimeout(() => this.renew(tries - 1), 5000)
    } else void this.reconnect()
  }

  private setup(ticket: LiveVoiceTicket): Record<string, unknown> {
    const st = useCowork.getState()
    const recent = st.live.messages
      .filter((m) => !m.work && m.text.trim())
      .slice(-8)
      .map((m) => `${m.author.type === 'user' ? 'Usuario' : m.author.type === 'agent' ? agentName(m.author.agentId) : 'kywai'}: ${spokenText(m.text).slice(0, 300)}`)
    return orchestratorSetup({
      model: ticket.model,
      lang: talkLang(),
      words: useLiveVoice.getState().options.palabras,
      voice: useLiveVoice.getState().voice,
      project: st.live.project?.name ?? null,
      recent,
      pending: pendingLines(ofThisProject(st.inbox)),
      now: liveNow(new Date(), talkLang(), timeZone()),
      resumeHandle: this.resumeHandle,
      fixLanguage: !this.noLanguage,
      pushToTalk: this.ptt
    })
  }

  private async reconnect(): Promise<void> {
    if (this.closed || useLiveVoice.getState().waiting) return
    try {
      await this.open()
    } catch (e) {
      this.fail(e)
    }
  }

  private onMic(samples: Float32Array): void {
    const ws = this.ws
    const st = useLiveVoice.getState()
    const ptt = st.listen === 'ptt'
    // Con «Pulsar para hablar», sin la tecla pulsada no le llega nada: ni el ruido de fondo ni otra persona.
    const closedMic = st.muted || (ptt && !st.talking)
    const lv = closedMic ? 0 : level(samples)
    useLiveVoice.setState({ micLevel: lv })
    if (ptt) this.pttTick()
    if (ptt && st.talking && st.options.unaVez && Date.now() - this.talkSince > TOGGLE_MAX_MS) this.releaseTalk()
    else this.turnFromMic(lv)
    this.pump()
    this.foldIfIdle()
    if (closedMic || !this.micCtx) return
    const live = !!ws && this.ready && ws.readyState === OPEN
    if (!ptt && (!live || st.waiting)) return
    const pcm = toPcm16(samples, this.micCtx.sampleRate, LIVE_IN_RATE)
    const data = bytesToBase64(new Uint8Array(pcm.buffer))
    if (ptt && (!live || (this.ptt && !this.pttStarted))) {
      // La conexión se está abriendo (venía de una pausa): se guarda y se manda en cuanto esté lista (unos 6 s como mucho).
      this.pttBuffer.push(data)
      if (this.pttBuffer.length > 140) this.pttBuffer.shift()
      return
    }
    ws!.send(JSON.stringify({ realtimeInput: { audio: { data, mimeType: `audio/pcm;rate=${LIVE_IN_RATE}` } } }))
  }

  private sendAudio(ws: LiveSocket, data: string): void {
    ws.send(JSON.stringify({ realtimeInput: { audio: { data, mimeType: `audio/pcm;rate=${LIVE_IN_RATE}` } } }))
  }

  // ---------- Pulsar para hablar ----------

  /** Has pulsado la tecla (o el botón): si ella hablaba, se calla; si la llamada estaba en pausa, vuelve. */
  pressTalk(): void {
    const st = useLiveVoice.getState()
    if (this.closed || st.listen !== 'ptt' || st.talking) return
    useLiveVoice.setState({ talking: true })
    this.talkSince = Date.now()
    this.clearIdle()
    if (st.waiting) this.resume()
    else if (st.dormant) this.wake()
    this.flush()
    this.pttBuffer = []
    this.pttEndPending = false
    this.heardText = false
    const ws = this.ws
    if (this.ptt && ws && this.ready && ws.readyState === OPEN) {
      ws.send(JSON.stringify({ realtimeInput: { activityStart: {} } }))
      this.pttStarted = true
    }
    this.setPhase('hearing')
  }

  /** Has soltado la tecla: tu frase está completa y ella contesta. */
  releaseTalk(): void {
    if (!useLiveVoice.getState().talking) return
    useLiveVoice.setState({ talking: false, micLevel: 0 })
    if (this.closed) return
    const ws = this.ws
    if (this.pttStarted && ws && ws.readyState === OPEN) {
      ws.send(JSON.stringify({ realtimeInput: { activityEnd: {} } }))
      this.pttStarted = false
      this.setPhase('thinking')
    } else if (this.pttBuffer.length) {
      this.pttEndPending = true
      this.setPhase('thinking')
    } else this.setPhase('listening')
  }

  /** La conexión ya está lista: lo que dijiste mientras se abría va ahora, con su «empiezo» y, si ya soltaste, su «he terminado». */
  private flushPtt(): void {
    const ws = this.ws
    if (!this.ptt || !ws || !this.ready || ws.readyState !== OPEN) return
    const talking = useLiveVoice.getState().talking
    if (!talking && !this.pttEndPending) {
      this.pttBuffer = []
      return
    }
    ws.send(JSON.stringify({ realtimeInput: { activityStart: {} } }))
    this.pttStarted = true
    for (const d of this.pttBuffer.splice(0)) this.sendAudio(ws, d)
    if (!talking) {
      ws.send(JSON.stringify({ realtimeInput: { activityEnd: {} } }))
      this.pttStarted = false
      this.pttEndPending = false
    }
  }

  /** Sin respuesta en mucho rato tras soltar la tecla, otra vez lista. */
  private pttTick(): void {
    if (useLiveVoice.getState().phase === 'thinking' && Date.now() - this.thinkingSince > THINKING_HEARD_MS) this.setPhase('listening')
  }

  private clearIdle(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = null
  }

  /** Pulsar para hablar: está lista y nadie habla; si sigue así PTT_IDLE_MS, la conexión se pone en pausa. */
  private armIdle(): void {
    this.clearIdle()
    if (this.closed || useLiveVoice.getState().listen !== 'ptt') return
    this.idleTimer = setTimeout(() => this.sleepIfIdle(), PTT_IDLE_MS)
  }

  /**
   * Nadie habla, ni tú ni ella, y no hay nada que contarte: la conexión con Gemini se cierra guardando por dónde iba
   * (como mientras el equipo trabaja), así ese rato no cuenta como minutos. Al pulsar la tecla, vuelve en un momento.
   */
  private sleepIfIdle(): void {
    this.idleTimer = null
    const st = useLiveVoice.getState()
    if (this.closed || st.listen !== 'ptt' || st.talking || st.waiting || st.dormant || this.hangup) return
    if (st.phase !== 'listening' || this.playing.size || this.readsLeft) return this.armIdle()
    // Sin el punto de retomar, se perdería la conversación: se espera a que Gemini lo mande.
    if (!this.ws || !this.ready || !this.resumeHandle) return this.armIdle()
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    const ws = this.ws
    this.ws = null
    this.ready = false
    ws.close()
    this.pausedAt = Date.now()
    void this.report()
    useLiveVoice.setState({ dormant: true, micLevel: 0, outLevel: 0 })
  }

  /** Vuelve de la pausa por silencio (pulsaste la tecla o llega algo que contarte). */
  private wake(): void {
    if (!useLiveVoice.getState().dormant) return
    useLiveVoice.setState({ dormant: false })
    if (this.pausedAt) this.pausedMs += Date.now() - this.pausedAt
    this.pausedAt = 0
    if (!this.ws) void this.reconnect()
  }

  /** Has cambiado «Cómo te escucha» a mitad de llamada: la conexión se reabre con el otro modo, sin perder el hilo. */
  listenChanged(): void {
    if (this.closed) return
    if (useLiveVoice.getState().talking) this.releaseTalk()
    this.clearIdle()
    this.pttBuffer = []
    if (useLiveVoice.getState().dormant) this.wake()
    else if (this.ws && this.ready) void this.reconnect()
    if (useLiveVoice.getState().phase === 'listening') this.armIdle()
  }

  private async onMessage(ws: LiveSocket, data: unknown): Promise<void> {
    let raw: string
    if (typeof data === 'string') raw = data
    else if (data instanceof Blob) raw = await data.text()
    else if (data instanceof ArrayBuffer) raw = new TextDecoder().decode(data)
    else return
    if (ws !== this.ws) return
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
      this.reading = null
      this.flushPtt()
      this.pump()
    }
    if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate.newHandle) this.resumeHandle = msg.sessionResumptionUpdate.newHandle
    if (msg.goAway) void this.reconnect()
    const sc = msg.serverContent
    if (sc) {
      if (sc.interrupted) {
        this.flush()
        this.endTurn()
        this.reading = null
        this.cut = true
      }
      if (sc.inputTranscription?.text) {
        const text = sc.inputTranscription.text
        // Tras una interrupción es otra frase tuya; si no, otro trozo de la misma.
        this.turn.heard += this.turn.heard && this.lastWho !== 'user' ? ` ${text}` : text
        this.transcript('user', text)
        this.heardText = true
        this.inputAt = Date.now()
      }
      if (sc.outputTranscription?.text || sc.modelTurn?.parts?.length) {
        this.turnOpen = true
        this.cut = false
        if (this.reading) this.reading.started = true
        if (sc.outputTranscription?.text) {
          this.transcript('voice', sc.outputTranscription.text)
          if (!this.reading) this.turn.voice += sc.outputTranscription.text
        }
        // Mientras mantienes la tecla, lo que aún llegue de su frase anterior no suena (le has interrumpido).
        const talking = useLiveVoice.getState().talking
        for (const part of sc.modelTurn?.parts ?? []) {
          if (talking) break
          if (part.inlineData?.data && /audio/.test(part.inlineData.mimeType ?? 'audio')) this.play(part.inlineData.data, part.inlineData.mimeType)
        }
      }
      if (sc.turnComplete) {
        this.endTurn()
        this.lastWho = null
        this.reading = null
        // Tras interrumpirla, este fin es de lo que ella decía: tu frase sigue abierta.
        if (this.cut) this.cut = false
        else this.closeTurn()
        // Acabó sin decir nada (o ya dejó de sonar): otra vez lista.
        const phase = useLiveVoice.getState().phase
        if (!this.playing.size && (phase === 'thinking' || phase === 'speaking')) this.rest()
      }
    }
    if (msg.toolCall?.functionCalls?.length) await this.onTools(ws, msg.toolCall.functionCalls)
  }

  private transcript(who: LiveLine['who'], text: string): void {
    addLine(who, text, this.lastWho === who)
    this.lastWho = who
  }

  private teamLine(text: string): void {
    addLine('team', text, false)
    this.lastWho = 'team'
  }

  // ---------- Lo que contesta el equipo, leído tal cual ----------

  private get readsLeft(): boolean {
    return !!this.reading || this.reads.length > 0
  }

  /** Se lee en cuanto nadie hable. Con la llamada recogida o en pausa, vuelve para leerlo. */
  read(text: string, ask?: string): void {
    if (this.closed || this.hangup || !text.trim()) return
    this.lastActive = Date.now()
    this.reads.push({ text: text.trim(), ...(ask ? { ask } : {}) })
    if (useLiveVoice.getState().waiting) this.resume()
    if (useLiveVoice.getState().dormant) this.wake()
    this.pump()
  }

  private ask(i: { id: string; title?: string; detail?: string }): void {
    if (this.reads.some((r) => r.ask === i.id)) return
    this.read(`${spokenText([i.title ?? '', (i.detail ?? '').slice(0, 300)].join('\n'))}\n${t('¿Lo permito?')}`, i.id)
  }

  private pump(): void {
    const now = Date.now()
    if (this.reading && !this.reading.started && now - this.reading.at > READ_START_MS) this.reading = null
    const ws = this.ws
    const st = useLiveVoice.getState()
    if (this.reading || !this.reads.length || !ws || !this.ready || ws.readyState !== OPEN) return
    // Ni encima de la persona, ni de la voz, ni antes de que conteste a lo último que ha dicho.
    if (st.phase !== 'listening' || st.talking || this.playing.size || this.turnOpen) return
    if (this.turn.heard && now - this.inputAt < READ_START_MS) return
    const next = this.reads.shift()!
    // Desde aquí, y no antes: un «sí» dicho sin haber oído la pregunta no es para este aviso.
    this.asked = next.ask ?? null
    ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: `${READ_TAG} ${next.text}` }] }], turnComplete: true } }))
    this.reading = { at: now, started: false }
  }

  // ---------- Lo que dices ----------

  /** Has hablado y la voz ha contestado. Si dijo que lo hacía y no lo hizo, lo hace la llamada: nada se pierde. */
  private closeTurn(): void {
    const turn = this.turn
    if (!turn.heard && !turn.voice) return
    this.turn = newTurn()
    this.lastTurn = { turn, at: Date.now() }
    this.talk.push(turn)
    turn.asked = this.asked
    if (turn.heard) this.asked = null
    // «Ya está hecho» sin que haya llegado el resultado: se avisa en pantalla.
    if (useLiveVoice.getState().jobs > 0 && claimsDone(turn.voice)) this.teamLine(t('⏳ Aún en marcha: el equipo no ha terminado; te aviso cuando esté.'))
    if (turn.heard) this.lost = asksAgain(turn.voice) ? this.lost + 1 : 0
    if (turn.acted || saysNothing(turn.heard)) return
    setTimeout(() => {
      if (!this.closed && !turn.acted) void this.rescue(turn)
    }, LATE_TOOL_MS)
  }

  /** Cuándo mandó la llamada pedir el cuadro seguro. */
  private boxAskedAt = 0

  private async rescue(turn: Turn): Promise<void> {
    turn.acted = true
    if (wantsHangup(turn.heard)) {
      this.hangup = true
      if (!this.playing.size) this.endCall()
      return
    }
    const d = spokenDecision(turn.heard)
    const item = d && this.pendingFor(d.actions, turn.asked ?? null, d.needsAsk)
    if (item) {
      const r = await this.act(item.id, item.action)
      return this.read(spokenText(String(r.error ?? r.result)))
    }
    // A la segunda vez que no entiende, lo resuelve el orquestador, que tiene todo el chat: nadie se queda repitiendo.
    const stuck = this.lost > 1
    if (stuck) this.lost = 0
    // «Voy a lanzar un agente» o «ya están con ello» sin haberlo encargado: lo encarga la llamada.
    const working = useLiveVoice.getState().jobs > 0 || Object.values(useCowork.getState().live.tasks).some((x) => ['running', 'pending', 'blocked'].includes(x.status))
    // «Ya está el cuadro abierto en tu pantalla», y no había ninguno (24 dic 2026): lo abre el orquestador.
    const noBox = !openPending(ofThisProject(useCowork.getState().inbox)).some((i) => i.kind === 'secret') && (wantsBox(turn.heard) || !!secretAsking(turn.voice, turn.heard))
    // Se acaba de pedir y aún lo están abriendo: preguntar cuánto falta no lo pide otra vez.
    const asking = useLiveVoice.getState().jobs > 0 && Date.now() - this.boxAskedAt < BOX_ORDER_MS
    if (noBox && !asking) this.boxAskedAt = Date.now()
    if (stuck || (noBox && !asking) || promisesToSend(turn.voice) || (turn.looked ? promisesAgent(turn.voice) : emptyPromise(turn.voice, working))) await this.order(turn)
  }

  /** El aviso de este proyecto al que se refiere un «sí», «permítelo» o «aprueba el plan». */
  private pendingFor(actions: string[], asked: string | null, onlyAsked: boolean): { id: string; action: string } | null {
    const open = openPending(ofThisProject(useCowork.getState().inbox))
    const can = (i: { actions: { id: string }[] }): string | undefined => actions.find((id) => i.actions.some((a) => a.id === id))
    const fits = open.filter(can)
    // Sin habérselo leído, solo si no hay duda de cuál es.
    const item = fits.find((i) => i.id === asked) ?? (!onlyAsked && fits.length === 1 ? fits[0] : null)
    return item ? { id: item.id, action: can(item)! } : null
  }

  /** Lo mismo que pulsar el botón en «Te necesita». */
  private async act(id: string, action: string): Promise<Record<string, unknown>> {
    try {
      if (!api?.actInbox) throw new Error('Aquí no se puede resolver nada pendiente.')
      const result = (await api.actInbox(id, action)).message || t('Hecho.')
      this.teamLine(`✓ ${result}`)
      return { result }
    } catch (e) {
      const error = t(cleanError(e))
      this.teamLine(`✗ ${error}`)
      return { error }
    }
  }

  /** El último envío: con «Interpretar lo que digo» uno puede tardar, y el siguiente no debe adelantarlo. */
  private sendQueue: Promise<unknown> = Promise.resolve()

  /**
   * Lo que has dicho, al chat, como si lo hubieras escrito: tus palabras exactas o, con «Interpretar lo que digo»,
   * reescritas. No espera a que el orquestador piense.
   */
  private async order(turn: Turn): Promise<Record<string, unknown>> {
    if (turn.sent) return { result: 'Ya estaba enviado. No digas nada más de esto.' }
    // Con Gemini, la transcripción puede llegar un instante después que la llamada a la herramienta.
    for (let i = 0; i < 8 && !turn.heard.trim(); i++) await new Promise((r) => setTimeout(r, 100))
    const heard = useLiveVoice.getState().options.limpiar ? sinMuletillas(turn.heard) : turn.heard
    const text = chatText(heard)
    if (saysNothing(text)) return { error: 'No se ha oído ninguna petición: pide que la repita.' }
    turn.sent = true
    // Lo hablado antes va primero: así el orquestador sabe de qué hablabais.
    await this.saveTalk()
    useLiveVoice.setState((s) => ({ jobs: s.jobs + 1 }))
    let told = false
    const sending = this.deliver(text).then(
      ({ runId }) => {
        if (!runId) this.jobDone()
        return { result: 'Enviado al orquestador. NO está hecho todavía. Si aún no lo has dicho, di solo que te pones con ello, en menos de ocho palabras, y sigue disponible para hablar.' }
      },
      (e: unknown) => {
        this.jobDone()
        const error = t(cleanError(e))
        this.teamLine(`✗ ${error}`)
        if (told) this.read(error)
        return { error }
      }
    )
    const late = new Promise<Record<string, unknown>>((r) => setTimeout(() => r({ result: 'Se está enviando al orquestador. NO está hecho todavía. Si aún no lo has dicho, di solo que te pones con ello.' }), SEND_WAIT_MS))
    const out = await Promise.race<Record<string, unknown>>([sending, late])
    told = true
    return out
  }

  /** Reescribe lo dicho si toca, lo enseña en la llamada y lo manda, por orden. El chat es el de cuando se dijo. */
  private deliver(said: string): Promise<{ runId: string }> {
    const to = chatTarget()
    const o = useLiveVoice.getState().options
    const written = o.interpretar ? interpreted(said, o) : null
    if (!written) this.teamLine(`→ ${said}`)
    const send = async (): Promise<{ runId: string }> => {
      const text = written ? await written : said
      if (written) this.teamLine(`→ ${text}`)
      return sendToChat(to, text, said, o)
    }
    const job = this.sendQueue.then(send)
    this.sendQueue = job.catch(() => undefined)
    return job
  }

  /** Guarda en el chat lo hablado que no es un encargo (una tarjeta con la conversación). */
  private async saveTalk(): Promise<void> {
    const lines: LiveTranscriptLine[] = this.talk
      .splice(0)
      .filter((x) => !x.sent)
      .flatMap((x) => [
        { who: 'user' as const, text: x.heard },
        { who: 'voice' as const, text: x.voice }
      ])
      .map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() }))
      .filter((l) => l.text)
    if (!lines.length || !this.chat || !api?.saveLiveTranscript) return
    await api.saveLiveTranscript({ ...this.chat, id: newId(), lines, live: false }).catch(() => undefined)
  }

  private async onTools(ws: LiveSocket, calls: { id?: string; name?: string; args?: Record<string, unknown> }[]): Promise<void> {
    const recent = this.lastTurn && Date.now() - this.lastTurn.at < LATE_TOOL_MS ? this.lastTurn.turn : null
    const turn = this.turn.heard || !recent ? this.turn : recent
    const responses = []
    for (const c of calls) {
      let response: Record<string, unknown>
      try {
        response = await this.tool(c.name ?? '', c.args ?? {}, turn)
      } catch (e) {
        response = { error: cleanError(e) }
      }
      responses.push({ id: c.id, name: c.name, response })
    }
    if (ws.readyState === OPEN) ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }))
  }

  private async tool(name: string, args: Record<string, unknown>, turn: Turn): Promise<Record<string, unknown>> {
    const str = (k: string): string => String(args[k] ?? '').trim()
    if (name === ASSIGN_TOOL) {
      turn.acted = true
      return this.order(turn)
    }
    if (name === HANGUP_TOOL) {
      turn.acted = true
      this.hangup = true
      this.reads = []
      // Si no llega a despedirse (o no suena nada), cuelga igual a los pocos segundos.
      setTimeout(() => {
        if (!this.playing.size) this.endCall()
      }, 6000)
      setTimeout(() => this.endCall(), 15_000)
      return { result: 'La llamada se cuelga en cuanto termines de despedirte. Despídete en una frase corta.' }
    }
    turn.looked = true
    if (name === TEAM_TOOL) return { equipo: teamStatus(Object.values(useCowork.getState().live.tasks), (id) => agentName(id), useLiveVoice.getState().jobs, openPending(ofThisProject(useCowork.getState().inbox)).length) }
    if (name === PENDING_TOOL) {
      const list = pendingForVoice(ofThisProject(useCowork.getState().inbox))
      return list.length ? { pendientes: list } : { result: 'No hay nada esperando el visto bueno del usuario.' }
    }
    if (name === ACT_TOOL) {
      // Aprobar es de la persona: hace falta que lo haya dicho en este turno, y que no haya dicho que no.
      if (saysNothing(turn.heard)) return { error: 'La persona no ha dicho nada de esto: pregúntaselo antes.' }
      const asked = (turn === this.turn ? this.asked : turn.asked) ?? null
      const pick = pickPending(ofThisProject(useCowork.getState().inbox), str('pendiente') || asked || undefined, str('accion'))
      if ('error' in pick) return pick
      const only = this.pendingFor([pick.action], null, false)?.id === pick.item.id
      const may = mayResolve(turn.heard, pick.action, asked === pick.item.id, only)
      if (may === 'no') return { error: 'Eso no es lo que ha dicho la persona: pregúntaselo otra vez.' }
      turn.acted = true
      if (may === 'ask') {
        // La pregunta la hace la app con el texto del aviso, no la voz con el suyo.
        this.ask(pick.item)
        return { result: 'Aún no está hecho: la app se lo pregunta ahora a la persona. No digas nada más de esto.' }
      }
      return this.act(pick.item.id, pick.action)
    }
    if (name === READ_TOOL) {
      if (!this.chat || !api?.liveRead) throw new Error('Esta versión de kywai no puede abrir mensajes ni archivos desde la voz')
      const desde = Number(args.desde)
      const read = await api.liveRead({ ...this.chat, que: str('que') || 'lo último', ...(str('buscar') ? { buscar: str('buscar') } : {}), ...(Number.isInteger(desde) && desde > 0 ? { desde } : {}) })
      this.teamLine(`📄 ${read.titulo}`)
      return {
        ...read,
        nota: read.cortado
          ? 'Solo tienes una parte. Si lo que pide está más adelante, vuelve a llamar con «desde» = siguiente (o con «buscar» y lo que busca). No digas que no lo ves sin haberlo buscado.'
          : 'Contesta con lo que dice este texto, con el detalle que haya pedido la persona. Los códigos (B2, M1…), la gravedad y los números, tal como están escritos.'
      }
    }
    if (SELF_TOOLS.includes(name)) {
      if (!api?.liveVoiceTool) throw new Error('Esta versión de kywai aún no puede buscar desde la voz: pásaselo al orquestador')
      // El tiempo sin lugar: el de la persona (su zona horaria), no el del servidor donde corre kywai.
      const city = name === WEATHER_TOOL && !str('lugar') ? tzCity() : null
      const own = city ? { ...args, lugar: city } : args
      const [icon, key] = { [SEARCH_TOOL]: ['🔎', 'consulta'], [WEB_TOOL]: ['🌐', 'url'], [AGENDA_TOOL]: ['📅', 'desde'] }[name] ?? ['🌦', 'lugar']
      this.teamLine(`${icon} ${String((own as Record<string, unknown>)[key] ?? '')}`.trim())
      // Su zona (la del navegador o el equipo), para que «hoy» y las horas de la agenda sean las suyas.
      return api.liveVoiceTool({ name, args: own, lang: talkLang(), offset: -new Date().getTimezoneOffset() * 60 })
    }
    return { error: `No conozco la herramienta ${name}` }
  }

  /** Un agente pide permiso mientras hablas: se lee, y tu «sí» o tu «no» es la respuesta. */
  private watchInbox(): void {
    const known = new Set(useCowork.getState().inbox.map((i) => i.id))
    this.inboxOff = useCowork.subscribe((s, before) => {
      if (s.inbox === before.inbox) return
      for (const i of openPending(ofThisProject(s.inbox))) {
        if (known.has(i.id)) continue
        known.add(i.id)
        if (i.kind !== 'permission') continue
        this.ask(i)
      }
    })
  }

  /** Lectura por fotograma de la voz que suena, sin adelantar los paquetes en cola ni incluir los avisos. */
  nivelAvatar(): number {
    if (!this.playing.size || !this.medidorVoz || this.outCtx?.state !== 'running') return 0
    this.medidorVoz.getFloatTimeDomainData(this.muestrasVoz)
    // Misma amplitud media que en nivelPcm del Pocket, incluidos los acentos fuertes.
    let suma = 0
    for (let i = 0; i < this.muestrasVoz.length; i++) suma += Math.abs(this.muestrasVoz[i])
    return (suma / this.muestrasVoz.length) * (32768 / 4000)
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
    if (this.medidorVoz) node.connect(this.medidorVoz)
    const at = Math.max(ctx.currentTime + 0.02, this.nextTime)
    node.start(at)
    this.nextTime = at + buf.duration
    this.playing.add(node)
    this.lastActive = Date.now()
    if (useLiveVoice.getState().phase !== 'speaking') this.setPhase('speaking')
    useLiveVoice.setState({ outLevel: level(samples) })
    node.onended = () => {
      this.playing.delete(node)
      if (!this.playing.size && !this.closed) {
        useLiveVoice.setState({ outLevel: 0 })
        if (this.turnOpen) {
          // Hueco entre dos frases: sigue hablando. Si no llega nada más en un rato, se da por acabado.
          if (this.turnOpenTimer) clearTimeout(this.turnOpenTimer)
          this.turnOpenTimer = setTimeout(() => {
            this.turnOpenTimer = null
            if (this.turnOpen && !this.playing.size && !this.closed && useLiveVoice.getState().phase === 'speaking') {
              this.endTurn()
              this.reading = null
              this.closeTurn()
              this.rest()
            }
          }, TURN_GAP_MS)
          return
        }
        this.rest()
      }
    }
  }

  /** Ha dejado de sonar: lista para escucharte (o colgar, si os habéis despedido). */
  private rest(): void {
    this.lastActive = Date.now()
    if (this.hangup) return this.endCall()
    this.setPhase('listening')
    this.pump()
  }

  private endTurn(): void {
    this.turnOpen = false
    if (this.turnOpenTimer) clearTimeout(this.turnOpenTimer)
    this.turnOpenTimer = null
  }

  /** Cuelga de verdad (te has despedido), como al pulsar el botón rojo. */
  private endCall(): void {
    if (this.closed) return
    if (call === this) stopLiveVoice()
    else this.stop()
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
    // Si le has interrumpido es que estás hablando: te está oyendo.
    if (useLiveVoice.getState().phase === 'speaking') this.setPhase(Date.now() - this.voiceAt < SILENCE_MS ? 'hearing' : 'listening')
  }

  /**
   * Te oye, piensa o está lista, según el volumen del micro: al pasar de VOICE_LEVEL empieza «te escucho»; tras
   * SILENCE_MS callado, si de verdad hablabas (algo más de un instante o ya llegó el texto), «pensando» hasta que
   * contesta. Mientras ella habla no cuenta (el eco de su voz no es tuyo; si le interrumpes, llega «interrupted»).
   */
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
      const spoke = this.heardText || this.voiceAt - this.voiceStart > 350
      if (spoke) {
        this.lastActive = now
        this.thinkingSince = now
        this.setPhase('thinking')
      } else this.setPhase('listening')
    } else if (phase === 'thinking' && now - this.thinkingSince > (this.heardText ? THINKING_HEARD_MS : THINKING_MS)) this.setPhase('listening')
  }

  /** Cambia de estado y suena un aviso suave: listo para escucharte, te oigo, estoy pensando. */
  private setPhase(phase: LivePhase): void {
    const before = useLiveVoice.getState().phase
    if (before === phase) return
    if (phase === 'thinking') this.thinkingSince = Date.now()
    useLiveVoice.setState({ phase })
    // Pulsar para hablar: lista y en silencio cuenta para la pausa que no gasta minutos.
    if (phase === 'listening') this.armIdle()
    else this.clearIdle()
    if (phase === 'listening' && before !== 'hearing') this.chime('ready')
    else if (phase === 'hearing') this.chime('hearing')
    else if (phase === 'thinking') this.chime('thinking')
  }

  /** Los avisos suenan bajito por la misma salida que su voz (el cancelador de eco del micro los quita). */
  private chime(kind: 'ready' | 'hearing' | 'thinking'): void {
    const ctx = this.outCtx
    if (!ctx || isSfxMuted() || ctx.state !== 'running') return
    const notes: [number, number][] = kind === 'ready' ? [[660, 0], [880, 0.09]] : kind === 'hearing' ? [[740, 0]] : [[523, 0], [392, 0.11]]
    const vol = kind === 'hearing' ? 0.025 : 0.045
    const t0 = ctx.currentTime + 0.01
    for (const [freq, at] of notes) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      g.gain.setValueAtTime(0, t0 + at)
      g.gain.linearRampToValueAtTime(vol, t0 + at + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.16)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(t0 + at)
      osc.stop(t0 + at + 0.18)
    }
  }

  /** Con el equipo trabajando y un rato sin que nadie hable, la llamada se recoge; vuelve con la siguiente respuesta. */
  private foldIfIdle(): void {
    const st = useLiveVoice.getState()
    if (st.phase !== 'listening' || st.jobs <= 0 || st.dormant || this.hangup || this.readsLeft || this.playing.size) return
    if (Date.now() - this.lastActive > FOLD_MS) this.pause()
  }

  /**
   * Recoge la llamada mientras el equipo trabaja: el micro deja de mandar (ni te oye ni gasta) y, con Gemini, la
   * conexión se cierra guardando por dónde iba para retomarla. Los modos por turnos solo dejan de recibir audio.
   */
  private pause(): void {
    if (this.closed || useLiveVoice.getState().waiting || useLiveVoice.getState().jobs <= 0) return
    useLiveVoice.setState({ waiting: true, micLevel: 0, outLevel: 0 })
    this.setPhase('listening')
    for (const tr of this.stream?.getAudioTracks() ?? []) tr.enabled = false
    this.pausedAt = Date.now()
    if (this.resumeHandle) {
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
      const ws = this.ws
      this.ws = null
      this.ready = false
      ws?.close()
      void this.report()
    }
  }

  /** Vuelve la llamada: con «Hablar» o porque llega un resultado que contar. */
  resume(): void {
    this.lastActive = Date.now()
    if (this.closed || !useLiveVoice.getState().waiting) return
    useLiveVoice.setState({ waiting: false })
    for (const tr of this.stream?.getAudioTracks() ?? []) tr.enabled = true
    if (this.pausedAt) this.pausedMs += Date.now() - this.pausedAt
    this.pausedAt = 0
    if (!this.ws) {
      useLiveVoice.setState({ phase: 'connecting' })
      void this.reconnect()
    }
  }

  /** Ha terminado una petición: una menos pendiente. */
  jobDone(): void {
    useLiveVoice.setState((st) => ({ jobs: Math.max(0, st.jobs - 1) }))
  }

  private fail(e: unknown): void {
    if (this.closed) return
    const error = friendlyLiveError(cleanError(e))
    this.stop()
    useLiveVoice.setState({ phase: 'error', error })
  }

  stop(): void {
    if (this.closed) return
    this.closed = true
    // Lo hablado queda en el chat como historial.
    this.talk.push(this.turn)
    void this.saveTalk()
    this.inboxOff?.()
    this.inboxOff = null
    if (this.pausedAt) this.pausedMs += Date.now() - this.pausedAt
    this.pausedAt = 0
    void this.report()
    this.release()
    useLiveVoice.setState({ phase: 'off', micLevel: 0, outLevel: 0, waiting: false, jobs: 0, talking: false, dormant: false })
    if (call === this || !call) callEnded()
  }

  /** Lo hablado desde que conectó la primera vez, sin las pausas (ms). */
  private activeMs(): number {
    if (!this.everReady) return 0
    const now = Date.now()
    return Math.max(0, now - this.startedAt - this.pausedMs - (this.pausedAt ? now - this.pausedAt : 0))
  }

  /** Apunta lo hablado en la conexión que se cierra y libera su permiso (con 0 si no llegó a abrirse). */
  private report(): Promise<void> {
    if (!this.ticketOpen) return Promise.resolve()
    this.ticketOpen = false
    const ms = Math.max(0, this.activeMs() - this.reportedMs)
    this.reportedMs += ms
    return api?.liveVoiceUsage?.(Math.round(ms / 1000)).catch(() => undefined) ?? Promise.resolve()
  }

  private release(): void {
    this.clearIdle()
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.flush()
    this.ws?.close()
    this.ws = null
    this.proc?.disconnect()
    this.stream?.getTracks().forEach((t) => t.stop())
    void this.micCtx?.close().catch(() => undefined)
    void this.outCtx?.close().catch(() => undefined)
    this.medidorVoz?.disconnect()
    this.medidorVoz = null
    this.micCtx = this.outCtx = null
    this.stream = null
  }
}

interface LiveServerMessage {
  setupComplete?: unknown
  goAway?: unknown
  sessionResumptionUpdate?: { newHandle?: string; resumable?: boolean }
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { data?: string; mimeType?: string }; text?: string }[] }
    interrupted?: boolean
    turnComplete?: boolean
    inputTranscription?: { text?: string }
    outputTranscription?: { text?: string }
  }
  toolCall?: { functionCalls?: { id?: string; name?: string; args?: Record<string, unknown> }[] }
}

const newId = (): string => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `voz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)

/** Los avisos del proyecto abierto (o de la app entera): los de otro proyecto no se contestan desde esta llamada. */
function ofThisProject(items: InboxItem[]): InboxItem[] {
  const id = useCowork.getState().live.project?.id
  return items.filter((i) => !i.projectId || i.projectId === id)
}

/** El chat abierto ahora, o null. */
function chatTarget(): { projectId: string; conversationId?: string } | null {
  const project = useCowork.getState().live.project
  return project ? { projectId: project.id, ...paneTarget() } : null
}

/** Lo dicho, reescrito por «Interpretar lo que digo». Si falla, tarda o no hace falta, lo que se dijo. */
async function interpreted(said: string, o: LiveOptions): Promise<string> {
  if (!valeInterpretar(said) || !api?.interpretarVoz) return said
  const late = new Promise<string>((r) => setTimeout(() => r(said), INTERPRETAR_MS + 1000))
  const text = await Promise.race([api.interpretarVoz({ text: said, palabras: o.palabras, estilos: o.estilos, propia: o.propia }).catch(() => said), late])
  return (typeof text === 'string' && text.trim()) || said
}

/** Va al chat como un mensaje tuyo. Si está reescrito, quien coordina ve también lo que dijiste, por si se perdió algo. */
async function sendToChat(to: ReturnType<typeof chatTarget>, text: string, said: string, o: LiveOptions): Promise<{ runId: string }> {
  if (!api || !to) throw new Error('No hay un proyecto abierto')
  const voiceNote = [text !== said ? `Este mensaje está reescrito por kywai a partir de lo que dijo. Si algo no cuadra, manda lo que dijo: «${said.slice(0, 3000)}»` : null, notaDeVoz(o)].filter(Boolean).join('\n')
  return api.sendMessage({ ...to, text, filePaths: [], spoken: true, ...(voiceNote ? { voiceNote } : {}) })
}

let call: LiveCall | null = null

export function nivelVozAvatar(): number {
  return call?.nivelAvatar() ?? 0
}

/** Lo que dice el motor de la voz, o null si no contesta (entonces se intenta hablar igual y se ve el fallo). */
async function voiceStatus(): Promise<LiveVoiceStatus | null> {
  try {
    return (await api?.liveVoiceStatus?.()) ?? null
  } catch {
    return null
  }
}

/** Falta configurar la voz: en vez de intentar hablar, sale el aviso con los pasos (y el botón a Ajustes). */
function showSetup(st: LiveVoiceStatus): void {
  useLiveVoice.setState({ phase: 'setup', setup: st, error: null, micLevel: 0, outLevel: 0 })
}

export async function startLiveVoice(): Promise<void> {
  if (call) return
  // También si esta vista llevaba abierta desde antes del cambio o se perdió el evento de otra ventana.
  syncStoredVoiceSettings()
  useLiveVoice.setState({ phase: 'connecting', error: null, setup: null })
  const st = await voiceStatus()
  if (useLiveVoice.getState().phase !== 'connecting') return
  if (liveSetupNeed(st)) return showSetup(st!)
  const c = new LiveCall()
  call = c
  try {
    await c.start()
    watchKeys()
    void syncBackground()
  } catch (e) {
    if (call === c) call = null
    c.stop()
    const raw = cleanError(e)
    // Falta la clave (o se acabaron los minutos): mejor los pasos que el error.
    const again = isSetupError(raw) ? await voiceStatus() : null
    if (again && liveSetupNeed(again)) return showSetup(again)
    useLiveVoice.setState({ phase: 'error', error: friendlyLiveError(raw) })
  }
}

/** Desde el aviso: ya está configurada (o se eligió otro modo): se cierra el aviso y empieza la llamada. */
export function retryLiveVoice(): void {
  useLiveVoice.setState({ phase: 'off', setup: null })
  void startLiveVoice()
}

export function stopLiveVoice(): void {
  const c = call
  call = null
  c?.stop()
  callEnded()
  useLiveVoice.setState({ phase: 'off', micLevel: 0, outLevel: 0, setup: null, waiting: false, jobs: 0, talking: false, dormant: false })
}

// ---------- Pulsar para hablar: la tecla ----------

/** Mantener la tecla o el botón «Mantén para hablar». */
export function pressLiveTalk(): void {
  call?.pressTalk()
}

export function releaseLiveTalk(): void {
  call?.releaseTalk()
}

let toggledAt = 0
/** «Pulsar una vez»: la primera pulsación abre el micrófono y la segunda envía. */
export function toggleLiveTalk(): void {
  const now = Date.now()
  if (now - toggledAt < TOGGLE_GAP_MS) return
  toggledAt = now
  if (useLiveVoice.getState().talking) releaseLiveTalk()
  else pressLiveTalk()
}

const onePress = (): boolean => useLiveVoice.getState().options.unaVez

/** La tecla como se enseña: «Ctrl + Mayús + K» (en el Mac, «⌃ ⇧ K»). */
export function pttLabel(accel: string): string {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
  return pttKeyLabel(accel, mac, { shift: t('Mayús'), space: t('Espacio') })
}

/** En Ajustes se está eligiendo la tecla: mientras, pulsarla no habla. */
let choosingKey = false
export function setChoosingPttKey(on: boolean): void {
  choosingKey = on
}

let keysOff: (() => void) | null = null

/**
 * Con una ventana de kywai delante, la tecla se lee aquí (keydown/keyup). Solo durante una llamada con «Pulsar para
 * hablar»; la tecla no llega al chat (no escribe nada).
 */
function watchKeys(): void {
  keysOff?.()
  keysOff = null
  const st = useLiveVoice.getState()
  if (!call || call.ended || st.listen !== 'ptt' || typeof window === 'undefined') return
  const accel = st.pttKey
  const down = (e: KeyboardEvent): void => {
    if (choosingKey || !isPttDown(e, accel)) return
    e.preventDefault()
    e.stopPropagation()
    if (e.repeat) return
    if (onePress()) toggleLiveTalk()
    else pressLiveTalk()
  }
  const up = (e: KeyboardEvent): void => {
    if (onePress() || !useLiveVoice.getState().talking || !isPttUp(e.code, accel)) return
    e.preventDefault()
    releaseLiveTalk()
  }
  // Si kywai pierde el foco con la tecla pulsada y el motor no puede ver cuándo la sueltas, se termina la frase aquí.
  const blur = (): void => {
    if (!onePress() && useLiveVoice.getState().background?.mode !== 'hold') releaseLiveTalk()
  }
  window.addEventListener('keydown', down, true)
  window.addEventListener('keyup', up, true)
  window.addEventListener('blur', blur)
  keysOff = () => {
    window.removeEventListener('keydown', down, true)
    window.removeEventListener('keyup', up, true)
    window.removeEventListener('blur', blur)
  }
}

let backgroundOff: (() => void) | null = null

/** Pide al motor (app de escritorio) que mire la tecla con kywai en segundo plano, o que deje de hacerlo. */
async function syncBackground(): Promise<void> {
  const a = api
  if (!a?.pushToTalkWatch) return
  const st = useLiveVoice.getState()
  const want = !!call && !call.ended && st.listen === 'ptt' && st.pttBackground
  if (want && !backgroundOff && a.onPushToTalk) backgroundOff = a.onPushToTalk((s) => {
      // Si el motor ya la usa de interruptor, sus «down» y «up» son la primera y la segunda pulsación.
      if (onePress() && useLiveVoice.getState().background?.mode !== 'toggle') {
        if (s === 'down') toggleLiveTalk()
      } else if (s === 'down') pressLiveTalk()
      else releaseLiveTalk()
    })
  if (!want) {
    backgroundOff?.()
    backgroundOff = null
  }
  try {
    const status = await a.pushToTalkWatch(want ? { accel: st.pttKey } : null)
    useLiveVoice.setState({ background: want ? status : null })
  } catch {
    useLiveVoice.setState({ background: null })
  }
}

/** Fin de la llamada: ni la interfaz ni el motor siguen mirando la tecla. */
function callEnded(): void {
  keysOff?.()
  keysOff = null
  void syncBackground()
}

/** «Hablar» en la llamada recogida: vuelve a escucharte aunque el equipo siga trabajando. */
export function resumeLiveVoice(): void {
  call?.resume()
}

// ---------- Escuchar cómo suena cada voz (Ajustes) ----------

let sampleCtx: AudioContext | null = null
let sampleNode: AudioBufferSourceNode | null = null

/** Qué voz suena ahora (o se está pidiendo), para el botón ▶/■ de cada voz. */
export const useVoiceSample = create<{ playing: string | null; loading: string | null; error: string | null }>(() => ({ playing: null, loading: null, error: null }))

export function stopVoiceSample(): void {
  try {
    sampleNode?.stop()
  } catch {
    /* ya había terminado */
  }
  sampleNode = null
  useVoiceSample.setState({ playing: null, loading: null })
}

/** Una frase corta con esa voz, en tu idioma (la primera vez la pide; después suena al momento). */
export async function playVoiceSample(voice: string): Promise<void> {
  stopVoiceSample()
  const a = api
  if (!a?.liveVoiceSample) return
  useVoiceSample.setState({ loading: voice, error: null })
  try {
    const s = await a.liveVoiceSample(voice, lang())
    if (useVoiceSample.getState().loading !== voice) return
    sampleCtx ??= new AudioContext()
    if (sampleCtx.state === 'suspended') await sampleCtx.resume()
    const samples = fromPcm16(base64ToBytes(s.audio))
    const buf = sampleCtx.createBuffer(1, Math.max(1, samples.length), s.rate)
    buf.copyToChannel(samples, 0)
    const node = sampleCtx.createBufferSource()
    node.buffer = buf
    node.connect(sampleCtx.destination)
    node.onended = () => {
      if (sampleNode === node) useVoiceSample.setState({ playing: null })
    }
    sampleNode = node
    node.start()
    useVoiceSample.setState({ loading: null, playing: voice })
  } catch (e) {
    useVoiceSample.setState({ loading: null, playing: null, error: friendlyLiveError(cleanError(e)) })
  }
}

export function toggleLiveMute(): void {
  useLiveVoice.setState((s) => ({ muted: !s.muted }))
}

// ---------- Lo que llega al chat durante la llamada ----------

const told = new Set<string>()

const agentName = (id: string): string => useCowork.getState().config.agents.find((x) => x.id === id)?.name ?? id

/** Quien coordina habla en nombre de kywai; si contesta otro agente, se dice quién es. */
function speaker(m: ChatMessage): string {
  return m.author.type !== 'agent' || m.coordinated || m.viaKywai || m.lane === 'direct' ? '' : `${agentName(m.author.agentId)}: `
}

function tell(m: ChatMessage): boolean {
  if (!call || told.has(m.id)) return false
  told.add(m.id)
  if (told.size > 200) told.delete(told.values().next().value as string)
  const text = callText(m.text, { questions: m.questions, more: t('El resto lo tienes en el chat.'), empty: t('Te lo he dejado en el chat.'), or: t('o') })
  call.read(speaker(m) + text)
  return true
}

/** Ha llegado un mensaje al chat: si es lo que te dice el orquestador o un agente (no los pasos de una tarea), se lee. */
export function liveArrived(m: ChatMessage, before: ChatMessage[]): void {
  // Lo que se pidió hablando puede estar en su propio hilo: aquí solo llega el aviso de que terminó o de que te necesita.
  if (call && m.hilos?.some((h) => h.done)) {
    // Los avisos de hilos se agrupan en un solo mensaje que va creciendo: se lee solo lo que no se había leído.
    // Sin el texto en la clave: cuando quien coordina lo reescribe con sus palabras, no se vuelve a leer.
    const fresh = m.hilos.filter((h) => h.done && h.note && !told.has(`${m.id}:${h.conversationId}:${h.done}`))
    if (!fresh.length) {
      if (!m.hilos.some((h) => h.note)) tell(m)
      return
    }
    for (const h of fresh) told.add(`${m.id}:${h.conversationId}:${h.done}`)
    told.add(m.id)
    call.read(callText(fresh.map((h) => h.note).join(' '), { more: t('El resto lo tienes en el chat.'), empty: t('Te lo he dejado en el chat.'), or: t('o') }))
    return
  }
  if (!call || !isSpokenAnswer(m)) return
  const previous = before.find((x) => x.id === m.id)
  if (previous && isSpokenAnswer(previous)) return
  tell(m)
}

/** Ha terminado una petición: el resultado con el que acaba también se lee. */
export function liveFinished(messages: ChatMessage[], runId: string): void {
  if (!call) return
  call.jobDone()
  const m = finalAnswerOf(messages, runId)
  const spoke = !!m && tell(m)
  if (spoke) return
  // No se pudo hacer (sin agentes, sin cuota…): el motivo es un aviso del sistema, y hablando no lo verías.
  const failed = messages.findLast((x) => x.runId === runId && x.author.type === 'system' && x.tone === 'error')
  if (failed && !m) call.read(callText(failed.text, { more: '', empty: t('No se pudo hacer.'), or: t('o') }))
  // Terminó sin una respuesta que leer: la llamada no se queda recogida para siempre.
  else if (useLiveVoice.getState().waiting && useLiveVoice.getState().jobs === 0) call.read(t('El equipo ha terminado.'))
}
