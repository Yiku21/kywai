import { create } from 'zustand'
import type { CallSignal, CallSignalType, FriendCall, FriendPerson } from '@shared/friends'
import { useCowork } from '@/store/cowork'
import { api } from './api'
import { playAlert } from './audio'
import { openMic, type CleanMic } from './micClean'
import { t } from './i18n'

/**
 * Llamadas de voz entre amigos (kywai Cloud). El portal de Mi cuenta hace de centralita (quién llama a quién y la
 * señal de WebRTC); la voz va de una app a la otra, o por el servidor de paso de Cloudflare si hace falta, y no pasa
 * por ningún servidor de kywai.
 *
 * Una sola llamada a la vez. Se mira al portal cada 3 s (5 s con kywai oculto) para saber si te llaman, y cada 1 s
 * mientras hay una llamada: eso es lo que mantiene viva la llamada (20 s sin preguntar y el portal la da por caída).
 */

export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active'

interface CallStore {
  phase: CallPhase
  call: FriendCall | null
  muted: boolean
  /** Cuándo empezó la voz (ms), para el contador. */
  since: number | null
  /** El último aviso (la llamada terminó, no contestó…): se enseña unos segundos. */
  notice: string | null
  /** Hay una petición en marcha (llamar, contestar, colgar). */
  busy: boolean
}

const IDLE: CallStore = { phase: 'idle', call: null, muted: false, since: null, notice: null, busy: false }
export const useCall = create<CallStore>(() => ({ ...IDLE }))

export const LOOK_IDLE_MS = 3000
export const LOOK_IDLE_HIDDEN_MS = 5000
export const LOOK_CALL_MS = 1000
export const RING_EVERY_MS = 2500
/** El tono de quien llama se repite mientras el otro lado suena. */
export const RING_OUT_EVERY_MS = 3000
const NOTICE_MS = 6000
/** Mirar al portal tantas veces seguidas sin respuesta y colgar por nuestra parte. */
const MAX_FAILS = 12

/** Hay micrófono y WebRTC (en el navegador exige HTTPS o localhost). */
export const canCall = (): boolean =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof RTCPeerConnection !== 'undefined'

/** Los mensajes de señal que llegan en orden y sin repetirse: oferta primero, luego direcciones. */
export function orderSignals(list: CallSignal[], after: number): CallSignal[] {
  return list.filter((s) => s.id > after).sort((a, b) => a.id - b.id)
}

/** «3:07» / «1:02:03». */
export function callClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rest = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`
}

const nameOf = (c: FriendCall): string => c.amigo.nombre || c.amigo.codigo

// ── Estado de la conexión (fuera de la tienda: no se pinta) ──
let pc: RTCPeerConnection | null = null
/** Lo que se envía (el micrófono ya limpio, o el micrófono tal cual) y, aparte, el micrófono de verdad y su limpiador. */
let stream: MediaStream | null = null
let micRaw: MediaStream | null = null
let micClean: CleanMic | null = null
let audio: HTMLAudioElement | null = null
let lastSignal = 0
let queue: CallSignal[] = []
let iceBuffer: RTCIceCandidateInit[] = []
let ringTimer: ReturnType<typeof setInterval> | undefined
let noticeTimer: ReturnType<typeof setTimeout> | undefined
let incomingNotice: Notification | null = null
/** Sube con cada llamada: lo que tarda en llegar de una llamada anterior se ignora. */
let session = 0
let fails = 0

const set = (patch: Partial<CallStore>): void => useCall.setState(patch)

function say(text: string | null): void {
  clearTimeout(noticeTimer)
  set({ notice: text })
  if (text) noticeTimer = setTimeout(() => set({ notice: null }), NOTICE_MS)
}

function stopRing(): void {
  clearInterval(ringTimer)
  ringTimer = undefined
  incomingNotice?.close()
  incomingNotice = null
}

function ring(call: FriendCall): void {
  stopRing()
  playAlert('callRing')
  ringTimer = setInterval(() => playAlert('callRing'), RING_EVERY_MS)
  if (document.hidden || !document.hasFocus()) {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        incomingNotice = new Notification(t('{name} te está llamando', { name: nameOf(call) }), { body: t('Pulsa para abrir kywai'), tag: 'kywai-llamada', silent: true })
        incomingNotice.onclick = () => {
          window.focus()
          incomingNotice?.close()
        }
      }
    } catch {
      /* Sin avisos del sistema aquí: queda el timbre. */
    }
  }
}

/** Quien llama oye el tono de llamada hasta que contestan, rechazan o cuelga. */
function ringOut(): void {
  stopRing()
  playAlert('callOut')
  ringTimer = setInterval(() => {
    if (useCall.getState().phase !== 'outgoing') return stopRing()
    playAlert('callOut')
  }, RING_OUT_EVERY_MS)
}

/** Suelta el micrófono y la conexión y deja todo como al principio. [notice]: lo que se le dice a la persona. */
function finish(notice: string | null): void {
  session++
  stopRing()
  try {
    pc?.close()
  } catch {
    /* Ya estaba cerrada. */
  }
  stream?.getTracks().forEach((track) => track.stop())
  micRaw?.getTracks().forEach((track) => track.stop())
  micClean?.destroy()
  if (audio) {
    audio.pause()
    audio.srcObject = null
  }
  pc = null
  stream = null
  micRaw = null
  micClean = null
  audio = null
  lastSignal = 0
  queue = []
  iceBuffer = []
  fails = 0
  set({ ...IDLE, notice: useCall.getState().notice })
  say(notice)
}

const sendSignal = (call: FriendCall, type: CallSignalType, data: Record<string, unknown>): void => {
  void api?.friendsCallSignal(call.id, type, data).catch(() => {})
}

let draining = false

async function drain(call: FriendCall, mine: number): Promise<void> {
  // Uno a la vez: la oferta tiene que estar puesta antes de añadir las direcciones. Lo que llegue mientras tanto lo
  // recoge el mismo bucle.
  if (draining) return
  draining = true
  try {
    await drainQueue(call, mine)
  } finally {
    draining = false
  }
}

async function drainQueue(call: FriendCall, mine: number): Promise<void> {
  while (pc && queue.length && mine === session) {
    const s = queue.shift()!
    try {
      if (s.tipo === 'offer') {
        await pc.setRemoteDescription({ type: 'offer', sdp: String(s.datos.sdp ?? '') })
        for (const c of iceBuffer.splice(0)) await pc.addIceCandidate(c).catch(() => {})
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        if (mine === session) sendSignal(call, 'answer', { type: 'answer', sdp: answer.sdp ?? '' })
      } else if (s.tipo === 'answer') {
        await pc.setRemoteDescription({ type: 'answer', sdp: String(s.datos.sdp ?? '') })
        for (const c of iceBuffer.splice(0)) await pc.addIceCandidate(c).catch(() => {})
      } else if (pc.remoteDescription) {
        await pc.addIceCandidate(s.datos as RTCIceCandidateInit).catch(() => {})
      } else {
        iceBuffer.push(s.datos as RTCIceCandidateInit)
      }
    } catch {
      /* Una señal rota no tumba la llamada: si no llega la voz, la conexión falla sola. */
    }
  }
}

/** Abre el micrófono y la conexión. Quien llamó manda la oferta; quien contestó espera la suya. */
async function connect(call: FriendCall, caller: boolean): Promise<void> {
  const mine = session
  try {
    const servers = await api!.friendsCallIce().catch(() => [])
    // El micrófono pasa por el limpiador de ruido (Ajustes → Sonido y voz); si no arranca, se abre como antes.
    const mic = await openMic()
    if (mine !== session) {
      mic.send.getTracks().forEach((track) => track.stop())
      mic.raw.getTracks().forEach((track) => track.stop())
      return mic.clean?.destroy()
    }
    stream = mic.send
    micRaw = mic.raw
    micClean = mic.clean
    pc = new RTCPeerConnection({ iceServers: servers })
    stream.getTracks().forEach((track) => pc!.addTrack(track, stream!))
    audio = new Audio()
    audio.autoplay = true
    pc.ontrack = (e) => {
      if (!audio) return
      audio.srcObject = e.streams[0] ?? new MediaStream([e.track])
      void audio.play().catch(() => {})
    }
    pc.onicecandidate = (e) => e.candidate && mine === session && sendSignal(call, 'ice', e.candidate.toJSON() as Record<string, unknown>)
    pc.onconnectionstatechange = () => {
      if (mine !== session || !pc) return
      if (pc.connectionState === 'connected' && useCall.getState().phase !== 'active') set({ phase: 'active', since: Date.now() })
      if (pc.connectionState === 'failed') void hangUp(t('Se cortó la conexión de voz con {name}.', { name: nameOf(call) }))
    }
    if (caller) {
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      if (mine === session) sendSignal(call, 'offer', { type: 'offer', sdp: offer.sdp ?? '' })
    }
    await drain(call, mine)
  } catch (e) {
    if (mine !== session) return
    const denied = (e as DOMException)?.name === 'NotAllowedError' || (e as DOMException)?.name === 'NotFoundError'
    void hangUp(denied ? t('No se pudo usar el micrófono. Revisa el permiso y que haya uno conectado.') : t('No se pudo empezar la llamada. Inténtalo de nuevo.'))
  }
}

/** Llama a un amigo. */
export async function startCall(friend: FriendPerson): Promise<void> {
  if (!api || useCall.getState().phase !== 'idle' || useCall.getState().busy) return
  if (!canCall()) return say(t('Este navegador no puede hacer llamadas de voz.'))
  set({ busy: true })
  say(null)
  try {
    const call = await api.friendsCallStart(friend.clave)
    session++
    lastSignal = 0
    set({ phase: 'outgoing', call, muted: false, since: null })
    ringOut()
    schedule(0)
  } catch (e) {
    say((e as Error).message)
  } finally {
    set({ busy: false })
  }
}

/** Contesta la llamada que suena. */
export async function answerCall(): Promise<void> {
  const { call, phase, busy } = useCall.getState()
  if (!api || !call || phase !== 'incoming' || busy) return
  if (!canCall()) return void declineCall()
  set({ busy: true })
  try {
    stopRing()
    const next = await api.friendsCallAct(call.id, 'aceptar')
    set({ phase: 'connecting', call: next, muted: false })
    void connect(next, false)
  } catch (e) {
    finish((e as Error).message)
  } finally {
    set({ busy: false })
  }
}

/** Rechaza la llamada que suena. */
export async function declineCall(): Promise<void> {
  const { call, phase } = useCall.getState()
  if (!api || !call || phase !== 'incoming') return
  finish(null)
  await api.friendsCallAct(call.id, 'rechazar').catch(() => {})
}

/** Cuelga (también la que está sonando, antes de que contesten). */
export async function hangUp(notice: string | null = null): Promise<void> {
  const { call } = useCall.getState()
  // La tarjeta se cierra y el tono calla al momento; el aviso al portal va después y, si tarda o falla, no deja la
  // tarjeta puesta (antes se esperaba su respuesta y el botón rojo parecía no hacer nada).
  finish(notice)
  if (call && api) await api.friendsCallAct(call.id, 'colgar').catch(() => {})
}

/** Silencia o devuelve el micrófono. */
export function toggleMute(): void {
  const muted = !useCall.getState().muted
  stream?.getAudioTracks().forEach((track) => (track.enabled = !muted))
  set({ muted })
}

/** Lo que el portal cuenta de la llamada, aplicado a lo que hay aquí. */
export async function applyPoll(llamada: FriendCall | null, senales: CallSignal[]): Promise<void> {
  const st = useCall.getState()
  const mine = session
  if (st.phase === 'idle') {
    // Te llaman (la que tú mismo iniciaste en otra ventana no suena aquí).
    if (llamada && llamada.entrante && llamada.estado === 'sonando') {
      set({ phase: 'incoming', call: llamada, muted: false, since: null })
      ring(llamada)
    }
    return
  }
  const call = st.call!
  const gone = !llamada || llamada.id !== call.id
  if (st.phase === 'incoming') {
    if (gone || llamada.estado !== 'sonando') {
      if (llamada?.estado === 'en_curso') return finish(null) // La contestó otra ventana de esta misma cuenta.
      finish(t('Llamada perdida de {name}', { name: nameOf(call) }))
    }
    return
  }
  if (gone) return finish(t('La llamada con {name} terminó.', { name: nameOf(call) }))
  if (st.phase === 'outgoing') {
    if (llamada.estado === 'en_curso') {
      stopRing()
      set({ phase: 'connecting', call: llamada })
      void connect(llamada, true)
    } else if (llamada.estado === 'rechazada') finish(t('{name} ha rechazado la llamada.', { name: nameOf(call) }))
    else if (llamada.estado === 'perdida') finish(t('{name} no ha contestado.', { name: nameOf(call) }))
    else if (llamada.estado === 'terminada') finish(t('La llamada con {name} terminó.', { name: nameOf(call) }))
    return
  }
  // connecting / active
  if (llamada.estado !== 'en_curso') return finish(t('La llamada con {name} terminó.', { name: nameOf(call) }))
  const fresh = orderSignals(senales, lastSignal)
  if (fresh.length) {
    lastSignal = fresh[fresh.length - 1].id
    queue.push(...fresh)
    if (mine === session) await drain(call, mine)
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
let started = false
let busyLooking = false

function schedule(ms: number): void {
  clearTimeout(timer)
  timer = setTimeout(() => void look(), ms)
}

async function look(): Promise<void> {
  if (busyLooking || !api) return
  busyLooking = true
  const phase = useCall.getState().phase
  try {
    const cow = useCowork.getState()
    if (phase === 'idle' && (!cow.friendsAvailable || cow.mode !== 'live')) return
    const res = await api.friendsCallPoll(lastSignal)
    fails = 0
    await applyPoll(res.llamada, res.senales)
  } catch {
    // Sin conexión con Mi cuenta: en una llamada, tras unos segundos se cuelga por nuestra parte.
    if (useCall.getState().phase !== 'idle' && ++fails >= MAX_FAILS) finish(t('Se perdió la conexión con Mi cuenta y la llamada terminó.'))
  } finally {
    busyLooking = false
    if (started) schedule(useCall.getState().phase !== 'idle' ? LOOK_CALL_MS : document.hidden ? LOOK_IDLE_HIDDEN_MS : LOOK_IDLE_MS)
  }
}

/** Mira si te llaman mientras la interfaz esté conectada (una vez, al arrancar). */
export function startCallWatch(): () => void {
  if (started || !api?.friendsCallPoll) return () => {}
  started = true
  schedule(LOOK_IDLE_MS)
  return () => {
    started = false
    clearTimeout(timer)
    finish(null)
  }
}
