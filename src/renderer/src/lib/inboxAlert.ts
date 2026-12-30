import { create } from 'zustand'
import type { InboxItem } from '@shared/types'
import { needsYou } from '@shared/inbox'
import { useCowork } from '@/store/cowork'
import { playAlert } from './audio'

/**
 * Aviso de «Te necesita»: cuando llega algo nuevo que espera tu decisión, la campanita de la barra palpita con un
 * brillo suave, suena su propio timbre (con «Música y efectos») y el coordinador te llama en el espacio 3D con una
 * campanita sobre la cabeza. Todo se calma al abrir «Te necesita».
 */
const CALL_KEY = 'aicowork.agentes.avisoEn3d'
/**
 * «Silencio de noche» (v1.21.6, idea de AnyModelBot): entre esas horas no suena el timbre ni te llama el coordinador;
 * la campanita sí se queda brillando. Al terminar el silencio suena UNA vez con todo lo que llegó. Por dispositivo.
 */
const QUIET_KEY = 'aicowork.avisos.silencio'
/** Varios avisos seguidos suenan como uno: no se vuelve a sonar antes de esto. */
export const GROUP_MS = 90_000
/** Si has usado kywai hace menos de esto, estás despierto: el silencio de noche no se aplica. */
export const AWAKE_MS = 10 * 60_000

export interface QuietHours {
  on: boolean
  /** Hora en que empieza (0-23). */
  from: number
  /** Hora en que termina (0-23). */
  to: number
}

export const DEFAULT_QUIET: QuietHours = { on: true, from: 22, to: 8 }

function readQuiet(): QuietHours {
  try {
    const raw = JSON.parse(localStorage.getItem(QUIET_KEY) ?? 'null') as Partial<QuietHours> | null
    if (!raw) return DEFAULT_QUIET
    const hour = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 23 ? Math.floor(v) : d)
    return { on: raw.on !== false, from: hour(raw.from, DEFAULT_QUIET.from), to: hour(raw.to, DEFAULT_QUIET.to) }
  } catch {
    return DEFAULT_QUIET
  }
}

/** ¿Es hora de silencio? Vale también cuando cruza la medianoche (22 → 8). */
export function isQuietTime(q: QuietHours, date: Date): boolean {
  if (!q.on || q.from === q.to) return false
  const h = date.getHours()
  return q.from < q.to ? h >= q.from && h < q.to : h >= q.from || h < q.to
}

function readCallIn3d(): boolean {
  try {
    return localStorage.getItem(CALL_KEY) !== '0'
  } catch {
    return true
  }
}

interface InboxAlertState {
  /**
   * El coordinador avisa en el espacio 3D (campanita sobre la cabeza, saludo, bocadillo y voz). Se apaga en
   * Ajustes → Agentes; la campanita de la barra y su timbre siguen igual. Por dispositivo.
   */
  callIn3d: boolean
  setCallIn3d(on: boolean): void
  /** Hay avisos que aún no has mirado: la campanita palpita (en la barra y sobre el coordinador). */
  ringing: boolean
  /** Cuándo llegó el último aviso nuevo (ms): el coordinador saluda y te llama. 0 si nunca. */
  calledAt: number
  /** Sube cada vez que algo pide abrir «Te necesita» (por ejemplo, un clic en el coordinador que te llama). */
  openSeq: number
  /** Has abierto «Te necesita»: deja de palpitar. */
  markSeen(): void
  /** Abre la bandeja «Te necesita» desde fuera del botón. */
  requestOpen(): void
  quiet: QuietHours
  setQuiet(q: QuietHours): void
  /** Avisos que llegaron en silencio o agrupados y aún no han sonado. */
  held: number
}

export const useInboxAlert = create<InboxAlertState>((set) => ({
  callIn3d: readCallIn3d(),
  setCallIn3d(on) {
    try {
      localStorage.setItem(CALL_KEY, on ? '1' : '0')
    } catch {
      /* sin almacenamiento: vale para esta sesión */
    }
    set({ callIn3d: on })
  },
  ringing: false,
  calledAt: 0,
  openSeq: 0,
  quiet: readQuiet(),
  setQuiet(q) {
    try {
      localStorage.setItem(QUIET_KEY, JSON.stringify(q))
    } catch {
      /* sin almacenamiento: vale para esta sesión */
    }
    set({ quiet: q })
  },
  held: 0,
  markSeen: () => set({ ringing: false, held: 0 }),
  requestOpen: () => set((s) => ({ openSeq: s.openSeq + 1, ringing: false }))
}))

/** Un aviso creado hace más de esto no suena (lo viejo que llega al abrir la app o al reconectar solo palpita). */
export const FRESH_MS = 5 * 60_000

/**
 * Qué cambia con una lista nueva de la bandeja. [known]: ids que ya se habían visto (se actualiza aquí).
 * `pending`: hay algo que espera tu decisión y no estaba antes; `ring`: además es reciente, así que suena y llama.
 */
export function inboxArrivals(known: Set<string>, items: InboxItem[], now: number): { pending: boolean; ring: boolean } {
  let pending = false
  let ring = false
  for (const item of items) {
    if (!needsYou(item) || item.resolvedAt || known.has(item.id)) continue
    known.add(item.id)
    pending = true
    if (now - item.createdAt < FRESH_MS) ring = true
  }
  return { pending, ring }
}

let started = false

/** Escucha la bandeja del store (una vez, al arrancar la interfaz). */
export function startInboxAlert(): () => void {
  if (started) return () => {}
  started = true
  const known = new Set<string>()
  let prev = useCowork.getState().inbox
  let lastRing = 0
  let lastActive = 0
  const awake = () => {
    lastActive = Date.now()
  }
  window.addEventListener('keydown', awake, { passive: true })
  window.addEventListener('pointerdown', awake, { passive: true })
  const silent = (st: InboxAlertState, now: number) => isQuietTime(st.quiet, new Date(now)) && now - lastActive > AWAKE_MS
  const ringNow = (now: number) => {
    lastRing = now
    playAlert('needsYou')
    useInboxAlert.setState({ ringing: true, calledAt: now, held: 0 })
  }
  const check = (items: InboxItem[]) => {
    const now = Date.now()
    const { pending, ring } = inboxArrivals(known, items, now)
    const left = items.some((i) => needsYou(i) && !i.resolvedAt)
    const st = useInboxAlert.getState()
    if (ring) {
      // En silencio, o si acaba de sonar, se guarda para sonar una sola vez después.
      if (silent(st, now) || now - lastRing < GROUP_MS) useInboxAlert.setState({ ringing: true, held: st.held + 1 })
      else ringNow(now)
    } else if (pending) useInboxAlert.setState({ ringing: true })
    else if (!left && st.ringing) useInboxAlert.setState({ ringing: false, held: 0 })
  }
  check(prev)
  const stop = useCowork.subscribe((st) => {
    if (st.mode !== 'live' || st.inbox === prev) return
    prev = st.inbox
    check(prev)
  })
  // Lo guardado suena una vez al acabar el silencio o la ventana de agrupar (si sigue habiendo algo pendiente).
  const timer = setInterval(() => {
    const st = useInboxAlert.getState()
    const now = Date.now()
    if (!st.held || !st.ringing || silent(st, now) || now - lastRing < GROUP_MS) return
    ringNow(now)
  }, 30_000)
  return () => {
    stop()
    clearInterval(timer)
    window.removeEventListener('keydown', awake)
    window.removeEventListener('pointerdown', awake)
    started = false
  }
}
