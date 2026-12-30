import { useEffect, useState } from 'react'
import { AudioLines, Check, Loader2, Play, Square } from 'lucide-react'
import type { VideoVoiceInfo } from '@shared/types'
import { defaultReadVoiceFor } from '@shared/voces'
import { api } from '@/lib/api'
import { lang, t } from '@/lib/i18n'
import { readText, SAMPLE, stopReading, useReadAloud } from '@/lib/readAloud'
import { readVoiceGroups } from '@/lib/readVoiceGroups'
import { ENGINES, MISSING, langName, voiceLine, voiceName } from '@/lib/voiceLabels'
import { cx } from '../common/util'
import s from './ReadVoice.module.css'

type Voices = { voices: VideoVoiceInfo[]; missing: VideoVoiceInfo['engine'][] }

/** El nombre del motor que suena (para «Sonó con…» bajo la muestra). */
const ENGINE_NAME: Record<VideoVoiceInfo['engine'], string> = {
  piper: 'Piper',
  kitten: 'KittenTTS',
  kokoro: 'Kokoro',
  edge: 'Edge',
  mac: 'macOS',
  eleven: 'ElevenLabs',
  gemini: 'Gemini',
  voicebox: 'Voicebox',
  voicestudio: 'VoiceStudio',
  sistema: 'Sistema'
}

/** Qué es cada motor, en el título de su grupo (Kokoro usa la misma frase que en los vídeos). */
const ENGINE_LINE: Partial<Record<VideoVoiceInfo['engine'], string>> = {
  kitten: 'Ligera y en tu equipo, sin internet.',
  piper: 'En tu equipo, sin internet: cada voz se baja la primera vez que la usas.',
  kokoro: 'Gratis y en tu equipo, sin internet.',
  edge: 'De Microsoft: necesita internet.',
  mac: 'Las voces que trae tu Mac.'
}

/** El nombre de la voz con la que se leen las respuestas (para el botón que despliega la lista). */
export function useReadVoiceName(): string {
  const voice = useReadAloud((r) => r.voice)
  const [name, setName] = useState('')
  useEffect(() => {
    let alive = true
    const id = voice ?? defaultReadVoiceFor(lang())
    if (!id) return setName('')
    void api?.listReadVoices?.().then(
      (v) => alive && setName(((x) => (x ? voiceName(x) : ''))(v.voices.find((x) => x.id === id))),
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [voice])
  return name || (voice ? t('Voz elegida') : t('Automática'))
}

/**
 * Las voces para leer las respuestas del chat, cada una con ▶ para oír cómo suena con una
 * frase de muestra. La elegida se recuerda en este dispositivo.
 */
export function ReadVoiceGrid() {
  const voice = useReadAloud((r) => r.voice)
  const speaking = useReadAloud((r) => r.speaking)
  const loading = useReadAloud((r) => r.loading)
  const error = useReadAloud((r) => r.error)
  const [voices, setVoices] = useState<Voices | null>(null)
  const [tried, setTried] = useState<string | null>(null)
  /** La muestra que sonó de verdad (ya con audio, no solo pedida): debajo pone con qué motor y voz. */
  const [heard, setHeard] = useState<string | null>(null)
  useEffect(() => {
    if (speaking?.startsWith(SAMPLE) && !loading) setHeard(speaking.slice(SAMPLE.length))
  }, [speaking, loading])
  useEffect(() => {
    let alive = true
    void (api?.listReadVoices?.() ?? Promise.resolve({ voices: [], missing: [] } as Voices)).then(
      (v) => alive && setVoices(v),
      () => alive && setVoices({ voices: [], missing: [] })
    )
    return () => {
      alive = false
      // Al plegar la lista, la muestra que sonaba calla (una respuesta que se esté leyendo, no).
      if (useReadAloud.getState().speaking?.startsWith(SAMPLE)) stopReading()
    }
  }, [])

  // En español va Lucía de KittenTTS por defecto y en inglés la primera de los vídeos (sin elegir); en los demás hay
  // «Automática».
  const defaultVoice = defaultReadVoiceFor(lang())
  const isOn = (id: string): boolean => (voice ?? defaultVoice) === id
  const pick = (id: string | null): void => useReadAloud.getState().setVoice(id === defaultVoice ? null : id)
  const preview = (v: VideoVoiceInfo): void => {
    const key = `${SAMPLE}${v.id}`
    if (speaking === key) return stopReading()
    setTried(v.id)
    setHeard(null)
    void readText(key, t('Hola, así te leeré las respuestas del chat. ¿Te gusta cómo suena?'), v.id, { sample: true })
  }
  // En español y en inglés, las voces de cada idioma van partidas por motor (KittenTTS la primera en español) con un
  // título por grupo; las que no tienen idioma (Gemini, ElevenLabs, VoiceStudio…) van detrás, en el suyo.
  const groups = defaultVoice ? readVoiceGroups(voices?.voices ?? [], defaultReadVoiceFor) : []

  return (
    <div role="radiogroup" aria-label={t('Voz para leer las respuestas')}>
      {!defaultVoice && (
        <div className={s.voiceGrid}>
          <button type="button" role="radio" aria-checked={!voice} className={cx(s.card, s.voiceCard, !voice && s.cardOn)} onClick={() => pick(null)}>
            <span className={cx(s.play, s.playAuto)} aria-hidden="true">
              <AudioLines size={14} />
            </span>
            <span className={s.name}>{t('Automática')}</span>
            <span className={s.line}>{t('La mejor que haya: tu voz de Voicebox, Gemini o Kokoro.')}</span>
            {!voice && <Check size={14} className={s.check} aria-hidden="true" />}
          </button>
        </div>
      )}
      {!voices && <p className={s.empty}>{t('Buscando las voces de tu equipo…')}</p>}
      {[
        ...groups.map((g) => ({
          key: `${g.lang}-${g.engine}`,
          title: `${langName(g.lang)} · ${t(ENGINE_NAME[g.engine] ?? g.engine)}`,
          line: ENGINE_LINE[g.engine],
          list: g.voices
        })),
        ...ENGINES.map((e) => ({
          key: e.id,
          title: t(e.name),
          line: e.line,
          list: voices?.voices.filter((v) => v.engine === e.id && (!defaultVoice || !v.lang)) ?? []
        }))
      ].map(({ key, title, line, list }) => {
        if (!list.length) return null
        return (
          <div key={key}>
            <h5 className={s.cat}>
              {title} {line && <span className={s.catLine}>{t(line)}</span>}
            </h5>
            <div className={s.voiceGrid}>
              {list.map((v) => {
                const on = isOn(v.id)
                const playing = speaking === `${SAMPLE}${v.id}`
                const failed = !playing && tried === v.id && error
                // La muestra es estricta: si suena, es esa voz con ese motor (nunca la de reserva).
                const spoke = !failed && heard === v.id
                return (
                  <div key={v.id} className={s.cardWrap}>
                    <button type="button" role="radio" aria-checked={on} className={cx(s.card, s.voiceCard, on && s.cardOn)} onClick={() => pick(v.id)}>
                      <span className={s.name}>{voiceName(v)}</span>
                      <span className={s.line}>
                        {failed ? (
                          <span className={s.voiceErr}>{failed}</span>
                        ) : spoke ? (
                          t('Sonó con {engine} · {name}', { engine: t(ENGINE_NAME[v.engine] ?? v.engine), name: voiceName(v) })
                        ) : (
                          voiceLine(v)
                        )}
                      </span>
                      {on && <Check size={14} className={s.check} aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      className={cx(s.play, playing && s.playOn)}
                      onClick={() => preview(v)}
                      aria-label={playing ? t('Parar') : t('Escuchar la voz «{name}»', { name: voiceName(v) })}
                      title={playing ? t('Parar') : t('Escuchar')}
                    >
                      {playing && loading ? <Loader2 size={13} className={s.spin} /> : playing ? <Square size={11} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
      {!!voices?.missing.length && (
        <p className={s.voiceNote}>
          {voices.missing
            .map((m) => MISSING[m])
            .filter(Boolean)
            .map((m) => t(m))
            .join(' ')}
        </p>
      )}
    </div>
  )
}
