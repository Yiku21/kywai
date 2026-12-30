// La grabación y la reproducción del Talktrack (como en Miro). Grabando se ve tu cámara en una burbuja, el
// tiempo y los botones de parar y descartar. Al reproducir, la burbuja (o solo el audio) suena y la pizarra
// recorre sola el mismo camino que hizo quien grabó.
import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Square, Trash2, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { mmss } from './PizarraCronometro'
import { vistaEnTalktrack, type PasoTalktrack } from './talktrackPasos'
import s from './PizarraView.module.css'

export function GrabadorTalktrack({ stream, inicio, alParar, alDescartar }: {
  stream: MediaStream
  inicio: number
  alParar: () => void
  alDescartar: () => void
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [ahora, setAhora] = useState(Date.now())
  const conVideo = stream.getVideoTracks().length > 0
  useEffect(() => {
    const id = window.setInterval(() => setAhora(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    const v = ref.current
    if (v && conVideo) {
      v.srcObject = stream
      void v.play().catch(() => undefined)
    }
  }, [stream, conVideo])
  return (
    <div className={s.talktrack} role="status" aria-label={t('Grabando un Talktrack')}>
      {conVideo && <video ref={ref} className={s.talktrackBurbuja} muted playsInline />}
      <div className={s.talktrackBarra}>
        <span className={s.talktrackPunto} aria-hidden="true" />
        <span className={s.cronometroNum}>{mmss(Math.max(0, ahora - inicio))}</span>
        <span className={s.ayudaVotacion}>{t('Muévete por la pizarra y explica')}</span>
        <button type="button" className={s.botonEntradaMini} onClick={alParar}>
          <Square size={12} aria-hidden="true" /> {t('Terminar y guardar')}
        </button>
        <button type="button" className={s.botonEntradaMini} onClick={alDescartar} aria-label={t('Descartar la grabación')} title={t('Descartar la grabación')}>
          <Trash2 size={13} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

export function ReproductorTalktrack({ url, tipo, pasos, autor, alVista, alCerrar }: {
  url: string
  tipo: string
  pasos: PasoTalktrack[]
  autor: string
  alVista: (v: { cx: number; cy: number; zoom: number }) => void
  alCerrar: () => void
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [enMarcha, setEnMarcha] = useState(false)
  const [pos, setPos] = useState(0)
  const [dur, setDur] = useState(0)
  const conVideo = tipo.startsWith('video/')
  const alVistaRef = useRef(alVista)
  alVistaRef.current = alVista
  useEffect(() => {
    const v = ref.current
    if (!v) return
    void v.play().catch(() => undefined)
    let raf = 0
    const paso = (): void => {
      const c = vistaEnTalktrack(pasos, v.currentTime * 1000)
      if (c && !v.paused) alVistaRef.current(c)
      setPos(v.currentTime)
      raf = window.requestAnimationFrame(paso)
    }
    raf = window.requestAnimationFrame(paso)
    return () => window.cancelAnimationFrame(raf)
  }, [url, pasos])
  const alternar = (): void => {
    const v = ref.current
    if (!v) return
    if (v.paused) void v.play().catch(() => undefined)
    else v.pause()
  }
  return (
    <div className={s.talktrack} role="region" aria-label={t('Talktrack de {name}', { name: autor })}>
      <video
        ref={ref}
        className={conVideo ? s.talktrackBurbuja : s.talktrackSoloAudio}
        src={url}
        playsInline
        onPlay={() => setEnMarcha(true)}
        onPause={() => setEnMarcha(false)}
        onEnded={() => setEnMarcha(false)}
        onLoadedMetadata={(e) => setDur(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
      />
      <div className={s.talktrackBarra}>
        <button type="button" className={s.botonEntradaMini} onClick={alternar} aria-label={enMarcha ? t('Pausar') : t('Reproducir')} title={enMarcha ? t('Pausar') : t('Reproducir')}>
          {enMarcha ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
        </button>
        <span className={s.cronometroNum}>{mmss(pos * 1000)}{dur ? ` / ${mmss(dur * 1000)}` : ''}</span>
        <input
          className={s.talktrackProgreso}
          type="range"
          min={0}
          max={dur || 1}
          step={0.1}
          value={Math.min(pos, dur || 1)}
          aria-label={t('Ir a un momento')}
          onChange={(e) => { const v = ref.current; if (v) v.currentTime = Number(e.currentTarget.value) }}
        />
        <span className={s.ayudaVotacion}>{autor}</span>
        <button type="button" className={s.botonEntradaMini} onClick={alCerrar} aria-label={t('Cerrar')} title={t('Cerrar')}>
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
