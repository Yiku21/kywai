import { memo, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import {
  AlertCircle,
  Bot,
  CalendarClock,
  SquareKanban,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MessageCircleQuestion,
  ArrowRight,
  Circle,
  CircleCheck,
  CircleX,
  FilePen,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  Gauge,
  Download,
  Globe,
  ListChecks,
  Send,
  Sparkles,
  LoaderCircle,
  Square,
  Volume2,
  Mic,
  PenLine,
  Play,
  Search,
  SquareTerminal,
  ThumbsDown,
  ThumbsUp,
  Reply,
  Wrench,
  X,
  Zap,
  Eye,
  Pin
} from 'lucide-react'
import { LiveTranscriptBlock } from './LiveTranscript'
import { INTERRUPTED_ERROR } from '@shared/defaults'
import { describeTrigger } from '@shared/routines'
import { isBoardRoutineId } from '@shared/board'
import { replyExcerpt } from '@shared/replyTo'
import { answerLine, hideQuestionsBlock } from '@shared/agentQuestions'
import { commonFolder, folderName, folderSummary } from '@shared/deliverables'
import { splitForChat } from '@shared/resultGroups'
import type { AgentQuestionAnswer, Artifact, Attachment, ChatMessage, ChatPermission, ChatQuestions, HiloAsk, PermissionAnswer, MessageAbout, MessageRating, PlanProposal, RoutineProposal, TemplateProposal, SkillProposal, Task, WorkTodo, TaskChangeSet, TaskWork, TraceEntry, TraceTool, UsageRun, WorkFile, WorkStep, WorkToolRef } from '@shared/types'
import { cachedShare, callTokens, compactTokens, deltaText, quotaDeltas, runDuration, shortDuration, stepTimes } from '@/lib/usageStats'
import { useCowork, useData } from '@/store/cowork'
import { revealKey, useRevealed } from '@/lib/reveal'
import { api, isEscritorio, isWeb } from '@/lib/api'
import { ArtifactDownloadButton } from './ArtifactDownloadButton'
import { fileSize, timeHM } from '@/lib/format'
import { projectFileUrl } from '@/lib/localRefs'
import { fromArtifact, fromAttachment, fromWorkFile, isImageFile, previewKind, typeLabel } from '@/lib/preview'
import { AgentAvatar, AgentPill } from '../common/AgentBits'
import { MascotSticker } from '../common/MascotSticker'
import { mascotMoodFor } from '@/lib/mascot'
import { replyTone } from '@/lib/replyTone'
import { useAgentLookup } from '../common/agents'
import { useComposer } from './composerStore'
import { canListen, toggleListen, useReadAloud } from '@/lib/readAloud'
import { faceSeed, faceUri, randomFace } from '@/lib/myFace'
import { useMessageMenu } from './MessageMenu'
import { FileTypeIcon, KindTile, TaskStatusIcon } from '../common/icons'
import { MarkdownView } from '../common/MarkdownView'
import { DotMatrix } from '../common/DotMatrix'
import { HazDeTrabajo, type EstadoHaz } from '../common/HazDeTrabajo'
import { estadoDeTarea, PUNTOS, tareasQueEsperan, type EstadoAgente } from '@/lib/estadoAgente'
import { agentVars, cx, errorText, isoTime, plural } from '../common/util'
import u from '../common/ui.module.css'
import { actionLabel, quietFor, quietText } from '@/lib/progress'
import { useNow } from '../common/hooks'
import { ConnectAgentsBlock } from './ConnectAgentsBlock'
import { SecretAskBlock } from './SecretAskBlock'
import { AppAskBlock } from './AppAskBlock'
import { HiloCards, HiloNoticeLines, HiloProposals } from './HiloBar'
import { useHilos } from './useHilos'
import { isHiloNotice } from '@shared/hilos'
import s from './Messages.module.css'
import { commentsMessage, parseDiffLines, type LineComment } from '@/lib/diffLines'
import { t } from '@/lib/i18n'
import { paneTarget } from '../pane/paneTarget'
import { openInHistory } from '../sidebar/openHit'
import { assumptionOf, withoutAssumption } from '@shared/assumption'
import { pulseOk } from '@/lib/detalles'

export const MessageItem = memo(function MessageItem({ message }: { message: ChatMessage }) {
  switch (message.author.type) {
    case 'user':
      return <UserMessage m={message} />
    case 'agent':
      return <AgentMessage m={message} agentId={message.author.agentId} />
    default:
      if (message.liveTranscript) return <LiveTranscriptBlock m={message} transcript={message.liveTranscript} />
      if (message.securityOffer) return <SecurityOffer m={message} />
      if (message.testsOffer) return <TestsOffer m={message} files={message.testsOffer.files} />
      if (message.ciOffer) return <CiOffer m={message} offer={message.ciOffer} />
      if (message.hilos && message.hilos.length > 0) {
        return (
          <>
            <div className={s.hiloNotice} role="note">
              {/* Avisos agrupados (vista 4): una frase por hilo con su enlace, sin repetir la tarjeta (como en Claude). */}
              {message.hilos.some((h) => h.note) ? (
                <HiloNoticeLines projectId={message.projectId} items={message.hilos} />
              ) : (
                <>
                  <span>{message.text}</span>
                  <HiloCards projectId={message.projectId} items={message.hilos} messageId={message.id} />
                </>
              )}
            </div>
            {/* La tarjeta de preguntas de un hilo, fuera de la nota: es para contestarla. */}
            <HiloAskCards projectId={message.projectId} items={message.hilos} />
          </>
        )
      }
      return (
        <div className={s.system} role="note">
          <span>{message.text}</span>
        </div>
      )
  }
})

/**
 * Un aviso al terminar con un botón que manda una petición al chat y «Ahora no», que deja de ofrecerlo en ese proyecto
 * en este equipo (se guarda con `offerKey`).
 */
function NextStepOffer({ m, offerKey, testId, request, label, sent }: { m: ChatMessage; offerKey: string; testId: string; request: string; label: string; sent: string }) {
  const key = `${offerKey}.${m.projectId}`
  const [state, setState] = useState<'open' | 'sent' | 'hidden'>(() => {
    try {
      return localStorage.getItem(key) === 'no' ? 'hidden' : 'open'
    } catch {
      return 'open'
    }
  })
  if (state === 'hidden') return null
  const go = (): void => {
    setState('sent')
    void api?.sendMessage({ projectId: m.projectId, text: request, filePaths: [], ...paneTarget() }).catch(() => setState('open'))
  }
  const later = (): void => {
    try {
      localStorage.setItem(key, 'no')
    } catch {
      /* sin almacenamiento: solo por ahora */
    }
    setState('hidden')
  }
  return (
    <div className={s.securityOffer} role="note" data-testid={testId}>
      <span style={{ whiteSpace: 'pre-line' }}>{m.text}</span>
      <div className={s.madeWith}>
        <button type="button" className={s.madeWithBtn} disabled={state === 'sent'} onClick={go}>
          {state === 'sent' ? sent : label}
        </button>
        {state === 'open' && (
          <button type="button" className={s.madeWithBtn} onClick={later}>
            {t('Ahora no')}
          </button>
        )}
      </div>
    </div>
  )
}

/** 1.26.2: lo hecho tiene inicio de sesión, pagos, subidas, IA o base de datos: el botón lanza «/seguridad rápida». */
function SecurityOffer({ m }: { m: ChatMessage }) {
  return <NextStepOffer m={m} offerKey="kywai.revisarSeguridad" testId="security-offer" request="/seguridad rápida" label={t('Revisar seguridad')} sent={t('Revisión pedida')} />
}

/** Cambió código sin pruebas nuevas: el botón pide crearlas para esos archivos. */
function TestsOffer({ m, files }: { m: ChatMessage; files: string[] }) {
  const request = t('Crea las pruebas que faltan para lo último que cambió en {files}. Usa las herramientas de prueba que ya tiene el proyecto, ejecútalas y no cambies el resto del código salvo que una prueba descubra un fallo.', { files: files.join(', ') })
  return <NextStepOffer m={m} offerKey="kywai.crearPruebas" testId="tests-offer" request={request} label={t('Crear pruebas')} sent={t('Pruebas pedidas')} />
}

/** Fallan las comprobaciones del PR del hilo: qué falló y dónde, con «Hacerlo». */
function CiOffer({ m, offer }: { m: ChatMessage; offer: NonNullable<ChatMessage['ciOffer']> }) {
  return <NextStepOffer m={m} offerKey={`kywai.arreglarPr.${m.id}`} testId="ci-offer" request={offer.request} label={t('Hacerlo')} sent={t('Encargado')} />
}

function Meta({ name, ts, onName, nameTitle }: { name: string; ts: number; onName?: () => void; nameTitle?: string }) {
  return (
    <div className={s.meta}>
      {onName ? (
        <button type="button" className={cx(s.name, s.nameBtn)} onClick={onName} title={nameTitle}>
          {name}
        </button>
      ) : (
        <span className={s.name}>{name}</span>
      )}
      <time className={s.time} dateTime={isoTime(ts)}>
        {timeHM(ts)}
      </time>
    </div>
  )
}

// ---------- Usuario ----------

/** Mensaje de una rutina: la petición y, aparte (plegado), los datos que trajo (webhook o archivos cambiados). */
function routineParts(text: string): { request: string; data: string | null } {
  const i = text.indexOf('\n---\n')
  return i < 0 ? { request: text, data: null } : { request: text.slice(0, i).trimEnd(), data: text.slice(i + 5).trim() }
}

/** Quién lo envió: tú, una rutina, directo a un agente; y con qué plantilla, si fue con una. */
function userLabel(m: ChatMessage): string {
  // Lo escribió un amigo en su copia de este proyecto compartido.
  if (m.sharedFrom) return m.sharedFrom.nombre
  // La orden la lanzó quien coordina porque la pediste con tus palabras: no la escribiste tú.
  if (m.launchedBy && !m.routine) return t('Orden lanzada por {name}', { name: m.launchedBy.name })
  const who = isBoardRoutineId(m.routine?.id) ? t('Tablero de tareas') : m.routine ? t('Rutina: {name}', { name: m.routine.name }) : m.direct ? t('Tú → {name} (directo, sin coordinador)', { name: m.direct.name }) : t('Tú')
  return m.template ? t('{who} · plantilla «{name}»', { who, name: m.template.name }) : who
}

/**
 * Tu cara en el chat (blobatar): sale siempre del mismo texto, así que es la misma en el escritorio, la web y los
 * clientes. Un clic la cambia por otra al azar («Otra cara»); en kywai cloud empieza siendo la de Mi cuenta.
 */
function MyFace() {
  const seed = useCowork((st) => (st.mode === 'live' ? faceSeed(st.config.face, st.config.serverName) : faceSeed()))
  const canChange = useCowork((st) => st.mode === 'live') && !!api?.setFace
  const img = <img src={faceUri(seed)} alt="" width={36} height={36} draggable={false} />
  if (!canChange) return <span className={cx(s.avatar, s.userAvatar, s.faceAvatar)} aria-hidden="true">{img}</span>
  return (
    <button
      type="button"
      className={cx(s.avatar, s.userAvatar, s.faceAvatar)}
      title={t('Tu cara · clic para otra')}
      aria-label={t('Tu cara · clic para otra')}
      onClick={() => void api?.setFace?.(randomFace()).catch(() => {})}
    >
      {img}
    </button>
  )
}

function UserMessage({ m }: { m: ChatMessage }) {
  const fromBoard = isBoardRoutineId(m.routine?.id)
  const parts = m.routine && !fromBoard ? routineParts(m.text) : { request: m.text, data: null }
  const menu = useMessageMenu(m, { user: { text: parts.request } })
  const editing = useComposer((c) => c.editing === m.id)
  return (
    <article className={cx(s.msg, s.msgMine, !m.sharedFrom && s.msgRight)} onContextMenu={menu.onContextMenu}>
      {m.sharedFrom ? (
        <span className={cx(s.avatar, s.userAvatar, s.faceAvatar)} aria-hidden="true" title={m.sharedFrom.nombre}>
          <img src={faceUri(m.sharedFrom.clave)} alt="" width={36} height={36} draggable={false} />
        </span>
      ) : fromBoard || m.routine ? (
        <span className={cx(s.avatar, s.userAvatar)} aria-hidden="true">
          {fromBoard ? <SquareKanban size={18} /> : <CalendarClock size={18} />}
        </span>
      ) : (
        <MyFace />
      )}
      <div className={s.main}>
        <Meta name={userLabel(m)} ts={m.createdAt} />
        {m.replyTo && (
          <button
            type="button"
            className={s.replyQuote}
            title={t('Ir a la respuesta de {name}', { name: m.replyTo.name })}
            onClick={() => useCowork.setState({ focusMessage: { id: m.replyTo!.messageId, terms: [], nonce: Date.now() } })}
          >
            <Reply size={13} aria-hidden="true" />
            <span>{t('Sobre la respuesta de {name}: «{text}»', { name: m.replyTo.name, text: m.replyTo.excerpt })}</span>
          </button>
        )}
        {editing ? (
          <EditBox m={m} initial={parts.request} />
        ) : (
        <div className={cx(s.bubble, s.userBubble)}>
          {parts.request && <p className={s.userText}>{parts.request}</p>}
          {m.voiceNote && <VoiceNoteMark m={m} />}
          {parts.data && (
            <details className={s.routineData}>
              <summary>{t('Datos que trajo la rutina')}</summary>
              <pre>{parts.data}</pre>
            </details>
          )}
          {m.attachments && m.attachments.length > 0 && <Attachments list={m.attachments} projectId={m.projectId} />}
          {!m.sharedFrom && !m.sharedAsk && <EditButton m={m} />}
        </div>
        )}
        {m.sharedAsk && <SharedAsk m={m} />}
        {m.versions && !editing && <VersionNav m={m} />}
        <MenuNote note={menu.note} />
      </div>
      {menu.menu}
    </article>
  )
}

/**
 * Proyecto compartido en modo «Con mi aprobación»: bajo la petición de un amigo, el dueño la lanza (con sus agentes y
 * sus créditos) o no; quien la pidió ve si espera, se lanzó o no.
 */
function SharedAsk({ m }: { m: ChatMessage }) {
  const live = useCowork((st) => st.mode === 'live')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const owner = !!m.sharedFrom
  const decide = (decision: 'approved' | 'rejected'): void => {
    const a = api
    if (!a?.sharedDecide || busy) return
    setBusy(true)
    setNote(null)
    a.sharedDecide(m.projectId, m.id, decision)
      .catch((e: unknown) => setNote(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false))
  }
  if (m.sharedAsk === 'pending' && owner && live && api?.sharedDecide) {
    return (
      <div className={s.sharedAsk} role="group" aria-label={t('Petición de {name}', { name: m.sharedFrom!.nombre })}>
        <span>{t('{name} pide lanzar esto. Correrá en tu espacio, con tus agentes y tus créditos.', { name: m.sharedFrom!.nombre })}</span>
        <button type="button" className={s.sharedAskGo} disabled={busy} onClick={() => decide('approved')}>
          {t('Lanzar')}
        </button>
        <button type="button" className={s.sharedAskNo} disabled={busy} onClick={() => decide('rejected')}>
          {t('No lanzar')}
        </button>
        {note && <span className={s.sharedAskError} role="alert">{note}</span>}
      </div>
    )
  }
  const text =
    m.sharedAsk === 'approved'
      ? owner ? t('La lanzaste') : t('Quien compartió el proyecto la lanzó')
      : m.sharedAsk === 'rejected'
        ? owner ? t('No la lanzaste') : t('Quien compartió el proyecto no la lanzó')
        : owner ? t('Pendiente de que la lances') : t('Esperando a que quien compartió el proyecto la lance')
  return <p className={s.sharedAskNote}>{text}</p>
}

/** El lápiz abajo a la derecha de tu mensaje: lo edita en su sitio, sin abrir el menú del clic derecho. */
function EditButton({ m }: { m: ChatMessage }) {
  const live = useCowork((st) => st.mode === 'live')
  if (!live || !api || m.routine || m.launchedBy || m.voiceNote === 'transcribing') return null
  return (
    <button
      type="button"
      className={s.editBtn}
      onClick={() => useComposer.getState().setEditing(m.id)}
      aria-label={t('Editar')}
      title={t('Lo cambias aquí mismo y se vuelve a enviar; lo de ahora queda guardado como otra versión (‹ ›)')}
    >
      <PenLine size={14} aria-hidden="true" />
    </button>
  )
}

/**
 * ‹ 2/3 › bajo un mensaje tuyo editado: cambia a otra versión de ese punto del chat (el mensaje y lo que vino
 * después). Mientras esa parte sigue trabajando, el motor no deja cambiar y lo dice.
 */
function VersionNav({ m }: { m: ChatMessage }) {
  const v = m.versions!
  const live = useCowork((st) => st.mode === 'live')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const total = v.others.length + 1
  const go = (to: number): void => {
    const a = api
    if (!a?.switchMessageVersion || busy || to < 0 || to >= total) return
    setBusy(true)
    setError(null)
    a.switchMessageVersion(m.projectId, m.id, to, paneTarget().conversationId).then(
      () => setBusy(false),
      (e) => {
        setBusy(false)
        setError(errorText(e))
      }
    )
  }
  const off = !live || busy
  return (
    <div className={s.versions}>
      <button type="button" className={s.versionBtn} onClick={() => go(v.current - 1)} disabled={off || v.current === 0} aria-label={t('Versión anterior')} title={t('Versión anterior')}>
        <ChevronLeft size={14} aria-hidden="true" />
      </button>
      <span className={s.versionCount} aria-label={t('Versión {n} de {total}', { n: String(v.current + 1), total: String(total) })}>
        {v.current + 1}/{total}
      </span>
      <button type="button" className={s.versionBtn} onClick={() => go(v.current + 1)} disabled={off || v.current === total - 1} aria-label={t('Versión siguiente')} title={t('Versión siguiente')}>
        <ChevronRight size={14} aria-hidden="true" />
      </button>
      {error && (
        <span className={s.ratingNote} role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

/**
 * Tu mensaje en edición, en su sitio y en el mismo chat (como en Claude): Enviar lo manda otra vez con el texto
 * nuevo (y sus adjuntos); el mensaje de antes y lo que vino después quedan guardados como otra versión (‹ ›).
 * Cancelar (o Escape) lo deja como estaba. Enter envía y Mayús+Enter salta de línea.
 */
function EditBox({ m, initial }: { m: ChatMessage; initial: string }) {
  const [text, setText] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 360)}px`
  }, [text])
  const cancel = (): void => useComposer.getState().setEditing(null)
  const send = (): void => {
    const a = api
    if (!a || busy || (!text.trim() && !m.attachments?.length)) return
    setBusy(true)
    setError(null)
    a.sendMessage({
      projectId: m.projectId,
      text: text.trim(),
      filePaths: [],
      editOf: m.id,
      ...paneTarget(),
      ...(m.attachments?.length ? { attachmentIds: m.attachments.map((x) => x.id) } : {}),
      ...(m.replyTo ? { replyTo: m.replyTo.messageId } : {})
    }).then(
      () => useComposer.getState().setEditing(null),
      (e) => {
        setBusy(false)
        setError(errorText(e))
      }
    )
  }
  return (
    <div className={cx(s.bubble, s.userBubble, s.editBox)}>
      <textarea
        ref={ref}
        className={s.editInput}
        value={text}
        rows={1}
        aria-label={t('Editar')}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            cancel()
          } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            send()
          }
        }}
      />
      {m.attachments && m.attachments.length > 0 && <Attachments list={m.attachments} projectId={m.projectId} />}
      <div className={s.editBar}>
        <span className={s.editHint}>
          {t('La versión {n} se guarda (‹ ›)', { n: String((m.versions?.current ?? 0) + 1) })}
        </span>
        <button type="button" className={s.changesBtn} onClick={cancel} disabled={busy}>
          {t('Cancelar')}
        </button>
        <button type="button" className={cx(s.changesBtn, s.editSend)} onClick={send} disabled={busy || (!text.trim() && !m.attachments?.length)}>
          {busy ? t('Enviando…') : t('Enviar')}
        </button>
      </div>
      {error && (
        <p className={s.ratingNote} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** Si kywai se cerró mientras transcribía, esa nota ya no llegará: pasado este rato se da por perdida. */
const VOICE_LOST_MS = 30 * 60_000

/** La marca de una nota de voz: se está pasando a texto, ya se envió dicha, o no se pudo. */
function VoiceNoteMark({ m }: { m: ChatMessage }) {
  const lost = m.voiceNote === 'transcribing' && Date.now() - m.createdAt > VOICE_LOST_MS
  if (m.voiceNote === 'transcribing' && !lost)
    return (
      <span className={s.voiceNote} role="status">
        <LoaderCircle size={13} aria-hidden="true" className={u.spin} />
        {t('Nota de voz · pasándola a texto…')}
      </span>
    )
  if (m.voiceNote === 'failed' || lost)
    return (
      <span className={cx(s.voiceNote, s.voiceNoteFailed)}>
        <Mic size={13} aria-hidden="true" />
        {t('Nota de voz · no se pudo pasar a texto')}
      </span>
    )
  return (
    <span className={s.voiceNote}>
      <Mic size={13} aria-hidden="true" />
      {t('Nota de voz')}
    </span>
  )
}

/** Los adjuntos de un mensaje: las imágenes en miniatura y el resto como fichas; al pulsarlos se abren en el panel de vista previa. */
function Attachments({ list, projectId }: { list: Attachment[]; projectId: string }) {
  const mode = useCowork((st) => st.mode)
  const openPreview = useCowork((st) => st.openPreview)
  const canOpen = !!api && mode === 'live'
  // Si una miniatura no carga (archivo borrado, demo…), ese adjunto vuelve a ser una ficha con su nombre.
  const [broken, setBroken] = useState<Set<string>>(() => new Set())
  const isThumb = (a: Attachment): boolean => canOpen && isImageFile(a.name, a.mime) && !broken.has(a.id)
  const images = list.filter(isThumb)
  const others = list.filter((a) => !isThumb(a))
  // Se recorren con ‹ › en el mismo orden en que se ven: primero las imágenes.
  const ordered = [...images, ...others]
  const open = (a: Attachment): void => openPreview(ordered.map((x) => fromAttachment(x, projectId)), ordered.indexOf(a))
  return (
    <>
      {images.length > 0 && (
        <ul className={cx(s.attThumbs, images.length === 1 && s.attThumbsOne)} aria-label={t('Imágenes adjuntas')}>
          {images.map((a) => (
            <li key={a.id}>
              <button type="button" className={s.attThumb} title={t('Ver {name} ({size})', { name: a.name, size: fileSize(a.size) })} aria-label={t('Ver {name}', { name: a.name })} onClick={() => open(a)}>
                <img
                  src={projectFileUrl(projectId, a.relPath, isWeb)}
                  alt={a.name}
                  loading="lazy"
                  onError={() => setBroken((b) => new Set(b).add(a.id))}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <ul className={s.attachments} aria-label={t('Adjuntos')}>
          {others.map((a) => (
            <li key={a.id}>
              <AttachmentChip a={a} canOpen={canOpen} onOpen={() => open(a)} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function AttachmentChip({ a, canOpen, onOpen }: { a: Attachment; canOpen: boolean; onOpen: () => void }) {
  const content = (
    <>
      <span className={s.attIcon}>
        <FileTypeIcon name={a.name} mime={a.mime} size={15} />
      </span>
      <span className={s.attName}>{a.name}</span>
    </>
  )
  if (!canOpen) {
    return (
      <span className={s.att} title={`${a.name} · ${fileSize(a.size)}`}>
        {content}
      </span>
    )
  }
  return (
    <button
      type="button"
      className={cx(s.att, s.attBtn)}
      title={t('Ver {name} ({size})', { name: a.name, size: fileSize(a.size) })}
      aria-label={t('Ver {name}', { name: a.name })}
      onClick={onOpen}
    >
      {content}
    </button>
  )
}

// ---------- Agente ----------

function AgentMessage({ m, agentId }: { m: ChatMessage; agentId: string }) {
  const lookup = useAgentLookup()
  const select = useCowork((st) => st.select)
  const known = lookup(agentId)
  // Respuesta traída de otra app sin agente de kywai que la represente: se ve con el nombre de esa app.
  const look = m.importedFrom ? { ...known, name: m.importedFrom, initial: m.importedFrom.charAt(0).toUpperCase(), present: false } : known
  const isError = m.tone === 'error'
  const hasTasks = !!m.taskIds && m.taskIds.length > 0
  const hasArtifacts = !!m.artifactIds && m.artifactIds.length > 0
  // La respuesta final ya cuenta este resultado: el informe de la tarea queda plegado (se abre solo si te llevan a él).
  const folded = !!m.work?.folded && !m.streaming && !!m.text
  const [reportOpen, setReportOpen] = useState(false)
  const focused = useCowork((st) => folded && st.focusMessage?.id === m.id)
  useEffect(() => {
    if (focused) setReportOpen(true)
  }, [focused])
  const showReport = !folded || reportOpen || focused
  const showText = (!!m.text || !!m.streaming) && showReport
  const questions = m.questions && !m.streaming ? m.questions : undefined
  // La tarjeta de un hilo copiada en su aviso: te pide algo solo si el hilo sigue ahí y sin resolver (como HiloAskCards).
  // Solo pide la lista de hilos el mensaje que lleva una tarjeta sin contestar (no cada mensaje del chat).
  const openAsk = !!m.hilos?.some((h) => h.ask && !h.ask.questions.answered)
  const hilosHere = useHilos(openAsk ? m.projectId : undefined)
  const hiloAsking = openAsk && !!m.hilos?.some((h) => h.ask && !h.ask.questions.answered && hilosHere.some((c) => c.id === h.conversationId && c.hilo?.state !== 'resuelto'))
  // Aprobado, el plan se sigue con el bloque de tareas de siempre.
  const proposal = m.proposal && m.proposal.status !== 'approved' ? m.proposal : undefined
  // Un resultado se puede valorar: el de una tarea terminada o la respuesta final de un plan.
  const ratable = !m.streaming && !isError && (m.work?.status === 'done' || (hasTasks && !proposal && !!m.text))
  const live = useCowork((st) => st.mode === 'live')
  // «Responder»: lo siguiente que escribas va a este mismo agente sobre esta respuesta (para que la revise o siga).
  const replyable = live && !m.streaming && !isError && !proposal && !m.importedFrom && !!m.text?.trim()
  // «Escuchar»: lee en voz alta solo este mensaje, con la voz elegida para leer el chat (otra vez, lo calla).
  const listenable = useMemo(() => !m.streaming && !isError && canListen(m.text), [m.streaming, isError, m.text])
  const menu = useMessageMenu(m, { agent: { agentId, name: look.name, replyable, ratable } })
  // Trabaja en una orden de kywai («/arreglar», «/seguridad»…): firma «kywai» con su cotorra y el agente queda como detalle.
  const viaKywai = !!m.viaKywai && !look.coordinator && !m.importedFrom
  // «Supuse: …» al final de una tarea terminada: sale aparte, con «No era eso» para corregirle.
  const assumed = m.work?.status === 'done' && !m.streaming ? assumptionOf(m.text) : null
  // El coordinador (o un mensaje con plan) lleva la pegatina de la cotorra de kywai según en qué va su trabajo.
  // También quien coordinó esta petición sin ser el primero del orden (Hermes ocupado, contesta Claude): habla kywai.
  const leads = useCowork((st) => st.config.plannerOrder?.[0] === agentId)
  const coordinator = leads || (!!m.coordinated && !m.importedFrom)
  // Firma del orquestador cuando no es el coordinador de siempre: «kywai · con Claude» (el Agente kywai ya es kywai).
  const asKywai = coordinator && !look.coordinator && !m.importedFrom
  const mascot = !m.importedFrom && (coordinator || !!m.proposal || hasTasks)
  const mood = useData((d) =>
    mascot
      ? mascotMoodFor({
          error: isError,
          typing: !!m.streaming && !m.text,
          proposalPending: m.proposal?.status === 'pending',
          asksYou: (!!m.questions && !m.questions.answered && !m.streaming) || hiloAsking || m.permission?.state === 'pending' || m.secretAsk?.state === 'pending' || m.appAsk?.state === 'pending',
          tasks: (m.taskIds ?? []).map((id) => d.tasks[id]).filter((x): x is Task => !!x),
          // Se celebra en la última respuesta del coordinador; las anteriores con el plan acabado quedan en «entregado».
          finalAnswer: hasTasks && !!m.text && !m.streaming && lastOf(d.messages, agentId) === m.id,
          afterFinishedPlan: !hasTasks && !m.streaming && lastOf(d.messages, agentId) === m.id && planBeforeDone(d.messages, d.tasks, m.id),
          first: d.messages.find((x) => x.author.type === 'agent')?.id === m.id,
          // La cara va con lo que dice: «No, todavía no te lo entregué» no celebra.
          tone: m.streaming ? undefined : replyTone(m.text)
        })
      : null
  )

  return (
    <article className={cx(s.msg, mood && s.withMascot, !mood && viaKywai && s.withPartner)} style={agentVars(look.color)} onContextMenu={menu.onContextMenu}>
      {mood ? <MascotSticker agent={look.robot} mood={mood} size={56} className={s.mascot} /> : <AgentAvatar look={look} size={40} className={s.robot} kywai={viaKywai} />}
      <div className={s.main}>
        <Meta
          name={
            asKywai
              ? agentId === 'kywai'
                ? 'kywai'
                : t('kywai · con {agent}', { agent: look.name })
              : viaKywai
              ? m.work?.by
                ? t('kywai · con {agent} · {by}', { agent: look.name, by: m.work.by })
                : t('kywai · con {agent}', { agent: look.name })
              : m.work?.by
                ? `${look.name} · ${m.work.by}`
                : look.name
          }
          ts={m.createdAt}
          onName={look.present ? () => select({ type: 'agent', id: agentId }) : undefined}
          nameTitle={t('Ver a {name} en el espacio', { name: look.name })}
        />
        {(showText || hasTasks || proposal || m.work || m.routineProposal || m.templateProposal || questions) && (
          <div className={cx(s.bubble, s.agentBubble, isError && s.errorBubble)}>
            {m.work && <WorkBlock messageId={m.id} projectId={m.projectId} work={m.work} name={m.work.by ?? look.name} />}
            {showText && (
              <div className={s.textRow}>
                {isError && <AlertCircle size={16} className={s.errorIcon} aria-label="Error" />}
                {m.text ? (
                  <RevealedText m={m} />
                ) : (
                  <PuntosDeMensaje taskId={m.work?.taskId} />
                )}
              </div>
            )}
            {folded && (
              <button type="button" className={s.moreHead} aria-expanded={showReport} onClick={() => setReportOpen(!showReport)}>
                <span>{showReport ? t('Ocultar informe') : t('Ver informe completo')}</span>
                <ChevronRight size={14} className={cx(s.toolsChev, showReport && s.toolsChevOpen)} aria-hidden="true" />
              </button>
            )}
            {m.about && <AboutLink m={m} about={m.about} />}
            {assumed && <AssumedNote m={m} agentId={agentId} name={look.name} text={assumed} />}
            {proposal && <ProposalBlock m={m} proposal={proposal} />}
            {m.routineProposal && <RoutineProposalBlock m={m} proposal={m.routineProposal} />}
            {m.templateProposal && <TemplateProposalBlock m={m} proposal={m.templateProposal} />}
            {m.skillProposal && <SkillProposalBlock m={m} proposal={m.skillProposal} />}
            {m.connectGuide && <ConnectAgentsBlock m={m} guide={m.connectGuide} />}
            {m.hilos && m.hilos.length > 0 && (m.hilos.some((h) => h.note) ? <HiloNoticeLines projectId={m.projectId} items={m.hilos} linksOnly /> : <HiloCards projectId={m.projectId} items={m.hilos} />)}
            {m.hilos && m.hilos.length > 0 && <HiloAskCards projectId={m.projectId} items={m.hilos} />}
            {m.hiloProposals && m.hiloProposals.length > 0 && <HiloProposals m={m} />}
            {m.permission && <PermissionBlock permission={m.permission} />}
            {m.secretAsk && <SecretAskBlock ask={m.secretAsk} />}
            {m.appAsk && <AppAskBlock ask={m.appAsk} />}
            {questions && <QuestionsBlock m={m} questions={questions} name={look.name} />}
            {hasTasks && <PlanBlock taskIds={m.taskIds!} runId={m.runId} contract={m.contract} />}
          </div>
        )}
        {hasArtifacts && showReport && <ArtifactCardsList ids={m.artifactIds!} projectId={m.projectId} />}
        {m.work && m.work.status !== 'running' && <ChangesRow projectId={m.projectId} taskId={m.work.taskId} />}
        {/* Como en Claude (27 dic 2026): lo de debajo del mensaje solo sale al pasar el ratón o con el foco dentro. */}
        {m.lane && <LaneTag lane={m.lane} />}
        <div className={s.hoverRow}>
          {ratable ? (
            <RatingRow m={m} reply={replyable ? { agentId, name: look.name } : undefined} listen={listenable} />
          ) : (
            (replyable || listenable) && (
              <div className={s.rating}>
                {replyable && <ReplyButton m={m} agentId={agentId} name={look.name} />}
                {listenable && <ListenButton m={m} />}
              </div>
            )
          )}
        </div>
        <MenuNote note={menu.note} />
      </div>
      {menu.menu}
    </article>
  )
}

/** Contesta sobre un resultado que ya está en el chat (o en uno de sus hilos): el botón lleva a él. */
function AboutLink({ m, about }: { m: ChatMessage; about: MessageAbout }) {
  return (
    <button
      type="button"
      className={s.replyQuote}
      onClick={() => void openInHistory({ kind: 'conversation', projectId: m.projectId, conversationId: about.conversationId, messageId: about.messageId }).catch(() => undefined)}
    >
      <ArrowRight size={13} aria-hidden="true" />
      <span>{t('Ver el resultado de «{title}»', { title: about.title })}</span>
    </button>
  )
}

/** Id de la última respuesta de ese agente en la conversación. */
function lastOf(messages: ChatMessage[], agentId: string): string | undefined {
  // Un aviso de hilos no es su respuesta (la celebración va en la respuesta de verdad).
  return messages.findLast((x) => x.author.type === 'agent' && x.author.agentId === agentId && !isHiloNotice(x))?.id
}

/** El plan más reciente antes de este mensaje terminó con todas sus tareas hechas. */
function planBeforeDone(messages: ChatMessage[], tasks: Record<string, Task>, id: string): boolean {
  const at = messages.findIndex((x) => x.id === id)
  const plan = messages.slice(0, at).findLast((x) => !!x.taskIds?.length)
  return !!plan && plan.taskIds!.every((t) => tasks[t]?.status === 'done')
}

/**
 * Lo que la tarea cambió en la carpeta del proyecto (instantáneas de antes y después): ver el diff de cada archivo,
 * pedir cambios al mismo agente o deshacerla aunque después se cambiaran otras cosas.
 */
function ChangesRow({ projectId, taskId }: { projectId: string; taskId: string }) {
  const task = useData((d) => d.tasks[taskId])
  const setText = useComposer((c) => c.setText)
  const focus = useComposer((c) => c.requestFocus)
  const [open, setOpen] = useState(false)
  const [set, setSet] = useState<TaskChangeSet | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const listId = useId()
  const ch = task?.changes
  if (!ch) return null
  const undone = !!ch.undoneAt
  const toggle = (): void => {
    const next = !open
    setOpen(next)
    if (next && !set && api) api.getTaskChanges(projectId, taskId).then(setSet, (e: Error) => setNote(e.message))
  }
  const undo = (): void => {
    if (!api || busy) return
    if (!window.confirm(t('¿Deshacer «{title}»? Sus {files} archivo{s} vuelven a como estaban antes; lo que se cambió después en otros archivos se queda.', { title: task.title, files: ch.files, s: ch.files === 1 ? '' : 's' }))) return
    setBusy(true)
    api
      .undoTask(projectId, taskId)
      .then(setNote, (e: Error) => setNote(e.message))
      .finally(() => setBusy(false))
  }
  const ask = (): void => {
    setText(t('Sobre «{title}»: ', { title: task.title }))
    focus()
  }
  const sendComments = (comments: LineComment[]): void => {
    setText(commentsMessage(t('Sobre «{title}», cambia esto:', { title: task.title }), comments))
    focus()
  }
  const pr = (): void => {
    if (!api?.taskPullRequest || busy) return
    setBusy(true)
    setNote(null)
    api
      .taskPullRequest(projectId, taskId)
      .then(
        (r) => {
          setNote(r.text)
          if (r.url) window.open(r.url, '_blank', 'noopener')
        },
        (e: Error) => setNote(e.message)
      )
      .finally(() => setBusy(false))
  }
  return (
    <div className={s.changes}>
      <div className={s.changesHead}>
        <button type="button" className={s.moreHead} aria-expanded={open} aria-controls={listId} onClick={toggle} title={t('Ver qué cambió en cada archivo')}>
          <FilePen size={13} aria-hidden="true" />
          <span>
            {undone ? t('Deshecha: ') : ''}
            {plural(ch.files, t('archivo cambiado'), t('archivos cambiados'))}
            {ch.isolated ? t(' (en una copia aparte, ya integrada)') : ''}
          </span>
          <DiffStat add={ch.add} del={ch.del} />
          <ChevronRight size={14} className={cx(s.toolsChev, open && s.toolsChevOpen)} aria-hidden="true" />
        </button>
        {/* Como en Claude (27 dic 2026): una línea corta con lo que cambió; los botones salen al abrirla, no
            debajo de cada respuesta. */}
        {!undone && open && (
          <>
            <button type="button" className={s.changesBtn} onClick={ask} title={t('Escribir al equipo qué cambiar de esta tarea')}>
              {t('Pedir cambios')}
            </button>
            <button type="button" className={s.changesBtn} onClick={undo} disabled={busy || task.status === 'running'} title={t('Volver a dejar sus archivos como estaban antes')}>
              {busy ? t('Deshaciendo…') : t('Deshacer')}
            </button>
            {api?.taskPullRequest && (
              <button type="button" className={s.changesBtn} onClick={pr} disabled={busy || task.status === 'running'} title={t('Subir solo los archivos de esta tarea a una rama nueva y abrir GitHub para crear el pull request (tu rama no se toca)')}>
                {t('Crear PR')}
              </button>
            )}
          </>
        )}
      </div>
      {!!ch.conflicts?.length && <p className={s.changesNote}>{t('Al integrar chocó con otra tarea en')} {ch.conflicts.join(', ')}.</p>}
      {note && <p className={s.changesNote}>{note}</p>}
      {open && (
        <div id={listId} className={s.changesBody}>
          {!set ? (
            <p className={s.changesNote}>{t('Cargando…')}</p>
          ) : (
            <>
              <ul className={s.changesFiles}>
                {set.files.map((f) => (
                  <li key={f.path}>
                    <span className={s.changesStatus}>{f.status === 'A' ? t('nuevo') : f.status === 'D' ? t('borrado') : t('cambiado')}</span>
                    <code>{f.path}</code>
                    {f.binary ? <span className={s.changesStatus}>{t('binario')}</span> : <DiffStat add={f.add} del={f.del} />}
                  </li>
                ))}
              </ul>
              {set.patch && (undone ? <CodeBlock text={set.patch} diff /> : <DiffReview patch={set.patch} onSend={sendComments} />)}
              {set.truncated && <p className={s.changesNote}>{t('El parche es muy largo: se muestra solo el principio.')}</p>}
            </>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * El diff de una tarea con comentarios por línea (como en GitHub): pulsas una línea, escribes qué cambiar y al final
 * «Enviar comentarios» los deja en el cuadro de texto, con el archivo y la línea, para mandarlos al equipo.
 */
export function DiffReview({ patch, onSend }: { patch: string; onSend: (c: LineComment[]) => void }) {
  const lines = useMemo(() => parseDiffLines(patch), [patch])
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [comments, setComments] = useState<Map<number, LineComment>>(new Map())
  const save = (i: number): void => {
    const l = lines[i]
    const next = new Map(comments)
    if (draft.trim() && l?.file && l.line) next.set(i, { file: l.file, line: l.line, code: l.text, text: draft.trim() })
    else next.delete(i)
    setComments(next)
    setEditing(null)
    setDraft('')
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>, i: number): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      save(i)
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      setEditing(null)
    }
  }
  return (
    <>
      <p className={s.changesNote}>{t('Pulsa una línea para comentarla.')}</p>
      <pre className={s.code}>
        {lines.map((l, i) => {
          const can = !!l.line && (l.kind === 'add' || l.kind === 'del' || l.kind === 'ctx')
          const cls = l.kind === 'add' ? s.codeAdd : l.kind === 'del' ? s.codeDel : l.kind === 'file' || l.kind === 'hunk' ? s.codeHead : undefined
          const c = comments.get(i)
          return (
            <span key={i} className={cx(cls, can && s.codeLine)}>
              {can ? (
                <span
                  role="button"
                  tabIndex={0}
                  title={t('Comentar la línea {line} de {file}', { line: l.line!, file: l.file! })}
                  onClick={() => {
                    setEditing(i)
                    setDraft(c?.text ?? '')
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setEditing(i)
                      setDraft(c?.text ?? '')
                    }
                  }}
                >
                  {l.text || ' '}
                </span>
              ) : (
                l.text
              )}
              {'\n'}
              {c && editing !== i && (
                <span className={s.lineComment}>
                  💬 {c.text}
                  {'\n'}
                </span>
              )}
              {editing === i && (
                <span className={s.lineCommentBox}>
                  <textarea
                    autoFocus
                    rows={2}
                    value={draft}
                    placeholder={t('Qué cambiar aquí (Intro para guardar)')}
                    aria-label={t('Comentario de la línea {line}', { line: l.line! })}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => onKey(e, i)}
                  />
                  <button type="button" className={s.changesBtn} onClick={() => save(i)}>
                    {draft.trim() ? t('Guardar') : t('Quitar')}
                  </button>
                </span>
              )}
            </span>
          )
        })}
      </pre>
      {comments.size > 0 && (
        <div className={s.changesHead}>
          <button type="button" className={s.changesBtn} onClick={() => onSend([...comments.values()])}>
            {comments.size === 1 ? t('Enviar 1 comentario al equipo') : t('Enviar {n} comentarios al equipo', { n: comments.size })}
          </button>
          <button type="button" className={s.changesBtn} onClick={() => setComments(new Map())}>
            {t('Descartar')}
          </button>
        </div>
      )}
    </>
  )
}

/** Lo que dice la última acción del menú de clic derecho del mensaje («Copiado», o el error). */
function MenuNote({ note }: { note: { text: string; error: boolean } | null }) {
  if (!note) return null
  return (
    <p className={s.ratingNote} role={note.error ? 'alert' : 'status'}>
      {note.text}
    </p>
  )
}

/** «Responder»: prepara el cuadro de texto para contestar a esta respuesta; lo que envíes va a este mismo agente. */
function ReplyButton({ m, agentId, name }: { m: ChatMessage; agentId: string; name: string }) {
  const current = useComposer((c) => c.replyTo?.messageId === m.id)
  const go = (): void => {
    const c = useComposer.getState()
    c.setReplyTo(current ? null : { messageId: m.id, agentId, name, excerpt: replyExcerpt(m.text) })
  }
  return (
    <button
      type="button"
      className={cx(s.ratingBtn, s.videoBtn, current && s.ratingOn)}
      title={t('Responder a {name}: lo que escribas le llega a él para que revise o continúe esta respuesta', { name })}
      aria-pressed={current}
      onClick={go}
    >
      <Reply size={14} aria-hidden="true" />
      <span>{t('Responder')}</span>
    </button>
  )
}

/**
 * v1.29.12: lo que el agente dio por hecho («Supuse: …»), aparte y en ámbar. «No era eso» prepara la respuesta a ese
 * mismo agente (como «Responder») con el principio ya escrito, para corregirle sin leer todo el resultado.
 */
function AssumedNote({ m, agentId, name, text }: { m: ChatMessage; agentId: string; name: string; text: string }) {
  const live = useCowork((st) => st.mode === 'live')
  const current = useComposer((c) => c.replyTo?.messageId === m.id)
  const fix = (): void => {
    const c = useComposer.getState()
    c.setReplyTo({ messageId: m.id, agentId, name, excerpt: replyExcerpt(m.text) })
    if (!c.text.trim()) c.setText(t('No era eso: '))
    c.requestFocus()
  }
  return (
    <div className={s.assumed} role="note" data-testid="assumed-note">
      <span className={s.assumedText}>
        <strong>{t('Supuse:')}</strong> {text}
      </span>
      {live && (
        <button
          type="button"
          className={cx(s.ratingBtn, s.videoBtn, current && s.ratingOn)}
          title={t('Corregir a {name}: lo que escribas le llega a él para que lo rehaga', { name })}
          onClick={fix}
        >
          <span>{t('No era eso')}</span>
        </button>
      )}
    </div>
  )
}

/** «Escuchar»: lee en voz alta solo este mensaje con la voz de leer el chat (Ajustes); pulsarlo otra vez lo calla. */
function ListenButton({ m }: { m: ChatMessage }) {
  const mine = useReadAloud((r) => r.speaking === m.id)
  const loading = useReadAloud((r) => r.speaking === m.id && r.loading)
  const [asked, setAsked] = useState(false)
  const error = useReadAloud((r) => (asked && !r.speaking ? r.error : null))
  const go = (): void => {
    setAsked(true)
    toggleListen(m.id, m.text ?? '')
  }
  const title = mine
    ? t('Leyendo este mensaje… pulsa para callarlo')
    : error
      ? t('No se pudo leer: {error}', { error })
      : t('Escuchar este mensaje en voz alta (la voz se elige en Ajustes)')
  return (
    <button type="button" className={cx(s.ratingBtn, s.videoBtn, mine && s.ratingOn)} title={title} aria-pressed={mine} onClick={go}>
      {loading ? <LoaderCircle size={14} aria-hidden="true" className={u.spin} /> : mine ? <Square size={12} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
      <span>{mine ? t('Parar') : t('Escuchar')}</span>
    </button>
  )
}

/** 👍/👎 bajo un resultado: lo que mide si el trabajo te sirvió (va al registro de consumo y a la ficha del agente). */
function RatingRow({ m, reply, listen = false }: { m: ChatMessage; reply?: { agentId: string; name: string }; listen?: boolean }) {
  // Responde al instante (umbral de Doherty, menos de 400 ms): se marca ya y se guarda detrás; si no se pudo guardar,
  // vuelve a como estaba. `undefined` = lo que diga el mensaje.
  const [mine, setMine] = useState<MessageRating | null | undefined>(undefined)
  const rating = mine === undefined ? (m.rating ?? null) : mine
  useEffect(() => setMine(undefined), [m.rating])
  const rate = (r: MessageRating, el: HTMLElement): void => {
    const a = api
    if (!a) return
    const next = rating === r ? null : r
    setMine(next)
    if (next) pulseOk(el)
    a.rateMessage(m.projectId, m.id, next).catch(() => setMine(undefined))
  }
  const btn = (r: MessageRating, Icon: typeof ThumbsUp, label: string) => (
    <button
      type="button"
      className={cx(s.ratingBtn, rating === r && s.ratingOn)}
      aria-label={label}
      aria-pressed={rating === r}
      title={label}
      onClick={(e) => rate(r, e.currentTarget)}
    >
      <Icon size={14} />
    </button>
  )
  return (
    <div className={s.rating} aria-label={t('¿Te sirvió este resultado?')}>
      {btn('up', ThumbsUp, t('Me sirvió'))}
      {btn('down', ThumbsDown, t('No me sirvió'))}
      {reply && <ReplyButton m={m} agentId={reply.agentId} name={reply.name} />}
      {listen && <ListenButton m={m} />}
      {rating && <span className={s.ratingNote}>{rating === 'up' ? t('Te sirvió: lo tendrá en cuenta el coordinador.') : t('No te sirvió: lo tendrá en cuenta el coordinador.')}</span>}
    </div>
  )
}

// ---------- Lo que cuenta un agente mientras trabaja ----------

const WORK_STATE: Record<TaskWork['status'], string> = { running: t('Trabajando'), done: t('Hecha'), failed: t('No pudo hacerla'), stopped: t('Detenida'), blocked: t('Bloqueada: te necesita') }

const TOOL_ICON: Record<TraceTool, typeof Wrench> = {
  command: SquareTerminal,
  edit: FilePen,
  write: FilePlus,
  read: FileText,
  search: Search,
  web: Globe,
  todo: Wrench,
  agent: Bot,
  other: Wrench
}

// El registro completo de la tarea se pide una sola vez aunque se desplieguen varias herramientas a la vez.
const traceCache = new Map<string, { at: number; list: Promise<TraceEntry[]> }>()
function loadTrace(taskId: string): Promise<TraceEntry[]> {
  const hit = traceCache.get(taskId)
  if (hit && Date.now() - hit.at < 1500) return hit.list
  const list = api ? api.getTaskTrace(taskId) : Promise.resolve([] as TraceEntry[])
  traceCache.set(taskId, { at: Date.now(), list })
  list.catch(() => traceCache.delete(taskId))
  return list
}

/** Pasos de la lista que se ven sin desplegar («Mostrar 3 más»), como en Claude. */
const TODO_SHOWN = 5

/**
 * Su tarea como la enseña Claude en un hilo (27 dic 2026): lo que dice que va a hacer y lo que va haciendo, con
 * las herramientas en una línea que se despliega; una sola lista de pasos que se va tachando; y al pie «Claude está
 * trabajando». Sin tarjeta, etapas ni reloj. Al terminar queda la frase del principio, la lista y todo lo demás en
 * una línea («Ejecutó 6 comandos y creó un archivo ›»).
 */
function WorkBlock({ messageId, projectId, work, name }: { messageId: string; projectId: string; work: TaskWork; name: string }) {
  const reduced = useCowork((st) => st.reducedEffects)
  const task = useData((d) => d.tasks[work.taskId])
  const openTrace = useCowork((st) => st.openTrace)
  const [open, setOpen] = useState(false)
  const listId = useId()
  // Solo sigue «trabajando» si la tarea sigue en marcha (tras reiniciar la app, ya no).
  const live = work.status === 'running' && task?.status === 'running'
  // Cerrado pero la tarea vuelve a la cola (a corregir lo que vio el verificador): no está detenida, espera.
  const queued = work.status === 'stopped' && (task?.status === 'pending' || task?.status === 'blocked')
  // Trabajando o terminada bien no lleva etiqueta: lo dicen el pie y la lista tachada.
  const state = work.status === 'running' ? (live ? null : t('Detenida')) : queued ? t('En cola') : work.status === 'done' ? null : WORK_STATE[work.status]
  const totals = work.totals
  const decide = useDecides(work.taskId)
  // Su lista de pasos; si el agente no escribió ninguna, la tarea es el único paso.
  // Terminada bien: el paso que quedó «en curso» (el agente no volvió a escribir su lista) ya está hecho.
  const own = work.status === 'done' ? work.todo?.map((x): WorkTodo => (x.state === 'active' ? { ...x, state: 'done' } : x)) : work.todo
  const todo: WorkTodo[] = own?.length ? own : [{ text: work.title, state: work.status === 'done' ? 'done' : live ? 'active' : 'pending' }]
  // Mientras trabaja se ve todo lo que cuenta; al terminar, la frase del principio y el resto en una línea.
  const intro = !work.hidden && work.steps[0]?.kind === 'note' ? work.steps[0] : undefined
  const rest = live ? [] : intro ? work.steps.slice(1) : work.steps
  const shown = live ? work.steps : intro ? [intro] : []
  // Al terminar bien mientras la mirabas: un destello verde una vez (no al abrir un chat ya terminado).
  const wasLive = useRef(live)
  const [celebrate, setCelebrate] = useState(false)
  useEffect(() => {
    if (wasLive.current && !live && work.status === 'done' && !reduced) {
      setCelebrate(true)
      const id = window.setTimeout(() => setCelebrate(false), 1800)
      wasLive.current = live
      return () => window.clearTimeout(id)
    }
    wasLive.current = live
  }, [live, work.status, reduced])

  const step = (st: WorkStep, i: number): ReactNode =>
    st.kind === 'note' ? (
      <Note key={i} messageId={messageId} text={st.text} />
    ) : st.kind === 'files' ? (
      <FilesStep key={i} projectId={projectId} files={st.files} />
    ) : (
      <ToolsStep key={i} taskId={work.taskId} step={st} />
    )
  const hiddenRow = !!work.hidden && (
    <li>
      <button type="button" className={s.stepsHidden} onClick={() => openTrace(work.taskId)}>
        {plural(work.hidden, t('paso anterior'), t('pasos anteriores'))}
        {t(': ver todo')}
      </button>
    </li>
  )

  return (
    <div className={cx(s.work, celebrate && s.workCelebrate)} data-testid="trabajo">
      {(shown.length > 0 || (live && hiddenRow)) && (
        <ol className={s.flow}>
          {live && hiddenRow}
          {shown.map(step)}
        </ol>
      )}
      <TodoList items={todo} live={live} haz={work.status === 'failed' ? 'falla' : decide ? 'espera' : live ? 'trabaja' : null} />
      {!live && (rest.length > 0 || !!work.hidden) && (
        <button type="button" className={s.moreHead} aria-expanded={open} aria-controls={listId} onClick={() => setOpen((o) => !o)}>
          <span>{totals?.summary ?? plural(rest.length + (work.hidden ?? 0), t('paso'), t('pasos'))}</span>
          {!!totals?.failed && <span className={s.toolsFailed}>· {totals.failed} {t('con error')}</span>}
          <DiffStat add={totals?.add} del={totals?.del} />
          <ChevronRight size={14} className={cx(s.toolsChev, open && s.toolsChevOpen)} aria-hidden="true" />
        </button>
      )}
      {!live && open && (
        <ol id={listId} className={s.flow}>
          {hiddenRow}
          {rest.map(step)}
        </ol>
      )}
      {state && <p className={cx(s.workState, work.status === 'failed' && s.workFailed, work.status === 'blocked' && s.workBlocked)}>{state}</p>}
      {live && task && <LiveFoot task={task} name={name} />}
      {!live && (
        <div className={s.workLinks}>
          <button type="button" className={s.stepsHidden} onClick={() => openTrace(work.taskId)}>
            {t('Abrir el registro completo')}
          </button>
          {task && <TerminalHandoff projectId={projectId} task={task} />}
        </div>
      )}
    </div>
  )
}

/**
 * La lista de pasos del agente, como la de Claude: lo hecho tachado, lo que hace ahora con un círculo que gira y lo que
 * falta en un círculo vacío. Se ven cinco alrededor del paso de ahora; el resto, con «Mostrar N más».
 */
function TodoList({ items, live, haz }: { items: WorkTodo[]; live: boolean; haz: EstadoHaz | null }) {
  const [all, setAll] = useState(false)
  const id = useId()
  const now = items.findIndex((x) => x.state === 'active')
  const pivot = now >= 0 ? now : Math.max(0, items.findIndex((x) => x.state === 'pending'))
  const start = Math.max(0, Math.min(pivot - 2, items.length - TODO_SHOWN))
  const shown = all ? items : items.slice(start, start + TODO_SHOWN)
  const more = items.length - shown.length
  return (
    <div className={s.todo}>
      <HazDeTrabajo estado={haz} />
      <ul id={id} className={s.todoList} aria-label={t('Lista de pasos')}>
        {shown.map((x, i) => (
          <li key={`${i}-${x.text}`} className={cx(s.todoItem, x.state === 'done' && s.todoDone, x.state === 'active' && s.todoNow)}>
            {x.state === 'done' ? (
              <CircleCheck size={17} className={s.todoIcon} aria-label={t('Hecho')} />
            ) : x.state === 'active' && live ? (
              <LoaderCircle size={17} className={cx(s.todoIcon, s.todoSpin, u.spin)} aria-label={t('En curso')} />
            ) : (
              <Circle size={17} className={s.todoIcon} aria-label={x.state === 'active' ? t('En curso') : t('Por hacer')} />
            )}
            <span className={s.todoText}>{x.state === 'done' ? <s>{x.text}</s> : x.text}</span>
          </li>
        ))}
      </ul>
      {(more > 0 || all) && items.length > TODO_SHOWN && (
        <button type="button" className={s.todoMore} aria-expanded={all} aria-controls={id} onClick={() => setAll((v) => !v)}>
          {all ? t('Mostrar menos') : t('Mostrar {n} más', { n: more })}
        </button>
      )}
    </div>
  )
}

/**
 * «Seguir en el terminal» (idea de Orca): abre una ventana de terminal con el programa del agente (Claude Code o Codex)
 * retomando la sesión de esta tarea. Al volver al chat, lo siguiente que haga ese agente aquí sigue esa misma sesión.
 */
function TerminalHandoff({ projectId, task }: { projectId: string; task: Task }) {
  const agents = useCowork((st) => st.config.agents)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const ownerId = task.agentId?.includes('-becario-') ? task.agentId.slice(0, task.agentId.indexOf('-becario-')) : task.agentId
  const provider = agents.find((a) => a.id === ownerId)?.provider
  if (!api?.openAgentTerminal || (isWeb && !isEscritorio) || (provider !== 'claude' && provider !== 'codex') || task.status === 'running') return null
  const open = (): void => {
    if (busy) return
    setBusy(true)
    api!
      .openAgentTerminal!(projectId, task.id)
      .then((r) => setNote(r.text), (e: Error) => setNote(e.message))
      .finally(() => setBusy(false))
  }
  return (
    <span className={s.handoff}>
      <button type="button" className={s.stepsHidden} onClick={open} disabled={busy} title={t('Abre una ventana de terminal con la misma sesión del agente para seguir tú a mano; al volver, el chat continúa esa sesión')}>
        <SquareTerminal size={13} aria-hidden="true" /> {busy ? t('Abriendo…') : t('Seguir en el terminal')}
      </button>
      {note && <span className={s.changesNote}>{note}</span>}
    </span>
  )
}

/** «+393 −7»: las líneas que añade y quita. */
function DiffStat({ add, del }: { add?: number; del?: number }) {
  if (!add && !del) return null
  return (
    <span className={s.diffStat} aria-label={t('{add} líneas añadidas y {del} quitadas', { add: add ?? 0, del: del ?? 0 })}>
      <span className={s.statAdd}>+{add ?? 0}</span>
      <span className={s.statDel}>−{del ?? 0}</span>
    </span>
  )
}

/** El texto de un agente: si acaba de llegar y suena su voz, se escribe letra a letra a su ritmo. */
function RevealedText({ m }: { m: ChatMessage }) {
  // Mientras llega, el bloque de preguntas no se ve (al terminar sale como tarjeta).
  const raw = m.streaming && m.text.includes('```') ? hideQuestionsBlock(m.text) : m.text
  // Lo que supuso al terminar una tarea sale aparte (AssumedNote).
  const text = m.work?.status === 'done' && !m.streaming && assumptionOf(raw) ? withoutAssumption(raw) : raw
  const { shown, revealing } = useRevealed(revealKey(m.id), text)
  const typing = !!m.streaming || revealing
  return <MarkdownView text={shown} className={cx(typing && s.streaming)} />
}

/** Una frase de lo que cuenta mientras trabaja, escrita al ritmo de su voz. */
function Note({ messageId, text }: { messageId: string; text: string }) {
  const { shown, revealing } = useRevealed(revealKey(messageId, text.trim()), text)
  return (
    <li className={s.note}>
      <MarkdownView text={shown} className={cx(revealing && s.streaming)} />
    </li>
  )
}

/** Lo que el agente acaba de crear o abrir mientras trabaja: las imágenes, para ver por dónde va; y los documentos. */
function FilesStep({ projectId, files }: { projectId: string; files: WorkFile[] }) {
  const images = files.filter((f) => f.image)
  const docs = files.filter((f) => !f.image)
  const openPreview = useCowork((st) => st.openPreview)
  // Se abren en el panel de vista previa y se recorren con ‹ › en el orden en que se ven.
  const ordered = [...images, ...docs]
  const open = (f: WorkFile): void => openPreview(ordered.map((x) => fromWorkFile(x, projectId)), ordered.indexOf(f))
  return (
    <li className={s.filesStep}>
      {images.length > 0 && (
        <div className={s.stepThumbs}>
          {images.map((f) => (
            <button key={f.relPath} type="button" className={s.stepThumb} title={t('Ver {name}', { name: f.name })} onClick={() => open(f)}>
              <img src={projectFileUrl(projectId, f.relPath, isWeb)} alt={f.name} loading="lazy" />
              <span>{f.name}</span>
            </button>
          ))}
        </div>
      )}
      {docs.length > 0 && (
        <div className={s.docChips}>
          {docs.map((f) => (
            <button key={f.relPath} type="button" className={s.docChip} title={t('Ver {name} ({size})', { name: f.name, size: fileSize(f.size) })} onClick={() => open(f)}>
              <FileTypeIcon name={f.name} size={13} />
              <span>{f.name}</span>
            </button>
          ))}
        </div>
      )}
    </li>
  )
}

/** Un grupo de herramientas en una línea; al desplegarlo, cada una, y cada una se despliega para ver su detalle. */
function ToolsStep({ taskId, step }: { taskId: string; step: Extract<WorkStep, { kind: 'tools' }> }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <li className={s.tools}>
      <button type="button" className={s.toolsHead} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <Wrench size={13} aria-hidden="true" />
        <span>{step.summary}</span>
        {!!step.failed && <span className={s.toolsFailed}>· {plural(step.failed, t('con error'), t('con error'))}</span>}
        <DiffStat add={step.add} del={step.del} />
        <ChevronRight size={14} className={cx(s.toolsChev, open && s.toolsChevOpen)} aria-hidden="true" />
      </button>
      {open && (
        <ul id={id} className={s.toolItems}>
          {step.items.map((item, i) => (
            <ToolRow key={i} taskId={taskId} title={item} info={step.refs?.[i]} />
          ))}
          {!!step.more && <li className={s.itemMore}>{t('y {n} más (en el registro completo)', { n: step.more })}</li>}
        </ul>
      )}
    </li>
  )
}

/** Una herramienta: su línea y, al pulsarla, el comando, los cambios o el resultado. */
function ToolRow({ taskId, title, info }: { taskId: string; title: string; info?: WorkToolRef }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const Icon = TOOL_ICON[info?.tool ?? 'other']
  const head = (
    <>
      <Icon size={13} aria-hidden="true" className={s.itemIcon} />
      <span className={cx(s.itemTitle, info?.tool === 'command' && s.itemMono)}>{title}</span>
      {info?.ok === true && <CircleCheck size={13} aria-label={t('Bien')} className={s.itemOk} />}
      {info?.ok === false && <CircleX size={13} aria-label={t('Con error')} className={s.itemBad} />}
      <DiffStat add={info?.add} del={info?.del} />
    </>
  )
  // Sin su id (mensajes de antes de esta versión) no hay detalle que pedir.
  if (!info) {
    return (
      <li className={s.toolItem}>
        <div className={s.itemHead}>{head}</div>
      </li>
    )
  }
  return (
    <li className={s.toolItem}>
      <button type="button" className={s.itemHead} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {head}
        <ChevronRight size={13} className={cx(s.toolsChev, open && s.toolsChevOpen)} aria-hidden="true" />
      </button>
      {open && <ToolDetail id={id} taskId={taskId} info={info} />}
    </li>
  )
}

/** El detalle de una herramienta: se pide al registro de la tarea al desplegarla (y otra vez cuando llega su resultado). */
function ToolDetail({ id, taskId, info }: { id: string; taskId: string; info: WorkToolRef }) {
  const [entry, setEntry] = useState<TraceEntry | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    loadTrace(taskId).then(
      (list) => alive && setEntry(list.find((e) => e.id === info.id) ?? null),
      () => alive && setEntry(null)
    )
    return () => {
      alive = false
    }
  }, [taskId, info.id, info.ok])
  return (
    <div id={id} className={s.itemBody}>
      {entry === undefined ? (
        <p className={s.itemNote}>{t('Cargando…')}</p>
      ) : !entry || (!entry.body && !entry.output) ? (
        <p className={s.itemNote}>{info.ok === undefined ? t('En marcha…') : t('Este paso no tiene más detalle.')}</p>
      ) : (
        <>
          {entry.body && <CodeBlock text={info.tool === 'command' ? `$ ${entry.body}` : entry.body} diff={info.tool === 'edit'} />}
          {entry.output && (
            <>
              <span className={s.outLabel}>{t('Resultado')}</span>
              <pre className={cx(s.code, entry.ok === false && s.codeBad)}>{entry.output}</pre>
            </>
          )}
        </>
      )}
    </div>
  )
}

/** Código o texto tal cual; en las ediciones, las líneas añadidas y quitadas con color. */
function CodeBlock({ text, diff }: { text: string; diff?: boolean }) {
  if (!diff) return <pre className={s.code}>{text}</pre>
  return (
    <pre className={s.code}>
      {text.split('\n').map((line, i) => (
        <span key={i} className={line.startsWith('+ ') ? s.codeAdd : line.startsWith('- ') ? s.codeDel : undefined}>
          {line}
          {'\n'}
        </span>
      ))}
    </pre>
  )
}

/**
 * El pie mientras trabaja, como en Claude: «Claude está trabajando» con su carga de puntos. Si lleva un rato callado
 * (pensando o escribiendo un archivo largo de una vez), lo dice con el tiempo: así no parece atascado.
 */
function LiveFoot({ task, name }: { task: Task; name: string }) {
  const runtime = useData((d) => d.runtimes[task.agentId])
  const now = useNow(1000)
  const quiet = quietText(quietFor(runtime, now), actionLabel(task))
  const decide = useDecides(task.id)
  // Ya entregó y otro agente lo revisa: lo dice el pie.
  const text = decide ? t('{name} espera tu decisión', { name }) : task.phase === 'verify' ? t('Revisando el trabajo de {name}', { name }) : t('{name} está trabajando', { name })
  return (
    <p className={s.liveLine}>
      <TypingDots estado={estadoDeTarea(task, decide)} />
      <span>
        {text}
        {quiet && !decide && ` · ${quiet}`}
      </span>
    </p>
  )
}

/** Si esa tarea está parada hasta que decidas tú (un permiso, una pregunta, una clave…). */
function useDecides(taskId: string): boolean {
  return useCowork((st) => tareasQueEsperan(st.inbox).has(taskId))
}

/** Los puntos mientras no hay texto: si el mensaje es de una tarea, dicen lo mismo que su pie. */
function PuntosDeMensaje({ taskId }: { taskId?: string }) {
  const task = useData((d) => (taskId ? d.tasks[taskId] : undefined))
  const decide = useDecides(taskId ?? '')
  return <TypingDots estado={estadoDeTarea(task, decide)} />
}

/** Una carga de puntos con el movimiento de lo que hace el agente (trabaja, busca o espera tu decisión) y su color. */
function TypingDots({ estado = 'trabaja' }: { estado?: EstadoAgente }) {
  return (
    <span className={s.typing} role="status">
      <DotMatrix pattern={PUNTOS[estado]} color={estado === 'decide' ? 'var(--warn)' : undefined} />
      <span className="sr-only">{t('Escribiendo…')}</span>
    </span>
  )
}

// ---------- Plan propuesto (espera tu visto bueno) ----------

const DIFFICULTY_LABEL: Record<string, string> = { easy: t('fácil'), medium: 'normal', hard: t('difícil') }

/** El plan que propone el coordinador: qué hará cada agente. Nada empieza hasta que lo apruebes. */
function ProposalBlock({ m, proposal }: { m: ChatMessage; proposal: PlanProposal }) {
  const lookup = useAgentLookup()
  const live = useCowork((st) => st.mode === 'live')
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pending = proposal.status === 'pending'
  const canAct = !!api && live && pending
  const agents = new Set(proposal.tasks.map((task) => task.agentId)).size
  const index = new Map(proposal.tasks.map((task, i) => [task.key, i + 1]))

  function act(kind: 'approve' | 'reject'): void {
    const a = api
    if (!a || busy) return
    setBusy(kind)
    setError(null)
    const call = kind === 'approve' ? a.approvePlan(m.projectId, m.id) : a.rejectPlan(m.projectId, m.id)
    call.then(
      () => setBusy(null),
      (e) => {
        setBusy(null)
        setError(errorText(e))
      }
    )
  }

  const tasks = (
    <ol className={s.proposalTasks} aria-label={t('Tareas propuestas')}>
      {proposal.tasks.map((task, i) => {
        const after = task.dependsOn.map((k) => index.get(k)).filter((x): x is number => !!x)
        return (
          <li key={task.key}>
            <details className={s.proposalTask}>
              <summary>
                <span className={s.proposalNum}>{i + 1}</span>
                <AgentPill look={lookup(task.agentId)} size="sm" />
                <span className={s.proposalTitle}>{task.title}</span>
                {after.length > 0 && <span className={s.proposalAfter}>{t('tras')} {after.join(', ')}</span>}
              </summary>
              <div className={s.proposalDetail}>
                <MarkdownView text={task.description} />
                <p className={s.proposalMeta}>
                  {t('Dificultad')} {DIFFICULTY_LABEL[task.difficulty] ?? task.difficulty}
                  {task.acceptance && <> {t('· Hecha cuando:')} {task.acceptance}</>}
                </p>
              </div>
            </details>
          </li>
        )
      })}
    </ol>
  )

  return (
    <div className={cx(s.proposal, !pending && s.proposalClosed)}>
      <HazDeTrabajo estado={pending ? 'espera' : null} />
      <div className={s.planHead}>
        <span className={s.planIcon} aria-hidden="true">
          {pending ? <ListChecks size={18} /> : proposal.status === 'revised' ? <PenLine size={18} /> : <X size={18} />}
        </span>
        <div className={s.planInfo}>
          <span className={s.planTitle}>
            {pending ? t('Plan propuesto: espera tu visto bueno') : proposal.status === 'revised' ? t('Plan cambiado por tu respuesta') : t('Plan descartado')}
          </span>
          <span className={s.planSub}>
            {plural(agents, t('agente'), t('agentes'))} · {plural(proposal.tasks.length, t('tarea'), t('tareas'))}
          </span>
        </div>
      </div>
      {pending ? (
        <>
          {tasks}
          {proposal.contract && (
            <details className={s.contract}>
              <summary>{t('Contrato común del equipo')}</summary>
              <MarkdownView text={proposal.contract} />
            </details>
          )}
          <div className={s.proposalActions}>
            <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!canAct || !!busy} onClick={() => act('approve')}>
              {busy === 'approve' ? <LoaderCircle size={14} aria-hidden="true" className={u.spin} /> : <Play size={14} aria-hidden="true" />}
              {t('Aprobar y empezar')}
            </button>
            <button type="button" className={u.btn} disabled={!canAct || !!busy} onClick={() => act('reject')}>
              {busy === 'reject' && <LoaderCircle size={14} aria-hidden="true" className={u.spin} />}
              {t('Descartar')}
            </button>
            <span className={s.proposalHint}>{t('¿Algo no encaja? Escríbele en el chat qué cambiar.')}</span>
          </div>
          {error && (
            <p className={s.resumeError} role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <details className={s.contract}>
          <summary>{t('Ver el plan')}</summary>
          {tasks}
        </details>
      )}
    </div>
  )
}

/** Rutina que propone Hermes: se crea con un toque, se cambia en el cuadro de texto («/rutina …») o se descarta. */
const PERMISSION_DONE: Record<PermissionAnswer, string> = {
  deny: t('Denegado'),
  once: t('Permitido una vez'),
  session: t('Permitido en esta sesión'),
  always: t('Permitido siempre')
}

/**
 * Un agente pide permiso (modo «Preguntarme antes») y espera: Denegar, Permitir una vez o Permitir siempre en esta
 * sesión. Son los mismos botones que el aviso de «Te necesita» (contestar en un sitio cierra el otro).
 */
function PermissionBlock({ permission }: { permission: ChatPermission }) {
  const live = useCowork((st) => st.mode === 'live')
  const [busy, setBusy] = useState<PermissionAnswer | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (permission.state !== 'pending') {
    return (
      <p className={cx(s.permissionDone, permission.state === 'deny' && s.permissionDenied)}>
        {permission.state === 'deny' ? <X size={14} aria-hidden="true" /> : <CircleCheck size={14} aria-hidden="true" />}
        {PERMISSION_DONE[permission.state]}
      </p>
    )
  }
  const canAct = !!api && live && !busy
  function act(answer: PermissionAnswer): void {
    const a = api
    if (!a || busy) return
    setBusy(answer)
    setError(null)
    a.actInbox(permission.inboxId, `perm-${answer}`).then(
      () => setBusy(null),
      (e) => {
        setBusy(null)
        setError(errorText(e))
      }
    )
  }
  const spin = (a: PermissionAnswer) => busy === a && <LoaderCircle size={14} aria-hidden="true" className={u.spin} />
  return (
    <div className={s.proposalActions} role="group" aria-label={t('Permiso')}>
      <button type="button" className={u.btn} disabled={!canAct} onClick={() => act('deny')}>
        {spin('deny')}
        {t('Denegar')}
      </button>
      <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!canAct} onClick={() => act('once')}>
        {spin('once')}
        {t('Permitir una vez')}
      </button>
      {!permission.onlyOnce && (
        <button type="button" className={u.btn} disabled={!canAct} onClick={() => act('session')}>
          {spin('session')}
          {t('Permitir siempre en esta sesión')}
        </button>
      )}
      {permission.project && (
        <button type="button" className={u.btn} disabled={!canAct} onClick={() => act('always')} title={t('Queda como regla fija de este proyecto. Se quita en Ajustes → Agentes.')}>
          {spin('always')}
          {t('Permitir siempre en este proyecto')}
        </button>
      )}
      {permission.always && !permission.onlyOnce && (
        <button type="button" className={u.btn} disabled={!canAct} onClick={() => act('always')} title={t('No vuelve a preguntarlo, ni al reiniciar kywai. Se olvida en Ajustes → Agentes.')}>
          {spin('always')}
          {t('Permitir siempre')}
        </button>
      )}
      {error && <span className={s.permissionError}>{error}</span>}
    </div>
  )
}

/**
 * Preguntas del agente con opciones, como la tarjeta de preguntas de Claude: una cada vez («1 de 3», con ‹ ›), las
 * opciones numeradas con su explicación, la que el agente cree mejor marcada «Recomendada» y, siempre al final, un
 * campo para escribir tu propia respuesta u «Omitir». Al contestar la última, todo vuelve al agente que preguntó (o al
 * coordinador). Con la ✕ se pliega sin contestar; contestadas, queda el resumen.
 */
/**
 * Las preguntas con las que te espera un hilo, en su aviso del chat principal (como en Claude): contestas aquí y la
 * respuesta va al hilo que preguntó. Plegadas con tus respuestas una vez contestadas (aquí o en el hilo).
 */
function HiloAskCards({ projectId, items }: { projectId: string; items: NonNullable<ChatMessage['hilos']> }) {
  const hilos = useHilos(items.some((h) => h.ask && !h.ask.questions.answered) ? projectId : undefined)
  // Sin contestar, solo si el hilo sigue ahí y sin resolver: a uno borrado o cerrado no se le contesta.
  const asks = items
    .filter((h): h is typeof h & { ask: HiloAsk } => !!h.ask?.questions.items.length)
    .map((h) => ({ h, c: hilos.find((x) => x.id === h.conversationId) }))
    .filter(({ h, c }) => !!h.ask.questions.answered || (!!c && c.hilo?.state !== 'resuelto'))
  if (!asks.length) return null
  return (
    <>
      {asks.map(({ h, c }) => (
        <QuestionsBlock key={h.ask.messageId} m={{ id: h.ask.messageId, projectId }} questions={h.ask.questions} name={t('El hilo «{title}»', { title: c?.title ?? t('Hilo') })} conversationId={h.conversationId} />
      ))}
    </>
  )
}

function QuestionsBlock({ m, questions, name, conversationId }: { m: Pick<ChatMessage, 'id' | 'projectId'>; questions: ChatQuestions; name: string; conversationId?: string }) {
  const live = useCowork((st) => st.mode === 'live')
  const items = questions.items
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<(AgentQuestionAnswer | undefined)[]>(() => items.map(() => undefined))
  const [draft, setDraft] = useState('')
  const [closed, setClosed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  // Pregunta de varias: las marcadas de la pregunta abierta (se guardan al pasar con «Siguiente»).
  const [picked, setPicked] = useState<number[]>([])
  const done = questions.answered

  if (done) {
    return (
      <div className={s.questionsDone} role="group" aria-label={t('Tus respuestas')}>
        <p className={s.permissionDone}>
          <CircleCheck size={14} aria-hidden="true" />
          {t('Contestado')}
        </p>
        <ol className={s.questionsSummary}>
          {items.map((q, i) => (
            <li key={i}>
              <span className={s.questionsSummaryQ}>{q.question}</span>
              <span className={s.questionsSummaryA}>{answerLine(q, done.answers[i]) || t('Omitida')}</span>
            </li>
          ))}
        </ol>
      </div>
    )
  }

  if (closed) {
    return (
      <div className={s.proposalActions}>
        <button type="button" className={u.btn} onClick={() => setClosed(false)}>
          <MessageCircleQuestion size={14} aria-hidden="true" />
          {items.length === 1 ? t('Contestar la pregunta') : t('Contestar las {n} preguntas', { n: items.length })}
        </button>
      </div>
    )
  }

  const q = items[Math.min(index, items.length - 1)]
  const current = answers[index]
  const canAct = !!api && live && !busy
  const isLast = answers.every((x, i) => i === index || !!x)

  function submit(all: (AgentQuestionAnswer | undefined)[]): void {
    const a = api
    if (!a) return
    setBusy(true)
    setError(null)
    a.sendMessage({ projectId: m.projectId, text: '', filePaths: [], ...(conversationId ? { conversationId } : paneTarget()), answers: { messageId: m.id, answers: all.map((x) => x ?? { skipped: true }) } }).then(
      () => setBusy(false),
      (e) => {
        setBusy(false)
        setError(errorText(e))
      }
    )
  }

  function answer(value: AgentQuestionAnswer): void {
    if (!canAct) return
    const next = answers.slice()
    next[index] = value
    setAnswers(next)
    // La siguiente sin contestar; si no queda ninguna, se envía todo.
    const after = next.findIndex((x, i) => i > index && !x)
    const before = next.findIndex((x) => !x)
    const go = after >= 0 ? after : before
    if (go >= 0) {
      setIndex(go)
      setDraft(next[go]?.text ?? '')
      setPicked(next[go]?.choices ?? [])
      cardRef.current?.focus()
    } else submit(next)
  }

  function typed(): void {
    const text = draft.trim()
    if (q.multiple) {
      if (picked.length || text) answer({ ...(picked.length ? { choices: [...picked].sort((a, b) => a - b) } : {}), ...(text ? { text } : {}) })
    } else if (text) answer({ text })
  }

  function choose(i: number): void {
    if (!q.multiple) return answer({ choice: i })
    if (canAct) setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))
  }

  function move(to: number): void {
    const i = Math.max(0, Math.min(items.length - 1, to))
    setIndex(i)
    setDraft(answers[i]?.text ?? '')
    setPicked(answers[i]?.choices ?? [])
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.target instanceof HTMLInputElement) return
    const n = Number(e.key)
    if (Number.isInteger(n) && n >= 1 && n <= q.options.length) {
      e.preventDefault()
      choose(n - 1)
    } else if (e.key === 'ArrowLeft' && index > 0) move(index - 1)
    else if (e.key === 'ArrowRight' && index < items.length - 1) move(index + 1)
  }

  return (
    <div ref={cardRef} className={s.questions} role="group" aria-label={t('{name} te pregunta', { name })} tabIndex={-1} onKeyDown={onKey}>
      <div className={s.questionsHead}>
        <div className={s.questionsTitleBox}>
          <p className={s.questionsTitle}>{q.question}</p>
          {q.multiple && <p className={s.questionsHint}>{t('Puedes elegir varias')}</p>}
        </div>
        {items.length > 1 && (
          <div className={s.questionsPager}>
            <button type="button" className={s.questionsNav} disabled={index === 0} onClick={() => move(index - 1)} aria-label={t('Pregunta anterior')}>
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <span>{t('{i} de {n}', { i: index + 1, n: items.length })}</span>
            <button type="button" className={s.questionsNav} disabled={index === items.length - 1} onClick={() => move(index + 1)} aria-label={t('Pregunta siguiente')}>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        <button type="button" className={s.questionsNav} onClick={() => setClosed(true)} aria-label={t('Cerrar sin contestar')} title={t('Cerrar sin contestar')}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <ol className={s.questionsList}>
        {q.options.map((op, i) => (
          <li key={i}>
            <button
              type="button"
              className={cx(s.questionsOption, (q.multiple ? picked.includes(i) : current?.choice === i) && s.questionsChosen)}
              disabled={!canAct}
              onClick={() => choose(i)}
              {...(q.multiple ? { role: 'checkbox', 'aria-checked': picked.includes(i) } : {})}
            >
              <span className={cx(s.questionsNum, q.multiple && picked.includes(i) && s.questionsNumOn)}>
                {q.multiple && picked.includes(i) ? <CircleCheck size={15} aria-hidden="true" /> : i + 1}
              </span>
              <span className={s.questionsText}>
                <span className={s.questionsLabel}>
                  {op.label}
                  {op.recommended && <span className={s.questionsRec}>{t('Recomendada')}</span>}
                </span>
                {op.detail && <span className={s.questionsDetail}>{op.detail}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className={s.questionsOther}>
        <span className={s.questionsNum} aria-hidden="true">
          <PenLine size={14} />
        </span>
        <input
          ref={inputRef}
          className={s.questionsInput}
          value={draft}
          placeholder={q.multiple ? t('Algo más: escríbelo aquí') : t('Otra cosa: escribe tu respuesta')}
          aria-label={t('Tu propia respuesta')}
          maxLength={2000}
          disabled={!canAct}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              typed()
            }
          }}
        />
        {draft.trim() || (q.multiple && picked.length) ? (
          <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!canAct} onClick={typed}>
            {busy ? <LoaderCircle size={14} aria-hidden="true" className={u.spin} /> : isLast ? <Send size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
            {isLast ? t('Enviar') : t('Siguiente')}
          </button>
        ) : (
          <button type="button" className={u.btn} disabled={!canAct} onClick={() => answer({ skipped: true })}>
            {busy && <LoaderCircle size={14} aria-hidden="true" className={u.spin} />}
            {t('Omitir')}
          </button>
        )}
      </div>
      {error && <p className={s.permissionError}>{error}</p>}
    </div>
  )
}


/** Habilidades de skills.sh que sugiere Hermes: cada una con «Instalar»; nada se instala sin pulsarlo. */
function SkillProposalBlock({ m, proposal }: { m: ChatMessage; proposal: SkillProposal }) {
  const live = useCowork((st) => st.mode === 'live')
  const [busy, setBusy] = useState<number | 'dismiss' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const open = proposal.status !== 'dismissed'
  const canAct = !!api && live && open

  function act(kind: 'install' | 'dismiss', index?: number): void {
    const a = api
    if (!a || busy !== null) return
    setBusy(kind === 'dismiss' ? 'dismiss' : (index ?? 0))
    setError(null)
    a.decideSkillProposal(m.projectId, m.id, kind, index).then(
      () => setBusy(null),
      (e) => {
        setBusy(null)
        setError(errorText(e))
      }
    )
  }

  const title =
    proposal.status === 'dismissed' ? t('Habilidades descartadas') : proposal.status === 'done' ? t('Habilidades instaladas') : t('Habilidades que pueden ayudar')
  return (
    <div className={cx(s.proposal, s.skillProposal, proposal.status === 'dismissed' && s.proposalClosed)}>
      <div className={s.planHead}>
        <span className={s.planIcon} aria-hidden="true">
          {proposal.status === 'dismissed' ? <X size={18} /> : proposal.status === 'done' ? <CircleCheck size={18} /> : <Sparkles size={18} />}
        </span>
        <div className={s.planInfo}>
          <span className={s.planTitle}>{title}</span>
          <span className={s.planSub}>{t('Buscado en skills.sh: «{q}»', { q: proposal.query })}</span>
        </div>
      </div>
      {open && (
        <ul className={s.skillList}>
          {proposal.items.map((it, i) => (
            <li key={`${it.source}/${it.skillId}`} className={s.skillItem}>
              <div className={s.skillInfo}>
                <span className={s.skillName}>
                  {it.name}
                  {it.verified && <span className={s.skillBadge}>{t('de confianza')}</span>}
                </span>
                <span className={s.skillMeta}>
                  {it.source} · {t('{n} instalaciones', { n: it.installs.toLocaleString() })}
                </span>
              </div>
              {it.installed ? (
                <span className={s.skillDone}>
                  <CircleCheck size={14} aria-hidden="true" />
                  {t('Instalada')}
                </span>
              ) : (
                <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!canAct || busy !== null} onClick={() => act('install', i)}>
                  {busy === i ? <LoaderCircle size={14} aria-hidden="true" className={u.spin} /> : <Download size={14} aria-hidden="true" />}
                  {t('Instalar')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {proposal.status === 'pending' && (
        <div className={s.proposalActions}>
          <button type="button" className={u.btn} disabled={!canAct || busy !== null} onClick={() => act('dismiss')}>
            {busy === 'dismiss' && <LoaderCircle size={14} aria-hidden="true" className={u.spin} />}
            {t('Descartar')}
          </button>
        </div>
      )}
      {error && (
        <p className={s.resumeError} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function RoutineProposalBlock({ m, proposal }: { m: ChatMessage; proposal: RoutineProposal }) {
  const live = useCowork((st) => st.mode === 'live')
  const setLeftTab = useCowork((st) => st.setLeftTab)
  const [busy, setBusy] = useState<'create' | 'dismiss' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pending = proposal.status === 'pending'
  const canAct = !!api && live && pending

  function act(kind: 'create' | 'dismiss'): void {
    const a = api
    if (!a || busy) return
    setBusy(kind)
    setError(null)
    a.decideRoutineProposal(m.projectId, m.id, kind).then(
      () => setBusy(null),
      (e) => {
        setBusy(null)
        setError(errorText(e))
      }
    )
  }

  function edit(): void {
    const c = useComposer.getState()
    c.setText(proposal.command)
    c.requestFocus()
  }

  return (
    <div className={cx(s.proposal, s.routineProposal, !pending && s.proposalClosed)}>
      <div className={s.planHead}>
        <span className={s.planIcon} aria-hidden="true">
          {proposal.status === 'dismissed' ? <X size={18} /> : proposal.status === 'created' ? <CircleCheck size={18} /> : <CalendarClock size={18} />}
        </span>
        <div className={s.planInfo}>
          <span className={s.planTitle}>
            {pending ? t('Rutina propuesta: {name}', { name: proposal.name }) : proposal.status === 'created' ? t('Rutina creada: {name}', { name: proposal.name }) : t('Rutina descartada: {name}', { name: proposal.name })}
          </span>
          <span className={s.planSub}>{describeTrigger(proposal.trigger)}</span>
        </div>
      </div>
      {pending && <p className={s.routineRequest}>{proposal.request}</p>}
      {pending ? (
        <div className={s.proposalActions}>
          <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!canAct || !!busy} onClick={() => act('create')}>
            {busy === 'create' ? <LoaderCircle size={14} aria-hidden="true" className={u.spin} /> : <CalendarClock size={14} aria-hidden="true" />}
            {t('Crear rutina')}
          </button>
          <button type="button" className={u.btn} disabled={!canAct || !!busy} onClick={edit}>
            <PenLine size={14} aria-hidden="true" />
            {t('Cambiar')}
          </button>
          <button type="button" className={u.btn} disabled={!canAct || !!busy} onClick={() => act('dismiss')}>
            {busy === 'dismiss' && <LoaderCircle size={14} aria-hidden="true" className={u.spin} />}
            {t('Descartar')}
          </button>
        </div>
      ) : (
        proposal.status === 'created' && (
          <div className={s.proposalActions}>
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setLeftTab('routines')}>
              {t('Ver en Rutinas')}
            </button>
          </div>
        )
      )}
      {error && (
        <p className={s.resumeError} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** «Es la 3.ª vez que me pides esto»: guardar el encargo como plantilla fija (botón encima del chat). */
function TemplateProposalBlock({ m, proposal }: { m: ChatMessage; proposal: TemplateProposal }) {
  const live = useCowork((st) => st.mode === 'live')
  const [busy, setBusy] = useState<'create' | 'dismiss' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pending = proposal.status === 'pending'
  const canAct = !!api?.decideTemplateProposal && live && pending

  function act(kind: 'create' | 'dismiss'): void {
    const decide = api?.decideTemplateProposal
    if (!decide || busy) return
    setBusy(kind)
    setError(null)
    decide(m.projectId, m.id, kind).then(
      () => setBusy(null),
      (e) => {
        setBusy(null)
        setError(errorText(e))
      }
    )
  }

  const title = pending
    ? t('Plantilla propuesta: {name}', { name: proposal.name })
    : proposal.status === 'created'
      ? t('Plantilla guardada: {name}', { name: proposal.name })
      : t('Plantilla descartada: {name}', { name: proposal.name })
  const sub =
    proposal.status === 'created' && proposal.command
      ? t('Está encima del chat; también con «/{command}»', { command: proposal.command })
      : proposal.agentName
        ? t('Irá directa a {agent}', { agent: proposal.agentName })
        : t('Pasará por el coordinador, como ahora')

  return (
    <div className={cx(s.proposal, s.routineProposal, !pending && s.proposalClosed)}>
      <div className={s.planHead}>
        <span className={s.planIcon} aria-hidden="true">
          {proposal.status === 'dismissed' ? <X size={18} /> : proposal.status === 'created' ? <CircleCheck size={18} /> : <Pin size={18} />}
        </span>
        <div className={s.planInfo}>
          <span className={s.planTitle}>{title}</span>
          <span className={s.planSub}>{sub}</span>
        </div>
      </div>
      {pending && <p className={s.routineRequest}>{proposal.prompt}</p>}
      {pending && (
        <div className={s.proposalActions}>
          <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!canAct || !!busy} onClick={() => act('create')}>
            {busy === 'create' ? <LoaderCircle size={14} aria-hidden="true" className={u.spin} /> : <Pin size={14} aria-hidden="true" />}
            {t('Guardar como plantilla')}
          </button>
          <button type="button" className={u.btn} disabled={!canAct || !!busy} onClick={() => act('dismiss')}>
            {busy === 'dismiss' && <LoaderCircle size={14} aria-hidden="true" className={u.spin} />}
            {t('Descartar')}
          </button>
        </div>
      )}
      {error && (
        <p className={s.resumeError} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

// ---------- Plan (tareas + progreso) ----------

function PlanBlock({ taskIds, runId, contract }: { taskIds: string[]; runId?: string; contract?: string }) {
  const tasks = useData((d) => d.tasks)
  const usage = useCowork((st) => (runId && st.mode === 'live' ? st.usageRuns[runId] : undefined))
  const lookup = useAgentLookup()
  const [all, setAll] = useState(false)
  const listId = useId()

  const list = useMemo(() => taskIds.map((id) => tasks[id]).filter((task): task is Task => !!task), [taskIds, tasks])
  const anyRunning = list.some((task) => task.status === 'running')
  const now = useNow(2000, anyRunning)
  if (list.length === 0) return null

  // Como en Claude (27 dic 2026): una sola lista de pasos que se va tachando, sin tarjeta ni barra de progreso.
  // Con una sola tarea, la lista ya la enseña el mensaje del agente que la hace.
  const first = Math.max(0, list.findIndex((task) => task.status !== 'done'))
  const start = Math.max(0, Math.min(first - 2, list.length - TODO_SHOWN))
  const shown = all ? list : list.slice(start, start + TODO_SHOWN)
  const more = list.length - shown.length

  return (
    <div className={s.plan}>
      {list.length > 1 && (
        <div className={s.todo}>
          <ul id={listId} className={s.todoList} aria-label={t('Tareas del plan')}>
            {shown.map((task) => (
              <li key={task.id} className={cx(s.todoItem, task.status === 'done' && s.todoDone, task.status === 'running' && s.todoNow)}>
                {task.status === 'pending' ? (
                  <Circle size={17} className={s.todoIcon} aria-label={t('Por hacer')} />
                ) : (
                  <TaskStatusIcon status={task.status} needsYou={task.needsYou} size={17} className={s.todoIcon} />
                )}
                <span className={s.todoText} title={task.title}>
                  {task.status === 'done' ? <s>{task.title}</s> : task.title}
                </span>
                <AgentPill look={lookup(task.agentId)} size="sm" />
              </li>
            ))}
          </ul>
          {list.length > TODO_SHOWN && (more > 0 || all) && (
            <button type="button" className={s.todoMore} aria-expanded={all} aria-controls={listId} onClick={() => setAll((v) => !v)}>
              {all ? t('Mostrar menos') : t('Mostrar {n} más', { n: more })}
            </button>
          )}
        </div>
      )}
      {runId && <ResumeRow runId={runId} list={list} />}
      {contract && (
        <details className={s.contract}>
          <summary>{t('Contrato común del equipo')}</summary>
          <MarkdownView text={contract} />
        </details>
      )}
      {usage && usage.calls.length > 0 && <RunUsageLine run={usage} now={now} />}
    </div>
  )
}

/** Tareas que se quedaron a medias al cerrar la app (por ejemplo al actualizar): se pueden reanudar. */
function ResumeRow({ runId, list }: { runId: string; list: Task[] }) {
  const active = useData((d) => d.activeRunIds.includes(runId))
  const project = useCowork((st) => st.live.project)
  const live = useCowork((st) => st.mode === 'live')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const halfDone = list.filter((task) => task.status === 'cancelled' && task.error === INTERRUPTED_ERROR)
  if (!halfDone.length || active || !api || !live || !project) return null
  const a = api
  return (
    <div className={s.resume} role="status">
      <span>
        {halfDone.length === 1 ? t('Una tarea se quedó a medias al cerrar la app.') : t('{n} tareas se quedaron a medias al cerrar la app.', { n: halfDone.length })}
        {error && <span className={s.resumeError}> {error}</span>}
      </span>
      <button
        type="button"
        className={cx(u.btn, u.btnSm, u.btnPrimary)}
        disabled={busy}
        title={t('Vuelve a lanzar lo que quedó a medias, con el mismo agente: sigue desde los archivos que ya hay')}
        onClick={() => {
          setBusy(true)
          setError(null)
          a.resumeRun(project.id, runId).then(
            () => setBusy(false),
            (e) => {
              setBusy(false)
              setError(errorText(e))
            }
          )
        }}
      >
        {busy ? <LoaderCircle size={13} aria-hidden="true" className={u.spin} /> : <Play size={13} aria-hidden="true" />}
        {t('Reanudar')}
      </button>
    </div>
  )
}

/** «12 min · 184 k tokens · Claude +2 %»: lo que costó esta petición (abre Uso y coste solo con esta petición). */
function RunUsageLine({ run, now }: { run: UsageRun; now: number }) {
  const tokens = run.calls.reduce((n, c) => n + callTokens(c), 0)
  const deltas = quotaDeltas(run.quotaBefore, run.quotaAfter).filter((d) => d.delta > 0)
  // Dónde se fue el tiempo: «28 s (coordinar 6 s, trabajar 22 s)», solo si hubo más de un paso.
  const steps = stepTimes(run.calls)
  const stepNames = { plan: t('coordinar'), task: t('trabajar'), verify: t('revisar') }
  const cached = cachedShare(run.calls)
  const parts = [
    shortDuration(runDuration(run, now)) + (steps.length > 1 ? ` (${steps.map((x) => `${stepNames[x.step]} ${shortDuration(x.ms)}`).join(', ')})` : ''),
    // Los tokens de cada tarea se suman cuando termina (y Hermes no informa de los suyos). Los de caché cuestan poco.
    run.status === 'running' && tokens === 0
      ? t('tokens al terminar cada tarea')
      : t('{n} tokens', { n: compactTokens(tokens) }) + (cached >= 0.5 ? t(' ({p} % de caché)', { p: Math.round(cached * 100) }) : '') + (run.status === 'running' ? t(' hasta ahora') : ''),
    ...deltas.map(deltaText)
  ]
  return (
    <button
      type="button"
      className={s.planUsage}
      onClick={() => useCowork.setState({ modelosOpen: 'peticiones', usageRunId: run.runId })}
      title={t('Ver el consumo de esta petición: cada paso, su agente, sus tokens, su tiempo y su coste')}
    >
      <Gauge size={13} aria-hidden="true" />
      {parts.join(' · ')}
    </button>
  )
}

// ---------- Resultados ----------

/**
 * Lo que entrega una tarea. Las imágenes, los vídeos y los PDF salen como miniatura compacta (como en Claude): clic para
 * abrirlos en grande y la flecha de descargar al pasar el ratón. El resto de archivos, en su fila de Descargar/Abrir;
 * varios, juntos en una carpeta que se despliega.
 */
function ArtifactCardsList({ ids, projectId }: { ids: string[]; projectId: string }) {
  const artifacts = useData((d) => d.artifacts)
  const live = useCowork((st) => st.mode === 'live')
  // Si una miniatura no carga (archivo borrado), vuelve su fila de siempre para que no se pierda.
  const [broken, setBroken] = useState<Set<string>>(() => new Set())
  const list = ids.map((id) => artifacts[id]).filter((a) => !!a)
  if (list.length === 0) return null
  const thumbable = (a: Artifact): boolean => live && !broken.has(a.id) && thumbKind(a) !== null
  const onBroken = (id: string): void => setBroken((b) => new Set(b).add(id))
  const rows = (items: Artifact[], previewList: Artifact[]): ReactElement | null =>
    items.length === 0 ? null : (
      <ul className={s.artifacts} aria-label={t('Resultados')}>
        {items.map((a) => (
          <ArtifactRow key={a.id} a={a} list={previewList} />
        ))}
      </ul>
    )
  // Uno solo, o unos pocos que se ven todos como miniatura (una tanda de imágenes): solo las miniaturas.
  if (list.length === 1 || (list.length <= MAX_THUMBS && list.every(thumbable))) {
    const thumbs = list.filter(thumbable)
    return (
      <>
        {thumbs.length > 0 && <MediaThumbs shown={thumbs} list={list} onBroken={onBroken} />}
        {rows(list.filter((a) => !thumbable(a)), list)}
      </>
    )
  }
  // Lo que se pidió (el PDF, el vídeo, la página) va delante, listo para abrir; los archivos de trabajo (código, json,
  // scripts, configuración) quedan plegados debajo en una sola línea, con un único zip, aunque no haya nada más: una
  // tarea de programar que tocó 27 archivos no ofrece 27 descargas.
  const { main, work } = splitForChat(list)
  if (work.length > 0) {
    // En la vista previa, ‹ › pasa por todos: primero lo principal y luego los de trabajo.
    const ordered = [...main, ...work]
    const thumbs = main.filter(thumbable)
    const loose = main.length <= MAX_MAIN_CARDS
    return (
      <>
        {thumbs.length > 0 && <MediaThumbs shown={thumbs} list={ordered} onBroken={onBroken} />}
        {loose ? rows(main.filter((a) => !thumbable(a)), ordered) : <DeliverablesFolder list={main} projectId={projectId} />}
        <WorkFilesLine list={work} projectId={projectId} previewList={ordered} />
      </>
    )
  }
  const thumbs = list.filter(thumbable)
  return (
    <>
      {thumbs.length > 0 && <MediaThumbs shown={thumbs} list={list} onBroken={onBroken} />}
      <DeliverablesFolder list={list} projectId={projectId} />
    </>
  )
}

/** Cuántas miniaturas se ven dentro del chat como mucho (una tanda de 4 imágenes del plan cabe entera). */
const MAX_THUMBS = 4

type ThumbKind = 'image' | 'video' | 'pdf'

/** Qué entregables se ven como miniatura en el chat: imágenes, vídeos y PDF. */
function thumbKind(a: Artifact): ThumbKind | null {
  if (isImageFile(a.relPath)) return 'image'
  const k = previewKind(a.relPath)
  return k === 'video' || k === 'pdf' ? k : null
}

/** Las miniaturas de un mensaje, en fila. Al pulsar una se abre en la vista previa (con ‹ › por todo el mensaje). */
function MediaThumbs({ shown, list, onBroken }: { shown: Artifact[]; list: Artifact[]; onBroken: (id: string) => void }) {
  const openPreview = useCowork((st) => st.openPreview)
  return (
    <ul className={s.thumbs} aria-label={t('Resultados')}>
      {shown.slice(0, MAX_THUMBS).map((a) => (
        <MediaThumb key={a.id} a={a} open={() => openPreview(list.map(fromArtifact), Math.max(0, list.indexOf(a)))} onBroken={() => onBroken(a.id)} />
      ))}
    </ul>
  )
}

/**
 * Una miniatura como las de Claude: arriba la etiqueta del tipo («PNG», «MP4», «PDF») y debajo el nombre. El vídeo
 * enseña su primer fotograma con ▶ y el PDF su icono. La flecha de descargar aparece al pasar el ratón (siempre en
 * pantallas táctiles).
 */
function MediaThumb({ a, open, onBroken }: { a: Artifact; open: () => void; onBroken: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const lookup = useAgentLookup()
  const kind = thumbKind(a)
  const url = projectFileUrl(a.projectId, a.relPath, isWeb)
  const label = t('Ver {name}', { name: a.name })
  return (
    <li className={s.thumb}>
      <button type="button" className={s.thumbOpen} onClick={open} title={`${label} · ${t('Creado por')} ${lookup(a.agentId).name}`} aria-label={label}>
        <span className={s.thumbPic}>
          {kind === 'image' && <img src={url} alt="" loading="lazy" onError={onBroken} />}
          {kind === 'video' && (
            <>
              <video src={`${url}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} aria-hidden="true" onError={onBroken} />
              <span className={s.thumbPlay} aria-hidden="true">
                <Play size={18} />
              </span>
            </>
          )}
          {kind === 'pdf' && (
            <span className={s.thumbDoc} aria-hidden="true">
              <FileTypeIcon name={a.name} size={38} />
            </span>
          )}
        </span>
        <span className={s.thumbName}>{a.name}</span>
      </button>
      <span className={s.thumbBadge} aria-hidden="true">
        {typeLabel(a.name)}
      </span>
      <ArtifactDownloadButton projectId={a.projectId} ids={[a.id]} name={a.name} onError={setError} className={s.thumbDownload} />
      {error && (
        <p className={s.resumeError} role="alert">
          {error}
        </p>
      )}
    </li>
  )
}

/** Hasta cuántos resultados principales se enseñan sueltos; con más (una tanda de imágenes), todo va en la carpeta. */
const MAX_MAIN_CARDS = 3

/** Un entregable: al pulsarlo se abre en el panel de vista previa (con ‹ › para pasar a los demás del mensaje). */
function ArtifactRow({ a, list, download = true }: { a: Artifact; list: Artifact[]; download?: boolean }) {
  const openPreview = useCowork((st) => st.openPreview)
  const open = (): void => openPreview(list.map(fromArtifact), Math.max(0, list.indexOf(a)))
  const [error, setError] = useState<string | null>(null)
  const lookup = useAgentLookup()
  const look = lookup(a.agentId)
  return (
    <li className={s.artifact}>
      <button type="button" className={s.artifactOpen} onClick={open} title={t('Ver {name}', { name: a.name })} tabIndex={-1} aria-hidden="true">
        <KindTile kind={a.kind} size={38} />
      </button>
      <button type="button" className={cx(s.artifactInfo, s.artifactOpen)} onClick={open} tabIndex={-1} aria-hidden="true">
        <span className={s.artifactName} title={a.relPath}>
          {a.name}
        </span>
        <span className={s.artifactBy}>
          <span className={s.byDot} style={agentVars(look.color)} aria-hidden="true" />
          {t('Creado por')} {look.name}
        </span>
      </button>
      {download && <ArtifactDownloadButton projectId={a.projectId} ids={[a.id]} name={a.name} onError={setError} />}
      <button type="button" className={cx(u.btn, u.btnSm)} onClick={open} aria-label={t('Abrir {name}', { name: a.name })}>
        {t('Abrir')}
      </button>
      {error && <p className={cx(s.resumeError, s.artifactError)} role="alert">{error}</p>}
    </li>
  )
}

/**
 * Los archivos de trabajo de una tarea (json, scripts, datos): una línea pequeña, plegada, que no compite con el
 * archivo pedido. Al pulsarla se despliegan para abrir cada uno o bajarlos todos en un zip.
 */
function WorkFilesLine({ list, projectId, previewList }: { list: Artifact[]; projectId: string; previewList: Artifact[] }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listId = useId()
  const name = t('Archivos de trabajo')
  return (
    <div className={s.workFiles}>
      <button type="button" className={s.moreHead} aria-expanded={open} aria-controls={listId} onClick={() => setOpen((o) => !o)}>
        <Folder size={13} aria-hidden="true" />
        <span>
          {name} · {list.length}
        </span>
        <ChevronRight size={14} className={cx(s.toolsChev, open && s.toolsChevOpen)} aria-hidden="true" />
      </button>
      {open && (
        <>
          <ul id={listId} className={s.folderList} aria-label={name}>
            {/* Sin un «Descargar» por archivo: se abren de uno en uno y se bajan todos juntos en el zip de abajo. */}
            {list.map((a) => (
              <ArtifactRow key={a.id} a={a} list={previewList} download={false} />
            ))}
          </ul>
          <div className={s.workFilesActions}>
            <ArtifactDownloadButton projectId={projectId} ids={list.map((a) => a.id)} name={name} onError={setError} />
          </div>
          {error && (
            <p className={s.resumeError} role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  )
}

/** Varios entregables en una sola carpeta (plegada): al pulsarla se despliegan para abrir cada uno. */
function DeliverablesFolder({ list, projectId }: { list: Artifact[]; projectId: string }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lookup = useAgentLookup()
  const live = useCowork((st) => st.mode === 'live')
  const listId = useId()
  const folder = commonFolder(list.map((a) => a.relPath))
  const name = folderName(folder)
  const authors = [...new Set(list.map((a) => lookup(a.agentId).name))]
  // Desde el navegador no se puede abrir una carpeta del Mac.
  const canOpenFolder = !!api && live && !isWeb && !!folder
  return (
    <div className={cx(s.folder, open && s.folderOpen)} style={agentVars(lookup(list[0].agentId).color)}>
      <div className={s.folderHead}>
        <button
          type="button"
          className={s.folderToggle}
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
          title={folder || undefined}
        >
          <span className={s.folderIcon} aria-hidden="true">
            {open ? <FolderOpen size={20} /> : <Folder size={20} />}
          </span>
          <span className={s.artifactInfo}>
            <span className={s.artifactName}>{name}</span>
            <span className={s.artifactBy}>{folderSummary(list.map((a) => a.kind), authors)}</span>
          </span>
          <ChevronDown size={16} aria-hidden="true" className={s.folderChevron} />
        </button>
        <ArtifactDownloadButton projectId={projectId} ids={list.map((a) => a.id)} name={name} onError={setError} />
        {canOpenFolder && (
          <button
            type="button"
            className={cx(u.btn, u.btnSm)}
            title={t('Abrir {folder} en el Finder', { folder })}
            onClick={() => {
              setError(null)
              api?.openPath(projectId, folder).catch((e) => setError(errorText(e)))
            }}
          >
            {t('Abrir carpeta')}
          </button>
        )}
      </div>
      {error && (
        <p className={s.resumeError} role="alert">
          {error}
        </p>
      )}
      {open && (
        <ul id={listId} className={s.folderList} aria-label={t('Archivos de {name}', { name })}>
          {list.map((a) => (
            <ArtifactRow key={a.id} a={a} list={list} />
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Por qué vía fue una respuesta rápida (el triaje): ⚡ la contestó quien coordina al momento, o 👤 la miró un solo
 * agente, sin plan ni revisión. Recuerda que «a fondo» pide el equipo completo, con plan y revisión.
 */
function LaneTag({ lane }: { lane: 'direct' | 'agent' }) {
  return (
    <div className={s.lane} title={t('Escribe «a fondo» en tu mensaje para que lo haga el equipo completo, con plan y revisión.')}>
      {lane === 'direct' ? <Zap size={12} aria-hidden /> : <Eye size={12} aria-hidden />}
      <span>{lane === 'direct' ? t('Respuesta al momento') : t('Respuesta rápida: un agente lo miró, sin plan ni revisión')}</span>
    </div>
  )
}
