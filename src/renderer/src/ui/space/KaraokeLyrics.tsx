import { useEffect, useMemo, useRef, useState } from 'react'
import { lineAt, timedWords, wordProgress, type Lyrics } from '@shared/lyrics'
import { cx } from '../common/util'
import { t } from '@/lib/i18n'
import s from './KaraokeLyrics.module.css'

/** Un poco por delante: la línea se enciende justo cuando empieza a cantarse, no un instante después. */
const LEAD_MS = 150

/**
 * La letra como en un karaoke: grande, la línea que suena en el centro y cada palabra iluminándose al cantarla (con los
 * tiempos de la fuente o repartidos a lo largo de la línea), las demás atenuadas y, debajo de cada una, su traducción.
 * La posición se lee en cada fotograma con position(); solo la línea que suena se repinta, sin volver a dibujar el resto.
 * Con onSeek, tocar una línea salta a ese momento.
 */
export function KaraokeLyrics({
  lyrics,
  position,
  playing,
  showTranslation,
  onSeek
}: {
  lyrics: Lyrics
  /** La posición de la canción ahora mismo, en milisegundos. */
  position: () => number
  playing: boolean
  showTranslation: boolean
  onSeek?: (ms: number) => void
}) {
  const lines = lyrics.synced
  const [current, setCurrent] = useState(() => (lines ? lineAt(lines, position() + LEAD_MS) : -1))
  const listRef = useRef<HTMLOListElement>(null)
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([])
  const words = useMemo(() => (lines && current >= 0 ? timedWords(lines, current) : []), [lines, current])

  // Cada fotograma: qué línea suena y cuánto de cada palabra de esa línea se ha cantado.
  useEffect(() => {
    if (!lines) return
    let frame = 0
    const paint = (): void => {
      const ms = position() + LEAD_MS
      const at = lineAt(lines, ms)
      setCurrent((c) => (c === at ? c : at))
      words.forEach((w, i) => wordRefs.current[i]?.style.setProperty('--p', String(wordProgress(w, ms))))
      if (playing) frame = requestAnimationFrame(paint)
    }
    paint()
    // En pausa basta con repintar de vez en cuando (por si se mueve la posición desde fuera).
    const idle = playing ? 0 : window.setInterval(paint, 500)
    return () => {
      cancelAnimationFrame(frame)
      if (idle) window.clearInterval(idle)
    }
  }, [lines, words, playing, position])

  // La línea que suena, en el centro de la caja.
  useEffect(() => {
    const list = listRef.current
    const el = list?.children[current] as HTMLElement | undefined
    if (!el || !list || typeof list.scrollTo !== 'function') return
    // Con medidas en pantalla y no con offsetTop: offsetTop cuenta desde el panel de la música (la lista no es su
    // offsetParent) y bajaba la letra muchísimo, dejando la línea que suena fuera de la vista.
    const top = list.scrollTop + el.getBoundingClientRect().top - list.getBoundingClientRect().top
    list.scrollTo({ top: top - list.clientHeight / 2 + el.clientHeight / 2, behavior: 'smooth' })
  }, [current])

  if (!lines) {
    return <p className={cx(s.lyrics, s.plain)}>{lyrics.plain}</p>
  }

  return (
    <ol className={s.lyrics} ref={listRef} aria-live="off">
      {lines.map((line, i) => {
        const now = i === current
        const body = now ? (
          words.map((w, k) => (
            <span
              key={k}
              className={s.word}
              ref={(el) => {
                wordRefs.current[k] = el
              }}
            >
              {w.text}
            </span>
          ))
        ) : (
          line.text || '♪'
        )
        return (
          <li key={i} className={cx(s.line, now && s.now, i < current && s.past)} aria-current={now ? 'true' : undefined}>
            {onSeek ? (
              <button type="button" className={s.seek} onClick={() => onSeek(line.ms)} title={t('Ir a esta parte')}>
                <span className={s.text}>{body}</span>
                {showTranslation && line.translation && <span className={s.translation}>{line.translation}</span>}
              </button>
            ) : (
              <>
                <span className={s.text}>{body}</span>
                {showTranslation && line.translation && <span className={s.translation}>{line.translation}</span>}
              </>
            )}
          </li>
        )
      })}
    </ol>
  )
}
