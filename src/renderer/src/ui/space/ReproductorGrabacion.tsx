import { useEffect, useRef, useState, type RefObject } from 'react'
import { Pause, Play } from 'lucide-react'
import { duracion } from '@shared/grabaciones'
import { t } from '@/lib/i18n'
import u from '../common/ui.module.css'
import { cx } from '../common/util'
import s from './Grabaciones.module.css'

/**
 * El reproductor de una grabación. Los mandos los pinta kywai: los del navegador salían en blanco en la app de Windows
 * (22 dic 2026). `segundos` es lo que dura el archivo, medido por kywai: el mismo número que la lista, nunca el
 * que calcule el navegador.
 */
export function ReproductorGrabacion({ url, nombre, segundos, audio }: { url: string; nombre: string; segundos: number; audio: RefObject<HTMLAudioElement | null> }) {
  const [src, setSrc] = useState(url)
  const [suena, setSuena] = useState(false)
  const [en, setEn] = useState(0)
  const [fallo, setFallo] = useState(false)
  const va = Math.min(en, segundos)
  const entero = useRef(false)
  const queria = useRef(false)
  const objeto = useRef('')
  const vivo = useRef(true)

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
      if (objeto.current) URL.revokeObjectURL(objeto.current)
    }
  }, [])

  // Si no se puede oír por partes, se baja entero una vez y se prueba otra vez desde donde iba.
  const alFallar = async (): Promise<void> => {
    if (entero.current) {
      setSuena(false)
      setFallo(true)
      return
    }
    entero.current = true
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(String(res.status))
      const datos = await res.blob()
      if (!vivo.current) return
      objeto.current = URL.createObjectURL(datos)
      setSrc(objeto.current)
    } catch {
      if (!vivo.current) return
      setSuena(false)
      setFallo(true)
    }
  }
  const pulsar = (): void => {
    const a = audio.current
    if (!a) return
    if (!a.paused) {
      queria.current = false
      a.pause()
      return
    }
    queria.current = true
    if (fallo) {
      setFallo(false)
      entero.current = false
      a.load()
    }
    void a.play().catch(() => undefined)
  }

  return (
    <div>
      <div className={s.reproductor} role="group" aria-label={nombre}>
        <audio
          ref={audio}
          src={src}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const a = e.currentTarget
            setFallo(false)
            if (src !== url && en) a.currentTime = en
            if (queria.current && a.paused) void a.play().catch(() => undefined)
          }}
          onTimeUpdate={(e) => setEn(e.currentTarget.currentTime)}
          onPlay={() => {
            queria.current = true
            setSuena(true)
          }}
          onPause={() => setSuena(false)}
          onEnded={() => {
            queria.current = false
            setSuena(false)
          }}
          onError={() => void alFallar()}
        />
        <button type="button" className={cx(u.btn, u.btnPrimary, s.tocar)} aria-label={suena ? t('Pausar') : t('Reproducir')} title={suena ? t('Pausar') : t('Reproducir')} onClick={pulsar}>
          {suena ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        </button>
        <span className={s.tiempo}>{duracion(va)}</span>
        <input
          className={s.linea}
          type="range"
          min={0}
          max={Math.max(1, segundos)}
          step={0.1}
          value={va}
          aria-label={t('Por dónde va el audio')}
          aria-valuetext={`${duracion(va)} / ${duracion(segundos)}`}
          onChange={(e) => {
            const punto = Number(e.currentTarget.value)
            setEn(punto)
            if (audio.current) audio.current.currentTime = punto
          }}
        />
        <span className={s.tiempo}>{duracion(segundos)}</span>
      </div>
      {fallo && (
        <p className={s.sinSonido} role="alert">
          {t('No se pudo reproducir el audio aquí. Dale otra vez o bájalo para escucharlo.')}
        </p>
      )}
    </div>
  )
}
