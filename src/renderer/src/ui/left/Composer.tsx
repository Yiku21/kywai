import { AttachDrops } from './AttachDrops'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react'
import { AlertCircle, ArrowRight, Brain, CalendarClock, FileSearch, Gauge, Info, LoaderCircle, Mic, Plus, Undo2, Volume2, VolumeX, WandSparkles, Reply, Square, X } from 'lucide-react'
import { CommandGlyph } from './commandIcons'
import { MasMenu, isUploadShortcut } from './MasMenu'
import m from './MasMenu.module.css'
import type { CoworkApi, HttpsLink, TaskTemplate } from '@shared/types'
import { runsOfConversation, useCowork } from '@/store/cowork'
import { describeQuota } from '../quota/quotaView'
import { menuKeyNav, Popover } from '../common/Popover'
import { ClaudeDirectFix } from '../quota/ClaudeDirectFix'
import { api, isCloud, isEscritorio, isWeb, transcribeDictation } from '@/lib/api'
import { canRecord } from '@/lib/recorder'
import { MIC_DENIED, MIC_MISSING, micProblem } from '@shared/micPermission'
import { PermisoMicrofono } from '../setup/PermisoMicrofono'
import { insertDictated, POLISH_MS, startLiveDictation, type LiveDictation } from '@/lib/dictadoVivo'
import { demoEngine } from '@/demo/engine'
import { FileTypeIcon } from '../common/icons'
import { basename, cx, errorText } from '../common/util'
import { currentDraftChat, restoreDraft, useComposer } from './composerStore'
import { esTextoLargo, nombreTextoPegado } from './textoLargo'
import { describeTrigger, describeWhen, parseRoutineCommand } from '@shared/routines'
import { insertMention, mentionMatches, mentionQuery } from '@shared/directMessage'
import { commandQuery, templatesFor } from '@shared/templates'
import { BUILTIN_COMMANDS, commandSuggestions, parseSecretCommand, REMEMBER_COMMAND, rememberInput, SECRET_COMMAND } from '@shared/chatCommands'
import { funcionElegida, funcionOwner, type Funcion } from '@shared/funciones'
import { useMods } from './ModsView'
import { TemplateBar } from './TemplateBar'
import { useTemplateBarShown } from '@/lib/templateBarPref'
import { AccessPicker } from './AccessPicker'
import { EffortPicker, savedEffort } from './EffortPicker'
import u from '../common/ui.module.css'
import { playUi } from '@/lib/audio'
import s from './Composer.module.css'
import { lang, t } from '@/lib/i18n'
import { paneTarget } from '../pane/paneTarget'
import { boundChat } from '@/lib/chatPane'
import { canReadAloud, stopReading, useReadAloud } from '@/lib/readAloud'
import { canTalkLive } from '@/lib/liveVoice'
import { MetalLiquido } from './MetalLiquido'
import { LiveVoiceButton } from './LiveVoice'
import { HandsFreeButton } from './ManosLibres'
import { useCorregirVoz } from './useCorregirVoz'
import { openLiveVoiceSettings, openSettingsAt } from '../settings/openSettings'

const LINE = 20
const PAD_Y = 20
const MAX_HEIGHT = LINE * 6 + PAD_Y
/** El dictado se para solo a los 10 minutos (y antes, si pasa un rato sin que hables: lib/dictadoVivo.ts). */
const MAX_DICTATION_MS = 10 * 60_000
// Tu espacio de kywai Cloud abierto dentro de la app de escritorio (lo marca la ventana de Tauri).
const enApp = typeof window !== 'undefined' && Boolean((window as { __KYWAI_EN_APP__?: boolean }).__KYWAI_EN_APP__)
/** Órdenes para empezar una conversación nueva en el proyecto. */
const CLEAR_COMMAND = /^\/(new|nuevo|clear|limpiar)(\s+(chat|conversaci[oó]n))?$/i
/** Órdenes para ver las cuotas (como «/usage» de Claude Code): se consultan aquí, no van a los agentes. */
const QUOTA_COMMAND = /^\/(usage|uso|cuotas?|quotas?|limits?)$/i
/** «/model»: ver y cambiar el modelo de Hermes (el coordinador), como `hermes model` en la terminal. */
const MODEL_COMMAND = /^\/(model|models|modelo|modelos)$/i
/** «/rutina cada día a las 9:00: …»: crea una rutina del proyecto (no va a los agentes). Sola, abre la pestaña Rutinas. */
const ROUTINE_COMMAND = /^\/(rutina|rutinas|routine)\b/i

/** Un dictado en marcha: el texto que había a cada lado y lo último que puso él en el cuadro. */
interface Dictation {
  live: LiveDictation | null
  before: string
  after: string
  original: string
  written: string
  /** El chat donde empezó: si cambias a otro, no se escribe allí. */
  chat: string | null
}

function micError(e: unknown): string {
  const m = micProblem(e)
  return m ? t(m === 'denied' ? MIC_DENIED : MIC_MISSING) : errorText(e)
}

/** Vuelve a consultar las cuotas y las resume, una línea por cuota («Claude: 81% de cuota restante…»). */
async function quotaSummary(a: CoworkApi): Promise<{ lines: string[]; fix: boolean }> {
  await a.refreshQuotas()
  // El dato nuevo llega como evento; desde el navegador puede tardar un instante más que la respuesta.
  await new Promise((r) => setTimeout(r, 400))
  const st = useCowork.getState()
  const lines = st.live.quotas
    .filter((q) => !q.unlimited)
    .map((q) => {
      const v = describeQuota(q, st.config.thresholds, undefined)
      if (v.pct != null) return q.period ? `${v.sentence} (${q.period.toLowerCase()})` : v.sentence
      // Sin dato: se explica por qué (p. ej. qué le pasa a Claude Code en este equipo).
      return q.note ? `${v.sentence}. ${q.note}` : v.sentence
    })
  return {
    lines: lines.length ? [...lines, t('Arriba, en «Cuota restante», se actualizan solas.')] : [t('No hay cuotas que mostrar.')],
    fix: st.live.quotas.some((q) => q.fix === 'claude-direct')
  }
}

const clock = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

/** Compositor del chat: adjuntos, texto autoajustable y envío. */
export function Composer() {
  const text = useComposer((c) => c.text)
  const files = useComposer((c) => c.files)
  // Al enviar con adjuntos, la burbuja de gotas se queda un momento para verlas subir.
  const sentNonce = useComposer((c) => c.sentNonce)
  const [dropsRising, setDropsRising] = useState(false)
  useEffect(() => {
    if (!sentNonce) return
    setDropsRising(true)
    const id = window.setTimeout(() => setDropsRising(false), 950)
    return () => window.clearTimeout(id)
  }, [sentNonce])
  const focusNonce = useComposer((c) => c.focusNonce)
  const replyTo = useComposer((c) => c.replyTo)
  const setReplyTo = useComposer((c) => c.setReplyTo)
  const setText = useComposer((c) => c.setText)
  const addFiles = useComposer((c) => c.addFiles)
  const removeFile = useComposer((c) => c.removeFile)
  const masOpen = useComposer((c) => c.masOpen)
  const setMasOpen = useComposer((c) => c.setMasOpen)
  const allDeliverables = useComposer((c) => c.deliverables)
  const removeDeliverable = useComposer((c) => c.removeDeliverable)
  const mode = useCowork((st) => st.mode)
  const project = useCowork((st) => st.live.project)
  const templateBarShown = useTemplateBarShown()
  // La respuesta citada es de este proyecto: al cambiar de proyecto o de conversación, se quita.
  const projectId = project?.id
  useEffect(() => {
    useComposer.getState().setReplyTo(null)
  }, [projectId])
  // Entregables puestos con «Adjuntar al mensaje»: solo los de este proyecto van con el mensaje.
  const deliverables = allDeliverables.filter((d) => d.projectId === projectId)
  const artifactIds = deliverables.filter((d) => d.kind === 'artifact').map((d) => d.id)
  const attachmentIds = deliverables.filter((d) => d.kind === 'attachment').map((d) => d.id)
  /** Solo si hay alguno, para que el mensaje no cambie cuando no se adjuntó nada del proyecto. */
  const fromProject = { ...(artifactIds.length ? { artifactIds } : {}), ...(attachmentIds.length ? { attachmentIds } : {}) }
  const allRunIds = useCowork((st) => st.live.activeRunIds)
  // Solo las peticiones de esta conversación: un hilo que trabaja tiene su «Detener» en el hilo, no en el chat principal.
  const openConv = useCowork((st) => st.live.conversation?.id)
  const runConversations = useCowork((st) => st.runConversations)
  const activeRunIds = useMemo(() => runsOfConversation(allRunIds, runConversations, openConv), [allRunIds, runConversations, openConv])
  // «Lo siguiente que pedirías»: la última respuesta trae lo que el coordinador cree que vas a pedir ahora. Sale en gris
  // en el cuadro vacío (como las predicciones de Codex); Tab lo pone para editarlo o enviarlo, Esc lo quita.
  const lastLive = useCowork((st) => (st.mode === 'live' ? st.live.messages[st.live.messages.length - 1] : undefined))
  const nextMsg = lastLive && lastLive.author.type !== 'user' && lastLive.next ? { id: lastLive.id, text: lastLive.next } : null
  const [nextDismissed, setNextDismissed] = useState<string | null>(null)
  // Con un plan esperando tu visto bueno, lo que escribas son cambios a ese plan (o «sí» para aprobarlo).
  const planPending = useCowork((st) => st.mode === 'live' && st.live.messages.some((m) => m.proposal?.status === 'pending' && !m.proposal.aparte))
  // «@» en cualquier parte del mensaje: lista de agentes para hablar con uno directamente, sin pasar por Hermes.
  // Se mira lo escrito justo antes del cursor, así que vale al principio, en medio o al final.
  const liveAgents = useCowork((st) => st.live.agents)
  const agentOrder = useCowork((st) => st.live.agentOrder)
  const [mentionIdx, setMentionIdx] = useState(0)
  const [mentionClosed, setMentionClosed] = useState<string | null>(null)
  // El cursor, con el texto al que corresponde: si el cuadro cambia por otro lado (dictado, plantilla), cuenta el final.
  const [caret, setCaret] = useState<{ text: string; at: number } | null>(null)
  const mention = mentionQuery(text, caret?.text === text ? caret.at : text.length)
  const mentionList =
    mention && mentionClosed !== text && !!api
      ? mentionMatches(
          mention.query,
          agentOrder.map((id) => liveAgents[id]).filter((a) => !!a && !a.isSubagent)
        )
      : []
  // «/» al principio: todas las órdenes que empiezan por lo escrito (las de kywai, tus plantillas y las de los mods),
  // cada una con lo que hace a la derecha.
  const templates = useCowork((st) => st.templates)
  const mods = useMods()
  const cmd = mention ? null : commandQuery(text)
  const cmdList =
    cmd !== null && mentionClosed !== text && !!api
      ? commandSuggestions(cmd, {
          templates: templatesFor(templates, project?.id),
          mods: mods.filter((m) => m.enabled).flatMap((m) => m.commands.filter((c) => !m.shadowed.includes(c.name)).map((c) => ({ name: c.name, description: c.description, mod: m.title || m.name })))
        })
      : []
  const mentionOpen = mentionList.length > 0
  // El menú «+» (MasMenu.tsx, 26 dic 2026): subir, tus entregas, Google Drive, carpeta, Funciones, Conectores e
  // Investigación. La función elegida va como etiqueta encima del texto y su orden «/…» por dentro; el cuadro solo enseña
  // lo que escribe la persona (3 dic 2026: nada de órdenes a la vista).
  // «Investigación» encendida: cada mensaje que se envíe va como investigación a fondo con fuentes, hasta apagarla.
  const [research, setResearch] = useState(false)
  // Investigación cuesta más (modelos potentes): al cambiar de proyecto se apaga sola.
  useEffect(() => setResearch(false), [projectId])
  const allArtifacts = useCowork((st) => st.live.artifacts)
  const projectArtifacts = useMemo(
    () => Object.values(allArtifacts).filter((a) => a.projectId === projectId).sort((a, b) => b.createdAt - a.createdAt),
    [allArtifacts, projectId]
  )
  const elegida = funcionElegida(text)
  const prefix = elegida?.prefix ?? ''
  const shownText = text.slice(prefix.length)
  const myAgents = agentOrder.map((id) => liveAgents[id]).filter((a): a is NonNullable<typeof a> => !!a && !a.isSubagent)
  const elegidaOwner = elegida ? funcionOwner(elegida.funcion, myAgents) : null
  // Dictado en directo: 'on' escuchando; 'polish' ya no escucha, pero falta texto por salir o por repasar.
  const [dict, setDict] = useState<'starting' | 'on' | 'polish' | null>(null)
  // Corregir por voz lo ya escrito (useCorregirVoz.ts).
  const fixRef = useRef<HTMLButtonElement>(null)
  const fix = useCorregirVoz({
    api,
    onLevel: (l) => fixRef.current?.style.setProperty('--level', l.toFixed(2)),
    onError: (e) => useComposer.getState().setError(micError(e))
  })
  const nextShown = !dict && nextMsg && nextDismissed !== nextMsg.id && !text && !replyTo && !planPending && !activeRunIds.length ? nextMsg.text : null
  const cmdOpen = !mentionOpen && cmdList.length > 0
  const suggestCount = mentionOpen ? mentionList.length : cmdList.length
  const mentionSel = Math.min(mentionIdx, Math.max(0, suggestCount - 1))
  const [sending, setSending] = useState(false)
  useEffect(() => setMentionIdx(0), [mention?.query, cmd])
  // Con las flechas, la fila elegida se ve aunque la lista sea más larga que el hueco.
  const suggestOpen = mentionList.length > 0 || cmdList.length > 0
  useEffect(() => {
    if (!suggestOpen) return
    document.getElementById(mentionList.length > 0 ? `composer-mention-${mentionSel}` : `composer-command-${mentionSel}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [mentionSel, suggestOpen, mentionList.length])
  // Un mensaje que otra pieza pide enviar desde el cuadro (los botones de una respuesta, la portada…). También en un hilo
  // o en el chat de al lado: son otra página con su propio almacén y un solo cuadro, así que sale una vez y, con
  // paneTarget, a su conversación.
  const pendingSend = useComposer((c) => c.pendingSend)
  useEffect(() => {
    if (!pendingSend) return
    if (text !== pendingSend.text) return setText(pendingSend.text)
    if (!useComposer.getState().pendingSend) return
    useComposer.setState({ pendingSend: null })
    void send().then(() => pendingSend.restore && setText(pendingSend.restore))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSend, text])
  const [stopping, setStopping] = useState(false)
  // Varias peticiones en marcha: menú para elegir cuál detener.
  const [stopOpen, setStopOpen] = useState(false)
  const stopRef = useRef<HTMLButtonElement>(null)
  const error = useComposer((c) => c.error)
  const setError = useComposer((c) => c.setError)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  // «Nuevo chat» (barra lateral o atajo) deja el cursor listo para escribir.
  useEffect(() => {
    const focus = (): void => taRef.current?.focus()
    window.addEventListener('cowork:focus-composer', focus)
    return () => window.removeEventListener('cowork:focus-composer', focus)
  }, [])
  const dictRef = useRef<Dictation | null>(null)
  const dictTicket = useRef(0)
  const dictCaret = useRef<number | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const micRef = useRef<HTMLButtonElement>(null)
  // Desde el móvil por http:// el navegador no deja grabar: se ofrece el enlace a la versión HTTPS.
  const [httpsLink, setHttpsLink] = useState<HttpsLink | null>(null)
  /** Resultado de «/usage»: las cuotas, en una línea bajo el cuadro. */
  const [quotaNotice, setQuotaNotice] = useState<{ lines: string[]; fix: boolean; memory?: boolean; routine?: boolean } | null>(null)

  /** Selector de esfuerzo del chat (Automático, Rápido, Máximo): se recuerda en este equipo y va con cada mensaje. */
  const [effort, setEffort] = useState(savedEffort)
  const effortOf = () => ({ ...(effort === 'auto' ? {} : { effort }), ...(research ? { research: true } : {}) })

  const isDemo = mode === 'demo'
  // Solo sin motor (vista en navegador) el envío reproduce la demo. Con motor, un mensaje
  // siempre va al equipo real: se sale de la demo y se envía.
  const simulate = isDemo && !api
  const blockedReason = simulate
    ? null
    : !api
      ? t('Sin motor de agentes: abre la app de escritorio')
      : !project
        ? t('Abre o crea un proyecto en la cabecera para enviar tareas')
        : null
  const canAttach = !!api
  const attachTitle = simulate
    ? t('Adjuntar archivos está disponible en modo real')
    : !api
      ? t('Sin motor de agentes: abre la app de escritorio')
      : undefined
  // Con «Responder» se puede enviar sin escribir nada: el agente revisa su respuesta.
  const canSend = (text.trim().length > 0 || (!!replyTo && !simulate)) && !sending && !blockedReason && dict !== 'starting' && !fix.phase
  const micBad = error === t(MIC_DENIED) ? 'denied' : error === t(MIC_MISSING) ? 'missing' : null
  const needsHttps = isWeb && !canRecord && !window.isSecureContext
  const canDictate = !!api && !simulate && (canRecord || needsHttps)
  const micTitle =
    !api || simulate
      ? t('El dictado está disponible en modo real')
      : needsHttps
        ? t('El micrófono necesita la versión HTTPS de kywai')
        : !canRecord
          ? t('Este navegador no permite grabar audio')
          : dict === 'on'
            ? t('Parar de dictar')
            : t('Dictar: habla y se escribe solo')
  const showStop = !isDemo && !!api && activeRunIds.length > 0

  // La sugerencia gris no va en el placeholder con «⇥ Tab» pegado: el navegador no cuenta el placeholder al medir la altura
  // y, si ocupaba dos líneas, la segunda («Tab») se montaba encima de los botones. Se pinta encima (ghostRef) y se mide.
  const placeholder = nextShown
    ? nextShown
    : replyTo && !simulate
      ? t('Qué quieres que revise o continúe {name} (o envía sin escribir para que la revise)', { name: replyTo.name })
      : planPending
        ? t('Escribe qué cambiar del plan, o «sí» para aprobarlo…')
        : boundChat?.hilo
          ? t('Escribe a este hilo…')
          : t('Escribe una tarea…')

  // Altura automática (máx. ~6 líneas). También cuando cambia la sugerencia gris: una larga ocupa dos líneas y, si no
  // se recalcula, la caja se queda en una y la corta por la mitad.
  const fitHeight = useCallback(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    // Con la sugerencia gris, la caja crece hasta que quepa entera (texto y la etiqueta «⇥ Tab»).
    const full = Math.max(ta.scrollHeight, ghostRef.current?.scrollHeight ?? 0)
    const h = Math.min(full, MAX_HEIGHT)
    ta.style.height = `${h}px`
    ta.style.overflowY = ta.scrollHeight > MAX_HEIGHT ? 'auto' : 'hidden'
  }, [])
  useLayoutEffect(fitHeight, [text, placeholder, fitHeight])
  // Lo que se va dictando queda a la vista y el cursor, justo detrás, listo para corregir.
  useLayoutEffect(() => {
    const ta = taRef.current
    const at = dictCaret.current
    dictCaret.current = null
    if (!ta || at === null) return
    const c = Math.max(0, at - prefix.length)
    ta.setSelectionRange(c, c)
    if (c >= shownText.length) ta.scrollTop = ta.scrollHeight
  }, [text]) // eslint-disable-line react-hooks/exhaustive-deps
  // Si el cuadro cambia de ancho (ventana, barra lateral, paneles), el texto se reparte en otras líneas: se vuelve a medir.
  useEffect(() => {
    const ta = taRef.current
    if (!ta || typeof ResizeObserver === 'undefined') return
    let width = ta.clientWidth
    const ro = new ResizeObserver(() => {
      if (ta.clientWidth === width) return
      width = ta.clientWidth
      fitHeight()
    })
    ro.observe(ta)
    return () => ro.disconnect()
  }, [fitHeight])

  useEffect(() => {
    if (focusNonce === 0) return
    const ta = taRef.current
    if (!ta) return
    ta.focus()
    const end = ta.value.length
    ta.setSelectionRange(end, end)
  }, [focusNonce])

  // Al terminar (o detenerse) alguna petición, el botón vuelve a estar disponible para las demás.
  useEffect(() => {
    setStopping(false)
    if (activeRunIds.length < 2) setStopOpen(false)
  }, [activeRunIds.length])

  /**
   * Vacía el cuadro nada más enviar, sin esperar a que el motor conteste (en la nube puede tardar unos segundos): así
   * no parece que no pasó nada ni se envía dos veces. Devuelve cómo dejarlo como estaba si el envío falla.
   */
  function clearForSend(): () => void {
    const c = useComposer.getState()
    const saved = { text: c.text, files: c.files, deliverables: c.deliverables, replyTo: c.replyTo }
    const chat = currentDraftChat()
    c.clearSent()
    // Si ya escribiste otra cosa, no se pisa; si te fuiste a otro chat, vuelve como borrador del suyo.
    return () => restoreDraft(chat, saved)
  }

  /**
   * Lo enviado tiene que verse en el chat. Llega por eventos; si a los 2 s no está (la conexión de eventos se cortó sin
   * avisar o esta ventana miraba otra conversación), se pide otra vez la conversación al motor.
   */
  function showWhenSent(sent: { runId: string } | undefined): void {
    const runId = sent?.runId
    if (!runId) return
    window.setTimeout(() => {
      const st = useCowork.getState()
      if (st.mode !== 'live' || st.live.messages.some((m) => m.runId === runId)) return
      void st.resyncChat()
    }, 2000)
  }

  /** Envía lo escrito (o `typed`, una orden elegida de la lista del «/» que no lleva nada detrás). */
  async function send(typed?: string): Promise<void> {
    // Con una corrección a medias no se envía lo de antes de corregir.
    if (fix.phase && !typed) return
    // Enviar mientras dictas: se deja de escuchar y va todo lo dicho, también lo último que aún no había salido escrito.
    if (dictRef.current && !typed && !sending && !blockedReason && !(await finishForSend())) return
    const trimmed = (typed ?? useComposer.getState().text).trim()
    const reply = typed || simulate || trimmed.startsWith('/') ? null : replyTo
    if ((!trimmed && !reply) || sending || blockedReason) return
    playUi('send')
    setError(null)
    if (simulate) {
      try {
        demoEngine.start({ prompt: trimmed })
        useComposer.getState().clear()
      } catch (e) {
        setError(errorText(e))
      }
      return
    }
    const a = api
    if (!a || !project) return
    if (isDemo) useCowork.getState().setMode('live')
    setSending(true)
    setQuotaNotice(null)
    let restore: (() => void) | null = null
    try {
      // «/new», «/limpiar»…: conversación nueva (lo mismo que ⚙ → Limpiar el chat), no un mensaje para los agentes.
      const remember = REMEMBER_COMMAND.exec(trimmed)
      // «Responder» bajo la respuesta de un agente: va a ese mismo agente con su respuesta citada.
      if (reply) {
        restore = clearForSend()
        showWhenSent(await a.sendMessage({ projectId: project.id, text: trimmed, filePaths: files, ...fromProject, ...paneTarget(), ...effortOf(), replyTo: reply.messageId }))
      }
      else if (CLEAR_COMMAND.test(trimmed)) {
        // En el chat de al lado o en una ventana suelta, abrir una nueva cambiaría también el chat principal.
        if (boundChat) throw new Error(t('Para empezar otro chat usa «Nuevo chat» en la ventana principal; luego puedes arrastrarlo aquí.'))
        useCowork.getState().loadProjectState(await a.newConversation(project.id))
      }
      else if (MODEL_COMMAND.test(trimmed)) useCowork.setState({ hermesModelOpen: true })
      else if (QUOTA_COMMAND.test(trimmed)) setQuotaNotice(await quotaSummary(a))
      else if (SECRET_COMMAND.test(trimmed)) {
        // «/secreto NOMBRE valor»: va directo a la pestaña Secretos (cifrado) y nunca al chat ni a los agentes.
        const cmd = parseSecretCommand(trimmed)
        if (!cmd) useCowork.getState().setLeftTab('secrets')
        else if ('error' in cmd) {
          setQuotaNotice({ lines: [cmd.error], fix: false })
          return
        } else {
          if (!a.setSecret) throw new Error(t('El servidor todavía no tiene Secretos: actualízalo para usarlos.'))
          await a.setSecret(project.id, { name: cmd.name, value: cmd.value })
          setQuotaNotice({ lines: [t('Guardado en Secretos como {name}. Los agentes lo usan como ${name} sin verlo; el valor no se ha enviado al chat.', { name: cmd.name })], fix: false })
        }
      }
      else if (ROUTINE_COMMAND.test(trimmed)) {
        // Sin nada más: se abre la pestaña. Con horario y petición: se crea la rutina (activa).
        if (/^\/\w+\s*$/.test(trimmed)) useCowork.getState().setLeftTab('routines')
        else {
          const cmd = parseRoutineCommand(trimmed)
          if ('error' in cmd) {
            setQuotaNotice({ lines: [cmd.error], fix: false, routine: true })
            return
          }
          const r = await a.createRoutine(project.id, { ...cmd, enabled: true })
          const next = r.nextAt ?? null
          setQuotaNotice({
            lines: [t('Rutina creada: «{name}» · {when}{next}. Está en la pestaña Rutinas.', { name: r.name, when: describeTrigger(r.trigger), next: next ? t(' (la próxima, {when})', { when: describeWhen(next) }) : '' })],
            fix: false,
            routine: true
          })
        }
      }
      else if (remember) {
        const entry = await a.addMemory(project.id, rememberInput(remember[2]))
        setQuotaNotice({
          lines: [entry ? t('Anotado en la memoria del proyecto ({id}, confirmado): {text}', { id: entry.id, text: entry.text }) : t('Eso ya estaba en la memoria.')],
          fix: false,
          memory: true
        })
      }
      else {
        restore = clearForSend()
        showWhenSent(await a.sendMessage({ projectId: project.id, text: trimmed, filePaths: files, ...fromProject, ...paneTarget(), ...effortOf() }))
      }
      useComposer.getState().clearSent()
    } catch (e) {
      restore?.()
      setError(errorText(e))
    } finally {
      setSending(false)
    }
  }

  /**
   * Lanza una plantilla de la fila de encima (el texto ya va con los huecos rellenos). Los archivos que estuvieran
   * preparados van con ella; lo escrito en el cuadro se queda. true si se envió.
   */
  async function launchTemplate(tpl: TaskTemplate | null, filled: string): Promise<boolean> {
    const a = api
    if (!a || !project || blockedReason || simulate) return false
    if (isDemo) useCowork.getState().setMode('live')
    setError(null)
    setQuotaNotice(null)
    try {
      await a.sendMessage({ projectId: project.id, text: filled, filePaths: files, ...fromProject, ...paneTarget(), ...effortOf(), ...(tpl ? { templateId: tpl.id } : {}) })
      if (files.length || deliverables.length) useComposer.setState((c) => ({ files: [], deliverables: [], sentNonce: c.sentNonce + 1 }))
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    }
  }

  /**
   * Elige una orden de la lista del «/». Las que no llevan nada detrás («/uso», «/model», «/nuevo») se hacen ya; las
   * demás dejan «/orden » en el cuadro para escribir lo de detrás.
   */
  function chooseCommand(i: number): void {
    const c = cmdList[i]
    if (!c) return
    if (c.runs) {
      setMentionClosed(`/${c.command}`)
      void send(`/${c.command}`)
      return
    }
    setText(`/${c.command} `)
    taRef.current?.focus()
  }

  /** Elige una función del menú «+»: las que no llevan nada detrás se hacen ya; las demás quedan como etiqueta en el cuadro. */
  function chooseFuncion(fn: Funcion): void {
    setMasOpen(false)
    const c = BUILTIN_COMMANDS.find((x) => x.name === fn.command)
    if (!c) return
    if (!c.args) {
      void send(`/${c.name}`)
      return
    }
    setText(`/${c.name} ${shownText.trimStart()}`)
    taRef.current?.focus()
  }

  /** Elige un agente de la lista del «@»: donde estaba lo escrito queda «@Nombre » y el resto del mensaje sigue igual. */
  function chooseMention(i: number): void {
    const a = mentionList[i]
    if (!a || !mention) return
    const next = insertMention(text, mention, a)
    setText(next.text)
    setCaret({ text: next.text, at: next.caret })
    const ta = taRef.current
    ta?.focus()
    // El cursor, justo detrás del nombre, para seguir escribiendo donde estabas.
    const at = Math.max(0, next.caret - (funcionElegida(next.text)?.prefix.length ?? 0))
    requestAnimationFrame(() => ta?.setSelectionRange(at, at))
  }

  /**
   * Ctrl+V con imágenes o archivos: se guardan y se adjuntan. Un texto muy largo (ver textoLargo.ts) va como archivo .md
   * adjunto en vez de llenar el cuadro; el texto normal se pega como siempre.
   */
  async function onPaste(e: ClipboardEvent<HTMLTextAreaElement>): Promise<void> {
    const a = api
    if (!a) return
    const pasted = Array.from(e.clipboardData.files)
    if (pasted.length === 0) {
      const texto = e.clipboardData.getData('text/plain')
      if (!esTextoLargo(texto)) return
      e.preventDefault()
      setError(null)
      try {
        const path = await a.savePastedFile(nombreTextoPegado(), new TextEncoder().encode(texto))
        addFiles([path])
      } catch (err) {
        setError(errorText(err))
      }
      return
    }
    e.preventDefault()
    setError(null)
    const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
    for (const [i, f] of pasted.entries()) {
      try {
        const ext = (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^\w]/g, '') || 'png'
        const generic = !f.name || /^image\.\w+$/i.test(f.name)
        const name = generic ? `captura-${stamp}${pasted.length > 1 ? `-${i + 1}` : ''}.${ext}` : f.name
        const path = await a.savePastedFile(name, new Uint8Array(await f.arrayBuffer()))
        addFiles([path])
      } catch (err) {
        setError(errorText(err))
      }
    }
  }

  async function pick(kind: 'any' | 'image'): Promise<void> {
    const a = api
    if (!a || !canAttach) return
    try {
      const paths = await a.pickFiles(kind)
      if (paths.length) addFiles(paths)
      // Con la burbuja abierta, la cierra ella al ver caer las gotas.
      taRef.current?.focus()
    } catch (e) {
      setError(errorText(e))
    }
  }

  // «Subir» del menú «+» también con Ctrl+U (Cmd+U en Mac), como en Claude.
  useEffect(() => {
    if (!canAttach) return
    const onKey = (e: KeyboardEvent): void => {
      if (!isUploadShortcut(e) || e.defaultPrevented) return
      // Solo con el chat a la vista: ni con el espacio a pantalla completa ni con una ventana abierta encima, ni
      // escribiendo en otro campo (Ctrl+U es de ese campo).
      const ta = taRef.current
      if (!ta || ta.offsetParent === null || ta.closest('[aria-hidden="true"]') || document.querySelector('[aria-modal="true"]')) return
      const el = document.activeElement as HTMLElement | null
      if (el && el !== ta && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) && !el.closest('[data-testid="mas-menu"]')) return
      e.preventDefault()
      setMasOpen(false)
      void pick('any')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // «Agregar carpeta» del menú «+»: la carpeta en la que trabajan los agentes (solo en la app de escritorio).
  const canPickFolder = !!api && !!project && !isWeb && !simulate
  async function pickFolder(): Promise<void> {
    const a = api
    setMasOpen(false)
    if (!a || !project) return
    try {
      const p = await a.pickProjectFolder(project.id)
      if (p) useCowork.setState((st) => ({ live: { ...st.live, project: p } }))
    } catch (e) {
      setError(errorText(e))
    }
  }

  // Mientras escucha: contador y corte por tiempo.
  useEffect(() => {
    if (dict !== 'on') return
    const started = Date.now()
    setElapsed(0)
    const id = window.setInterval(() => {
      const ms = Date.now() - started
      setElapsed(ms)
      if (ms >= MAX_DICTATION_MS) void stopDictation()
    }, 250)
    return () => window.clearInterval(id)
  }, [dict]) // eslint-disable-line react-hooks/exhaustive-deps

  /** El dictado ya no manda sobre el cuadro: lo escrito se queda como está. */
  function dropDictation(d: Dictation | null = dictRef.current): void {
    d?.live?.cancel()
    if (dictRef.current !== d) return
    dictRef.current = null
    dictTicket.current++
    setDict(null)
  }

  // Si escribes a mano, eliges una plantilla o cambias de chat, manda eso: el dictado se para y no vuelve a tocar lo escrito.
  useEffect(() => useComposer.subscribe((c) => {
    const d = dictRef.current
    if (!d || (c.text === d.written && currentDraftChat() === d.chat)) return
    d.live?.release()
    if (currentDraftChat() !== d.chat || !d.live?.missing()) return dropDictation(d)
    // Lo dicho que aún no había salido (p. ej. la primera vez, preparando el dictado) no se pierde: se añade al final.
    Object.assign(d, { before: c.text, after: '', original: c.text, written: c.text })
    void stopDictation()
  }), []) // eslint-disable-line react-hooks/exhaustive-deps
  // Al cerrar el chat se suelta el micrófono.
  useEffect(() => () => {
    dictTicket.current++
    dictRef.current?.live?.cancel()
    dictRef.current = null
  }, [])

  async function toggleMic(): Promise<void> {
    if (dict === 'on') return stopDictation()
    // Que el dictado no oiga a kywai leyendo.
    stopReading()
    const a = api
    if (!a || !canDictate || fix.phase || dict === 'starting' || dictRef.current?.live?.missing()) return
    // Quedaba algo por repasar de antes: se deja como está y se empieza otra vez.
    dropDictation()
    setError(null)
    if (needsHttps) {
      try {
        const link = await a.getHttpsLink(location.hostname)
        if (link) setHttpsLink(link)
        else setError(t('El navegador solo deja usar el micrófono con HTTPS y no se pudo preparar la versión segura. Revisa en el Mac: ⚙ → Ajustes → Acceso desde otros dispositivos'))
      } catch (e) {
        setError(errorText(e))
      }
      return
    }
    // Lo dictado entra donde está el cursor (al final si no has tocado el cuadro).
    const now = useComposer.getState().text
    const at = caret?.text === now ? Math.max(caret.at, prefix.length) : now.length
    const d: Dictation = { live: null, before: now.slice(0, at), after: now.slice(at), original: now, written: now, chat: currentDraftChat() }
    const ticket = ++dictTicket.current
    dictRef.current = d
    setDict('starting')
    try {
      if (!(await a.requestMicrophone())) throw Object.assign(new Error('mic'), { name: 'NotAllowedError' })
      if (ticket !== dictTicket.current) return
      const live = await startLiveDictation({
        transcribe: (wav, pass) => transcribeDictation(a, wav, pass, lang()),
        onText: (said) => {
          if (dictRef.current !== d) return
          const next = insertDictated(d.before, said, d.after)
          d.written = next.text
          dictCaret.current = next.caret
          setCaret({ text: next.text, at: next.caret })
          setText(next.text)
        },
        onError: (e) => dictRef.current === d && setError(micError(e)),
        onLevel: (l) => micRef.current?.style.setProperty('--level', l.toFixed(2)),
        onQuiet: () => dictRef.current === d && void stopDictation(),
        onEnded: () => dictRef.current === d && void stopDictation()
      })
      if (ticket !== dictTicket.current) return live.cancel()
      d.live = live
      setDict('on')
      taRef.current?.focus()
    } catch (e) {
      if (ticket !== dictTicket.current) return
      dropDictation(d)
      setError(micError(e))
    }
  }

  /** ■: deja de escuchar. El texto se queda en el cuadro para corregirlo o enviarlo mientras llega el último repaso. */
  async function stopDictation(polishMs?: number): Promise<void> {
    const d = dictRef.current
    if (!d?.live) return
    setDict('polish')
    taRef.current?.focus()
    await d.live.finish(polishMs)
    if (dictRef.current !== d) return
    // Al enviar, si ya había algo escrito, va eso aunque no se oyera nada.
    const heard = d.live.text() || (polishMs !== undefined && d.written.trim())
    if (!heard && !useComposer.getState().error) setError(t('No se entendió nada. Revisa que el micrófono sea el correcto y que no esté silenciado.'))
    dropDictation(d)
  }

  /** Termina el dictado para enviarlo. false si no hay que enviar: falló algo o se cambió el texto mientras tanto. */
  async function finishForSend(): Promise<boolean> {
    const d = dictRef.current
    if (!d) return true
    setError(null)
    setSending(true)
    try {
      await stopDictation(POLISH_MS)
      return !useComposer.getState().error && currentDraftChat() === d.chat && useComposer.getState().text === d.written
    } finally {
      setSending(false)
    }
  }

  /** La varita: di cómo quieres el texto. Si estabas dictando, primero se termina el dictado. */
  async function toggleFix(): Promise<void> {
    if (fix.phase === 'listening') return fix.finish(prefix)
    if (fix.phase || !canDictate || sending) return
    stopReading()
    setError(null)
    if (dictRef.current) {
      const d = dictRef.current
      await stopDictation(POLISH_MS)
      if (useComposer.getState().error || currentDraftChat() !== d.chat) return
    }
    await fix.start(prefix)
  }

  /** ✕: quita lo dictado y deja el cuadro como estaba antes de hablar. */
  function discardDictation(): void {
    const d = dictRef.current
    if (!d) return
    dropDictation(d)
    setText(d.original)
    taRef.current?.focus()
  }

  /** Detiene esas peticiones (todas si no se indica). */
  async function stopRuns(ids: string[]): Promise<void> {
    const a = api
    setStopOpen(false)
    if (!a || !ids.length || stopping) return
    setStopping(true)
    try {
      for (const id of ids) await a.cancelRun(id)
    } catch (e) {
      setError(errorText(e))
      setStopping(false)
    }
  }

  /** Con una petición en marcha se detiene directamente; con varias, se elige cuál (o todas). */
  function onStop(): void {
    if (activeRunIds.length > 1) setStopOpen((o) => !o)
    else void stopRuns(activeRunIds)
  }

  /** Texto corto de cada petición en marcha (su mensaje) para el menú de «Detener». */
  function runLabel(runId: string): string {
    const m = useCowork.getState().live.messages.find((x) => x.runId === runId && x.author.type === 'user')
    const text = (m?.text || t('Petición')).replace(/\s+/g, ' ').trim()
    const ago = m ? Math.max(0, Math.round((Date.now() - m.createdAt) / 60_000)) : null
    return `${text.length > 48 ? `${text.slice(0, 47)}…` : text}${ago != null ? t(' · hace {ago} min', { ago }) : ''}`
  }

  return (
    <div className={s.composer}>
      {masOpen && (
        <MasMenu
          api={api}
          canAttach={canAttach}
          uploadTitle={attachTitle ?? null}
          artifacts={projectArtifacts}
          onUpload={() => {
            setMasOpen(false)
            void pick('any')
          }}
          onEntrega={(a) => {
            setMasOpen(false)
            useComposer.getState().addDeliverable({ kind: 'artifact', id: a.id, name: a.name || basename(a.relPath), projectId: a.projectId })
            taRef.current?.focus()
          }}
          onFolder={canPickFolder ? () => void pickFolder() : null}
          folderName={project?.workDir ? basename(project.workDir) : null}
          onDrive={() => {
            setMasOpen(false)
            if (!shownText.trim()) setText(`${prefix}${t('De mi Google Drive: ')}`)
            taRef.current?.focus()
          }}
          onChooseFuncion={chooseFuncion}
          research={research}
          onResearch={() => {
            setResearch(!research)
            setMasOpen(false)
            taRef.current?.focus()
          }}
          onManageConnectors={() => {
            setMasOpen(false)
            openSettingsAt('connectors')
          }}
          onClose={() => setMasOpen(false)}
        />
      )}
      {templateBarShown && <TemplateBar disabled={!!blockedReason || simulate || !!dict || !!fix.phase} onLaunch={launchTemplate} onSend={(text) => launchTemplate(null, text)} />}
      {(files.length + deliverables.length > 0 || dropsRising) && (
        <ul className={s.pending} aria-label={t('Archivos para adjuntar')}>
          <AttachDrops api={api} files={files} deliverables={deliverables} />
          {deliverables.map((d) => (
            <li key={d.id} className={s.chip} title={t('Del proyecto: {name}', { name: d.name })}>
              <FileTypeIcon name={d.name} size={14} />
              <span className={s.chipName}>{d.name}</span>
              <button
                type="button"
                className={s.chipRemove}
                onClick={() => removeDeliverable(d.id)}
                aria-label={t('Quitar {name}', { name: d.name })}
                title={t('Quitar')}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
          {files.map((p) => {
            const name = basename(p)
            return (
              <li key={p} className={s.chip} title={p}>
                <FileTypeIcon name={name} size={14} />
                <span className={s.chipName}>{name}</span>
                <button
                  type="button"
                  className={s.chipRemove}
                  onClick={() => removeFile(p)}
                  aria-label={t('Quitar {name}', { name })}
                  title={t('Quitar')}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {replyTo && !simulate && (
        <div className={s.replyBar} role="status">
          <Reply size={14} aria-hidden="true" className={s.replyIcon} />
          <span className={s.replyText}>
            <strong>{t('Respondes a {name}', { name: replyTo.name })}</strong>
            <span className={s.replyQuote}>«{replyTo.excerpt}»</span>
          </span>
          <button type="button" className={s.chipRemove} onClick={() => setReplyTo(null)} aria-label={t('No responder a esta respuesta')} title={t('Quitar')}>
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className={s.row} data-tour="escribir">
        <div className={cx(s.inputWrap, !!blockedReason && s.inputBlocked)}>
          {research && (
            <div className={s.funcChip} role="status">
              <span className={s.cmdIcon} aria-hidden="true">
                <FileSearch size={14} />
              </span>
              <span className={s.funcChipText}>
                <strong>{t('Investigación')}</strong>
                <span>{t('busca en varias fuentes y las cita')}</span>
              </span>
              <button type="button" className={s.chipRemove} onClick={() => setResearch(false)} aria-label={t('Apagar Investigación')} title={t('Quitar')}>
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          )}
          {elegida && (
            <div className={s.funcChip} role="status">
              <span className={s.cmdIcon} aria-hidden="true">
                <CommandGlyph icon={BUILTIN_COMMANDS.find((c) => c.name === elegida.funcion.command)?.icon ?? 'manual'} />
              </span>
              <span className={s.funcChipText}>
                <strong>{t(elegida.funcion.title)}</strong>
                <span>{elegidaOwner ? t('la hace {name}', { name: elegidaOwner.name }) : t('la hace el Agente kywai')}</span>
              </span>
              <button type="button" className={s.chipRemove} onClick={() => setText(shownText)} aria-label={t('Quitar la función')} title={t('Quitar')}>
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          )}
          {dict && (
            <div className={s.recBar} role="status">
              <span className={cx(s.recDot, dict !== 'on' && s.recDotOff)} aria-hidden="true" />
              {dict === 'on' && <span className={s.recTime} aria-hidden="true">{clock(elapsed)}</span>}
              <span className={s.recText}>
                {dict === 'starting'
                  ? t('Preparando el micrófono…')
                  : dict === 'polish'
                    ? t('Repasando lo último que has dicho…')
                    : elapsed > 8000 && text === dictRef.current?.original
                      ? t('Te escucho… El texto tarda un poco la primera vez, mientras se prepara el dictado.')
                      : t('Te escucho: habla y se va escribiendo')}
              </span>
              <button type="button" className={s.recCancel} onClick={discardDictation} aria-label={t('Descartar lo dictado')} title={t('Descartar lo dictado')}>
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}
          {fix.phase && (
            <div className={s.recBar} role="status">
              <span className={cx(s.recDot, fix.phase !== 'listening' && s.recDotOff)} aria-hidden="true" />
              <span className={s.recText}>
                {fix.phase === 'starting'
                  ? t('Preparando el micrófono…')
                  : fix.phase === 'thinking'
                    ? fix.order
                      ? t('Corrigiendo: «{order}»', { order: fix.order })
                      : t('Entendiendo lo que has dicho…')
                    : fix.order
                      ? `«${fix.order}»`
                      : t('Di qué cambio: «acórtalo», «más amable», «cambia lunes por martes»')}
              </span>
              <button type="button" className={s.recCancel} onClick={fix.cancel} aria-label={t('Cancelar la corrección')} title={t('Cancelar la corrección')}>
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}
          {!fix.phase && !dict && fix.last && (
            <div className={s.recBar} role="status">
              <span className={s.recText}>{t('Corregido: «{order}»', { order: fix.last.order })}</span>
              <button type="button" className={cx(u.btn, u.btnGhost, u.btnSm)} onClick={fix.undo}>
                <Undo2 size={14} aria-hidden="true" />
                {t('Deshacer')}
              </button>
            </div>
          )}
          {nextShown && (
            <div ref={ghostRef} className={s.ghost} aria-hidden="true">
              {nextShown}{' '}
              <span className={s.ghostTab}>⇥ Tab</span>
            </div>
          )}
          <textarea
            ref={taRef}
            className={cx(s.input, !!nextShown && s.inputGhost)}
            rows={1}
            value={shownText}
            placeholder={elegida ? t('Cuéntale qué quieres, o envíalo tal cual…') : placeholder}
            aria-label={t('Escribe una tarea para el equipo')}
            data-composer=""
            title={blockedReason ?? t('Intro para enviar · Mayús+Intro para nueva línea')}
            onChange={(e) => {
              setText(prefix + e.target.value)
              setCaret({ text: prefix + e.target.value, at: prefix.length + e.target.selectionStart })
            }}
            onSelect={(e) => setCaret({ text: prefix + e.currentTarget.value, at: prefix.length + e.currentTarget.selectionStart })}
            onPaste={(e) => void onPaste(e)}
            role={mentionOpen || cmdOpen ? 'combobox' : undefined}
            aria-expanded={mentionOpen || cmdOpen ? true : undefined}
            aria-controls={mentionOpen ? 'composer-mentions' : cmdOpen ? 'composer-commands' : undefined}
            aria-activedescendant={mentionOpen ? `composer-mention-${mentionSel}` : cmdOpen ? `composer-command-${mentionSel}` : undefined}
            onKeyDown={(e) => {
              if (nextShown && !e.nativeEvent.isComposing && !e.shiftKey && (e.key === 'Tab' || e.key === 'ArrowRight')) {
                e.preventDefault()
                setText(nextShown)
                setCaret({ text: nextShown, at: nextShown.length })
                return
              }
              // Borrar al principio del cuadro quita la función elegida (como borrar una etiqueta).
              if (elegida && e.key === 'Backspace' && e.currentTarget.selectionStart === 0 && e.currentTarget.selectionEnd === 0) {
                e.preventDefault()
                setText(shownText)
                return
              }
              if (nextShown && nextMsg && e.key === 'Escape') {
                e.preventDefault()
                setNextDismissed(nextMsg.id)
                return
              }
              if ((mentionOpen || cmdOpen) && !e.nativeEvent.isComposing) {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  const n = suggestCount
                  setMentionIdx((mentionSel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
                  return
                }
                if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
                  e.preventDefault()
                  if (mentionOpen) chooseMention(mentionSel)
                  else chooseCommand(mentionSel)
                  return
                }
                if (e.key === 'Escape') {
                  e.preventDefault()
                  setMentionClosed(text)
                  return
                }
              }
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                // Intro mientras pides un cambio: ya lo has dicho todo.
                if (fix.phase) void fix.finish(prefix)
                else void send()
              }
              if (e.key === 'Escape' && fix.phase) {
                e.preventDefault()
                fix.cancel()
              }
            }}
          />
          {mentionOpen && (
            <ul id="composer-mentions" className={s.mentions} role="listbox" aria-label={t('Hablar directamente con un agente')}>
              <li className={s.mentionHead} aria-hidden="true">
                {t('Directo, sin pasar por el coordinador: recibe tu texto tal cual')}
              </li>
              {mentionList.map((a, i) => (
                <li
                  key={a.id}
                  id={`composer-mention-${i}`}
                  role="option"
                  aria-selected={i === mentionSel}
                  className={cx(s.mention, i === mentionSel && s.mentionOn)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    chooseMention(i)
                  }}
                  onMouseEnter={() => setMentionIdx(i)}
                >
                  <span className={s.mentionDot} style={{ background: a.color }} aria-hidden="true" />
                  <span className={s.mentionName}>{a.name}</span>
                  <span className={s.mentionModel}>{a.modelLabel}</span>
                </li>
              ))}
            </ul>
          )}
          {cmdOpen && (
            <ul id="composer-commands" className={s.mentions} role="listbox" aria-label={t('Órdenes del chat')}>
              <li className={s.mentionHead} aria-hidden="true">
                {t('Órdenes: elige una o sigue escribiendo para filtrar')}
              </li>
              {cmdList.map((c, i) => (
                <li
                  key={c.key}
                  id={`composer-command-${i}`}
                  title={`/${c.command}${c.args ? ` ${c.args}` : ''} · ${c.description}`}
                  role="option"
                  aria-selected={i === mentionSel}
                  className={cx(s.mention, i === mentionSel && s.mentionOn)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    chooseCommand(i)
                  }}
                  onMouseEnter={() => setMentionIdx(i)}
                >
                  <span className={s.cmdIcon} aria-hidden="true">
                    <CommandGlyph icon={c.icon} />
                  </span>
                  <span className={s.cmdName}>
                    <span className={s.mentionName}>/{c.command}</span>
                    {c.args && <span className={s.cmdArgs}> {c.args}</span>}
                  </span>
                  <span className={s.cmdDesc}>{c.description}</span>
                </li>
              ))}
            </ul>
          )}
          {/* Debajo del texto, a todo el ancho: a la izquierda adjuntar, imagen, micro y esfuerzo; a la derecha, enviar. */}
          <div className={s.tools} data-tour="herramientas">
            <button
              type="button"
              className={cx(m.plus, masOpen && m.plusOn)}
              onClick={() => {
                playUi(masOpen ? 'close' : 'open')
                setMasOpen(!masOpen)
              }}
              data-mas-toggle=""
              aria-expanded={masOpen}
              aria-haspopup="menu"
              aria-label={t('Añadir: archivos, funciones, conectores…')}
              title={t('Añadir: archivos, funciones, conectores…')}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
            <button
              ref={micRef}
              type="button"
              className={cx(u.iconBtn, s.tool, dict === 'on' && s.micOn)}
              onClick={() => void toggleMic()}
              disabled={!canDictate || dict === 'starting' || sending || !!fix.phase}
              aria-label={dict === 'on' ? t('Parar de dictar') : t('Dictar')}
              aria-pressed={dict === 'on'}
              title={micTitle}
            >
              {dict === 'starting' ? (
                <LoaderCircle size={18} aria-hidden="true" className={u.spin} />
              ) : dict === 'on' ? (
                <Square size={14} aria-hidden="true" fill="currentColor" />
              ) : (
                <Mic size={18} aria-hidden="true" />
              )}
            </button>
            {/* Corregir por voz: solo cuando hay algo escrito que corregir. */}
            {canDictate && !needsHttps && (shownText.trim() || fix.phase) && (
              <button
                ref={fixRef}
                type="button"
                className={cx(u.iconBtn, s.tool, fix.phase === 'listening' && s.micOn)}
                onClick={() => void toggleFix()}
                disabled={dict === 'starting' || sending || fix.phase === 'starting' || fix.phase === 'thinking'}
                aria-label={fix.phase === 'listening' ? t('Aplicar la corrección') : t('Corregir por voz')}
                aria-pressed={fix.phase === 'listening'}
                title={fix.phase === 'listening' ? t('Aplicar la corrección') : t('Corregir por voz: di cómo quieres el texto')}
              >
                {fix.phase === 'starting' || fix.phase === 'thinking' ? (
                  <LoaderCircle size={18} aria-hidden="true" className={u.spin} />
                ) : (
                  <WandSparkles size={18} aria-hidden="true" />
                )}
              </button>
            )}
            {/* «Manos libres» (como Freefall y Skydive): en la app de escritorio, también con tu espacio de kywai Cloud dentro. */}
            {!simulate && (!isWeb || isEscritorio || enApp) && <HandsFreeButton projectId={project?.id ?? null} />}
            {!simulate && <EffortPicker value={effort} onChange={setEffort} />}
            {/* En kywai Cloud los agentes tienen siempre acceso completo a su espacio: no hay nada que elegir. */}
            {!simulate && !!api && project && !isCloud && <AccessPicker project={project} onError={setError} />}
            {canReadAloud() && !simulate && <ReadAloudButton />}
          </div>
          {/* Detener, voz en directo y enviar van juntos, abajo a la derecha. */}
          <div className={s.actions}>
            {showStop && (
              <button
                ref={stopRef}
                type="button"
                className={s.stop}
                onClick={onStop}
                disabled={stopping}
                aria-label={activeRunIds.length > 1 ? t('Detener: {length} peticiones en marcha', { length: activeRunIds.length }) : t('Detener el trabajo en curso')}
                title={activeRunIds.length > 1 ? t('Elegir qué petición detener') : t('Detener el trabajo en curso')}
                aria-haspopup={activeRunIds.length > 1 ? 'menu' : undefined}
                aria-expanded={activeRunIds.length > 1 ? stopOpen : undefined}
              >
                {stopping ? (
                  <LoaderCircle size={13} aria-hidden="true" className={u.spin} />
                ) : (
                  <Square size={11} aria-hidden="true" fill="currentColor" />
                )}
                <span>{stopping ? t('Deteniendo') : activeRunIds.length > 1 ? t('Detener ({n})', { n: activeRunIds.length }) : t('Detener')}</span>
              </button>
            )}
            <Popover
              open={stopOpen && activeRunIds.length > 1}
              onClose={() => setStopOpen(false)}
              anchorRef={stopRef}
              align="end"
              side="above"
              role="menu"
              ariaLabel={t('Qué petición detener')}
              className={s.stopMenu}
              initialFocus="first"
              onKeyDown={menuKeyNav}
            >
              <button type="button" role="menuitem" className={s.stopItem} onClick={() => void stopRuns(activeRunIds)}>
                <Square size={11} aria-hidden="true" fill="currentColor" />
                <span>{t('Detener todo ({n} peticiones)', { n: activeRunIds.length })}</span>
              </button>
              {[...activeRunIds].reverse().map((id) => (
                <button key={id} type="button" role="menuitem" className={s.stopItem} onClick={() => void stopRuns([id])}>
                  <span className={s.stopDot} aria-hidden="true" />
                  <span>{t('Solo «{name}»', { name: runLabel(id) })}</span>
                </button>
              ))}
            </Popover>
            {/* «Hablar con kywai» va a la derecha, junto a enviar: a la izquierda ya están el micro y el altavoz. */}
            {canTalkLive() && !simulate && <LiveVoiceButton onSettings={openLiveVoiceSettings} />}
            <button
              type="button"
              className={s.send}
              data-tour="enviar"
              data-no-click-sound=""
              onClick={(e) => {
                // La flecha sale disparada (Composer.module.css): se quita y se vuelve a poner para repetirla cada vez.
                const btn = e.currentTarget
                delete btn.dataset.sent
                void btn.offsetWidth
                btn.dataset.sent = ''
                void send()
              }}
              disabled={!canSend}
              aria-label={simulate ? t('Enviar (simulación)') : isDemo ? t('Enviar al equipo real') : t('Enviar')}
              title={blockedReason ?? (simulate ? t('Enviar (simulación)') : isDemo ? t('Enviar al equipo real') : t('Enviar'))}
            >
              <MetalLiquido activo={canSend && !sending} />
              {sending ? (
                <LoaderCircle size={17} aria-hidden="true" className={u.spin} />
              ) : (
                <ArrowRight size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {quotaNotice && !error && (
        <div className={cx(s.hint, s.hintLines)} role="status">
          {quotaNotice.routine ? (
            <CalendarClock size={13} aria-hidden="true" />
          ) : quotaNotice.memory ? (
            <Brain size={13} aria-hidden="true" />
          ) : (
            <Gauge size={13} aria-hidden="true" />
          )}
          <div>
            {quotaNotice.lines.map((line) => (
              <span key={line}>{line}</span>
            ))}
            {quotaNotice.fix && <ClaudeDirectFix />}
          </div>
        </div>
      )}

      {httpsLink && !error && (
        <p className={s.hint} role="status">
          <Info size={13} aria-hidden="true" />
          <span>
            {t('El navegador solo deja usar el micrófono en la versión segura (HTTPS).')}{' '}
            <a className={s.hintLink} href={httpsLink.url}>
              {t('Abrir la versión segura')}
            </a>
            {httpsLink.selfSigned && (
              <>
                {' '}
                {t('La primera vez avisará de que la conexión no es privada: es el certificado propio de kywai en tu equipo. Pulsa «Configuración avanzada» → «Continuar» (en iPhone: «Mostrar detalles» → «visitar este sitio web»).')}
              </>
            )}
          </span>
        </p>
      )}

      {/* Sin micrófono: los pasos para darle permiso y el botón que abre el ajuste justo (como en «Manos libres»). */}
      {micBad && <PermisoMicrofono key={micBad} compact start={micBad} onClose={() => setError(null)} />}
      {!micBad && (error || (isDemo && !simulate) || blockedReason) && (
        <p className={cx(s.hint, error ? s.hintError : isDemo ? s.hintDemo : undefined)} role={error ? 'alert' : undefined}>
          {error ? <AlertCircle size={13} aria-hidden="true" /> : <Info size={13} aria-hidden="true" />}
          <span>{error ?? (isDemo && !simulate ? t('Estás viendo la demo: al enviar volverás a los datos reales') : blockedReason)}</span>
        </p>
      )}
    </div>
  )
}

/**
 * El altavoz junto al micrófono: activado, kywai lee en voz alta la respuesta final de cada petición (no los pasos).
 * Mientras lee, un toque lo calla; si no, lo activa o lo apaga. La voz se elige en Ajustes.
 */
function ReadAloudButton() {
  const on = useReadAloud((r) => r.on)
  const speaking = useReadAloud((r) => !!r.speaking)
  const loading = useReadAloud((r) => r.loading)
  const error = useReadAloud((r) => r.error)
  const fallback = useReadAloud((r) => r.fallback)
  const label = speaking ? t('Dejar de leer esta respuesta') : on ? t('Dejar de leer las respuestas en voz alta') : t('Leer las respuestas en voz alta')
  const title = speaking
    ? t('Leyendo la respuesta… pulsa para callarla')
    : error && on
      ? t('No se pudo leer la última respuesta: {error}', { error })
      : fallback && on
        ? t('Tu voz para leer no salió ({error}), así que se leyó con la de reserva. Cámbiala en Ajustes → Sonido y voz.', { error: fallback })
        : on
        ? t('Leyendo en voz alta la respuesta final de cada petición. Pulsa para apagarlo; la voz se cambia en Ajustes.')
        : t('Leer en voz alta la respuesta final de cada petición (la voz se elige en Ajustes)')
  return (
    <button
      type="button"
      className={cx(u.iconBtn, s.tool, on && s.speakerOn, speaking && !loading && s.speakerTalking)}
      onClick={() => (speaking ? stopReading() : useReadAloud.getState().setOn(!on))}
      aria-label={label}
      aria-pressed={on}
      title={title}
    >
      {loading ? <LoaderCircle size={18} aria-hidden="true" className={u.spin} /> : on ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
    </button>
  )
}
