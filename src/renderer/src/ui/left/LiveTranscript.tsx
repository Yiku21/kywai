import { useMemo, useState } from 'react'
import { AudioLines } from 'lucide-react'
import type { ChatMessage, LiveTranscript, LiveTranscriptLine } from '@shared/types'
import { t } from '@/lib/i18n'
import { useCowork, useData } from '@/store/cowork'
import { cx } from '../common/util'
import s from './LiveTranscript.module.css'

/** Hasta cuántas líneas se ven sin desplegar (lo demás, con «Ver toda la conversación»). */
const FOLDED = 8

/** Los tiempos y los cambios de motor que se apuntaban hasta el 27 dic 2026: son para depurar, no parte de lo hablado. */
const TIMING = /^(?:Tiempo hasta la primera voz|Voz propia no disponible)\b/
/** Hasta el 27 dic 2026 el aviso llevaba detrás el informe entero: en esas conversaciones sale plegado. */
const REPORT_AT = ' Su respuesta: '

/** Lo que dice el equipo: que terminó, con un botón a su resultado; nunca el informe entero encima del resumen de la voz. */
function TeamLine({ line }: { line: LiveTranscriptLine }) {
  const [open, setOpen] = useState(false)
  const result = useData((d) => (line.runId ? d.messages.findLast((x) => x.runId === line.runId && x.author.type === 'agent' && !x.streaming && x.work?.status !== 'running' && !!x.text.trim())?.id : undefined))
  const cut = line.text.startsWith('→ ') ? -1 : line.text.indexOf(REPORT_AT)
  return (
    <>
      <span className={s.text}>{cut > 0 && !open ? line.text.slice(0, cut) : line.text}</span>
      {cut > 0 ? (
        <button type="button" className={s.more} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? t('Ocultar informe') : t('Ver informe completo')}
        </button>
      ) : (
        result && (
          <button type="button" className={s.more} onClick={() => useCowork.setState({ focusMessage: { id: result, terms: [], nonce: Date.now() } })}>
            {t('Ver informe completo')}
          </button>
        )
      )}
    </>
  )
}

/**
 * «Hablar con kywai» en el chat: lo que vais diciendo tú y la voz de kywai, escrito según se habla («En directo») y
 * guardado después como historial. Tus frases a la derecha, las suyas a la izquierda, los avisos del equipo en gris.
 */
export function LiveTranscriptBlock({ m, transcript }: { m: ChatMessage; transcript: LiveTranscript }) {
  const [open, setOpen] = useState(false)
  const live = !!transcript.live
  const lines = useMemo(() => transcript.lines.filter((l) => l.who !== 'team' || !TIMING.test(l.text)), [transcript.lines])
  const hidden = live || open ? 0 : Math.max(0, lines.length - FOLDED)
  const shown = hidden ? lines.slice(-FOLDED) : lines
  const time = new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (!lines.length) return null
  return (
    <section className={cx(s.call, live && s.live)} aria-label={t('Conversación por voz')}>
      <header className={s.head}>
        <span className={s.icon} aria-hidden="true">
          <AudioLines size={15} />
        </span>
        <span className={s.title}>{t('Conversación por voz')}</span>
        {live ? (
          <span className={s.badge}>
            <span className={s.dot} aria-hidden="true" />
            {t('En directo')}
          </span>
        ) : (
          <time className={s.time} dateTime={new Date(m.createdAt).toISOString()}>
            {time}
          </time>
        )}
      </header>
      {hidden > 0 && (
        <button type="button" className={s.more} onClick={() => setOpen(true)}>
          {t('Ver toda la conversación ({n} líneas más)', { n: hidden })}
        </button>
      )}
      <ol className={s.lines} aria-live={live ? 'polite' : undefined}>
        {shown.map((l, i) => (
          <li key={i} className={cx(s.line, l.who === 'user' ? s.user : l.who === 'voice' ? s.voice : s.team)}>
            {l.who !== 'team' && <span className={s.who}>{l.who === 'user' ? t('Tú') : 'kywai'}</span>}
            {l.who === 'team' ? <TeamLine line={l} /> : <span className={s.text}>{l.text}</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}
