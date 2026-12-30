import { useState } from 'react'
import type { AgentQuestion, AgentQuestionAnswer } from '@shared/types'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import b from './InboxButton.module.css'

/** Lo que falta para poder enviar: una pregunta sin elegir ni escribir nada se manda como «Omitir» (decide el equipo). */
function toAnswers(questions: AgentQuestion[], picks: number[][], texts: string[]): AgentQuestionAnswer[] {
  return questions.map((q, i) => {
    const text = (texts[i] ?? '').trim()
    const chosen = picks[i] ?? []
    if (q.multiple) return chosen.length || text ? { ...(chosen.length ? { choices: chosen } : {}), ...(text ? { text } : {}) } : { skipped: true }
    if (text) return { text }
    return chosen.length ? { choice: chosen[0] } : { skipped: true }
  })
}

/**
 * Las preguntas de un aviso «El equipo te pregunta», contestadas en el propio aviso: opciones (la recomendada marcada),
 * un campo para escribir otra respuesta y «Enviar». Lo que se manda es lo mismo que la tarjeta del chat.
 */
export function InboxQuestions({ questions, busy, label, onSend }: { questions: AgentQuestion[]; busy: boolean; label: string; onSend: (answers: AgentQuestionAnswer[]) => void }) {
  const [picks, setPicks] = useState<number[][]>(() => questions.map((q) => (q.multiple ? q.options.flatMap((o, i) => (o.recommended ? [i] : [])) : [])))
  const [texts, setTexts] = useState<string[]>(() => questions.map(() => ''))
  const answers = toAnswers(questions, picks, texts)
  const answered = answers.some((a) => !a.skipped)

  function toggle(qi: number, oi: number): void {
    setPicks((cur) => cur.map((p, i) => (i !== qi ? p : questions[qi].multiple ? (p.includes(oi) ? p.filter((x) => x !== oi) : [...p, oi]) : p[0] === oi ? [] : [oi])))
  }

  return (
    <div className={b.questions}>
      {questions.map((q, qi) => (
        <fieldset key={qi} className={b.question} disabled={busy}>
          <legend className={b.questionText}>{q.question}</legend>
          <div className={b.options} role={q.multiple ? 'group' : 'radiogroup'}>
            {q.options.map((o, oi) => {
              const on = (picks[qi] ?? []).includes(oi) && !(texts[qi] ?? '').trim()
              return (
                <button
                  key={oi}
                  type="button"
                  className={cx(b.option, on && b.optionOn)}
                  role={q.multiple ? 'checkbox' : 'radio'}
                  aria-checked={on}
                  title={o.detail}
                  onClick={() => {
                    setTexts((cur) => cur.map((x, i) => (i === qi ? '' : x)))
                    toggle(qi, oi)
                  }}
                >
                  <span>{o.label}</span>
                  {o.recommended && <span className={b.recommended}>{t('Recomendada')}</span>}
                </button>
              )
            })}
          </div>
          <input
            type="text"
            className={b.field}
            value={texts[qi] ?? ''}
            maxLength={2000}
            placeholder={q.options.length ? t('O escribe tu propia respuesta') : t('Escribe tu respuesta')}
            aria-label={q.options.length ? t('O escribe tu propia respuesta') : `${q.question} ${t('Escribe tu respuesta')}`}
            onChange={(e) => setTexts((cur) => cur.map((x, i) => (i === qi ? e.target.value : x)))}
          />
        </fieldset>
      ))}
      <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || !answered} onClick={() => onSend(answers)}>
        {busy ? '…' : label}
      </button>
    </div>
  )
}

/** Un cuadro para contestar escribiendo (Ctrl+Intro envía) con su botón de enviar y «Cancelar». */
export function InboxReplyBox({
  placeholder,
  busy,
  label,
  onSend,
  onCancel,
  secret
}: {
  placeholder?: string
  busy: boolean
  label: string
  onSend: (text: string) => void
  onCancel: () => void
  /** Una clave (pedirSecreto.ts): campo de contraseña, sin autocompletar ni corrector, y se envía con Intro. */
  secret?: boolean
}) {
  const [text, setText] = useState('')
  const ok = text.trim().length > 0
  return (
    <div className={b.reply}>
      {secret ? (
        <input
          className={b.field}
          type="password"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          value={text}
          maxLength={8192}
          disabled={busy}
          placeholder={placeholder ?? t('Pega aquí la clave')}
          aria-label={placeholder ?? t('Pega aquí la clave')}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && ok && !busy) {
              e.preventDefault()
              onSend(text)
            }
          }}
        />
      ) : (
      <textarea
        className={b.field}
        rows={3}
        autoFocus
        value={text}
        maxLength={8000}
        disabled={busy}
        placeholder={placeholder ?? t('Escribe tu respuesta')}
        aria-label={placeholder ?? t('Escribe tu respuesta')}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && ok && !busy) {
            e.preventDefault()
            onSend(text)
          }
        }}
      />
      )}
      <div className={b.replyActions}>
        <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || !ok} onClick={() => onSend(text)}>
          {busy ? '…' : label}
        </button>
        <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} disabled={busy} onClick={onCancel}>
          {t('Cancelar')}
        </button>
      </div>
    </div>
  )
}
