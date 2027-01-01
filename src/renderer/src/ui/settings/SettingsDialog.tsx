import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { IDIOMAS_VOZ } from '@shared/opcionesVoz'
import {
  Trash2,
  Smile,
  Cloud,
  Plug,
  ArrowLeftRight,
  Blocks,
  Bot,
  BellOff,
  BellRing,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Download,
  DownloadCloud,
  FlaskConical,
  FolderSync,
  Globe,
  HardDrive,
  Info,
  Languages,
  LogOut,
  Monitor,
  MonitorSmartphone,
  Music,
  Palette,
  RefreshCw,
  RotateCcw,
  Droplet,
  RotateCw,
  Server,
  MousePointerClick,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  UserCheck,
  Volume2,
  VolumeX,
  Wand2,
  Wrench,
  Award,
  Import,
  X,
  Gauge,
  GitBranch,
  Activity,
  Layers,
  MessageSquare,
  MessageSquareOff,
  MessageSquareWarning,
  AudioLines,
  Eye,
  LoaderCircle,
  Play,
  Square,
  CloudUpload,
  ArchiveRestore,
  Save,
  Cpu,
  Send,
  MessageCircle,
  Hash,
  Users,
  ExternalLink,
  Lightbulb,
  PiggyBank,
  Zap,
  Network,
  Mic,
  SquareTerminal,
  Search,
  HeartPulse,
  Sunrise,
  Radio
} from 'lucide-react'
import { useQuality, type QualityChoice } from '../../scene/quality'
import { useMeter } from '../../scene/perfStats'
import { useInboxAlert } from '@/lib/inboxAlert'
import { canReadAloud } from '@/lib/readAloud'
import { useEfectosLentos } from '@/lib/efectos'
import { ReadVoiceGrid, useReadVoiceName } from './ReadVoice'
import type { AgentAccess, AgentConfig, ClientUpdateState, PermissionLogEntry, CommandRule, CommandRuleAction, CommandRuleCheck, SlackStatus, TeamsStatus, TelegramStatus, UpdateChannel, WhatsAppStatus } from '@shared/types'
import { CHANNELS_LIVE } from '@shared/updateChannels'
import { MAX_INSTANCES, MAX_TEAM_PARALLEL, PLAN_INSTANCES, instancesFor } from '@shared/instances'
import { BRIDGE_ENGINE_LABEL, isLocalEngine } from '@shared/localEngines'
import { pcLabel, pcVerdict } from '@shared/pcPower'
import { catalogProgram } from '@shared/programCatalog'
import type { HardwareInfo } from '@shared/modelAdvisor'
import { useCowork, type SettingsTab } from '@/store/cowork'
import { api, backupApi, chooseModeAgain, clientActions, clientBridge, clientInfo, isEscritorio, isCloud, isNubeEnLaApp, isWeb, moveCloudApi, nubeClienteApi, volverAEsteEquipo, uninstallApi, type LendState } from '@/lib/api'
import { MoveCloudDialog } from './MoveCloudDialog'
import { CloudClientDialog } from './CloudClientDialog'
import { BackupDialog } from './BackupDialog'
import { UninstallDialog } from './UninstallDialog'
import { openProblemReport } from './ProblemReportDialog'
import { openServerFiles } from '@/lib/serverFiles'
import { isMuted, isSfxMuted, isVoiceMuted, subscribeAudio } from '@/lib/audio'
import { LANGS, lang, setLang, t } from '@/lib/i18n'
import { RemoteAccess } from '../header/RemoteAccess'
import { UpdateDialog } from '../header/UpdateDialog'
import { SyncDialog } from '../files/SyncDialog'
import { ElevenVoiceCard, ExtensionsTab } from './ExtensionsTab'
import { ConnectorsTab } from './ConnectorsTab'
import { MusicVolumeRow, SfxVolumeRow, VoiceVolumeRow } from '../header/AudioToggle'
import { AgentSkinGroup, ThemeGrid } from '../header/ThemeDialog'
import { useAgentSkin } from '@/scene/agentSkin'
import { setOwnTheme, themeLabel, useOwnTheme, useTheme } from '@/lib/theme'
import { ROLE_TITLE, explainWhere, useWhere } from '../header/useWhere'
import { MY_ACCOUNT_URL, myAccountUrl } from '../header/myAccount'
import { useEscape } from '../common/hooks'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './SettingsDialog.module.css'
import r from './CommandRules.module.css'
import { COMMAND_RULE_ACTIONS } from '@shared/commandRules'
import { canCall } from '@/lib/friendCall'
import { useMicLevel } from '@/lib/micClean'
import { MIC_LEVELS, type MicLevel } from '@/lib/micDsp'
import { useVozAvatar } from '@/lib/vozAvatar'
import { canTalkLive, playVoiceSample, pttLabel, setChoosingPttKey, stopVoiceSample, useLiveVoice, useVoiceSample } from '@/lib/liveVoice'
import { pttKeyFromEvent, type LiveListenMode } from '@shared/pushToTalk'
import { LIVE_VOICES } from '@shared/liveVoice'
import type { LiveVoiceEngine, LiveVoiceStatus } from '@shared/liveVoice'
import { hasPendingUpdate } from '@/lib/updateWatch'
import { oneButtonMode, updateReady } from '@/lib/updateEquipo'
import { reducedMotion } from '@/lib/motion'
import { Collapse } from './Fold'
import { VoiceWriting } from './VoiceWriting'
import { ActionButton, Switch } from './Interruptor'
import { HAY_NIA, NiaSettings } from './NiaSettings'
import { setTemplateBarShown, useTemplateBarShown } from '@/lib/templateBarPref'
import { setAgentsOn, useAgentsOn } from '@/lib/agentsPref'
import { ACENTOS, setAcento, useAcento, type AcentoId } from '@/lib/acento'
import { openDonate, openSettings, openSettingsAt, takeWantedSection } from './openSettings'
import { AccessSelect } from './AccessSelect'
import { SaludPart } from './SaludPart'
import { RESUMEN_DE_FABRICA } from '@shared/resumenManana'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'
import { enLaAppDeEscritorio, PermisoMicrofono } from '../setup/PermisoMicrofono'
// Abrir Ajustes y los permisos de los agentes viven aparte (openSettings.ts, AccessSelect.tsx): la cabecera, la barra y
// el chat los usan al abrir la app, y así esta ventana entera solo se carga al abrir Ajustes.
export { DONATE_URL, isSettingsKey, openDonate, openLiveVoiceSettings, openSettings, openSettingsAt } from './openSettings'
export { AccessSelect } from './AccessSelect'

type Sub = 'remote' | 'update' | 'sync' | null

/** Lo que tarda en recogerse el panel de Ajustes (un poco más que el width de .win:not(.winOpen) en el CSS, 320 ms). */
const PANEL_CLOSE_MS = 340

/** Ancho a partir del cual la ventana enseña la lista y el panel a la vez (por debajo, primero la lista sola). */
const WIDE_QUERY = '(min-width: 701px)'

/** Si la ventana es ancha. Sin matchMedia (pruebas) cuenta como ancha. */
function useWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia?.(WIDE_QUERY)
      m?.addEventListener('change', cb)
      return () => m?.removeEventListener('change', cb)
    },
    () => window.matchMedia?.(WIDE_QUERY).matches ?? true,
    () => true
  )
}

type TabGroup = 'you' | 'team' | 'system'

/** Quita tildes y mayúsculas para que «configuracion» encuentre «Configuración». */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/**
 * Ventana de Ajustes, «Lista limpia» (7 dic 2026, elegida por el equipo entre tres propuestas): a la izquierda una lista fina
 * con buscador y las secciones agrupadas en «Tú», «Equipo» y «Sistema»; a la derecha, los ajustes de la elegida, a la
 * vista y en tarjetas. En ventana ancha se abre ya en General; en estrecha (móvil, ventana pequeña) se ve primero la
 * lista y, al pulsar una sección, su panel entra por la derecha con «‹ Ajustes» para volver. Lo que tiene su propia
 * ventana (acceso desde otros dispositivos, actualizaciones, sincronizar) se abre en lugar de esta y, al cerrarla, se
 * vuelve aquí.
 *
 * `tab` (en el almacén) es lo que se pidió; `shown` es el panel que hay dentro ahora mismo y `open` si se ve.
 */
export function SettingsDialog() {
  const tab = useCowork((st) => st.settingsTab)
  const hasBackend = useCowork((st) => st.hasBackend)
  const client = clientActions()
  const [sub, setSub] = useState<Sub>(null)
  const close = (): void => openSettings(null)
  useEscape(!!tab && !sub, close)
  // Versión nueva esperando: «Acerca de» (donde se actualiza) brilla en amarillo, como la rueda ⚙.
  const updateGlow = useCowork((st) => hasPendingUpdate(st))
  // Se estira desde los bordes y esquinas, se maximiza y recuerda su tamaño (ResizableWin.tsx).
  const rz = useResizableWin('ajustes')
  const wide = useWide()
  const [query, setQuery] = useState('')
  const want: SettingsTab | null = tab && tab !== 'menu' ? tab : tab && wide ? 'general' : null
  const [shown, setShown] = useState<SettingsTab | null>(want)
  const [open, setOpen] = useState(false)
  const shownRef = useRef(shown)
  shownRef.current = shown
  useEffect(() => {
    if (!tab) {
      setShown(null)
      setOpen(false)
      return
    }
    const timers: number[] = []
    const openNext = (next: SettingsTab): void => {
      setShown(next)
      // Un fotograma después, para que el CSS vea el cambio de «cerrada» a «abierta» y lo anime.
      timers.push(window.setTimeout(() => setOpen(true), 30))
    }
    if (reducedMotion() || wide) {
      setShown(want)
      setOpen(want !== null)
    } else if (want === shownRef.current) {
      timers.push(window.setTimeout(() => setOpen(want !== null), 30))
    } else if (shownRef.current === null) {
      openNext(want!)
    } else {
      // Otra ya abierta: primero vuelve a su sitio y, cuando termina, se abre la nueva.
      setOpen(false)
      timers.push(
        window.setTimeout(() => {
          if (want) openNext(want)
          else setShown(null)
        }, PANEL_CLOSE_MS)
      )
    }
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [tab, want, wide])
  useEffect(() => {
    if (!tab) setQuery('')
  }, [tab])
  if (!tab) return null

  if (sub === 'remote') return <RemoteAccess onClose={() => setSub(null)} />
  if (sub === 'update') return <UpdateDialog onClose={() => setSub(null)} />
  if (sub === 'sync') return <SyncDialog onClose={() => setSub(null)} />

  type TabInfo = { id: SettingsTab; label: string; icon: ReactNode; tone: 'blue' | 'green' | 'orange'; group: TabGroup; words: string[] }
  // `words`: lo que hay dentro de cada sección, para que el buscador la encuentre (ya traducido al idioma de la app).
  const tabs: TabInfo[] = [
    { id: 'general', label: t('General'), icon: <SlidersHorizontal size={16} />, tone: 'blue', group: 'you', words: [t('Idioma'), t('Atajos sobre el chat'), t('Tus datos'), t('Copia de seguridad'), t('Importar de otras apps…')] },
    { id: 'look', label: t('Apariencia'), icon: <Palette size={16} />, tone: 'green', group: 'you', words: [t('Tema'), t('Espacio 3D'), t('Calidad del 3D'), t('Reducir efectos ambientales'), t('Fondo de cristal')] },
    { id: 'sound', label: t('Sonido y voz'), icon: <Volume2 size={16} />, tone: 'orange', group: 'you', words: [t('Volumen'), t('Música'), t('Voces de los agentes'), t('Hablar con kywai'), t('Avisos'), t('Silencio de noche'), 'ElevenLabs'] },
    ...(clientBridge()?.lendState ? [{ id: 'pc' as const, label: t('Este PC'), icon: <Cpu size={16} />, tone: 'green' as const, group: 'you' as const, words: [t('Conectar kywai cloud con este PC')] }] : []),
    ...(hasBackend ? [{ id: 'agents' as const, label: t('Agentes'), icon: <Bot size={16} />, tone: 'orange' as const, group: 'team' as const, words: [t('Tu equipo'), t('Tareas a la vez'), t('Permisos'), t('Reglas de comandos'), t('Cómo trabajan'), t('Hilos')] }] : []),
    ...(hasBackend ? [{ id: 'connectors' as const, label: t('Conectores'), icon: <Plug size={16} />, tone: 'blue' as const, group: 'team' as const, words: [] }] : []),
    ...(hasBackend ? [{ id: 'extensions' as const, label: t('Extensiones'), icon: <Blocks size={16} />, tone: 'green' as const, group: 'team' as const, words: [] }] : []),
    { id: 'connection', label: t('Conexión'), icon: <Smartphone size={16} />, tone: 'blue', group: 'system', words: [t('Este equipo'), t('Otros dispositivos'), 'Telegram', 'Slack', 'Microsoft Teams', 'WhatsApp', t('Cambiar de servidor')] },
    { id: 'advanced', label: t('Avanzado'), icon: <Wrench size={16} />, tone: 'green', group: 'system', words: [t('Pruebas'), t('Modo demo'), t('Medidor de rendimiento'), t('Desinstalar kywai')] },
    { id: 'about', label: t('Acerca de'), icon: <Info size={16} />, tone: 'orange', group: 'system', words: [t('Actualizaciones')] }
  ]
  const current = tabs.find((x) => x.id === shown) ?? null
  const selected = want ? (tabs.find((x) => x.id === want) ?? tabs[0]) : null
  const toneClass = { blue: s.toneBlue, green: s.toneGreen, orange: s.toneOrange }
  const groupName: Record<TabGroup, string> = { you: t('Tú'), team: t('Equipo'), system: t('Sistema') }
  const needle = fold(query.trim())
  const found = needle ? tabs.filter((x) => [x.label, ...x.words].some((w) => fold(w).includes(needle))) : tabs
  const groups = (['you', 'team', 'system'] as const).map((g) => ({ g, list: found.filter((x) => x.group === g) })).filter((x) => x.list.length > 0)

  return (
    <div className={s.backdrop} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={rz.ref}
        className={cx(s.win, open && s.winOpen)}
        style={rz.style}
        data-tour="ajustes-ventana"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <nav className={s.nav} aria-label={t('Ajustes')}>
          <h2 id="settings-title" className={s.navTitle} onDoubleClick={titleDoubleClick(rz)}>
            {t('Ajustes')}
          </h2>
          <label className={s.search}>
            <Search size={15} aria-hidden="true" className={s.searchIcon} />
            <input
              type="search"
              className={s.searchInput}
              placeholder={t('Buscar ajuste')}
              aria-label={t('Buscar ajuste')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              // Intro abre la primera sección encontrada.
              onKeyDown={(e) => {
                if (e.key === 'Enter' && found[0]) openSettings(found[0].id)
              }}
            />
          </label>
          <div role="tablist" aria-orientation="vertical" data-glide="" className={s.tabs}>
            {groups.map(({ g, list }) => (
              <div key={g} role="presentation" className={s.group}>
                <div role="presentation" className={s.groupName}>
                  {groupName[g]}
                </div>
                {list.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    role="tab"
                    aria-selected={x.id === selected?.id}
                    className={cx(s.tab, toneClass[x.tone], x.id === selected?.id && s.tabOn, x.id === 'about' && updateGlow && s.tabGlow)}
                    // En ventana estrecha, pulsar la que ya está abierta vuelve a la lista; en ancha se queda abierta.
                    onClick={() => openSettings(x.id === selected?.id && !wide ? 'menu' : x.id)}
                  >
                    <span className={s.tabIcon} aria-hidden="true">
                      {x.icon}
                    </span>
                    <span className={s.tabLabel}>{x.label}</span>
                    <ChevronRight size={15} aria-hidden="true" className={s.tabArrow} />
                  </button>
                ))}
              </div>
            ))}
            {groups.length === 0 && <p className={s.noResults}>{t('Sin resultados')}</p>}
          </div>
        </nav>
        {current && (
          <section className={s.body} role="tabpanel" aria-label={current.label} aria-hidden={!open}>
            <button type="button" className={s.back} onClick={() => openSettings('menu')}>
              <ChevronLeft size={16} aria-hidden="true" />
              {t('Ajustes')}
            </button>
            <MaxButton rz={rz} className={s.maxBtn} />
            <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} title={t('Cerrar (Esc)')} onClick={close}>
              <X size={18} aria-hidden="true" />
            </button>
            {/* Con la ventana ancha, las tarjetas y secciones van en dos columnas (SettingsDialog.module.css, .panel). */}
            <div key={current.id} className={s.panel}>
              {current.id === 'general' && <GeneralTab />}
              {current.id === 'look' && <LookTab />}
              {current.id === 'sound' && <SoundTab />}
              {current.id === 'pc' && <PcTab />}
              {current.id === 'agents' && <AgentsTab />}
              {current.id === 'connectors' && <ConnectorsTab openAt={openSettingsAt} />}
              {current.id === 'extensions' && <ExtensionsTab />}
              {current.id === 'connection' && <ConnectionTab openSub={setSub} client={!!client} />}
              {current.id === 'advanced' && <AdvancedTab />}
              {current.id === 'about' && <AboutTab openSub={setSub} />}
            </div>
          </section>
        )}
        {!current && (
          <button type="button" className={cx(u.iconBtn, s.closeMenu)} aria-label={t('Cerrar')} title={t('Cerrar (Esc)')} onClick={close}>
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {open && rz.grips}
    </div>
  )
}

function Head({ title, hint }: { title: string; hint: string }) {
  return (
    <header className={s.head}>
      <h3 className={s.title}>{title}</h3>
      <p className={s.subtitle}>{hint}</p>
    </header>
  )
}

/** Una fila: icono, nombre y explicación, y a la derecha su control (interruptor, botón, desplegable…). */
function Row({ icon, label, hint, children, disabled, glow, tour }: { icon: ReactNode; label: string; hint?: ReactNode; children?: ReactNode; disabled?: boolean; glow?: boolean; tour?: string }) {
  return (
    <div className={cx(s.row, disabled && s.rowDisabled, glow && s.rowGlow)} data-tour={tour}>
      <span className={s.rowIcon} aria-hidden="true">
        {icon}
      </span>
      <span className={s.rowText}>
        <span className={s.rowLabel}>{label}</span>
        {hint && <span className={s.rowHint}>{hint}</span>}
      </span>
      {children && <span className={s.rowCtl}>{children}</span>}
    </div>
  )
}

/** «Usar kywai Cloud en esta app» (solo la app de escritorio): esta ventana abre tu espacio en la nube. */

function CloudClientRow() {
  const [open, setOpen] = useState(false)
  if (isNubeEnLaApp) {
    // Ya estás en tu espacio dentro de la app: aquí se vuelve a usar este equipo (no con un botón sobre la pantalla).
    return (
      <Row icon={<Monitor size={18} />} label={t('Estás usando kywai Cloud en esta app')} hint={t('Vuelve a usar kywai con lo que tienes en este equipo. Tu espacio en la nube no se toca.')}>
        <ActionButton onClick={volverAEsteEquipo}>{t('Volver a este equipo')}</ActionButton>
      </Row>
    )
  }
  if (!nubeClienteApi()) return null
  return (
    <>
      <Row icon={<Cloud size={18} />} label={t('Usar kywai Cloud en esta app')} hint={t('Conecta esta app a tu espacio en la nube. Antes te pregunta si quieres pasar tus archivos, conversaciones y ajustes de agentes.')}>
        <ActionButton onClick={() => setOpen(true)}>{t('Conectar…')}</ActionButton>
      </Row>
      {open && <CloudClientDialog onClose={() => setOpen(false)} />}
    </>
  )
}

/** Pasar todo lo de esta self host a kywai Cloud (solo en la app de escritorio del servidor). */
function MoveCloudRow() {
  const [open, setOpen] = useState(false)
  // En la app de escritorio (Tauri) la mudanza va dentro de «Usar kywai Cloud en esta app».
  if (!moveCloudApi() || nubeClienteApi()) return null
  return (
    <>
      <Row icon={<CloudUpload size={18} />} label={t('Pasar a kywai cloud')} hint={t('Lleva tus chats, proyectos, agentes y ajustes a tu espacio en la nube, comprobando que no falte nada. Esta instalación no se toca.')}>
        <ActionButton onClick={() => setOpen(true)}>{t('Empezar…')}</ActionButton>
      </Row>
      {open && <MoveCloudDialog onClose={() => setOpen(false)} />}
    </>
  )
}

/** Copia de seguridad: guardarla en un archivo y volver a cargarla (en todas; desde otro dispositivo se descarga y se sube). */
function BackupRow() {
  const [open, setOpen] = useState<'save' | 'load' | null>(null)
  if (!backupApi()) return null
  return (
    <>
      <Row icon={<Save size={18} />} label={t('Copia de seguridad')} hint={t('Guarda en un archivo tus chats, proyectos, agentes y ajustes, y vuelve a cargarlos si algo va mal.')}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <ActionButton onClick={() => setOpen('save')}>{t('Guardar copia…')}</ActionButton>
          <ActionButton onClick={() => setOpen('load')}>
            <ArchiveRestore size={14} aria-hidden="true" /> {t('Cargar copia…')}
          </ActionButton>
        </div>
      </Row>
      {open && <BackupDialog mode={open} onClose={() => setOpen(null)} />}
    </>
  )
}

/** Cambiar entre servidor, cliente de otro kywai o kywai Cloud (solo en la app de escritorio). */
function ModeRow() {
  const where = useWhere()
  const again = chooseModeAgain()
  if (!again || !where || where.role === 'browser') return null
  return (
    <Row
      icon={<ArrowLeftRight size={18} />}
      label={t('Cómo se usa este equipo')}
      hint={`${ROLE_TITLE[where.role]}. ${t('Cámbialo a servidor, cliente de otro kywai o kywai Cloud: se reinicia y te lo vuelve a preguntar.')}`}
    >
      <ActionButton onClick={() => void again()}>{t('Cambiar…')}</ActionButton>
    </Row>
  )
}

/**
 * «Conectar kywai cloud con este PC» (app de escritorio con kywai cloud): un solo interruptor para que la nube use este
 * equipo en lo pesado: sus modelos de IA, sus imágenes (Draw Things o ComfyUI), los vídeos con su estudio y los
 * programas que haga falta instalar (siempre preguntando antes en el chat). Debajo, «Elegir qué hace» deja apagar una
 * parte. Solo pasan trabajos de tu cuenta, nunca archivos ni órdenes sueltas. Apagado de serie.
 */
function PcTab() {
  return (
    <>
      <Head title={t('Conectar kywai cloud con este PC')} hint={t('Lo pesado que pidas en la web o el móvil lo hace este equipo, con su potencia.')} />
      <ConnectPcSection />
    </>
  )
}

function ConnectPcSection() {
  const bridge = clientBridge()
  const [state, setState] = useState<LendState | null>(null)
  const [pc, setPc] = useState<{ hardware?: HardwareInfo; programs: string[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [more, setMore] = useState(false)
  useEffect(() => {
    if (!bridge?.lendState) return
    let alive = true
    void bridge.lendState().then((st) => alive && setState(st)).catch(() => undefined)
    void bridge.pcInfo?.().then((info) => alive && setPc(info)).catch(() => undefined)
    const off = bridge.onLendState?.((st) => alive && setState((prev) => ({ ...st, lending: st.lending, pc: st.pc ?? prev?.pc, computer: st.computer ?? prev?.computer })))
    return () => {
      alive = false
      off?.()
    }
  }, [bridge])
  if (!bridge?.lendState || !bridge.setLending || !state) return null
  const on = state.lending || !!state.pc || !!state.computer
  const engines = state.engines.filter((e) => e.running)
  const models = engines
  const doing = state.installing
    ? t('Instalando {name} para tus tareas…', { name: catalogProgram(state.installing)?.name ?? state.installing })
    : state.busy
      ? t('Trabajando para la nube…')
      : null
  const hint = !on
    ? t('Lo pesado que pidas en la web o el móvil (modelos de IA, instalar programas, usar sus apps) lo hace este equipo. Si lo apagas a mitad, lo termina la nube. Solo le llegan trabajos de tu cuenta: nada de archivos ni órdenes sueltas.')
    : (state.error ?? doing ?? (state.connected ? t('Conectado: la nube usa este equipo para lo pesado') : t('Conectando con tu kywai…')))
  const change = (next: boolean): void => {
    setBusy(true)
    setState({ ...state, lending: next, pc: next, computer: next && !!bridge.setComputerLend })
    const done = bridge.setConnect ? bridge.setConnect(next) : Promise.all([bridge.setLending!(next), bridge.setComputerLend?.(next)]).then(() => undefined)
    void done.finally(() => setBusy(false))
  }
  const chips: { label: string; ok: boolean; title: string }[] = [
    { label: t('Modelos de IA'), ok: state.lending && models.length > 0, title: models.length ? models.map((e) => BRIDGE_ENGINE_LABEL[e.engine]).join(', ') : t('Abre Ollama, LM Studio o Colibri, o pídele a kywai que instale uno') },
    { label: t('Programas'), ok: on, title: pc?.programs.length ? pc.programs.map((id) => catalogProgram(id)?.name ?? id).join(', ') : t('kywai te pregunta antes de instalar ninguno') },
    ...(bridge.setComputerLend ? [{ label: t('Ratón y teclado'), ok: !!state.computer, title: t('Los agentes de la web o el móvil usan los programas de este equipo; lo ves en vivo con el botón Parar') }] : [])
  ]
  return (
    <div className={s.block}>
      <Row icon={<Cpu size={18} />} label={t('Conectar kywai cloud con este PC')} hint={hint} glow={on && state.busy}>
        <Switch on={on} disabled={busy} label={t('Conectar kywai cloud con este PC')} onChange={() => change(!on)} />
      </Row>
      {pc?.hardware && <Row icon={<HardDrive size={18} />} label={t('Tu PC: {pc}', { pc: pcLabel(pc.hardware) })} hint={t(pcVerdict(pc.hardware))} />}
      {on && (
        <div className={s.pcChips}>
          {chips.map((c) => (
            <span key={c.label} className={cx(s.pcChip, !c.ok && s.pcChipOff)} title={c.title}>
              {c.label}
            </span>
          ))}
        </div>
      )}
      <Row icon={<SlidersHorizontal size={18} />} label={t('Elegir qué hace')} hint={t('Con varios equipos conectados, kywai da cada parte del pedido al que antes la termina.')}>
        <ActionButton onClick={() => setMore((v) => !v)}>{more ? t('Ocultar') : t('Elegir')}</ActionButton>
      </Row>
      {more && (
        <>
          <Row icon={<Bot size={18} />} label={t('Modelos de IA')} hint={t('Ollama, LM Studio y Colibri de este equipo')}>
            <Switch
              on={state.lending}
              disabled={busy}
              label={t('Modelos de IA')}
              onChange={() => {
                setState({ ...state, lending: !state.lending })
                void bridge.setLending!(!state.lending)
              }}
            />
          </Row>
          {bridge.setComputerLend && (
            <Row icon={<MousePointerClick size={18} />} label={t('Ratón y teclado')} hint={t('Los agentes de la web o el móvil usan los programas de este equipo, con tu permiso. Lo ves en vivo y lo paras cuando quieras (Ctrl+Alt+Esc).')}>
              <Switch
                on={!!state.computer}
                disabled={busy}
                label={t('Ratón y teclado')}
                onChange={() => {
                  setState({ ...state, computer: !state.computer })
                  void bridge.setComputerLend!(!state.computer)
                }}
              />
            </Row>
          )}
        </>
      )}
    </div>
  )
}

type Accordion = { isOpen: (id: string) => boolean; toggle: (id: string) => void }

/** Secciones que empiezan recogidas aunque todo lo demás esté a la vista: lo delicado (desinstalar, cambiar de servidor). */
const FOLDED_BY_DEFAULT = new Set(['uninstall', 'switch'])

/**
 * Ajustes a la vista (7 dic 2026, «Lista limpia», elegida por el equipo): todas las secciones empiezan abiertas, salvo las
 * delicadas de FOLDED_BY_DEFAULT, y cada una se puede recoger con su cabecera. Si un aviso pide una sección
 * (`wantSection`), esa se abre aunque sea de las recogidas.
 */
function useAccordion(): Accordion {
  const [closed, setClosed] = useState<Set<string>>(() => {
    const want = takeWantedSection()
    const set = new Set(FOLDED_BY_DEFAULT)
    if (want) set.delete(want)
    return set
  })
  return {
    isOpen: (id) => !closed.has(id),
    toggle: (id) =>
      setClosed((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
  }
}

/**
 * Una sección plegable de Ajustes: cabecera con icono, nombre y, en pequeño, cómo está ahora (para no tener que
 * abrirla); dentro, sus filas. Así cada pestaña enseña pocas cosas a la vez y no abruma a quien empieza.
 */
function Section({ id, icon, title, summary, acc, children }: { id: string; icon: ReactNode; title: string; summary?: string; acc: Accordion; children: ReactNode }) {
  const open = acc.isOpen(id)
  const bodyId = `ajustes-seccion-${id}`
  return (
    <div className={cx(s.section, open && s.sectionOpen)}>
      <button type="button" className={s.sectionHead} aria-expanded={open} aria-controls={bodyId} onClick={() => acc.toggle(id)}>
        <span className={s.rowIcon} aria-hidden="true">
          {icon}
        </span>
        <span className={s.sectionTitle}>{title}</span>
        {summary && <span className={s.sectionSummary}>{summary}</span>}
        <ChevronDown size={16} aria-hidden="true" className={cx(s.chev, s.sectionChev, open && s.chevOpen)} />
      </button>
      <Collapse open={open} id={bodyId}>
        <div className={s.sectionBody}>{children}</div>
      </Collapse>
    </div>
  )
}

/** «Importar de otras apps…» (chats y proyectos de Claude, ChatGPT…), junto a la copia de seguridad. */
function ImportRow() {
  const hasBackend = useCowork((st) => st.hasBackend)
  if (!hasBackend) return null
  return (
    <Row icon={<Import size={18} />} label={t('Importar de otras apps…')} hint={t('Trae tus chats y proyectos de otras apps de IA')}>
      <ActionButton
        onClick={() => {
          openSettings(null)
          useCowork.setState({ importOpen: true })
        }}
      >
        {t('Abrir')}
      </ActionButton>
    </Row>
  )
}

/**
 * Orden de Ajustes (7 dic 2026, pedido del equipo): General (idioma, chat y tus datos), Apariencia (tema, interfaz y el
 * espacio 3D) y Sonido y voz (volúmenes, hablar con kywai y avisos), cada cosa en la pestaña donde se la busca.
 */
function GeneralTab() {
  const hasBackend = useCowork((st) => st.hasBackend)
  const templateBarOn = useTemplateBarShown()
  const currentLang = LANGS.find((l) => l.id === lang()) ?? LANGS[0]
  const acc = useAccordion()
  const hasData = !!backupApi() || !!moveCloudApi() || hasBackend || isNubeEnLaApp
  return (
    <>
      <Head title={t('General')} hint={t('Idioma, atajos y tus datos.')} />
      <Section id="basics" icon={<Languages size={18} />} title={t('Idioma y chat')} summary={currentLang.name} acc={acc}>
        <Row icon={<Languages size={18} />} label="Idioma · Language" hint={t('Textos de la app y de los agentes')}>
          <LanguageSelect />
        </Row>
        <Row icon={<Zap size={18} />} label={t('Atajos sobre el chat')} hint={t('Muestra la fila de plantillas de tareas (Revisar PR, Buscar errores…) encima del cuadro de escribir. Las órdenes con «/» funcionan igual (en este dispositivo).')}>
          <Switch on={templateBarOn} label={t('Atajos sobre el chat')} onChange={() => setTemplateBarShown(!templateBarOn)} />
        </Row>
      </Section>
      {HAY_NIA && hasBackend && myAccountUrl() !== null && !!api?.verMemoriaNia && (
        <Section id="nia" icon={<Sparkles size={18} />} title={t('Personaliza a Nia')} acc={acc}>
          <NiaSettings />
        </Section>
      )}
      {hasData && (
        <Section id="data" icon={<Save size={18} />} title={t('Tus datos')} acc={acc}>
          <BackupRow />
          <ImportRow />
          <CloudClientRow />
          <MoveCloudRow />
          {hasBackend && isWeb && (
            <Row icon={<HardDrive size={18} />} label={t('Archivos del servidor…')} hint={t('Explorar su disco, abrir archivos y bajar carpetas como zip')}>
              <ActionButton
                onClick={() => {
                  openSettings(null)
                  openServerFiles()
                }}
              >
                {t('Abrir')}
              </ActionButton>
            </Row>
          )}
        </Section>
      )}
    </>
  )
}

function LookTab() {
  const hasBackend = useCowork((st) => st.hasBackend)
  const theme = useTheme()
  const own = useOwnTheme()
  const agentsShown = useAgentsOn()
  const lentos = useEfectosLentos((st) => st.lento)
  const reduced = useCowork((st) => st.reducedEffects)
  const quality = useQuality((st) => st.choice)
  /** Los temas van plegados: se despliegan con la flecha (casi nunca se cambian). */
  const [themesOpen, setThemesOpen] = useState(false)
  const skin = useAgentSkin((st) => st.skin)
  const acc = useAccordion()
  const qualityName: Record<QualityChoice, string> = { auto: t('Automática'), low: t('Ahorro'), medium: t('Normal'), high: t('Máxima') }
  return (
    <>
      <Head title={t('Apariencia')} hint={t('Cómo se ve kywai en este dispositivo.')} />
      <Section id="look" icon={<Palette size={18} />} title={t('Tema')} summary={themeLabel(theme)} acc={acc}>
        <div className={s.block}>
          <div className={s.blockHead}>
            <Palette size={18} aria-hidden="true" className={s.rowIcon} />
            <span className={s.rowText}>
              <span className={s.rowLabel}>{t('Tema')}</span>
              <span className={s.rowHint}>
                {hasBackend && !own
                  ? t('El aspecto de kywai. Se aplica al momento en todos los dispositivos conectados a este servidor, también en Órbita.')
                  : t('El aspecto de kywai en este dispositivo. Se aplica al momento y se recuerda.')}
              </span>
            </span>
            <button type="button" className={cx(u.btn, u.btnSm, s.expand)} aria-expanded={themesOpen} onClick={() => setThemesOpen((v) => !v)}>
              {themeLabel(theme)}
              <ChevronDown size={15} aria-hidden="true" className={cx(s.chev, themesOpen && s.chevOpen)} />
            </button>
          </div>
          {themesOpen && <ThemeGrid />}
        </div>
        <AccentBlock />
        {hasBackend && (
          <Row
            icon={<MonitorSmartphone size={18} />}
            label={t('Usar un tema propio en este dispositivo')}
            hint={own ? t('Este dispositivo tiene su tema y no cambia cuando lo cambias en otro.') : t('Desmarcado, sigue el tema del servidor como los demás.')}
          >
            <Switch on={own} label={t('Usar un tema propio en este dispositivo')} onChange={() => setOwnTheme(!own)} />
          </Row>
        )}
      </Section>
      <Section id="agent-look" icon={<Bot size={18} />} title={t('Aspecto de los agentes')} summary={skin === 'objetos' ? t('Objetos') : t('Peluche')} acc={acc}>
        <div className={s.block}>
          <AgentSkinGroup bare />
        </div>
      </Section>
      <Section id="3d" icon={<Gauge size={18} />} title={t('Espacio 3D')} summary={qualityName[quality]} acc={acc}>
        <Row icon={<Bot size={18} />} label={t('Agentes')} hint={t('Enseña a tus agentes en el espacio, en 3D o en 2D. Apagado, se quitan el 3D, el 2D y sus botones de la barra y queda el fondo de ondas de cristal (en este dispositivo).')}>
          <Switch on={agentsShown} label={t('Agentes')} onChange={() => setAgentsOn(!agentsShown)} />
        </Row>
        <Row icon={<Gauge size={18} />} label={t('Calidad del 3D')} hint={t('Más calidad gasta más tarjeta gráfica y batería. Solo en este dispositivo.')}>
          <select className={s.select} value={quality} aria-label={t('Calidad del 3D')} onChange={(e) => useQuality.getState().setChoice(e.currentTarget.value as QualityChoice)}>
            <option value="auto">{t('Automática')}</option>
            <option value="low">{t('Ahorro')}</option>
            <option value="medium">{t('Normal')}</option>
            <option value="high">{t('Máxima')}</option>
          </select>
        </Row>
        <Row icon={<Sparkles size={18} />} label={t('Reducir efectos ambientales')} hint={lentos ? t('Este equipo va lento ahora: kywai ha parado solo las luces del borde, de la voz y del botón de enviar. Vuelven al abrir kywai otra vez.') : t('Menos animaciones y brillos en el espacio')}>
          <Switch on={reduced} label={t('Reducir efectos ambientales')} onChange={() => useCowork.getState().setReducedEffects(!reduced)} />
        </Row>
      </Section>
    </>
  )
}

function SoundTab() {
  const hasBackend = useCowork((st) => st.hasBackend)
  const muted = useSyncExternalStore(subscribeAudio, isMuted, isMuted)
  const voiceMuted = useSyncExternalStore(subscribeAudio, isVoiceMuted, isVoiceMuted)
  const sfxMuted = useSyncExternalStore(subscribeAudio, isSfxMuted, isSfxMuted)
  const readVoice = useReadVoiceName()
  const callIn3d = useInboxAlert((st) => st.callIn3d)
  const acc = useAccordion()
  const allMuted = muted && sfxMuted && voiceMuted
  return (
    <>
      <Head title={t('Sonido y voz')} hint={t('Volumen, voces y avisos en este dispositivo.')} />
      <Section
        id="sound"
        icon={allMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        title={t('Volumen')}
        summary={allMuted ? t('Todo en silencio') : canReadAloud() ? readVoice : undefined}
        acc={acc}
      >
        <Row icon={muted ? <VolumeX size={18} /> : <Music size={18} />} label={t('Música')} hint={t('Las canciones del panel de Música')}>
          <MusicVolumeRow />
        </Row>
        <Row icon={sfxMuted ? <BellOff size={18} /> : <Volume2 size={18} />} label={t('Efectos y avisos')} hint={t('Sonidos de la interfaz y de las tareas, y el timbre de «Te necesita»')}>
          <SfxVolumeRow />
        </Row>
        <Row icon={voiceMuted ? <MessageSquareOff size={18} /> : <MessageSquare size={18} />} label={t('Voces de los agentes')} hint={t('Lo que dicen los agentes en el chat')}>
          <VoiceVolumeRow />
        </Row>
        {canReadAloud() && <ReadAloudSettings />}
        {canCall() && !!api?.friendsCallStart && <CallNoiseRow />}
      </Section>
      {enLaAppDeEscritorio() && (
        <Section id="micperm" icon={<Mic size={18} />} title={t('Permiso del micrófono')} acc={acc}>
          <PermisoMicrofono />
        </Section>
      )}
      {(canTalkLive() || !!api?.liveVoiceTicket) && (
        <Section id="talk" icon={<AudioLines size={18} />} title={t('Hablar con kywai')} acc={acc}>
          <LiveVoiceSettings />
        </Section>
      )}
      <Section id="look3d" icon={<BellRing size={18} />} title={t('Avisos')} acc={acc}>
        <Row
          icon={<BellRing size={18} />}
          label={t('El coordinador te avisa en el 3D')}
          hint={
            callIn3d
              ? t('Con algo nuevo en «Te necesita», saluda, te llama con su voz y lleva una campanita sobre la cabeza')
              : t('Apagado: el coordinador no se mueve ni te llama. La campanita de la barra y su timbre siguen avisando')
          }
        >
          <Switch on={callIn3d} label={t('El coordinador te avisa en el 3D')} onChange={() => useInboxAlert.getState().setCallIn3d(!callIn3d)} />
        </Row>
        <QuietRow />
      </Section>
      {hasBackend && (
        <Section id="eleven" icon={<AudioLines size={18} />} title="ElevenLabs" summary={t('De pago')} acc={acc}>
          <ElevenVoiceCard />
        </Section>
      )}
    </>
  )
}

/**
 * «Color de acento» (8 dic 2026: «en vez de fondo de cristal… los circulitos de colores para que el usuario pueda
 * elegir el acento»): lo elegido, los botones principales, tus mensajes y la cinta de seda. En este dispositivo.
 */
function AccentBlock() {
  const actual = useAcento()
  const name: Record<AcentoId, string> = { cobre: t('Cobre'), oro: t('Oro'), rosa: t('Oro rosa'), plata: t('Plata'), cromo: t('Cromo'), cromatico: t('Cromático'), bronce: t('Bronce'), petroleo: t('Petróleo'), azul: t('Azul'), verde: t('Verde'), violeta: t('Violeta'), grafito: t('Grafito') }
  return (
    <div className={s.block}>
      <div className={s.blockHead}>
        <Droplet size={18} aria-hidden="true" className={s.rowIcon} />
        <span className={s.rowText}>
          <span className={s.rowLabel}>{t('Color de acento')}</span>
          <span className={s.rowHint}>{t('Lo elegido, los botones principales, tus mensajes y la cinta de seda. En este dispositivo.')}</span>
        </span>
      </div>
      <div className={s.accentSwatches} role="radiogroup" aria-label={t('Color de acento')}>
        {ACENTOS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="radio"
            className={s.accentSwatch}
            aria-checked={actual === a.id}
            aria-label={name[a.id]}
            title={name[a.id]}
            onClick={() => setAcento(a.id)}
          >
            <span className={s.accentDot} style={{ background: a.muestra }} aria-hidden="true" />
            <span className={s.accentName}>{name[a.id]}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** El idioma de la app (también lo usa el menú de la rueda ⚙). */
export function LanguageSelect({ className }: { className?: string }) {
  const currentLang = LANGS.find((l) => l.id === lang()) ?? LANGS[0]
  return (
    <select
      className={className ?? s.select}
      value={currentLang.id}
      aria-label="Idioma · Language"
      onChange={(e) => void setLang(e.currentTarget.value as typeof currentLang.id, (id) => api?.setLanguage?.(id) ?? Promise.resolve())}
    >
      {LANGS.map((l) => (
        <option key={l.id} value={l.id} lang={l.id}>
          {l.name}
        </option>
      ))}
    </select>
  )
}

/**
 * Ajustes › Avanzado: lo que casi nadie necesita tocar (rendimiento del 3D, tareas a la vez, modo demo, recargar).
 * Va aparte para que General y Agentes queden sencillos.
 */
function AdvancedTab() {
  const mode = useCowork((st) => st.mode)
  const hasBackend = useCowork((st) => st.hasBackend)
  const meter = useMeter((st) => st.on)
  const client = clientActions()
  const acc = useAccordion()
  return (
    <>
      <Head title={t('Avanzado')} hint={t('Para hacer pruebas. Si no sabes qué es algo, déjalo como está.')} />
      <Section id="tests" icon={<FlaskConical size={18} />} title={t('Pruebas')} summary={mode === 'demo' ? t('Modo demo') : undefined} acc={acc}>
        {hasBackend ? (
          <Row icon={<FlaskConical size={18} />} label={t('Modo demo')} hint={t('Simulación reproducible, sin llamadas reales')}>
            <Switch on={mode === 'demo'} label={t('Modo demo')} color="var(--demo)" onChange={() => useCowork.getState().setMode(mode === 'demo' ? 'live' : 'demo')} />
          </Row>
        ) : (
          <Row icon={<Info size={18} />} label={t('Solo demo (sin motor)')} hint={t('Abre la app de escritorio para usar agentes reales')} />
        )}
        {client && (
          <Row icon={<RotateCw size={18} />} label={t('Recargar la interfaz')} hint={t('Vuelve a cargarla desde el servidor (Ctrl+R)')}>
            <ActionButton onClick={() => void client.reload()}>{t('Recargar')}</ActionButton>
          </Row>
        )}
        <Row icon={<Activity size={18} />} label={t('Medidor de rendimiento')} hint={t('Enseña sobre el 3D los fotogramas, lo que tarda cada uno y lo que se dibuja, en este dispositivo')}>
          <Switch on={meter} label={t('Medidor de rendimiento')} onChange={() => useMeter.getState().setOn(!meter)} />
        </Row>
      </Section>
      <UninstallSection acc={acc} />
    </>
  )
}

/** «Desinstalar kywai» (Avanzado): solo en la app de escritorio, sea servidor o cliente. */
function UninstallSection({ acc }: { acc: Accordion }) {
  const [open, setOpen] = useState(false)
  if (!uninstallApi()) return null
  return (
    <Section id="uninstall" icon={<Trash2 size={18} />} title={t('Desinstalar kywai')} acc={acc}>
      <Row icon={<Trash2 size={18} />} label={t('Desinstalar kywai')} hint={t('Quita la app de este equipo. Puedes dejar tus datos por si vuelves o borrarlo todo.')}>
        <ActionButton danger onClick={() => setOpen(true)}>
          {t('Desinstalar…')}
        </ActionButton>
      </Row>
      {open && <UninstallDialog onClose={() => setOpen(false)} />}
    </Section>
  )
}

/**
 * La voz con la que se leen las respuestas cuando está encendido el altavoz junto al micrófono del chat (encenderlo y
 * apagarlo se hace solo allí): la lista va plegada y cada voz tiene su ▶ de muestra, como en el selector de voces.
 */
function ReadAloudSettings() {
  const [open, setOpen] = useState(false)
  const name = useReadVoiceName()
  return (
    <>
      <div className={s.block}>
        <div className={s.blockHead}>
          <AudioLines size={18} aria-hidden="true" className={s.rowIcon} />
          <span className={s.rowText}>
            <span className={s.rowLabel}>{t('Voz para leer las respuestas')}</span>
            <span className={s.rowHint}>{t('Con la que kywai te lee las respuestas cuando enciendes el altavoz que hay junto al micrófono del chat. Son las mismas voces de los vídeos: pulsa ▶ para oír cómo suena cada una.')}</span>
          </span>
          <button type="button" className={cx(u.btn, u.btnSm, s.expand)} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {name}
            <ChevronDown size={15} aria-hidden="true" className={cx(s.chev, open && s.chevOpen)} />
          </button>
        </div>
        {open && <ReadVoiceGrid />}
      </div>
    </>
  )
}

/** «Ruido de fondo en las llamadas»: cuánto limpia kywai tu micrófono antes de enviar la voz a un amigo (en este dispositivo). */
function CallNoiseRow() {
  const level = useMicLevel((v) => v.level)
  const text: Record<MicLevel, string> = {
    off: t('Solo el supresor de ruido del propio navegador, que deja pasar teclas y clics. Vale desde la próxima llamada.'),
    normal: t('kywai limpia tu micrófono antes de enviar la voz: quita el ruido de fondo, las teclas y los clics. Pasa en tu equipo, sin servidor ni créditos. Vale desde la próxima llamada.'),
    strong: t('Limpia igual y corta más lo que no es voz entre frases. Si hablas muy bajito, puede cortar el principio de las palabras. Vale desde la próxima llamada.')
  }
  const names: Record<MicLevel, string> = { off: t('Apagada'), normal: t('Normal'), strong: t('Fuerte') }
  return (
    <Row icon={<Mic size={18} />} label={t('Ruido de fondo en las llamadas')} hint={text[level]}>
      <select className={s.select} value={level} aria-label={t('Ruido de fondo en las llamadas')} onChange={(e) => useMicLevel.getState().setLevel(e.target.value as MicLevel)}>
        {MIC_LEVELS.map((l) => (
          <option key={l} value={l}>
            {names[l]}
          </option>
        ))}
      </select>
    </Row>
  )
}

/** El equipo, 19 dic 2026: una cara animada en vez del logo girando al hablar con kywai (encendida de serie). */
function VozAvatarRow() {
  const on = useVozAvatar((a) => a.on)
  return (
    <Row
      icon={<Smile size={18} />}
      label={t('Cara animada')}
      hint={t('Al hablar con kywai sale una cara que te escucha, piensa, habla y reacciona en directo, y cambia de color con cada emoción. Apágala para ver el logo de kywai girando.')}
    >
      <Switch on={on} label={t('Cara animada')} onChange={() => useVozAvatar.getState().set(!on)} />
    </Row>
  )
}

/**
 * «Hablar con kywai» (el botón de la onda junto al micrófono): con qué se conecta la voz en directo y con qué voz
 * habla. La clave de Gemini se pega aquí, se comprueba con Google y se guarda cifrada en el equipo que hace de motor.
 */
function LiveVoiceSettings() {
  const voice = useLiveVoice((v) => v.voice)
  const [st, setSt] = useState<LiveVoiceStatus | null>(null)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void api?.liveVoiceStatus?.().then(
      (x) => alive && setSt(x),
      (e) => alive && setError(errorText(e))
    )
    return () => {
      alive = false
    }
  }, [])
  async function run(fn: () => Promise<LiveVoiceStatus> | undefined): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      const next = await fn()
      if (next) setSt(next)
      setKey('')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const sample = useVoiceSample()
  useEffect(() => () => stopVoiceSample(), [])
  // Con qué habla (17 dic 2026): tu propia clave de Gemini, el Gemini de kywai o la voz de kywai, cada una con su precio.
  const engine = st?.engine === 'gemini' || !st?.engine ? (st?.source === 'cloud' ? 'cloud' : 'own') : st.engine
  const kywaiVoice = engine === 'kywai'
  const ownKey = engine === 'own'
  const engines = st?.engines ?? []
  const cloudPrice = st?.prices?.cloud
  const kywaiPrice = st?.prices?.kywai ?? st?.kywai?.minutePrice
  const engineLabel = (e: LiveVoiceEngine): string =>
    e === 'own'
      ? t('Tu propia clave de Gemini (gratis)')
      : e === 'cloud'
        ? cloudPrice
          ? t('Gemini de kywai · {n} créditos por minuto', { n: cloudPrice })
          : t('Gemini de kywai')
        : kywaiPrice
          ? st?.kywai?.freeMinutes
            ? t('Voz de kywai · {n} créditos por minuto (antes, los {free} min de tu plan)', { n: kywaiPrice, free: st.kywai.freeMinutes })
            : t('Voz de kywai · {n} créditos por minuto', { n: kywaiPrice })
          : t('Voz de kywai')
  const kywaiWhere = st?.kywai
    ? t('Con la voz de kywai: {used} de {free} minutos de tu plan este mes, compartidos con Gemini y kywai pocket. Después, {price} créditos kywai por minuto.', {
        used: Math.round(st.kywai.usedMinutes),
        free: st.kywai.freeMinutes,
        price: st.kywai.minutePrice
      }) + (st.kywai.packMinutes ? ' ' + t('Además, {n} minutos de paquete.', { n: st.kywai.packMinutes }) : '')
    : t('Con la voz de kywai, la misma de kywai pocket.')
  const where = kywaiVoice
    ? kywaiWhere
    : st?.source === 'own'
      ? t('Conectada con tu clave de Gemini.')
      : st?.source === 'gemini-cli'
        ? t('Usa la clave de Gemini que ya tiene Gemini CLI en este equipo.')
        : st?.source === 'cloud'
          ? st.limitMinutes
            ? t('Con el Gemini de kywai (créditos kywai): {used} de {limit} minutos este mes.', { used: Math.round(st.usedMinutes ?? 0), limit: st.limitMinutes }) +
              (st.packMinutes ? ' ' + t('Además, {n} minutos de paquete.', { n: st.packMinutes }) : '')
            : t('Con el Gemini de kywai (créditos kywai).')
          : t('Sin conectar. Gemini da una clave gratis en Google AI Studio (sin tarjeta): pégala aquí.')
  return (
    <>
      <span id="ajustes-hablar-con-kywai" />
      <Row
        icon={<AudioLines size={18} />}
        label={t('Hablar con kywai')}
        hint={
          <>
            {t('Conversación por voz en directo: le hablas, te contesta sin esperas, le puedes interrumpir y, cuando pides trabajo, se lo encarga al equipo y te cuenta cómo va. Es el botón de la onda junto al micrófono del chat.')}{' '}
            {where}
          </>
        }
      />
      <VozAvatarRow />
      <div className={s.block}>
        {!canTalkLive() && (
          <p className={s.rowHint}>
            {t('Esta ventana no tiene acceso al micrófono, así que aún no puedes hablar con kywai aquí. Actualiza la app y, si el sistema lo pregunta, deja que kywai use el micrófono.')}
          </p>
        )}
        {engines.length > 1 && (
          <div className={s.row}>
            <span className={s.rowText}>
              <span className={s.rowLabel}>{t('Con qué habla')}</span>
            </span>
            <select
              className={s.select}
              value={engine}
              disabled={busy}
              aria-label={t('Elige con qué voz habla kywai')}
              onChange={(e) => void run(() => api?.setLiveVoiceEngine?.(e.target.value as LiveVoiceEngine))}
            >
              {engines.map((e) => (
                <option key={e} value={e}>
                  {engineLabel(e)}
                </option>
              ))}
            </select>
          </div>
        )}
        {!ownKey ? null : st?.source !== 'own' ? (
          <div className={s.row}>
            <input
              className={cx(s.select, s.liveKey)}
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={t('Clave de Gemini (AIza…)')}
              aria-label={t('Clave de Gemini para hablar con kywai')}
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy}
              onClick={() =>
                key.trim()
                  ? void run(() => api?.connectLiveVoice?.(key.trim()))
                  : setError(t('Pega primero tu clave de Gemini en la casilla de la izquierda.'))
              }
            >
              {busy ? t('Comprobando…') : t('Conectar')}
            </button>
          </div>
        ) : (
          <div className={s.row}>
            <span className={s.rowText}>
              <span className={s.rowHint}>{t('Tu clave está guardada cifrada en el equipo y no sale de él: cada conversación usa un permiso de un solo uso.')}</span>
            </span>
            <button type="button" className={cx(u.btn, u.btnSm)} disabled={busy} onClick={() => void run(() => api?.disconnectLiveVoice?.())}>
              {t('Quitar la clave')}
            </button>
          </div>
        )}
        {!kywaiVoice && (
          <>
            <p className={s.rowHint}>
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                {t('Sacar una clave gratis en Google AI Studio')}
              </a>{' '}
              {t('(con la clave gratis, Google puede usar las conversaciones para mejorar sus productos; con facturación activada, no).')}
            </p>
            <div className={s.row}>
              <span className={s.rowText}>
                <span className={s.rowLabel}>{t('Voz de la conversación')}</span>
              </span>
              <span className={s.voicePick}>
                <select
                  className={s.select}
                  value={voice}
                  aria-label={t('Voz de la conversación')}
                  onChange={(e) => {
                    useLiveVoice.getState().setVoice(e.target.value)
                    // Al cambiar de voz, suena cómo es (la primera vez la pide; después, al momento).
                    if (api?.liveVoiceSample) void playVoiceSample(e.target.value)
                  }}
                >
                  {LIVE_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.id} · {t(v.line)}
                    </option>
                  ))}
                </select>
                {api?.liveVoiceSample && (
                  <button
                    type="button"
                    className={cx(u.iconBtn, s.voicePlay)}
                    onClick={() => (sample.playing === voice || sample.loading === voice ? stopVoiceSample() : void playVoiceSample(voice))}
                    aria-label={sample.playing === voice ? t('Parar la muestra') : t('Escuchar la voz {voice}', { voice })}
                    title={sample.playing === voice ? t('Parar la muestra') : t('Escuchar cómo suena')}
                  >
                    {sample.loading === voice ? <LoaderCircle size={16} className={u.spin} aria-hidden="true" /> : sample.playing === voice ? <Square size={14} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                  </button>
                )}
              </span>
            </div>
          </>
        )}
        {sample.error && <p className={s.error}>{t(sample.error)}</p>}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <ListenSettings />
        <LiveOptionsSettings />
      </div>
    </>
  )
}

/** Idioma, hablar bajito, muletillas, tus palabras y estilos de la llamada (ideas de WhisPrompt, 22 dic 2026). */
function LiveOptionsSettings() {
  const o = useLiveVoice((v) => v.options)
  const set = useLiveVoice((v) => v.setOptions)
  return (
    <>
      <div className={s.row}>
        <span className={s.rowText}>
          <span className={s.rowLabel}>{t('Idioma en que le hablas')}</span>
          <span className={s.rowHint}>{t('Vale desde la próxima llamada.')}</span>
        </span>
        <select className={s.select} value={o.idioma} aria-label={t('Idioma en que le hablas')} onChange={(e) => set({ idioma: e.target.value })}>
          <option value="">{t('El mismo de kywai')}</option>
          {IDIOMAS_VOZ.map((id) => (
            <option key={id} value={id}>
              {LANGS.find((l) => l.id === id)?.name ?? id}
            </option>
          ))}
        </select>
      </div>
      <div className={s.row}>
        <span className={s.rowText}>
          <span className={s.rowLabel}>{t('Hablar bajito')}</span>
          <span className={s.rowHint}>{t('Sube el micrófono para que te entienda en voz baja. Mejor con auriculares y en un sitio sin ruido.')}</span>
        </span>
        <Switch on={o.bajito} label={t('Hablar bajito')} onChange={() => set({ bajito: !o.bajito })} />
      </div>
      <div className={s.row}>
        <span className={s.rowText}>
          <span className={s.rowLabel}>{t('Quitar muletillas')}</span>
          <span className={s.rowHint}>{t('Los «eh», «mmm» y palabras repetidas sin querer no llegan al equipo. Lo demás va tal como lo dices.')}</span>
        </span>
        <Switch on={o.limpiar} label={t('Quitar muletillas')} onChange={() => set({ limpiar: !o.limpiar })} />
      </div>
      <VoiceWriting
        value={{ words: o.palabras, interprets: o.interpretar, writes: o.estilos, rule: o.propia }}
        onChange={(p) => set({ ...(p.words !== undefined ? { palabras: p.words } : {}), ...(p.writes ? { estilos: p.writes } : {}), ...(p.rule !== undefined ? { propia: p.rule } : {}) })}
        wordsHint={t('La llamada y el equipo las reconocen mejor cuando las dices.')}
        toggle={<Switch on={o.interpretar} label={t('Interpretar lo que digo')} onChange={() => set({ interpretar: !o.interpretar })} />}
      />
    </>
  )
}

/** El atajo del dictado en cualquier aplicación (src/main/dictation.ts): la tecla de hablar no puede ser la misma. */
const DICTATION_KEY = 'Control+Alt+Space'

/**
 * «Cómo te escucha»: micrófono abierto (sabe sola cuándo terminas) o pulsar para hablar (solo mientras mantienes la
 * tecla). Con pulsar para hablar, la tecla se elige pulsándola y, en la app de escritorio, vale también con kywai en
 * segundo plano.
 */
function ListenSettings() {
  const listen = useLiveVoice((v) => v.listen)
  const key = useLiveVoice((v) => v.pttKey)
  const bg = useLiveVoice((v) => v.pttBackground)
  const bgStatus = useLiveVoice((v) => v.background)
  const once = useLiveVoice((v) => v.options.unaVez)
  const [choosing, setChoosing] = useState(false)
  const [warn, setWarn] = useState<string | null>(null)
  useEffect(() => {
    if (!choosing) return
    setChoosingPttKey(true)
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') return setChoosing(false)
      const next = pttKeyFromEvent(e)
      if (!next) {
        // Solo Ctrl, Alt…: se espera a la tecla principal. Una letra sola escribiría en el chat.
        if (!/^(Control|Alt|Shift|Meta|OS)(Left|Right)$/.test(e.code)) setWarn(t('Esa tecla sola escribiría en el chat: úsala con Ctrl, Alt o Mayús, o elige una tecla de función (F1–F24).'))
        return
      }
      if (next === DICTATION_KEY) {
        setWarn(t('Esa combinación es la del dictado en cualquier aplicación: elige otra.'))
        return
      }
      setWarn(null)
      useLiveVoice.getState().setPttKey(next)
      setChoosing(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      setChoosingPttKey(false)
    }
  }, [choosing])
  const canBackground = !!api?.pushToTalkWatch
  const bgNote =
    bgStatus?.mode === 'toggle'
      ? bgStatus.reason === 'accesibilidad'
        ? t('Ahora, fuera de kywai, la tecla funciona como interruptor (una pulsación para hablar y otra para enviar). Para mantenerla, da permiso de Accesibilidad a kywai en Ajustes del Sistema → Privacidad y seguridad, y vuelve a empezar la llamada.')
        : t('Ahora, fuera de kywai, la tecla funciona como interruptor: una pulsación para hablar y otra para enviar.')
      : bgStatus?.mode === 'off' && bgStatus.reason === 'ocupada'
        ? t('Otra aplicación ya usa esa tecla: fuera de kywai no hace nada. Elige otra.')
        : null
  return (
    <>
      <div className={s.row}>
        <span className={s.rowText}>
          <span className={s.rowLabel}>{t('Cómo te escucha')}</span>
          <span className={s.rowHint}>
            {listen === 'ptt'
              ? once ? t('Solo te oye entre una pulsación y la siguiente. Si nadie habla, la conexión se pone en pausa y no gasta minutos.') : t('Solo te oye mientras mantienes la tecla. El ruido de fondo no la interrumpe y, si nadie habla, la conexión se pone en pausa y no gasta minutos.')
              : t('Hablas cuando quieras y sabe sola cuándo has terminado. Si hablas mientras contesta, se calla.')}
          </span>
        </span>
        <select
          className={s.select}
          value={listen}
          aria-label={t('Cómo te escucha')}
          onChange={(e) => useLiveVoice.getState().setListen(e.target.value as LiveListenMode)}
        >
          <option value="open">{t('Micrófono abierto')}</option>
          <option value="ptt">{t('Pulsar para hablar')}</option>
        </select>
      </div>
      {listen === 'ptt' && (
        <>
          <div className={s.row}>
            <span className={s.rowText}>
              <span className={s.rowLabel}>{t('Tecla para hablar')}</span>
              <span className={s.rowHint}>
                {choosing ? t('Pulsa la tecla o la combinación que quieras (Esc para dejarlo).') : once ? t('Púlsala para hablar y vuelve a pulsarla para que conteste.') : t('Mantenla pulsada mientras hablas y suéltala para que conteste. En la llamada también está el botón «Mantén para hablar».')}
              </span>
            </span>
            <span className={s.voicePick}>
              <kbd className={s.kbd}>{choosing ? '…' : pttLabel(key)}</kbd>
              <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setChoosing((v) => !v)} aria-pressed={choosing}>
                {choosing ? t('Cancelar') : t('Cambiar…')}
              </button>
            </span>
          </div>
          {warn && <p className={s.error}>{warn}</p>}
          <div className={s.row}>
            <span className={s.rowText}>
              <span className={s.rowLabel}>{t('Pulsar una vez, sin mantener')}</span>
              <span className={s.rowHint}>{t('Una pulsación para empezar a hablar y otra para enviar. Si se te olvida, se envía sola a los 3 minutos.')}</span>
            </span>
            <Switch on={once} label={t('Pulsar una vez, sin mantener')} onChange={() => useLiveVoice.getState().setOptions({ unaVez: !once })} />
          </div>
          {canBackground && (
            <div className={s.row}>
              <span className={s.rowText}>
                <span className={s.rowLabel}>{t('También con kywai en segundo plano')}</span>
                <span className={s.rowHint}>{bgNote ?? t('La tecla funciona aunque estés en otra aplicación, solo mientras dura la llamada. kywai mira esa tecla y ninguna otra.')}</span>
              </span>
              <Switch on={bg} label={t('También con kywai en segundo plano')} onChange={() => useLiveVoice.getState().setPttBackground(!bg)} />
            </div>
          )}
        </>
      )}
    </>
  )
}

/** «Silencio de noche»: a esas horas no suena el timbre ni te llama el coordinador; al acabar suena una vez con todo. */
function QuietRow() {
  const quiet = useInboxAlert((st) => st.quiet)
  const set = (patch: Partial<typeof quiet>) => useInboxAlert.getState().setQuiet({ ...quiet, ...patch })
  const hours = Array.from({ length: 24 }, (_, h) => h)
  const hh = (h: number) => `${String(h).padStart(2, '0')}:00`
  return (
    <Row
      icon={<BellRing size={18} />}
      label={t('Silencio de noche')}
      hint={
        quiet.on
          ? t('De {from} a {to} no suena nada ni te llama el coordinador; la campanita sigue brillando. Al acabar suena una sola vez con todo lo que llegó', { from: hh(quiet.from), to: hh(quiet.to) })
          : t('Apagado: los avisos suenan a cualquier hora (varios seguidos siguen sonando como uno)')
      }
    >
      {quiet.on && (
        <>
          <select className={s.select} value={quiet.from} aria-label={t('Empieza a las')} onChange={(e) => set({ from: Number(e.currentTarget.value) })}>
            {hours.map((h) => (
              <option key={h} value={h}>
                {hh(h)}
              </option>
            ))}
          </select>
          <select className={s.select} value={quiet.to} aria-label={t('Termina a las')} onChange={(e) => set({ to: Number(e.currentTarget.value) })}>
            {hours.map((h) => (
              <option key={h} value={h}>
                {hh(h)}
              </option>
            ))}
          </select>
        </>
      )}
      <Switch on={quiet.on} label={t('Silencio de noche')} onChange={() => set({ on: !quiet.on })} />
    </Row>
  )
}

/** Lista vacía fija: si el selector devolviera un `[]` nuevo cada vez, React vería un cambio en cada pintado, entraría en bucle y la ventana se cerraría. */
const NO_COMPUTER_ALWAYS: readonly string[] = []
const NO_FIXED: readonly string[] = []

/** Una regla fija («Bash:npm») dicha para una persona. */
function fixedLabel(key: string): string {
  const [tool, ...rest] = key.split(':')
  const what = rest.join(':')
  if (tool === 'Bash' || tool === 'PowerShell') return t('Comandos «{p}»', { p: what })
  if (tool === 'WebFetch') return t('Abrir webs')
  if (tool === 'WebSearch') return t('Buscar en internet')
  if (tool === 'alma' && what === 'publicar') return t('Publicar o poner en marcha')
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(tool)) return t('Cambiar {f}', { f: what.replace(/^.*[\\/]/, '') || what })
  return t('Usar {tool}', { tool: key })
}

/**
 * «Preguntarme antes» sin cansarte (autoPermisos.ts, idea de OpenWorker): solo lectura sin preguntar, revisor
 * automático, las reglas fijas («Permitir siempre en este proyecto») y el registro de quién decidió cada permiso.
 */
function PermissionExtras({ live, onError }: { live: boolean; onError: (e: string | null) => void }) {
  const access = useCowork((st) => st.config.agentAccess)
  const lectura = useCowork((st) => st.config.permisosLectura !== false)
  const revisor = useCowork((st) => st.config.revisorPermisos === true)
  const fixed = useCowork((st) => st.config.permisosFijos ?? NO_FIXED)
  const aislar = useCowork((st) => st.config.aislarComandos !== false)
  const projects = useCowork((st) => st.projects)
  const [log, setLog] = useState<PermissionLogEntry[] | null>(null)
  const name = (pid: string): string => projects.find((p) => p.id === pid)?.name ?? pid
  const call = async (fn: () => Promise<unknown>): Promise<void> => {
    onError(null)
    try {
      await fn()
    } catch (e) {
      onError(errorText(e))
    }
  }
  const who: Record<PermissionLogEntry['via'], string> = {
    tu: t('Tú'),
    sesion: t('Permitido en la sesión'),
    fija: t('Regla fija'),
    lectura: t('Solo lectura'),
    revisor: t('Revisor automático'),
    fin: t('Sin respuesta')
  }
  return (
    <>
      {access === 'ask' && (
        <>
          <Row icon={<Eye size={18} />} label={t('Comandos de solo lectura sin preguntar')} hint={lectura ? t('ls, cat, grep, git status… pasan solos: solo leen archivos de tu equipo') : t('También te pregunta los comandos que solo leen')}>
            <Switch on={lectura} label={t('Comandos de solo lectura sin preguntar')} disabled={!live} onChange={() => void call(() => api!.setPermissionOptions({ lectura: !lectura }))} />
          </Row>
          <Row
            icon={<Sparkles size={18} />}
            label={t('Revisor automático de permisos')}
            hint={
              revisor
                ? t('Quien coordina compara cada acción con lo que pediste: deja pasar lo rutinario y solo te pregunta lo dudoso. Si te pregunta 3 veces seguidas, se pausa en esa petición')
                : t('Cada permiso te lo pregunta a ti')
            }
          >
            <Switch on={revisor} label={t('Revisor automático de permisos')} disabled={!live} onChange={() => void call(() => api!.setPermissionOptions({ revisor: !revisor }))} />
          </Row>
          <Row icon={<ShieldCheck size={18} />} label={t('Límites fijos')} hint={t('Forzar un push, borrar carpetas enteras, formatear, publicar, mover dinero, usar sudo o tocar llaves siempre te lo pregunta a ti, sin «Permitir siempre»')} />
        </>
      )}
      <Row
        icon={<SquareTerminal size={18} />}
        label={t('Aislar los comandos de los agentes')}
        hint={
          aislar
            ? t('Claude y Codex solo escriben en la carpeta del proyecto y Claude no lee tus llaves (~/.ssh, ~/.aws…). Más protegido, pero no podrán instalar programas ni conectar algunas cuentas. En kywai Cloud no hace falta: tu espacio ya está aislado')
            : t('Apagado de fábrica: los agentes pueden instalar programas y conectar cuentas en este equipo. Enciéndelo si prefieres que no salgan de la carpeta del proyecto')
        }
      >
        <Switch on={aislar} label={t('Aislar los comandos de los agentes')} disabled={!live} onChange={() => void call(() => api!.setPermissionOptions({ aislar: !aislar }))} />
      </Row>
      <Row
        icon={<ShieldCheck size={18} />}
        label={t('La carpeta de datos de kywai')}
        hint={t('Ahí están tus claves, los secretos de los proyectos, la sesión de WhatsApp y el código de acceso. Las herramientas de archivos de Claude no pueden leerla en ninguna tarea (también en kywai Cloud) y, con la caja de arena, tampoco sus comandos. Codex, Gemini, Hermes y los demás tienen la orden de no tocarla y no heredan las claves de kywai, pero su programa no trae un bloqueo que kywai pueda encender. Los secretos de un proyecto llegan solo a las tareas que los necesitan (pestaña Secretos)')}
      />
      {fixed.map((k) => {
        const [pid, ...rest] = k.split('|')
        return (
          <Row key={k} icon={<UserCheck size={18} />} label={fixedLabel(rest.join('|'))} hint={t('Siempre permitido en «{p}»', { p: name(pid) })}>
            <ActionButton disabled={!live} onClick={() => void call(() => api!.removeFixedPermission(k))}>
              {t('Quitar')}
            </ActionButton>
          </Row>
        )
      })}
      <Row icon={<Activity size={18} />} label={t('Registro de permisos')} hint={t('Quién permitió o denegó cada acción de los agentes, y por qué')}>
        <ActionButton
          disabled={!live}
          onClick={() => {
            if (log) setLog(null)
            else void call(async () => setLog(await api!.permissionLog()))
          }}
        >
          {log ? t('Ocultar') : t('Ver')}
        </ActionButton>
      </Row>
      {log && (
        <div className={s.permLog}>
          {log.length === 0 && <p>{t('Aún no hay decisiones apuntadas.')}</p>}
          {log.slice(0, 100).map((e, i) => (
            <div key={i} className={s.permLogRow}>
              <span className={e.allowed ? s.permOk : s.permNo}>{e.allowed ? t('Permitido') : t('Denegado')}</span>
              <span>
                <b>{e.agentName}</b> · {t(e.action)} · <code>{e.detail.slice(0, 160)}</code>
                <br />
                <small>
                  {new Date(e.at).toLocaleString()} · {who[e.via] ?? e.via}
                  {e.reason ? ` · ${e.reason}` : ''} · {name(e.projectId)}
                </small>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/** F0 de los hilos: cómo va hoy el chat (mensajes por petición, primera señal y avisos), medido sobre lo ya guardado. */
function HiloBaselineRow() {
  const [text, setText] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function measure(): Promise<void> {
    if (!api || busy) return
    setBusy(true)
    try {
      const b = await api.hiloBaseline(14)
      setText(
        b.requests === 0
          ? t('Todavía no hay peticiones con respuesta en los últimos {days} días', { days: b.days })
          : t('Últimos {days} días: {n} peticiones. {avg} mensajes del equipo por petición (el 10 % más largo, {p90}). Primera señal en {sec} s (el 10 % más lento, {slow} s). {nh} avisos por hora de media (pico {peak}). {silent} sin ninguna señal.', {
              days: b.days,
              n: b.requests,
              avg: b.messagesPerRequest.avg,
              p90: b.messagesPerRequest.p90,
              sec: Math.round(b.firstSignalMs.p50 / 100) / 10,
              slow: Math.round(b.firstSignalMs.p90 / 100) / 10,
              nh: b.noticesPerHour.avg,
              peak: b.noticesPerHour.peak,
              silent: b.withoutSignal
            })
      )
    } catch (e) {
      setText(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Row icon={<Gauge size={18} />} label={t('Cómo va hoy el chat')} hint={text ?? t('Mide, con lo que ya está guardado, cuántos mensajes salen por petición y cuánto tarda la primera señal: el «antes» de los hilos')}>
      <ActionButton onClick={() => void measure()} disabled={busy}>
        {busy ? t('Midiendo…') : t('Medir')}
      </ActionButton>
    </Row>
  )
}

const NO_RULES: CommandRule[] = []

function actionName(a: CommandRuleAction): string {
  return a === 'bloquear' ? t('Bloquear') : a === 'preguntar' ? t('Preguntar') : a === 'avisar' ? t('Avisar') : t('Permitir')
}

/** El comando de una regla, como se lee: «rm -r /», «… | sh». */
function ruleText(rule: CommandRule): string {
  const cmd = [rule.programa, ...(rule.contiene ?? [])].join(' ')
  return rule.trasTubo ? `… | ${cmd}` : cmd
}

/**
 * Reglas de comandos (⚙ → Agentes): bloquear, preguntar o avisar antes de que un agente ejecute algo. El motor está en
 * Rust (rust/reglas-comandos); aquí solo se ven, se cambian y se prueban.
 */
function CommandRulesSection({ acc, live, onError }: { acc: Accordion; live: boolean; onError: (e: string | null) => void }) {
  const saved = useCowork((st) => st.config.commandRules)
  const [defaults, setDefaults] = useState<CommandRule[] | null>(null)
  const [programa, setPrograma] = useState('')
  const [contiene, setContiene] = useState('')
  const [nota, setNota] = useState('')
  const [accion, setAccion] = useState<CommandRuleAction>('preguntar')
  const [probe, setProbe] = useState('')
  const [shell, setShell] = useState<'bash' | 'powershell'>('bash')
  const [verdict, setVerdict] = useState<string | null>(null)

  useEffect(() => {
    if (!live || !api?.commandRulesDefaults) return
    let on = true
    api
      .commandRulesDefaults()
      .then((d) => on && setDefaults(d))
      .catch(() => on && setDefaults(NO_RULES))
    return () => {
      on = false
    }
  }, [live])

  const rules = saved ?? defaults ?? NO_RULES
  const noEngine = defaults !== null && defaults.length === 0 && saved === undefined
  const save = (next: CommandRule[] | null): void => {
    onError(null)
    void api?.setCommandRules(next).catch((e: unknown) => onError(errorText(e)))
  }
  const change = (i: number, patch: Partial<CommandRule>): void => save(rules.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  const add = (): void => {
    const p = programa.trim()
    if (!p) return
    const words = contiene.split(/\s+/).filter(Boolean)
    save([{ programa: p, ...(words.length ? { contiene: words } : {}), accion, ...(nota.trim() ? { nota: nota.trim() } : {}) }, ...rules])
    setPrograma('')
    setContiene('')
    setNota('')
  }
  const check = async (): Promise<void> => {
    if (!probe.trim() || !api) return
    try {
      const v: CommandRuleCheck | null = await api.checkCommand(probe, shell)
      setVerdict(v ? (v.accion === 'permitir' ? t('Se ejecuta sin más') : `${actionName(v.accion)}${v.regla !== null && rules[v.regla]?.nota ? ` · ${rules[v.regla].nota}` : ''}`) : t('El motor de reglas no está en este equipo'))
    } catch (e) {
      setVerdict(errorText(e))
    }
  }
  const on = rules.filter((x) => x.activa !== false).length

  return (
    <Section id="command-rules" icon={<SquareTerminal size={18} />} title={t('Reglas de comandos')} summary={saved === undefined ? t('De fábrica') : t('{n} reglas', { n: on })} acc={acc}>
      <Row
        icon={<SquareTerminal size={18} />}
        label={t('Antes de ejecutar un comando')}
        hint={
          noEngine
            ? t('El motor de reglas no está en este equipo: los comandos de los agentes no pasan por estas reglas')
            : t('kywai compara cada comando de los agentes con estas reglas, también lo que va dentro de otro comando o detrás de sudo. Gana la más fuerte: Bloquear, Preguntar, Avisar')
        }
      >
        {saved !== undefined && (
          <ActionButton disabled={!live} onClick={() => save(null)}>
            {t('Volver a las de fábrica')}
          </ActionButton>
        )}
      </Row>
      <div className={r.form}>
        <input className={cx(r.input, r.mono)} value={programa} placeholder={t('Programa (git, rm, terraform…)')} aria-label={t('Programa')} onChange={(e) => setPrograma(e.currentTarget.value)} />
        <input className={cx(r.input, r.mono)} value={contiene} placeholder={t('Con (push --force…)')} aria-label={t('Con estas palabras')} onChange={(e) => setContiene(e.currentTarget.value)} />
        <input className={r.input} value={nota} placeholder={t('Por qué (lo verás en el chat)')} aria-label={t('Por qué')} onChange={(e) => setNota(e.currentTarget.value)} />
        <select className={s.select} value={accion} aria-label={t('Qué hacer')} onChange={(e) => setAccion(e.currentTarget.value as CommandRuleAction)}>
          {COMMAND_RULE_ACTIONS.map((a) => (
            <option key={a} value={a}>
              {actionName(a)}
            </option>
          ))}
        </select>
        <ActionButton disabled={!live || !programa.trim()} onClick={add}>
          {t('Añadir')}
        </ActionButton>
      </div>
      <div className={r.list}>
        {rules.map((rule, i) => (
          <div key={`${i}-${ruleText(rule)}`} className={cx(r.rule, rule.activa === false && r.off)}>
            <Switch on={rule.activa !== false} label={ruleText(rule)} disabled={!live} onChange={() => change(i, { activa: rule.activa === false ? undefined : false })} />
            <div className={r.what}>
              <span className={r.cmd}>{ruleText(rule)}</span>
              {rule.nota && <span className={r.note}>{rule.nota}</span>}
            </div>
            <select className={s.select} value={rule.accion} disabled={!live} aria-label={t('Qué hacer con {cmd}', { cmd: ruleText(rule) })} onChange={(e) => change(i, { accion: e.currentTarget.value as CommandRuleAction })}>
              {COMMAND_RULE_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {actionName(a)}
                </option>
              ))}
            </select>
            <button type="button" className={r.iconBtn} disabled={!live} aria-label={t('Quitar {cmd}', { cmd: ruleText(rule) })} onClick={() => save(rules.filter((_, k) => k !== i))}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      <div className={r.form}>
        <input className={cx(r.input, r.mono)} value={probe} placeholder={t('Prueba un comando: git push -f')} aria-label={t('Probar un comando')} onChange={(e) => setProbe(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && void check()} />
        <select className={s.select} value={shell} aria-label={t('Consola')} onChange={(e) => setShell(e.currentTarget.value as 'bash' | 'powershell')}>
          <option value="bash">Bash</option>
          <option value="powershell">PowerShell</option>
        </select>
        <ActionButton disabled={!live || !probe.trim()} onClick={() => void check()}>
          {t('Probar')}
        </ActionButton>
        {verdict && <span className={r.verdict}>{verdict}</span>}
      </div>
    </Section>
  )
}

function AgentsTab() {
  const mode = useCowork((st) => st.mode)
  const hasBackend = useCowork((st) => st.hasBackend)
  const access = useCowork((st) => st.config.agentAccess)
  const computerAlways = useCowork((st) => st.config.computerAlways ?? NO_COMPUTER_ALWAYS)
  const team = useCowork((st) => (st.config.planParallel ? Math.min(st.config.maxParallel, st.config.planParallel) : st.config.maxParallel))
  const approval = useCowork((st) => st.config.planApproval === true)
  const freshReview = useCowork((st) => st.config.planReview !== false)
  const restate = useCowork((st) => st.config.restate !== false)
  const fastRouter = useCowork((st) => st.config.fastRouter !== false)
  const sinDormir = useCowork((st) => st.config.sinDormir !== false)
  const noEstoy = useCowork((st) => st.config.noEstoy === true)
  const vigilarPr = useCowork((st) => st.config.vigilarPr === true)
  const avisarIssues = useCowork((st) => st.config.avisarIssues !== false)
  const agentesAlDia = useCowork((st) => st.config.agentesAlDia !== false)
  const hilos = useCowork((st) => st.config.hilos !== false)
  const adviceStart = useCowork((st) => st.config.adviceAtStart !== false)
  const adviceSaver = useCowork((st) => st.config.adviceSaver === true)
  const contextMode = useCowork((st) => st.config.contextMode !== false)
  const projectMap = useCowork((st) => st.config.projectMap !== false)
  const localTurbo = useCowork((st) => st.config.localTurbo !== false)
  const hasLocal = useCowork((st) => st.config.agents.some((a: AgentConfig) => a.provider === 'lmstudio'))
  const enabled = useCowork((st) => st.config.agents.filter((a: AgentConfig) => a.enabled && !a.isSubagent).length)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const live = mode === 'live' && !!api
  const acc = useAccordion()
  const accessName: Record<AgentAccess, string> = { full: t('Acceso completo'), ask: t('Preguntarme antes'), project: t('Solo el proyecto') }

  async function call(fn: () => Promise<unknown>): Promise<void> {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <>
      <Head title={t('Agentes')} hint={t('Qué pueden hacer los agentes y cuándo te preguntan.')} />
      <Section id="team" icon={<Wand2 size={18} />} title={t('Tu equipo')} summary={enabled === 1 ? t('1 agente') : t('{n} agentes', { n: enabled })} acc={acc}>
        {live && (
          <Row icon={<Wand2 size={18} />} tour="configurar-agentes" label={t('Configurar agentes…')} hint={isWeb ? t('Elige los agentes de tu equipo') : t('Elegir agentes, instalar sus programas e iniciar sesión')}>
            <ActionButton
              onClick={() => {
                openSettings(null)
                useCowork.getState().openSetup(true)
              }}
            >
              {t('Abrir')}
            </ActionButton>
          </Row>
        )}
        {hasBackend && (
          <Row icon={<Award size={18} />} label={t('Cómo rinde cada agente…')} hint={t('Qué tal le salen las tareas a cada uno y cuánto tarda')}>
            <ActionButton
              onClick={() => {
                openSettings(null)
                useCowork.setState({ qualityOpen: true })
              }}
            >
              {t('Ver')}
            </ActionButton>
          </Row>
        )}
        <Row icon={<RefreshCw size={18} className={cx(refreshing && u.spin)} />} label={t('Cuotas')} hint={t('Consultar de nuevo las cuotas')}>
          <ActionButton
            disabled={!live || refreshing}
            title={!live ? t('No disponible en modo demo') : undefined}
            onClick={() => {
              setRefreshing(true)
              void call(() => api!.refreshQuotas()).finally(() => setRefreshing(false))
            }}
          >
            {refreshing ? t('Actualizando cuotas…') : t('Actualizar cuotas')}
          </ActionButton>
        </Row>
      </Section>
      {hasBackend && (
        <Section id="parallel" icon={<Layers size={18} />} title={t('Tareas a la vez')} summary={t('{n} en total', { n: team })} acc={acc}>
          <ParallelRows live={live} call={call} />
        </Section>
      )}
      <Section id="rules" icon={<ShieldCheck size={18} />} title={t('Permisos')} summary={accessName[access] ?? undefined} acc={acc}>
        <Row
          icon={<ShieldCheck size={18} />}
          label={t('Permisos de los agentes')}
          hint={
            isCloud && access !== 'full'
              ? t('Dentro de tu espacio de kywai Cloud trabajan sin preguntar. Para usar tu ordenador te piden permiso')
              : access === 'full'
                ? t('Ejecutan comandos, instalan y usan internet sin pedir permiso')
                : access === 'ask'
                  ? t('Lo que no tienen permitido te lo piden en el chat y en «Te necesita»: Denegar, Permitir una vez o Permitir siempre en esta sesión')
                  : t('Solo editan la carpeta del proyecto; no instalan ni usan internet')
          }
        >
          <AccessSelect onError={setError} />
        </Row>
        <PermissionExtras live={live} onError={setError} />
        {computerAlways.length > 0 && (
          <Row
            icon={<MousePointerClick size={18} />}
            label={t('Siempre permitido en tu ordenador')}
            hint={computerAlways.map((k) => (k === 'ordenador:ver' ? t('ver tu pantalla') : t('usar el ratón y el teclado'))).join(' · ')}
          >
            <ActionButton disabled={!live} onClick={() => void call(() => api!.setAgentAccess(access))}>
              {t('Olvidar')}
            </ActionButton>
          </Row>
        )}
      </Section>
      <CommandRulesSection acc={acc} live={live} onError={setError} />
      <Section id="plans" icon={<UserCheck size={18} />} title={t('Cómo trabajan')} acc={acc}>
        <Row
          icon={<UserCheck size={18} />}
          label={t('Pedir mi visto bueno a cada plan')}
          hint={approval ? t('El coordinador te enseña qué hará cada agente y espera a que lo apruebes') : t('Empieza en cuanto lo pides. Solo te pregunta antes de borrar, pagar, publicar o enviar algo')}
        >
          <Switch on={approval} label={t('Pedir mi visto bueno a cada plan')} onChange={() => void call(() => api!.setPlanApproval(!approval))} />
        </Row>
        {approval && (
          <Row
            icon={<Eye size={18} />}
            label={t('Revisar el plan con ojos nuevos')}
            hint={freshReview ? t('Antes de enseñártelo, otros agentes que no han visto la conversación buscan sus huecos') : t('El plan te llega tal como lo escribe el coordinador')}
          >
            <Switch on={freshReview} label={t('Revisar el plan con ojos nuevos')} onChange={() => void call(() => api!.setPlanReview(!freshReview))} />
          </Row>
        )}
        <Row
          icon={<LogOut size={18} />}
          label={t('No estoy')}
          hint={
            noEstoy
              ? t('El equipo no te pregunta nada: elige lo más prudente, te dice qué ha supuesto y deja preparado lo de borrar, pagar, publicar o enviar')
              : t('Enciéndelo cuando te vayas: el equipo sigue sin preguntarte y, al volver, ves qué ha supuesto')
          }
        >
          <Switch on={noEstoy} label={t('No estoy')} onChange={() => void call(() => api!.setNoEstoy(!noEstoy))} />
        </Row>
        <Row
          icon={<MessageCircle size={18} />}
          label={t('Repetir lo que entendí')}
          hint={restate ? t('Si tu petición es larga o ambigua, el coordinador y los agentes empiezan con «Entendí: …»: qué quieres lograr y qué problema resuelves, con sus palabras, para que los corrijas a tiempo') : t('Los agentes se ponen a trabajar sin repetirte lo que han entendido')}
        >
          <Switch on={restate} label={t('Repetir lo que entendí')} onChange={() => void call(() => api!.setRestate(!restate))} />
        </Row>
        <Row
          icon={<Zap size={18} />}
          label={t('Ruta rápida')}
          hint={
            fastRouter
              ? t('Un mensaje corto de trabajo para un solo agente no espera al plan completo: una llamada corta elige quién lo hace. Si duda, planifica como siempre')
              : t('Todo mensaje de trabajo pasa por el plan completo del coordinador')
          }
        >
          <Switch on={fastRouter} label={t('Ruta rápida')} onChange={() => void call(() => api!.setFastRouter(!fastRouter))} />
        </Row>
        <Row
          icon={<Monitor size={18} />}
          label={t('No dormir el equipo mientras trabajan')}
          hint={
            sinDormir
              ? t('El ordenador no se suspende mientras un agente trabaja, aunque no lo toques. La pantalla sí se apaga, y cerrar la tapa lo duerme igual')
              : t('El ordenador se suspende cuando le toca, aunque haya agentes trabajando')
          }
        >
          <Switch on={sinDormir} label={t('No dormir el equipo mientras trabajan')} onChange={() => void call(() => api!.setSinDormir(!sinDormir))} />
        </Row>
        <Row
          icon={<GitBranch size={18} />}
          label={t('Arreglar solo los PR que fallan')}
          hint={
            vigilarPr
              ? t('Si falla una comprobación de un pull request que abrió kywai, el equipo lo arregla solo, hasta tres intentos. Nunca lo fusiona')
              : t('Si falla una comprobación, kywai te dice qué fue sin gastar cuota y espera a que pulses «Hacerlo»')
          }
        >
          <Switch on={vigilarPr} label={t('Arreglar solo los PR que fallan')} onChange={() => void call(() => api!.setVigilarPr(!vigilarPr))} />
        </Row>
        <Row
          icon={<GitBranch size={18} />}
          label={t('Avisar de los issues nuevos')}
          hint={
            avisarIssues
              ? t('Una vez al día como mucho por repositorio de GitHub, y nunca de noche. Nadie trabaja en ellos hasta que lo pides')
              : t('Los issues de GitHub se ven en el Tablero cuando lo abres')
          }
        >
          <Switch on={avisarIssues} label={t('Avisar de los issues nuevos')} onChange={() => void call(() => api!.setAvisarIssues(!avisarIssues))} />
        </Row>
        <ResumenMananaRow call={call} />
        <Row
          icon={<RefreshCw size={18} />}
          label={t('Mantener los agentes al día')}
          hint={
            agentesAlDia
              ? t('Una vez al día, y con todos parados, kywai pone la última versión de los programas de tus agentes')
              : t('Los programas de tus agentes se quedan en la versión que tienen hasta que los actualices tú')
          }
        >
          <Switch on={agentesAlDia} label={t('Mantener los agentes al día')} onChange={() => void call(() => api!.setAgentesAlDia(!agentesAlDia))} />
        </Row>
        <Row
          icon={<GitBranch size={18} />}
          label={t('Hilos')}
          hint={
            hilos
              ? t('Todo el trabajo va a su hilo, con su propio chat y su equipo, y este chat queda para hablar y ver resultados. Si luego pides un cambio, va al hilo que ya lleva ese trabajo. Los hilos salen bajo el chat y en la barra lateral')
              : t('Todo el trabajo sale en un solo chat')
          }
        >
          <Switch on={hilos} label={t('Hilos')} onChange={() => void call(() => api!.setHilos(!hilos))} />
        </Row>
        {hasBackend && <HiloBaselineRow />}
        <Row
          icon={<Lightbulb size={18} />}
          label={t('Consejo antes de las tareas difíciles')}
          hint={adviceStart ? t('Antes de empezar una tarea difícil, otro agente le dice cómo enfocarla y qué comprobar') : t('Los agentes empiezan las tareas difíciles sin consejo previo')}
        >
          <Switch on={adviceStart} label={t('Consejo antes de las tareas difíciles')} onChange={() => void call(() => api!.setTaskAdvice({ atStart: !adviceStart }))} />
        </Row>
        {adviceStart && (
          <Row
            icon={<PiggyBank size={18} />}
            label={t('Modo ahorro en las tareas difíciles')}
            hint={adviceSaver ? t('Las hace el modelo habitual y el modelo potente solo da el consejo: gasta bastante menos') : t('Las tareas difíciles usan el modelo potente de principio a fin')}
          >
            <Switch on={adviceSaver} label={t('Modo ahorro en las tareas difíciles')} onChange={() => void call(() => api!.setTaskAdvice({ saver: !adviceSaver }))} />
          </Row>
        )}
        <Row
          icon={<Layers size={18} />}
          label={t('Modo contexto')}
          hint={contextMode ? t('Los agentes leen los registros y archivos grandes por partes, sin llenar su contexto: gastan menos y olvidan menos') : t('Los agentes leen los registros y archivos grandes enteros')}
        >
          <Switch on={contextMode} label={t('Modo contexto')} onChange={() => void call(() => api!.setTaskAdvice({ context: !contextMode }))} />
        </Row>
        <Row
          icon={<Network size={18} />}
          label={t('Mapa del proyecto')}
          hint={projectMap ? t('En las carpetas con mucho código kywai crea un mapa y los agentes lo consultan antes de abrir archivos: gastan muchos menos tokens') : t('Los agentes buscan en los archivos como siempre, sin mapa')}
        >
          <Switch on={projectMap} label={t('Mapa del proyecto')} onChange={() => void call(() => api!.setTaskAdvice({ map: !projectMap }))} />
        </Row>
        {hasLocal && (
          <Row
            icon={<Zap size={18} />}
            label={t('Turbo local')}
            hint={localTurbo ? t('Con LM Studio, un modelo pequeño de la misma familia adivina y el grande confirma: misma respuesta, más rápida') : t('El agente local responde sin modelo borrador')}
          >
            <Switch on={localTurbo} label={t('Turbo local')} onChange={() => void call(() => api!.setLocalTurbo(!localTurbo))} />
          </Row>
        )}
      </Section>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
    </>
  )
}


const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1)

/**
 * Tareas a la vez: las de todo el equipo y las de cada agente. Si un agente ocupado recibe otra tarea, la hace una
 * copia suya («Claude 2», mismo modelo y nivel) en una copia aparte de la carpeta, hasta su tope.
 */
function ParallelRows({ live, call }: { live: boolean; call: (fn: () => Promise<unknown>) => Promise<void> }) {
  const chosen = useCowork((st) => st.config.maxParallel)
  // En kywai Cloud, el plan pone el tope (Cloud 3, Pro 6, Pro Max 10).
  const cap = useCowork((st) => st.config.planParallel)
  const team = cap ? Math.min(chosen, cap) : chosen
  const all = useCowork((st) => st.config.agents)
  const agents = all.filter((a: AgentConfig) => a.enabled && !a.isSubagent && !a.plannerOnly)
  const off = !live ? t('No disponible en modo demo') : undefined
  return (
    <>
      <Row
        icon={<Layers size={18} />}
        label={t('Tareas a la vez en todo el equipo')}
        hint={
          cap
            ? t('Cuántas tareas pueden estar en marcha a la vez, sumando todos los agentes y sus copias. Tu plan de kywai Cloud permite hasta {n}.', { n: cap })
            : t('Cuántas tareas pueden estar en marcha a la vez, sumando todos los agentes y sus copias')
        }
      >
        <select className={s.select} value={team} disabled={!live} title={off} aria-label={t('Tareas a la vez en todo el equipo')} onChange={(e) => void call(() => api!.setParallel(null, Number(e.currentTarget.value)))}>
          {range(cap ? Math.min(cap, MAX_TEAM_PARALLEL) : MAX_TEAM_PARALLEL).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </Row>
      {agents.map((a) => {
        const local = isLocalEngine(a.provider)
        const n = instancesFor(a)
        const label = t('Tareas a la vez de {name}', { name: a.name })
        return (
          <Row
            key={a.id}
            icon={<span className={s.agentDot} style={{ background: a.color }} />}
            label={label}
            hint={
              local
                ? t('Es un modelo local: hace una tarea a la vez para no saturar el equipo')
                : a.maxInstances === undefined
                  ? t('Automático: 2 encargos distintos a la vez, o hasta {n} partes de un mismo encargo. Sin copias si le queda poca cuota.', { n: PLAN_INSTANCES })
                  : n > 1
                    ? t('Si está ocupado, una copia suya con el mismo modelo empieza la siguiente a la vez. Sin copias si le queda poca cuota.')
                    : t('Hace sus tareas de una en una')
            }
          >
            <select className={s.select} value={local ? n : (a.maxInstances ?? 0)} disabled={!live || local} title={off} aria-label={label} onChange={(e) => void call(() => api!.setParallel(a.id, Number(e.currentTarget.value)))}>
              {!local && <option value={0}>{t('Automático')}</option>}
              {range(local ? 1 : MAX_INSTANCES).map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Row>
        )
      })}
    </>
  )
}

/** «Resumen de mañana»: apagado de fábrica; al encenderlo, la hora y un botón para verlo ya. */
function ResumenMananaRow({ call }: { call: (fn: () => Promise<unknown>) => Promise<unknown> }) {
  const ajustes = useCowork((st) => st.config.resumenManana)
  const [hora, setHora] = useState(ajustes?.hora ?? RESUMEN_DE_FABRICA.hora)
  if (!api?.setResumenManana) return null
  const guardar = (h: string | null): void => void call(() => api!.setResumenManana!(h ? { hora: h, zona: Intl.DateTimeFormat().resolvedOptions().timeZone } : null))
  return (
    <Row
      icon={<Sunrise size={18} />}
      label={t('Resumen de mañana')}
      hint={
        ajustes
          ? t('Cada día a esa hora, un aviso en «Te necesita»: qué se hizo, qué quedó bloqueado, qué espera tu decisión y cuánto se gastó. No gasta cuota')
          : t('Apagado: no llega ningún resumen por la mañana')
      }
    >
      {ajustes && (
        <>
          <input
            type="time"
            className={s.select}
            value={hora}
            aria-label={t('Hora del resumen')}
            onChange={(e) => setHora(e.currentTarget.value)}
            onBlur={() => (hora ? hora !== ajustes.hora && guardar(hora) : setHora(ajustes.hora))}
          />
          <ActionButton onClick={() => void call(() => api!.resumenMananaAhora!())} title={t('Deja uno ahora en «Te necesita»')}>
            {t('Probar')}
          </ActionButton>
        </>
      )}
      <Switch on={!!ajustes} label={t('Resumen de mañana')} onChange={() => guardar(ajustes ? null : hora || RESUMEN_DE_FABRICA.hora)} />
    </Row>
  )
}

function ConnectionTab({ openSub, client }: { openSub: (s: Sub) => void; client: boolean }) {
  const hasBackend = useCowork((st) => st.hasBackend)
  const where = useWhere()
  const actions = clientActions()
  const [confirmForget, setConfirmForget] = useState(false)
  const WhereIcon = where?.role === 'server' ? Server : where?.role === 'client' ? Monitor : where?.role === 'cloud' ? Cloud : Globe
  const acc = useAccordion()
  // kywai 2.0 (Tauri) también es «este equipo»: tiene su acceso desde otros dispositivos como la app de Electron.
  const deEsteEquipo = hasBackend && (!isWeb || isEscritorio)
  const others = deEsteEquipo || (client && !!actions)
  return (
    <>
      <Head title={t('Conexión')} hint={t('Dónde estás y cómo llegar a kywai desde otros equipos.')} />
      <Section id="here" icon={<WhereIcon size={18} />} title={t('Este equipo')} summary={where ? ROLE_TITLE[where.role] : undefined} acc={acc}>
        {where && (
          <Row
            icon={<WhereIcon size={18} />}
            label={`${ROLE_TITLE[where.role]}${where.role !== 'server' && where.host ? ` → ${where.host}` : where.host ? ` · ${where.host}` : ''}`}
            hint={explainWhere(where)}
          />
        )}
        <ModeRow />
      </Section>
      {others && (
        <Section id="others" icon={<Smartphone size={18} />} title={t('Otros dispositivos')} acc={acc}>
          {deEsteEquipo && (
            <Row icon={<Smartphone size={18} />} label={t('Acceso desde otros dispositivos…')} hint={t('Usar kywai desde el móvil o el portátil (Tailscale)')}>
              <ActionButton onClick={() => openSub('remote')}>{t('Abrir')}</ActionButton>
            </Row>
          )}
          {client && actions && (
            <Row icon={<FolderSync size={18} />} label={t('Sincronizar carpetas…')} hint={t('Mantener una carpeta de este equipo igual que una del servidor')}>
              <ActionButton onClick={() => openSub('sync')}>{t('Abrir')}</ActionButton>
            </Row>
          )}
        </Section>
      )}
      {hasBackend && (
        <Section id="health" icon={<HeartPulse size={18} />} title={t('Salud')} acc={acc}>
          <SaludPart />
        </Section>
      )}
      <Section id="devices" icon={<Radio size={18} />} title={t('kywai pocket y Órbita')} acc={acc}>
        <MyDevicesRows />
      </Section>
      {hasBackend && api?.telegramStatus && (
        <Section id="telegram" icon={<Send size={18} />} title={t('Telegram')} acc={acc}>
          <TelegramRows />
        </Section>
      )}
      {hasBackend && api?.slackStatus && (
        <Section id="slack" icon={<Hash size={18} />} title={t('Slack')} acc={acc}>
          <SlackRows />
        </Section>
      )}
      {hasBackend && api?.teamsStatus && (
        <Section id="teams" icon={<Users size={18} />} title={t('Microsoft Teams')} acc={acc}>
          <TeamsRows />
        </Section>
      )}
      {hasBackend && api?.whatsappStatus && (
        <Section id="whatsapp" icon={<MessageCircle size={18} />} title={t('WhatsApp')} acc={acc}>
          <WhatsAppRows />
        </Section>
      )}
      {client && actions && (
        <Section id="switch" icon={<ArrowLeftRight size={18} />} title={t('Cambiar de servidor')} acc={acc}>
          <Row icon={<ArrowLeftRight size={18} />} label={t('Cambiar de servidor…')} hint={t('Conectar este equipo con otro kywai')}>
            <ActionButton onClick={() => void actions.switchServer()}>{t('Cambiar')}</ActionButton>
          </Row>
          <Row icon={<LogOut size={18} />} label={t('Olvidar este dispositivo y desconectar')} hint={t('Deja de estar emparejado; para volver hará falta un código nuevo')}>
            <ActionButton danger onClick={() => (confirmForget ? void actions.forget() : setConfirmForget(true))}>
              {confirmForget ? t('Pulsa otra vez') : t('Olvidar')}
            </ActionButton>
          </Row>
          {actions.useAsServer && (
            <Row icon={<Server size={18} />} label={t('Usar este equipo como servidor…')} hint={t('Deja de conectarse con el otro kywai y se reinicia: aquí correrán los agentes')}>
              <ActionButton onClick={() => void actions.useAsServer?.()}>{t('Cambiar')}</ActionButton>
            </Row>
          )}
        </Section>
      )}
    </>
  )
}

/** Dónde se descarga Órbita (Android: kywai-orbita.apk en la última versión; iPhone: TestFlight, enlace en la misma página). */
const ORBITA_DOWNLOAD_URL = 'https://github.com/Yiku21/kywai/releases/latest'

/**
 * Conectar kywai pocket y Órbita (la app del móvil) con este espacio. Los dos se vinculan igual que la app de
 * escritorio: el dispositivo enseña un código (XXXX-XXXX) y la persona lo confirma en Mi cuenta (/conectar), que le da
 * su propia llave. Aquí solo se escribe ese código y se abre Mi cuenta; la contraseña nunca pasa por kywai.
 * kywai pocket solo funciona con kywai Cloud; fuera de la nube se explica y Órbita se empareja desde «Otros dispositivos».
 */
export function MyDevicesRows({ cloud = myAccountUrl() !== null }: { cloud?: boolean }) {
  const [code, setCode] = useState('')
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
  const shown = clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean
  const ready = clean.length === 8
  const open = (url: string): void => {
    const fallback = (): void => void window.open(url, '_blank', 'noopener')
    if (api?.openExternal) void api.openExternal(url).catch(fallback)
    else fallback()
  }
  if (!cloud)
    return (
      <>
        <Row icon={<Radio size={18} />} label={t('kywai pocket')} hint={t('kywai pocket funciona con kywai Cloud: conéctalo desde tu espacio de la nube, en esta misma sección.')} />
        <Row icon={<Smartphone size={18} />} label={t('Órbita, la app del móvil')} hint={t('Instálala y empareja el móvil desde la app de escritorio de este equipo: Otros dispositivos → Acceso desde otros dispositivos.')}>
          <ActionButton onClick={() => open(ORBITA_DOWNLOAD_URL)}>{t('Descargar')}</ActionButton>
        </Row>
      </>
    )
  return (
    <>
      <Row icon={<Smartphone size={18} />} label={t('Órbita, la app del móvil')} hint={t('Instálala (Android: kywai-orbita.apk; iPhone: TestFlight), pulsa «Entrar con kywai cloud» y escribe abajo el código que te enseña.')}>
        <ActionButton onClick={() => open(ORBITA_DOWNLOAD_URL)}>{t('Descargar')}</ActionButton>
      </Row>
      <Row icon={<Radio size={18} />} label={t('kywai pocket')} hint={t('Enciéndelo, conéctate a su red «kywai-pocket» y elige tu Wi-Fi. Luego escribe abajo el código que sale en su pantalla o escanea su QR con el móvil.')} />
      <div className={s.row}>
        <input
          className={cx(s.select, s.liveKey)}
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
          placeholder={t('Código del dispositivo (ABCD-EFGH)')}
          aria-label={t('Código que enseña kywai pocket u Órbita')}
          value={shown}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && ready) open(`https://cuenta.kywai.app/conectar?c=${shown}`)
          }}
        />
        <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!ready} onClick={() => open(`https://cuenta.kywai.app/conectar?c=${shown}`)}>
          {t('Conectar')}
        </button>
      </div>
      <p className={s.rowHint}>{t('Se abre Mi cuenta para confirmar que es tu dispositivo. Al confirmarlo, entra en tu espacio.')}</p>
      <Row icon={<ShieldCheck size={18} />} label={t('Dispositivos conectados')} hint={t('Mira cuáles tienen acceso y desconecta el que ya no uses, en Mi cuenta → Seguridad.')}>
        <ActionButton onClick={() => open(`${MY_ACCOUNT_URL}/seguridad`)}>{t('Abrir')}</ActionButton>
      </Row>
    </>
  )
}

/** Hablar con kywai por Telegram: pegar el token de un bot, enlazar tu chat con un código y elegir el proyecto. */
function TelegramRows() {
  const projects = useCowork((st) => st.projects)
  const [st, setSt] = useState<TelegramStatus | null>(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const load = (): void => void api?.telegramStatus?.().then((r) => alive && setSt(r), () => undefined)
    load()
    // Mientras esperas a enlazar el chat, se mira cada pocos segundos si ya llegó el código.
    const id = setInterval(load, 4000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])
  const run = async (fn: () => Promise<TelegramStatus> | undefined): Promise<void> => {
    setBusy(true)
    setErr(null)
    try {
      const r = await fn()
      if (r) setSt(r)
      setToken('')
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  if (!st) return null
  if (!st.configured)
    return (
      <>
        <Row
          icon={<Send size={18} />}
          label={t('Hablar con kywai desde Telegram')}
          hint={t('Crea un bot con @BotFather (/newbot), copia su token y pégalo aquí. Lo que escribas al bot entra en tu proyecto y la respuesta, con los archivos, vuelve por Telegram.')}
        />
        <div className={s.row}>
          <input
            className={cx(s.select, s.liveKey)}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={t('Token del bot (123456789:ABC…)')}
            aria-label={t('Token del bot de Telegram')}
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || !token.trim()} onClick={() => void run(() => api?.telegramSetToken?.(token.trim()))}>
            {busy ? t('Comprobando…') : t('Conectar')}
          </button>
        </div>
        {err && <p className={s.rowHint}>{err}</p>}
      </>
    )
  const bot = st.botName ? `@${st.botName}` : t('tu bot')
  return (
    <>
      {st.paired ? (
        <Row icon={<Send size={18} />} label={t('Conectado con {chat}', { chat: st.chatName ?? '?' })}
          hint={
            st.pending
              ? t('{n} respuestas esperando a Telegram: kywai las reintenta sola y no se pierden.', { n: st.pending })
              : st.error
                ? st.error
                : t('Escribe a {bot} y kywai te contesta por allí.', { bot })
          }
        >
          <ActionButton onClick={() => void run(() => api?.telegramUnpair?.())}>{t('Desenlazar')}</ActionButton>
        </Row>
      ) : (
        <Row
          icon={<Send size={18} />}
          label={st.pairLockedUntil ? t('Demasiados códigos incorrectos: el enlace está bloqueado unos minutos.') : t('Envía a {bot} este código: {code}', { bot, code: st.pairCode ?? '…' })}
          hint={
            st.error
              ? st.error
              : st.pairLockedUntil
                ? t('Por si alguien intentaba adivinar el código. Luego sale aquí uno nuevo.')
                : t('Solo tú, desde un chat privado con el bot, podrás usarlo. El código caduca a los 10 minutos.')
          }
        />
      )}
      {!st.paired && st.groupAttempt && (
        <p className={s.rowHint} role="alert">
          {st.groupAttempt.title
            ? t('Alguien intentó conectar el bot desde el grupo «{name}». Por seguridad solo se conecta en un chat privado con el bot, y el código ha cambiado.', { name: st.groupAttempt.title })
            : t('Alguien intentó conectar el bot desde un grupo. Por seguridad solo se conecta en un chat privado con el bot, y el código ha cambiado.')}
        </p>
      )}
      <Row icon={<Layers size={18} />} label={t('Proyecto')} hint={t('Adónde va lo que escribes (en Telegram: /proyectos y /proyecto N).')}>
        <select className={s.select} value={st.projectId ?? ''} aria-label={t('Proyecto de Telegram')} onChange={(e) => void run(() => api?.telegramSetProject?.(e.target.value))}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Row>
      <Row icon={<LogOut size={18} />} label={t('Quitar el bot')} hint={t('Borra el token guardado y deja de escuchar a Telegram.')}>
        <ActionButton danger disabled={busy} onClick={() => void run(() => api?.telegramSetToken?.(null))}>
          {t('Quitar')}
        </ActionButton>
      </Row>
      {err && <p className={s.rowHint}>{err}</p>}
    </>
  )
}

/** Hablar con kywai desde Slack: crear la app con un clic (manifiesto), pegar sus dos tokens y enlazar un canal. */
function SlackRows() {
  const projects = useCowork((st) => st.projects)
  const [st, setSt] = useState<SlackStatus | null>(null)
  const [bot, setBot] = useState('')
  const [appToken, setAppToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const load = (): void => void api?.slackStatus?.().then((r) => alive && setSt(r), () => undefined)
    load()
    const id = setInterval(load, 4000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])
  const run = async (fn: () => Promise<SlackStatus> | undefined): Promise<void> => {
    setBusy(true)
    setErr(null)
    try {
      const r = await fn()
      if (r) setSt(r)
      setBot('')
      setAppToken('')
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  if (!st) return null
  if (!st.configured)
    return (
      <>
        <Row
          icon={<Hash size={18} />}
          label={t('Hablar con kywai desde Slack')}
          hint={t('1) «Crear la app» abre Slack con todo rellenado: elige tu espacio y pulsa Crear. 2) «Install to Workspace» y copia el «Bot User OAuth Token» (xoxb-…). 3) En «Basic Information» → «App-Level Tokens» crea uno con connections:write (xapp-…). Pega los dos aquí.')}
        >
          <ActionButton onClick={() => void api?.openExternal(st.createUrl).catch(() => {})}>
            <ExternalLink size={14} /> {t('Crear la app')}
          </ActionButton>
        </Row>
        <div className={s.row}>
          <input
            className={cx(s.select, s.liveKey)}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={t('Token del bot (xoxb-…)')}
            aria-label={t('Token del bot de Slack')}
            value={bot}
            onChange={(e) => setBot(e.target.value)}
          />
        </div>
        <div className={s.row}>
          <input
            className={cx(s.select, s.liveKey)}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={t('Token de la app (xapp-…)')}
            aria-label={t('Token de la app de Slack')}
            value={appToken}
            onChange={(e) => setAppToken(e.target.value)}
          />
          <button
            type="button"
            className={cx(u.btn, u.btnSm, u.btnPrimary)}
            disabled={busy || !bot.trim() || !appToken.trim()}
            onClick={() => void run(() => api?.slackSetTokens?.({ bot: bot.trim(), app: appToken.trim() }))}
          >
            {busy ? t('Comprobando…') : t('Conectar')}
          </button>
        </div>
        {err && <p className={s.rowHint}>{err}</p>}
      </>
    )
  return (
    <>
      {st.paired ? (
        <Row
          icon={<Hash size={18} />}
          label={t('Conectado con {chat}', { chat: st.channelName ?? '?' })}
          hint={st.error ? st.error : t('Menciona a @kywai en el canal (o escríbele por mensaje directo) y te contesta en el hilo.')}
        >
          <ActionButton onClick={() => void run(() => api?.slackUnpair?.())}>{t('Desenlazar')}</ActionButton>
        </Row>
      ) : (
        <Row
          icon={<Hash size={18} />}
          label={t('Escribe a @kywai este código: {code}', { code: st.pairCode ?? '…' })}
          hint={st.error ? st.error : t('Por mensaje directo, o en un canal mencionándolo («@kywai {code}»; antes invítalo con /invite @kywai). Solo esa conversación podrá usarlo.', { code: st.pairCode ?? '…' })}
        />
      )}
      {st.paired && (
        <Row icon={<Users size={18} />} label={t('Todo el canal puede pedir trabajo')} hint={t('Si está apagado, solo quien conectó kywai. Encendido, cualquiera del canal lanza tareas con tus agentes y tus permisos.')}>
          <Switch on={st.allowAll} label={t('Todo el canal puede pedir trabajo')} onChange={() => void run(() => api?.slackSetAllowAll?.(!st.allowAll))} />
        </Row>
      )}
      <Row icon={<Layers size={18} />} label={t('Proyecto')} hint={t('Adónde va lo que escribes (en Slack: «proyectos» y «proyecto N»).')}>
        <select className={s.select} value={st.projectId ?? ''} aria-label={t('Proyecto de Slack')} onChange={(e) => void run(() => api?.slackSetProject?.(e.target.value))}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Row>
      <Row icon={<LogOut size={18} />} label={t('Quitar Slack')} hint={t('Borra los tokens guardados y cierra la conexión con Slack.')}>
        <ActionButton danger disabled={busy} onClick={() => void run(() => api?.slackSetTokens?.(null))}>
          {t('Quitar')}
        </ActionButton>
      </Row>
      {err && <p className={s.rowHint}>{err}</p>}
    </>
  )
}

/** Hablar con kywai desde Teams: entrar con tu cuenta de Microsoft (código), elegir un chat y el proyecto. */
function TeamsRows() {
  const projects = useCowork((st) => st.projects)
  const [st, setSt] = useState<TeamsStatus | null>(null)
  const [chats, setChats] = useState<Array<{ id: string; name: string }> | null>(null)
  const [clientId, setClientId] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const load = (): void => void api?.teamsStatus?.().then((r) => alive && setSt(r), () => undefined)
    load()
    const id = setInterval(load, 4000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])
  useEffect(() => {
    if (!st?.signedIn || chats) return
    void api?.teamsChats?.().then(setChats, (e) => setErr(errorText(e)))
  }, [st?.signedIn, chats])
  const run = async (fn: () => Promise<TeamsStatus> | undefined): Promise<void> => {
    setBusy(true)
    setErr(null)
    try {
      const r = await fn()
      if (r) setSt(r)
      setClientId('')
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  if (!st) return null
  if (!st.available)
    return (
      <>
        <Row
          icon={<Users size={18} />}
          label={t('Hablar con kywai desde Teams')}
          hint={t('Hace falta el id de una app de Microsoft Entra (portal.azure.com → App registrations → New registration; en Authentication, «Allow public client flows»; permisos delegados Chat.ReadWrite, Files.ReadWrite y User.Read). Pega su «Application (client) ID».')}
        />
        <div className={s.row}>
          <input
            className={cx(s.select, s.liveKey)}
            autoComplete="off"
            spellCheck={false}
            placeholder="00000000-0000-0000-0000-000000000000"
            aria-label={t('Id de la app de Microsoft Entra')}
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
          />
          <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || !clientId.trim()} onClick={() => void run(() => api?.teamsSetClientId?.(clientId.trim()))}>
            {t('Guardar')}
          </button>
        </div>
        {err && <p className={s.rowHint}>{err}</p>}
      </>
    )
  if (!st.signedIn)
    return (
      <>
        {st.loginCode ? (
          <Row
            icon={<Users size={18} />}
            label={t('Escribe este código en {url}: {code}', { url: (st.loginUrl ?? 'microsoft.com/devicelogin').replace(/^https?:\/\//, ''), code: st.loginCode })}
            hint={t('Entra con tu cuenta de trabajo o de centro educativo y acepta los permisos. Esta ventana se actualiza sola.')}
          >
            <ActionButton onClick={() => void api?.openExternal(st.loginUrl ?? 'https://microsoft.com/devicelogin').catch(() => {})}>
              <ExternalLink size={14} /> {t('Abrir')}
            </ActionButton>
          </Row>
        ) : (
          <Row
            icon={<Users size={18} />}
            label={t('Hablar con kywai desde Teams')}
            hint={st.error ?? t('Entra con tu cuenta de Microsoft (de trabajo o de centro educativo), elige un chat y lo que escribas en él llega a tu proyecto. La respuesta, con los archivos, vuelve a ese chat.')}
          >
            <ActionButton disabled={busy} onClick={() => void run(() => api?.teamsSignIn?.())}>
              {t('Entrar')}
            </ActionButton>
          </Row>
        )}
        {err && <p className={s.rowHint}>{err}</p>}
      </>
    )
  return (
    <>
      <Row
        icon={<Users size={18} />}
        label={st.chatId ? t('Conectado con {chat}', { chat: st.chatName ?? '?' }) : t('Elige el chat de Teams')}
        hint={st.error ?? (st.account ? t('Cuenta: {name}. Lo que escribas en ese chat llega a kywai; sus respuestas llevan 🤖.', { name: st.account }) : undefined)}
      >
        <select
          className={s.select}
          value={st.chatId ?? ''}
          aria-label={t('Chat de Teams')}
          disabled={busy || !chats}
          onChange={(e) => {
            const c = chats?.find((x) => x.id === e.target.value)
            if (c) void run(() => api?.teamsSetChat?.(c.id, c.name))
          }}
        >
          {!st.chatId && <option value="">{chats ? t('Elige…') : t('Cargando…')}</option>}
          {(chats ?? (st.chatId ? [{ id: st.chatId, name: st.chatName ?? st.chatId }] : [])).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Row>
      {st.chatId && (
        <Row icon={<Users size={18} />} label={t('Todos los del chat pueden pedir trabajo')} hint={t('Si está apagado, solo tú. Encendido, cualquiera del chat lanza tareas con tus agentes y tus permisos.')}>
          <Switch on={st.allowAll} label={t('Todos los del chat pueden pedir trabajo')} onChange={() => void run(() => api?.teamsSetAllowAll?.(!st.allowAll))} />
        </Row>
      )}
      <Row icon={<Layers size={18} />} label={t('Proyecto')} hint={t('Adónde va lo que escribes (en Teams: «proyectos» y «proyecto N»).')}>
        <select className={s.select} value={st.projectId ?? ''} aria-label={t('Proyecto de Teams')} onChange={(e) => void run(() => api?.teamsSetProject?.(e.target.value))}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Row>
      <Row icon={<LogOut size={18} />} label={t('Salir de Teams')} hint={t('Borra la sesión de Microsoft guardada y deja de mirar el chat.')}>
        <ActionButton danger disabled={busy} onClick={() => void run(() => api?.teamsSignOut?.())}>
          {t('Salir')}
        </ActionButton>
      </Row>
      {err && <p className={s.rowHint}>{err}</p>}
    </>
  )
}

/**
 * WhatsApp va con una conexión no oficial (Baileys, como WhatsApp Web): se avisa dentro de la app, antes y después
 * de vincular, de que es experimental y de que WhatsApp puede bloquear el número.
 */
function WhatsAppWarning() {
  return (
    <p className={s.rowHint} role="note">
      <strong>{t('Experimental.')}</strong>{' '}
      {t('No es la conexión oficial de WhatsApp: WhatsApp puede bloquear el número que vincules. Mejor usa un número que no sea el principal. Para reducir el riesgo, kywai solo escribe en tu chat contigo mismo.')}
    </p>
  )
}

/** Hablar con kywai por WhatsApp: escanear un QR (como WhatsApp Web) y escribir en tu chat contigo mismo. */
function WhatsAppRows() {
  const projects = useCowork((st) => st.projects)
  const [st, setSt] = useState<WhatsAppStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const load = (): void => void api?.whatsappStatus?.().then((r) => alive && setSt(r), () => undefined)
    load()
    // El QR cambia cada ~20 s y hay que ver cuándo quedó vinculado: se mira cada pocos segundos.
    const id = setInterval(load, 3000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])
  const run = async (fn: () => Promise<WhatsAppStatus> | undefined): Promise<void> => {
    setBusy(true)
    setErr(null)
    try {
      const r = await fn()
      if (r) setSt(r)
    } catch (e) {
      setErr(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  if (!st) return null
  if (!st.enabled)
    return (
      <>
        <Row
          icon={<MessageCircle size={18} />}
          label={t('Hablar con kywai desde WhatsApp (experimental)')}
          hint={st.error ?? t('Se vincula como WhatsApp Web, con un QR. Luego escribe en tu chat contigo mismo («Tú») y kywai te contesta allí. Nunca lee ni escribe a tus contactos.')}
        >
          <ActionButton disabled={busy} onClick={() => void run(() => api?.whatsappEnable?.())}>
            {busy ? t('Conectando…') : t('Vincular')}
          </ActionButton>
        </Row>
        <WhatsAppWarning />
        {err && <p className={s.rowHint}>{err}</p>}
      </>
    )
  return (
    <>
      {st.state === 'open' ? (
        <Row
          icon={<MessageCircle size={18} />}
          label={t('Vinculado con {phone}', { phone: st.phone ?? '?' })}
          hint={t('Escribe en tu chat contigo mismo («Tú») y kywai te contesta allí, con sus respuestas marcadas con 🤖.')}
        />
      ) : st.state === 'qr' && st.qr ? (
        <>
          <Row
            icon={<MessageCircle size={18} />}
            label={t('Escanea el QR con tu móvil')}
            hint={t('En WhatsApp: Ajustes → Dispositivos vinculados → Vincular un dispositivo.')}
          />
          <div className={s.row}>
            <img src={st.qr} alt={t('QR para vincular WhatsApp')} width={200} height={200} style={{ background: '#fff', borderRadius: 8, padding: 6 }} />
          </div>
        </>
      ) : (
        <Row icon={<MessageCircle size={18} />} label={t('Conectando con WhatsApp…')} hint={st.error ?? t('Tarda unos segundos.')} />
      )}
      <Row icon={<Layers size={18} />} label={t('Proyecto')} hint={t('Adónde va lo que escribes (en WhatsApp: /proyectos y /proyecto N).')}>
        <select className={s.select} value={st.projectId ?? ''} aria-label={t('Proyecto de WhatsApp')} onChange={(e) => void run(() => api?.whatsappSetProject?.(e.target.value))}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Row>
      <WhatsAppWarning />
      <Row icon={<LogOut size={18} />} label={t('Desvincular WhatsApp')} hint={t('Cierra la sesión: kywai desaparece de Dispositivos vinculados en tu móvil.')}>
        <ActionButton danger disabled={busy} onClick={() => void run(() => api?.whatsappDisable?.())}>
          {t('Desvincular')}
        </ActionButton>
      </Row>
      {err && <p className={s.rowHint}>{err}</p>}
    </>
  )
}

/**
 * Canal de actualizaciones de una app instalada: Estable (una versión a la semana, la que pasó las pruebas reales) o
 * Beta (cada mejora en cuanto sale). No se pinta si esa app no se actualiza desde las versiones publicadas.
 */
function ChannelRow({ label, read, write }: { label: string; read: () => Promise<UpdateChannel | null>; write: (channel: UpdateChannel) => Promise<UpdateChannel | null> }) {
  const [channel, setChannel] = useState<UpdateChannel | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    let alive = true
    // Un servidor o una app anteriores no conocen los canales: sin respuesta, la fila no sale.
    read()
      .then((c) => alive && setChannel(c === 'beta' || c === 'stable' ? c : null))
      .catch(() => {})
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!channel) return null
  const choose = (next: UpdateChannel): void => {
    setSaving(true)
    write(next)
      .then((c) => setChannel(c ?? next))
      .catch(() => {})
      .finally(() => setSaving(false))
  }
  return (
    <Row
      icon={<FlaskConical size={18} />}
      label={label}
      hint={
        !CHANNELS_LIVE
          ? t('Muy pronto: Estable recibirá una versión a la semana, la que pase las pruebas reales, y Beta cada mejora en cuanto salga. Hasta entonces los dos canales reciben lo mismo.')
          : channel === 'beta'
            ? t('Beta: recibes cada mejora en cuanto sale, antes de la prueba de la semana')
            : t('Estable: una versión a la semana, la que pasó las pruebas reales')
      }
    >
      <select className={s.select} value={channel} disabled={saving} aria-label={label} onChange={(e) => choose(e.currentTarget.value === 'beta' ? 'beta' : 'stable')}>
        <option value="stable">{t('Estable')}</option>
        <option value="beta">{t('Beta')}</option>
      </select>
    </Row>
  )
}

function AboutTab({ openSub }: { openSub: (s: Sub) => void }) {
  const hasBackend = useCowork((st) => st.hasBackend)
  const restart = useRestart()
  const client = clientActions()
  const [clientUpdate, setClientUpdate] = useState<ClientUpdateState | null>(null)
  const [busy, setBusy] = useState(false)
  /** Tras pulsar «Instalar»: qué está pasando (descargando, instalando…) mientras la app se cierra y se reabre. */
  const [installNote, setInstallNote] = useState<string | null>(null)
  /** Pasaron unos minutos desde «Instalar» y la app sigue sin reabrirse: se dice cómo salir del atasco. */
  const [installSlow, setInstallSlow] = useState(false)
  /** Lo último que dijo la app de la descarga (fase y porcentaje), para decirlo en el idioma de la interfaz. */
  const [installState, setInstallState] = useState<ClientUpdateState | null>(null)
  const [clientVersion, setClientVersion] = useState<string | null>(null)
  // Cliente con kywai Cloud: un solo aviso para el espacio y este equipo, cuando los dos tienen lista la misma versión.
  const oneButton = useCowork((st) => oneButtonMode(st.updatePending))
  const serverPending = useCowork((st) => (oneButtonMode(st.updatePending) ? updateReady(st) : !!st.updatePending?.pending))
  const deviceUpdate = useCowork((st) => st.deviceUpdate)

  useEffect(() => {
    if (client) void clientInfo().then((i) => setClientVersion(i?.version ?? null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!client])

  // Mientras se instala, se pregunta cada pocos segundos: si la descarga falla se dice, en vez de quedarse callado.
  // Cada ~30 s se vuelve a pedir la instalación: si la descarga terminó sin reabrir la app (o falló y volvió a
  // empezar), así se instala ya. Sirve también con apps anteriores, que no avisan de lo que pasa.
  useEffect(() => {
    if (!installNote || !client?.checkUpdate) return
    const check = client.checkUpdate
    const install = client.installUpdate
    let ticks = 0
    // Solo se avisa del atasco si la descarga no avanza: una conexión lenta que sigue bajando no está atascada.
    let lastProgress: number | undefined
    let lastChange = 0
    const failed = (r: ClientUpdateState): void => {
      setInstallNote(null)
      setInstallSlow(false)
      setInstallState(null)
      setClientUpdate(r)
    }
    const poll = (): void => {
      void check()
        .then((r) => {
          if (!r) return
          if (r.state === 'error') return failed(r)
          setInstallState(r)
          if (r.progress !== lastProgress) {
            lastProgress = r.progress
            lastChange = ticks
          }
          setInstallSlow(ticks >= 60 && ticks - lastChange >= 20)
        })
        .catch(() => undefined)
    }
    poll()
    const timer = setInterval(() => {
      ticks++
      if (install && ticks % 8 === 0) {
        void install().catch((e: unknown) => failed({ state: 'error', current: clientVersion ?? '', message: errorText(e) }))
        return
      }
      poll()
    }, 4000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installNote])

  /** Primer toque: busca una versión nueva en el servidor; si la hay, el segundo la descarga e instala. */
  async function updateThisDevice(): Promise<void> {
    if (!client?.checkUpdate || busy) return
    setBusy(true)
    try {
      if (clientUpdate?.state === 'available' && client.installUpdate) {
        const note = await client.installUpdate()
        setInstallNote(note || t('Instalando la versión {latest}: kywai se reabre solo al terminar.', { latest: clientUpdate.latest ?? '' }))
        return
      }
      setInstallNote(null)
      setInstallSlow(false)
      setInstallState(null)
      const r = await client.checkUpdate()
      setClientUpdate(r)
      if (r && r.state !== 'error') useCowork.setState({ deviceUpdate: r.state === 'available' ? (r.latest ?? '?') : null })
    } catch (e) {
      setClientUpdate({ state: 'error', current: clientVersion ?? '', message: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  /** Qué pasa con la instalación, en el idioma de la interfaz (la app solo sabe el del sistema). */
  function installText(fallback: string): string {
    const latest = installState?.latest ?? clientUpdate?.latest ?? ''
    if (installState?.phase === 'downloaded') return t('Instalando la versión {version}. kywai se reabre solo.', { version: latest })
    if (installState?.phase === 'manual') return t('Se ha abierto la página de descarga: bájala y arrástrala a Aplicaciones.')
    if (installState?.phase === 'downloading') {
      return typeof installState.progress === 'number'
        ? t('Descargando la versión {version}: {percent} %. kywai se reabre solo al terminar.', { version: latest, percent: installState.progress })
        : t('Descargando la versión {version}: kywai se reabre solo al terminar.', { version: latest })
    }
    return fallback
  }

  const clientUpdateHint = !client?.checkUpdate
    ? t('Esta app es una versión anterior: instala la nueva una vez a mano')
    : busy
      ? t('Un momento…')
      : installNote
        ? installSlow
          ? `${installText(installNote)} ${t('Si no se reabre, cierra kywai del todo (⌘Q o Salir) y vuelve a abrirla: la versión nueva se instala al cerrar.')}`
          : installText(installNote)
        : clientUpdate?.state === 'available'
          ? t('Hay la versión {latest}: pulsa otra vez para instalarla y reiniciar', { latest: clientUpdate.latest })
          : clientUpdate?.state === 'current'
            ? t('Tienes la última versión ({current}){message}', { current: clientUpdate.current, message: clientUpdate.message ? ` · ${clientUpdate.message}` : '' })
            : clientUpdate
              ? (clientUpdate.message ?? t('No se pudo comprobar'))
              : t('Versión instalada: {version} · se descarga de tu servidor', { version: clientVersion ?? '—' })

  return (
    <>
      <Head title={t('Acerca de')} hint={t('Versión, actualizaciones y reinicio.')} />
      {hasBackend && (
        <Row
          icon={<Download size={18} />}
          label={serverPending ? t('Actualizar kywai…') : t('Buscar actualizaciones…')}
          hint={serverPending ? t('Hay una versión nueva esperando') : oneButton ? t('Busca la versión nueva de tu espacio y de este equipo') : t('Descargar la última versión desde GitHub')}
          glow={serverPending}
        >
          <ActionButton onClick={() => openSub('update')}>{t('Buscar')}</ActionButton>
        </Row>
      )}
      {hasBackend && api?.getUpdateChannel && (
        <ChannelRow
          label={client ? t('Canal de actualizaciones del servidor') : t('Canal de actualizaciones')}
          read={() => api!.getUpdateChannel()}
          write={(channel) => api!.setUpdateChannel(channel)}
        />
      )}
      {/* Con kywai Cloud, un solo botón para el espacio y este equipo: el de arriba (27 nov 2026). */}
      {client && !oneButton && (
        <Row
          icon={<DownloadCloud size={18} />}
          label={clientUpdate?.state === 'available' ? t('Instalar la versión nueva de este equipo') : t('Actualizar este equipo…')}
          hint={!clientUpdate && deviceUpdate && !oneButton ? t('Hay la versión {latest}: pulsa Comprobar y luego Instalar', { latest: deviceUpdate }) : clientUpdateHint}
          glow={(!!deviceUpdate && !oneButton) || clientUpdate?.state === 'available'}
        >
          <ActionButton disabled={busy || (!!installNote && !installSlow) || !client.checkUpdate} onClick={() => void updateThisDevice()}>
            {clientUpdate?.state === 'available' ? t('Instalar') : t('Comprobar')}
          </ActionButton>
        </Row>
      )}
      {client?.updateChannel && client.setUpdateChannel && (
        <ChannelRow label={t('Canal de actualizaciones de este equipo')} read={client.updateChannel} write={client.setUpdateChannel} />
      )}
      {hasBackend && (
        <Row
          icon={<RotateCcw size={18} />}
          label={t('Reiniciar kywai')}
          hint={restart.confirming ? t('Se detendrán las tareas en curso') : t('Por si se queda pillada: la cierra y la vuelve a abrir')}
        >
          <ActionButton danger={restart.confirming} onClick={restart.run}>
            {restart.confirming ? t('Pulsa otra vez para reiniciar') : t('Reiniciar')}
          </ActionButton>
        </Row>
      )}
      <Row icon={<MessageSquareWarning size={18} />} label={t('Reportar un problema…')} hint={t('Cuéntanos qué falla: llega directamente a quien hace kywai')}>
        <ActionButton onClick={openProblemReport}>{t('Escribir')}</ActionButton>
      </Row>
      <Row icon={<Coffee size={18} />} label={t('Apoyar kywai')} hint={t('Si te gusta la app, invítame a un café en Ko-fi')}>
        <ActionButton onClick={openDonate}>Ko-fi</ActionButton>
      </Row>
    </>
  )
}


/** Reiniciar pide un segundo toque (detiene las tareas en curso); el aviso caduca solo. */
export function useRestart(onRestart?: () => void): { confirming: boolean; run: () => void } {
  const [confirming, setConfirming] = useState(false)
  useEffect(() => {
    if (!confirming) return
    const id = window.setTimeout(() => setConfirming(false), 5000)
    return () => window.clearTimeout(id)
  }, [confirming])
  return {
    confirming,
    run: () => {
      const a = api
      if (!a) return
      if (!confirming) return setConfirming(true)
      setConfirming(false)
      onRestart?.()
      useCowork.setState({ restarting: true, settingsTab: null })
      a.restartApp().catch(() => {
        // Desde el navegador la conexión puede cortarse justo al reiniciar: es lo esperado.
      })
    }
  }
}
