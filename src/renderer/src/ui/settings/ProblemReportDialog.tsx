import { useEffect, useState } from 'react'
import { Check, CircleCheck, CircleX, Copy, LoaderCircle, MessageSquareWarning, Send, Stethoscope, X } from 'lucide-react'
import type { DiagnosisResult, ProblemConversation, ProblemDetails, ProblemWhere } from '@shared/types'
import { NO_SESSION } from '@shared/chatSession'
import { DiagSteps } from '../common/DiagSteps'
import { api } from '@/lib/api'
import { useCowork } from '@/store/cowork'
import { ROLE_TITLE, useWhere } from '../header/useWhere'
import { useEscape } from '../common/hooks'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from '../header/RemoteAccess.module.css'
import x from './ExtensionsTab.module.css'
import { t } from '@/lib/i18n'
import { toBody } from '../common/toBody'
import { IconSwap } from '../common/IconSwap'

/** Abre «Reportar un problema» (desde la rueda ⚙ o desde Ajustes → Acerca de). */
export function openProblemReport(): void {
  useCowork.setState({ settingsTab: null, problemOpen: true })
}

/** El equipo desde el que se escribe (en un cliente o en el navegador no es el servidor): sistema y navegador. */
function deviceSummary(role: string | undefined): string {
  const ua = navigator.userAgent
  const system = /Windows NT 10/.test(ua) ? 'Windows 10/11' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : ''
  const engine = /Electron\/([\d.]+)/.exec(ua)?.[0] ?? /(Edg|Chrome|Firefox|Version)\/([\d.]+)/.exec(ua)?.[0] ?? ''
  return [role, system, engine, `${window.screen.width}×${window.screen.height}`].filter(Boolean).join(' · ')
}

/**
 * «Reportar un problema»: la persona cuenta qué le pasa y llega al panel de administración de kywai con la versión,
 * el sistema y los agentes (que se enseñan antes de enviar). Nunca van claves; el texto de la conversación solo si marca
 * «Adjuntar esta conversación».
 */
export function ProblemReportDialog({ onClose }: { onClose: () => void }) {
  const where = useWhere()
  const [details, setDetails] = useState<ProblemDetails | null>(null)
  // «Adjuntar esta conversación»: apagada por defecto; la copia que se enviaría se puede ver antes.
  const [copy, setCopy] = useState<ProblemConversation | null>(null)
  const [attach, setAttach] = useState(false)
  const [showCopy, setShowCopy] = useState(false)
  const [text, setText] = useState('')
  const [email, setEmail] = useState('')
  const [include, setInclude] = useState(true)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [diag, setDiag] = useState<DiagnosisResult | 'running' | null>(null)
  const [copied, setCopied] = useState(false)
  useEscape(!busy && diag !== 'running', onClose)
  const device = deviceSummary(where ? ROLE_TITLE[where.role] : undefined)
  // El chat abierto del proyecto (si lo hay): el aviso lleva su ID de sesión; fuera de un chat, «sin sesión».
  const projectId = useCowork((st) => st.live.project?.id)
  const conversationId = useCowork((st) => st.live.conversation?.id)
  const chat: ProblemWhere = projectId && conversationId ? { projectId, conversationId } : {}

  useEffect(() => {
    let alive = true
    void api?.problemDetails?.(chat).then(
      (d) => alive && setDetails(d),
      () => undefined
    )
    void api?.problemConversation?.(chat).then(
      (c) => alive && setCopy(c),
      () => undefined
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, conversationId])

  const cloud = details?.where === 'kywai Cloud'
  const canSend = !!api?.sendProblemReport && text.trim().length >= 5 && !busy

  // «Probar paso a paso»: internet y cada agente, diciendo en qué paso se atasca. El informe va sin claves.
  const runDiag = (): void => {
    if (!api?.diagnose || diag === 'running') return
    setDiag('running')
    setCopied(false)
    void api.diagnose(chat).then(setDiag, (e) => {
      setDiag(null)
      setError(errorText(e))
    })
  }
  const report = diag && diag !== 'running' ? diag.report : ''
  const copyReport = (): void => {
    if (!report) return
    void navigator.clipboard?.writeText(report).then(() => setCopied(true), () => undefined)
  }

  const send = (): void => {
    if (!canSend) return
    setBusy(true)
    setError(null)
    void api!
      .sendProblemReport!({ text: text.trim(), email: cloud ? undefined : email.trim() || undefined, includeDetails: include, device, ...chat, ...(attach && copy ? { attachConversation: true } : {}), ...(include && report ? { diagnosis: report } : {}) })
      .then(
        (r) => setSent(r.id),
        (e) => setError(errorText(e))
      )
      .finally(() => setBusy(false))
  }

  return toBody(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="problem-title" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className={s.dialog}>
        <header className={s.head}>
          <MessageSquareWarning size={20} aria-hidden="true" className={s.headIcon} />
          <div>
            <h2 id="problem-title" className={s.title}>
              {t('Reportar un problema')}
            </h2>
            <p className={s.subtitle}>{t('Cuéntanos qué ha pasado. Llega directamente a quien hace kywai.')}</p>
          </div>
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={onClose} disabled={busy}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          {sent !== null ? (
            <>
              <p className={s.rowLabel} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CircleCheck size={18} style={{ color: 'var(--live)' }} aria-hidden="true" /> {t('¡Enviado! Gracias por avisar.')}
              </p>
              <p className={s.rowHint}>{cloud || email ? t('Si hace falta, te escribiremos a tu correo.') : t('Lo revisaremos lo antes posible.')}</p>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={onClose}>
                  {t('Hecho')}
                </button>
              </div>
            </>
          ) : (
            <>
              <textarea
                className={x.textarea}
                rows={6}
                style={{ fontFamily: 'inherit', resize: 'vertical' }}
                maxLength={4000}
                autoFocus
                placeholder={t('¿Qué ha pasado y qué estabas haciendo? Por ejemplo: «Al abrir /arreglar se queda cargando».')}
                aria-label={t('Describe el problema')}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              {!cloud && (
                <input
                  className={x.input}
                  type="email"
                  autoComplete="email"
                  placeholder={t('Tu correo, si quieres que te respondamos (opcional)')}
                  aria-label={t('Tu correo (opcional)')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              )}
              {details && (
                <p className={s.rowHint} data-testid="aviso-sesion">
                  {t('Sesión')}: {details.session === NO_SESSION ? t('sin sesión') : details.session}
                </p>
              )}
              {copy && (
                <div className={s.links}>
                  <label className={s.rowHint} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.currentTarget.checked)} style={{ marginTop: 3 }} data-testid="adjuntar-conversacion" />
                    <span>{t('Adjuntar esta conversación para que el soporte la vea')}</span>
                  </label>
                  <p className={s.note}>
                    {t('Solo esta conversación (los últimos {n} mensajes), sin archivos y con las claves tapadas. Solo la ve el equipo de kywai, en modo lectura y quedando registrado, y se borra a los 14 días.', { n: copy.mensajes.length })}
                  </p>
                  <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => setShowCopy((v) => !v)} aria-expanded={showCopy}>
                    {showCopy ? t('Ocultar lo que se enviará') : t('Ver lo que se enviará')}
                  </button>
                  {showCopy && (
                    <pre className={s.rowHint} data-testid="copia-conversacion" style={{ maxHeight: 220, overflow: 'auto', whiteSpace: 'pre-wrap', margin: 0 }}>
                      {copy.mensajes.map((m) => `${m.de}: ${m.texto}`).join('\n\n')}
                    </pre>
                  )}
                </div>
              )}
              <label className={s.rowHint} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <input type="checkbox" checked={include} onChange={(e) => setInclude(e.currentTarget.checked)} style={{ marginTop: 3 }} />
                <span>{t('Enviar también los datos de mi equipo y de mis agentes, para encontrar el fallo antes')}</span>
              </label>
              {include && (
                <div className={s.links}>
                  {details ? (
                    <>
                      <p className={s.rowHint}>
                        kywai {details.version} · {details.where} · {details.language}
                      </p>
                      <p className={s.rowHint}>{details.system}</p>
                      <p className={s.rowHint}>{device}</p>
                      <p className={s.rowHint}>
                        {t('Agentes')}: {details.agents.length ? details.agents.join(', ') : '—'}
                      </p>
                    </>
                  ) : (
                    <p className={s.rowHint}>
                      <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Un momento…')}
                    </p>
                  )}
                  <p className={s.note}>{t('Nunca se envían tus claves ni contraseñas. El texto de tus chats solo va si marcas «Adjuntar esta conversación».')}</p>
                </div>
              )}
              {api?.diagnose && (
                <div className={s.links}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <button type="button" className={cx(u.btn, u.btnSm)} onClick={runDiag} disabled={diag === 'running'}>
                      {diag === 'running' ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <Stethoscope size={13} aria-hidden="true" />}
                      {diag === 'running' ? t('Probando…') : diag ? t('Probar otra vez') : t('Probar paso a paso')}
                    </button>
                    {report && (
                      <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={copyReport}>
                        <IconSwap k={copied ? 'ok' : 'copy'} pulse={copied}>{copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}</IconSwap> {copied ? t('Copiado') : t('Copiar informe')}
                      </button>
                    )}
                  </div>
                  {!diag && <p className={s.rowHint}>{t('Prueba la conexión y cada agente, y te dice en qué paso se atasca.')}</p>}
                  {diag && diag !== 'running' && (
                    <>
                      <p className={s.rowHint} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {diag.internet ? <CircleCheck size={14} style={{ color: 'var(--live)' }} aria-hidden="true" /> : <CircleX size={14} aria-hidden="true" />}
                        {diag.internet ? t('Hay conexión a internet') : t('No hay conexión a internet')}
                      </p>
                      {diag.agents.map((a) =>
                        a.ok ? (
                          <p key={a.agentId} className={s.rowHint} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <CircleCheck size={14} style={{ color: 'var(--live)' }} aria-hidden="true" /> {t('{name} responde', { name: a.name })}
                          </p>
                        ) : (
                          <div key={a.agentId}>
                            <p className={s.rowLabel}>{t('{name} se atasca en: {step}', { name: a.name, step: a.steps.find((x) => x.id === a.stuckAt)?.label ?? '' })}</p>
                            <DiagSteps steps={a.steps} />
                          </div>
                        )
                      )}
                      {include && <p className={s.note}>{t('El informe irá con el aviso, sin claves ni contraseñas.')}</p>}
                    </>
                  )}
                </div>
              )}
              {!api?.sendProblemReport && <p className={s.warn}>{t('Abre la app de escritorio para enviar avisos.')}</p>}
              {error && <p className={s.warn}>{error}</p>}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className={cx(u.btn, u.btnGhost)} onClick={onClose} disabled={busy}>
                  {t('Cancelar')}
                </button>
                <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={send} disabled={!canSend}>
                  {busy ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : <Send size={14} aria-hidden="true" />} {t('Enviar')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
