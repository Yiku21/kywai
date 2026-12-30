import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CallState, FriendCall } from '@shared/friends'

const acts: Array<[string, string]> = []
const alerts: string[] = []
// Lo que el portal cuenta al mirar si hay llamada (por defecto, nada).
const portal = { llamada: null as FriendCall | null }
vi.mock('./api', () => ({
  api: {
    friendsCallPoll: async () => ({ llamada: portal.llamada, senales: [] }),
    friendsCallAct: async (id: string, action: string) => {
      acts.push([id, action])
      return { ...call('sonando'), id }
    },
    friendsCallIce: async () => [],
    friendsCallStart: async () => ({ ...call('sonando', { entrante: false }) })
  }
}))
vi.mock('./audio', async (importOriginal) => ({ ...(await importOriginal<typeof import('./audio')>()), playAlert: (name: string) => alerts.push(name) }))

import { applyPoll, callClock, declineCall, hangUp, orderSignals, RING_OUT_EVERY_MS, startCall, useCall } from './friendCall'

const call = (estado: CallState, over: Partial<FriendCall> = {}): FriendCall => ({
  id: 'ab12cd34ef56ab12cd34ef56',
  estado,
  entrante: true,
  amigo: { clave: 'JKLMNPQR', codigo: 'JKLM-NPQR', nombre: 'Leo' },
  creado: 1,
  ...over
})

beforeEach(async () => {
  await hangUp()
  useCall.setState({ notice: null })
  acts.length = 0
  alerts.length = 0
  portal.llamada = null
})

describe('llamadas de voz entre amigos', () => {
  it('el contador enseña minutos y segundos (y horas si hace falta)', () => {
    expect(callClock(0)).toBe('0:00')
    expect(callClock(187)).toBe('3:07')
    expect(callClock(3723)).toBe('1:02:03')
    expect(callClock(-5)).toBe('0:00')
  })

  it('las señales se ordenan y no se repiten las ya recibidas', () => {
    const list = [
      { id: 5, tipo: 'ice' as const, datos: {} },
      { id: 3, tipo: 'offer' as const, datos: {} },
      { id: 4, tipo: 'ice' as const, datos: {} }
    ]
    expect(orderSignals(list, 3).map((s) => s.id)).toEqual([4, 5])
    expect(orderSignals(list, 0).map((s) => s.id)).toEqual([3, 4, 5])
  })

  it('cuando te llaman suena el timbre y sale la tarjeta', async () => {
    await applyPoll(call('sonando'), [])
    const st = useCall.getState()
    expect(st.phase).toBe('incoming')
    expect(st.call?.amigo.nombre).toBe('Leo')
    expect(alerts).toEqual(['callRing'])
  })

  it('una llamada que tú iniciaste en otra ventana o que ya no suena no suena aquí', async () => {
    await applyPoll(call('sonando', { entrante: false }), [])
    await applyPoll(call('perdida'), [])
    expect(useCall.getState().phase).toBe('idle')
    expect(alerts).toEqual([])
  })

  it('si cuelgan antes de contestar queda «llamada perdida»', async () => {
    await applyPoll(call('sonando'), [])
    await applyPoll(call('perdida'), [])
    expect(useCall.getState().phase).toBe('idle')
    expect(useCall.getState().notice).toBe('Llamada perdida de Leo')
  })

  it('rechazar le dice al portal y vuelve a dejarlo todo quieto', async () => {
    await applyPoll(call('sonando'), [])
    await declineCall()
    expect(acts).toEqual([['ab12cd34ef56ab12cd34ef56', 'rechazar']])
    expect(useCall.getState().phase).toBe('idle')
  })

  it('si la contesta otra ventana de tu cuenta, deja de sonar sin aviso', async () => {
    await applyPoll(call('sonando'), [])
    await applyPoll(call('en_curso'), [])
    expect(useCall.getState()).toMatchObject({ phase: 'idle', notice: null })
  })

  it('cuando llamas tú: si rechaza o no contesta, te lo dice', async () => {
    for (const [estado, texto] of [
      ['rechazada', 'Leo ha rechazado la llamada.'],
      ['perdida', 'Leo no ha contestado.'],
      ['terminada', 'La llamada con Leo terminó.']
    ] as const) {
      useCall.setState({ phase: 'outgoing', call: call('sonando', { entrante: false }) })
      await applyPoll(call(estado, { entrante: false }), [])
      expect(useCall.getState()).toMatchObject({ phase: 'idle', notice: texto })
    }
  })

  it('colgar le dice al portal y suelta todo', async () => {
    useCall.setState({ phase: 'outgoing', call: call('sonando', { entrante: false }) })
    await hangUp()
    expect(acts).toEqual([['ab12cd34ef56ab12cd34ef56', 'colgar']])
    expect(useCall.getState()).toMatchObject({ phase: 'idle', call: null })
  })

  it('cuando llamas tú suena el tono de llamada hasta que cuelgas, y colgar cierra la tarjeta aunque el portal tarde', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('RTCPeerConnection', class {})
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({}) }, configurable: true })
    portal.llamada = call('sonando', { entrante: false })
    try {
      await startCall({ clave: 'JKLMNPQR', codigo: 'JKLM-NPQR', nombre: 'Leo' } as never)
      expect(useCall.getState().phase).toBe('outgoing')
      expect(alerts).toEqual(['callOut'])
      await vi.advanceTimersByTimeAsync(RING_OUT_EVERY_MS)
      expect(alerts).toEqual(['callOut', 'callOut'])
      // El portal no contesta al colgar: la tarjeta se cierra igual y el tono calla.
      const pending = hangUp()
      expect(useCall.getState()).toMatchObject({ phase: 'idle', call: null })
      await pending
      alerts.length = 0
      await vi.advanceTimersByTimeAsync(RING_OUT_EVERY_MS * 3)
      expect(alerts).toEqual([])
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })

  it('en llamada, si el portal ya no la tiene, termina', async () => {
    useCall.setState({ phase: 'active', call: call('en_curso'), since: Date.now() })
    await applyPoll(null, [])
    expect(useCall.getState()).toMatchObject({ phase: 'idle', notice: 'La llamada con Leo terminó.' })
  })
})
