import { useEffect, useRef, useState } from 'react'
import { Hand } from 'lucide-react'
import { api, isWeb, transcribeHands, manosEnLaVentana, manosEspera, manosFin } from '@/lib/api'
import { micProblem } from '@shared/micPermission'
import { lang, t } from '@/lib/i18n'
import { canRecord } from '@/lib/recorder'
import { startHandsFree, type HandsFreeState } from '@/lib/manosLibres'
import { cx, errorText } from '../common/util'
import { PermisoMicrofono } from '../setup/PermisoMicrofono'
import u from '../common/ui.module.css'
import cs from './Composer.module.css'
import s from './ManosLibres.module.css'

/** Lo avisa la app de escritorio al pulsar Escape dos veces seguidas con la mano encendida. */
const MANOS_PARAR_EVENT = 'kywai-manos-parar'

/**
 * «Manos libres» (como Freefall): el botón de la mano, junto al micro. Encendido, kywai te escucha sin parar; lo que
 * dices va al Agente kywai, que lo hace en tu ordenador y ves moverse el ratón. «Para», Escape dos veces o mover tú el ratón lo corta.
 */
export function HandsFreeButton({ projectId }: { projectId: string | null }) {
  const [state, setState] = useState<HandsFreeState | 'starting' | null>(null)
  const [heard, setHeard] = useState('')
  const [error, setError] = useState<string | null>(null)
  // El sistema no dejó abrir el micrófono: en vez del error del navegador, los pasos y el botón de Ajustes.
  const [mic, setMic] = useState<'denied' | 'missing' | null>(null)
  const stopRef = useRef<(() => void) | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const generation = useRef(0)
  useEffect(() => {
    setState(null)
    setHeard('')
    return () => {
      ++generation.current
      stopRef.current?.()
      stopRef.current = null
    }
  }, [projectId])

  function turnOff(): void {
    ++generation.current
    stopRef.current?.()
    stopRef.current = null
    setState(null)
    setHeard('')
  }

  function fail(e: unknown): void {
    const m = micProblem(e)
    setMic(m)
    setError(m ? null : errorText(e))
  }

  async function say(text: string): Promise<void> {
    const a = api
    const pid = projectId
    if (!a || !pid) return
    setHeard(text)
    // Todo va a la sesión de «Manos libres» del motor (fuera del chat): lo nuevo corta lo de antes y «para» lo corta todo.
    try {
      await a.sendMessage({ projectId: pid, text, filePaths: [], handsFree: true })
    } catch (e) {
      setError(errorText(e))
    }
  }

  async function turnOn(): Promise<void> {
    const a = api
    if (!a || !projectId) return
    setError(null)
    setMic(null)
    const ticket = ++generation.current
    setState('starting')
    // Cada uso empieza de cero, como una tarea nueva (18 dic 2026).
    const limpio = manosFin(projectId)
    let alive = 0
    let cerrar: (() => void) | null = null
    // Lo que se oiga espera a que este PC esté enlazado (se hace justo después de abrir el micrófono).
    let enlazado = (): void => {}
    const listo = new Promise<void>((r) => (enlazado = r))
    try {
      if (!(await a.requestMicrophone())) throw Object.assign(new Error('mic'), { name: 'NotAllowedError' })
      if (ticket !== generation.current) return
      // El micrófono, lo primero tras tu clic: WebKit (Mac) no vuelve a preguntar si el clic queda lejos, y si el sistema
      // dice que no, no llega a salir el logo encima de la pantalla.
      const stop = await startHandsFree({
        async transcribe(wav) {
          if (isWeb) return transcribeHands(wav, lang())
          const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
          const path = await a.savePastedFile(`manos-libres-${stamp}.wav`, wav)
          return a.transcribeAudio(path, lang())
        },
        async onText(text) {
          await listo
          if (ticket === generation.current) await say(text)
        },
        onSpeechStart: () => manosEspera(projectId, true),
        onDiscard: () => manosEspera(projectId, false),
        onState: (st) => ticket === generation.current && setState(st),
        onError: fail,
        onLevel: (l) => btnRef.current?.style.setProperty('--level', l.toFixed(2))
      })
      cerrar = stop
      await limpio
      // kywai 2.0: el logo de kywai encima de la pantalla y, con tu espacio de la nube, este PC enlazado para hacerlo.
      if (ticket === generation.current) await manosEnLaVentana(true, true)
      if (ticket === generation.current) alive = window.setInterval(() => void manosEnLaVentana(true), 20_000)
      enlazado()
      // kywai 2.0: Escape dos veces seguidas, en cualquier aplicación, lo para (src-tauri/src/escape.rs).
      const escape = (): void => {
        stop.interrupt()
        const pid = projectId
        if (pid) void a.sendMessage({ projectId: pid, text: 'para', filePaths: [], handsFree: true }).catch(() => {})
        setHeard(t('Escape dos veces: parado'))
      }
      if (ticket !== generation.current) {
        stop()
        window.clearInterval(alive)
        void manosEnLaVentana(false)
        return
      }
      window.addEventListener(MANOS_PARAR_EVENT, escape)
      stopRef.current = () => {
        window.removeEventListener(MANOS_PARAR_EVENT, escape)
        window.clearInterval(alive)
        stop()
        void manosEnLaVentana(false)
        if (isWeb) void manosFin(projectId)
        else void a.sendMessage({ projectId, text: 'para', filePaths: [], handsFree: true }).catch(() => {})
      }
    } catch (e) {
      cerrar?.()
      if (alive) {
        window.clearInterval(alive)
        void manosEnLaVentana(false)
      }
      if (ticket !== generation.current) return
      setState(null)
      fail(e)
    }
  }

  if (!api || !canRecord) return null
  const on = state !== null
  const label = on ? t('Apagar «Manos libres»') : t('Manos libres: dile en voz alta qué hacer en tu ordenador')
  const status =
    state === 'starting'
      ? t('Preparando el micrófono…')
      : state === 'hearing'
        ? t('Te escucho…')
        : state === 'thinking'
          ? t('Entendiendo lo que has dicho…')
          : t('Manos libres: di qué quieres que haga en tu ordenador. «Para», Escape dos veces o mover tú el ratón lo corta.')
  return (
    <span className={s.anchor}>
      <button
        ref={btnRef}
        type="button"
        className={cx(u.iconBtn, cs.tool, on && s.on)}
        onClick={() => (on ? turnOff() : void turnOn())}
        disabled={!projectId}
        aria-label={label}
        aria-pressed={on}
        title={projectId ? label : t('Abre o crea un proyecto en la cabecera para enviar tareas')}
      >
        <Hand size={18} aria-hidden="true" />
      </button>
      {mic && !on && (
        <span className={s.permiso}>
          <PermisoMicrofono key={mic} compact start={mic} onClose={() => setMic(null)} />
        </span>
      )}
      {(on || error) && (
        <span className={cx(s.pill, error && !on && s.pillError)} role="status">
          <span>{error && !on ? error : status}</span>
          {on && heard && <span className={s.heard}>«{heard}»</span>}
          {error && on && <span className={s.errLine}>{error}</span>}
        </span>
      )}
    </span>
  )
}
