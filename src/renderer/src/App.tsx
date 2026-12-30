import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { api, isWeb } from '@/lib/api'
import { listenDictation } from '@/lib/dictation'
import { initAudio } from '@/lib/audio'
import { startInboxAlert } from '@/lib/inboxAlert'
import { useAvisosVistos } from '@/lib/avisosVistos'
import { startFriendsAlert } from '@/lib/friendsAlert'
import { startSupportAlert } from '@/lib/supportAlert'
import { startCallWatch } from '@/lib/friendCall'
import { CallBar } from './ui/sidebar/CallBar'
import { startUpdateWatch } from '@/lib/updateWatch'
import { useModThemeApplier } from '@/lib/modTheme'
import { useModSoundsApplier } from '@/lib/modSounds'
import { useModScriptsLoader, useModStylesApplier } from '@/lib/modRuntime'
import { useMods } from '@/ui/left/ModsView'
import { startCloudActivity } from '@/lib/cloudActivity'
import { lastProjectId, useCowork } from '@/store/cowork'
import { localizeInbox } from '@shared/inbox'
import { demoEngine } from '@/demo/engine'
import { SceneLabels } from '@/scene/SceneLabels'
import { Header } from '@/ui/Header'
import { LeftPanel } from '@/ui/left/LeftPanel'
import { ChatResizer, EdgeTabs } from '@/ui/left/ChatResizer'
import { useWorkspace } from '@/ui/left/WorkspacePanel'
import { readChatWidth, saveChatWidth, TABS_QUERY } from '@/ui/left/chatWidth'
import { FilePreview } from '@/ui/preview/FilePreview'
import { readPreviewWidth, savePreviewWidth } from '@/ui/preview/previewWidth'
import { SetupWizard } from './ui/setup/SetupWizard'
import { FirstAgent, isFirstRun } from './ui/setup/FirstAgent'
import { PermisosPrimeraVez } from './ui/setup/PermisosPrimeraVez'
import { EntradaPantalla } from './ui/setup/EntradaPantalla'
import { RestartOverlay } from './ui/RestartOverlay'
import { ModelosDialog } from './ui/modelos/ModelosDialog'
import { QualityDialog } from './ui/usage/QualityDialog'
import { KnowledgeDialog } from './ui/usage/KnowledgeDialog'
import { GalleryDialog } from './ui/usage/GalleryDialog'
import { StoreDialog } from './ui/store/StoreDialog'
import { WhatsNewDialog } from './ui/header/WhatsNewDialog'
import { LocalSetupToast } from './ui/quota/LocalSetupToast'
import { DeviceSwitchToast } from './ui/quota/DeviceSwitchToast'
import { UpdateToast } from './ui/quota/UpdateToast'
import { ServerFiles } from './ui/files/ServerFiles'
import { TareasFallidasDialog } from './ui/trace/TareasFallidasDialog'
import { TaskTraceDialog } from './ui/trace/TaskTraceDialog'
import { IntroTour } from './ui/tour/IntroTour'
import { SpaceHeader } from '@/ui/space/SpaceHeader'
import { BottomBar } from '@/ui/space/BottomBar'
import { LivePresence } from '@/ui/space/LivePresence'
import { LiveScreensTab } from '@/ui/preview/LiveScreens'
import { StatusBar } from '@/ui/StatusBar'
import { useAgentsOn } from '@/lib/agentsPref'
import { SelectionPanel } from '@/ui/space/SelectionPanel'
import { MusicPanel } from '@/ui/space/MusicPanel'
import { HermesModelDialog } from '@/ui/space/HermesModelDialog'
import { Sidebar } from '@/ui/sidebar/Sidebar'
import { SearchDialog } from '@/ui/sidebar/SearchDialog'
import { followServerTheme, onThemeChosen, ownTheme, storedTheme } from '@/lib/theme'
import { Grabaciones } from './ui/space/Grabaciones'
import { RevisarCodigo } from './ui/space/RevisarCodigo'
import { cerrarModulo, RemolinoCalendario, RemolinoPortada, remolinoVistaActual, setRemolinoVista, useRemolinoVista } from './ui/space/RemolinoPortada'

import { abrirDondeEstaba } from '@/lib/dondeEstaba'

// kywai siempre se abre en Inicio (el equipo, dic 2026), salvo al volver de actualizarse o si la página se recarga. Va aquí, antes del primer dibujo, para
// que no asome la última vista.
abrirDondeEstaba()
import { HistoryDialog } from '@/ui/sidebar/HistoryDialog'
import { SupportDialog } from '@/ui/sidebar/SupportDialog'
import { useMusic } from '@/lib/music'
import { FriendsPanel } from '@/ui/sidebar/FriendsPanel'
import { ProblemReportDialog } from './ui/settings/ProblemReportDialog'
import { NewProjectDialog } from '@/ui/sidebar/NewProjectDialog'
import { ShareProjectDialog } from '@/ui/sidebar/ShareProjectDialog'
import { TeamLiveDialog } from '@/ui/sidebar/TeamLiveDialog'
import { ImportDialog } from '@/ui/sidebar/ImportDialog'
import { useMediaQuery } from '@/ui/common/hooks'
import { DotMatrix } from '@/ui/common/DotMatrix'
import { SplitChat, SplitDropZone } from '@/ui/pane/SplitChat'
import { BrowserPane } from '@/ui/pane/BrowserPane'
import { useLiveHalf } from '@/lib/liveVoice'
import s from './App.module.css'
import { lang, syncWithEngine, t } from '@/lib/i18n'
import { enter, reducedMotion, calm, SPRING_SOFT } from '@/lib/motion'
import { playGhost } from '@/ui/common/motion'
import { playUi } from '@/lib/audio'
import { useSpaceMode } from '@/lib/spaceMode'
import { ViewGuard, ViewNotice } from '@/ui/space/ViewGuard'
import { ChunkFailedNotice, ChunkGuard } from '@/ui/common/ChunkGuard'
import { SeDibuja } from './ui/common/SeDibuja'

// El espacio 3D (Three.js y compañía, la mayor parte del código) se carga aparte: el chat aparece sin esperarlo.
const World = lazy(() => import('@/scene/World').then((m) => ({ default: m.World })))
// El espacio en 2D (el tema dibujado, sin WebGL): también aparte, y solo se carga si se elige.
/** El fondo de cristal líquido del cristal en 2D (WebGL): solo se carga si hace falta. */
const GlassBackdrop = lazy(() => import('@/ui/glass/GlassBackdrop'))
const Space2D = lazy(() => import('@/space2d/Space2D').then((m) => ({ default: m.Space2D })))
// Ajustes (con Extensiones, Conectores, Multimedia…) son ~0,5 MB de código: se cargan la primera vez que se abren, o
// solos un rato después de abrir la app, para que al pulsar la rueda ⚙ ya estén.
// Si su archivo no llega (navegador o móvil con mala conexión), se cierran sin dejar la ventana en blanco y un aviso
// ofrece volver a cargar la ventana (ChunkGuard).
const loadSettings = () => import('./ui/settings/SettingsDialog')
// «Ayuda y guía» lleva todos los textos de las funciones en 6 idiomas: se descarga solo la primera vez que se abre.
const AFondo = lazy(() => import('./ui/aFondo/AFondo').then((m) => ({ default: m.AFondo })))
// kywai Colab lleva el lienzo, la sincronización y el exportador a PDF (~0,6 MB): se carga al abrirlo.
const PizarrasPanel = lazy(() => import('@/ui/space/pizarra/PizarrasPanel').then((m) => ({ default: m.PizarrasPanel })))
const HelpDialog = lazy(() => import('./ui/header/HelpDialog').then((m) => ({ default: m.HelpDialog })))
const SettingsDialog = lazy(() => loadSettings().then((m) => ({ default: m.SettingsDialog })))

/** Conecta con el motor de agentes (Electron) o arranca la demo si no hay motor. */
/** Mientras se carga el espacio 3D: la palabra kywai en puntos, con un brillo que la recorre. */
function WorldLoading({ reduced }: { reduced: boolean }) {
  return (
    <div className={s.worldLoading} role="status">
      <DotMatrix pattern="logo" dot={4} gap={2} still={reduced} color="var(--cyan)" label={t('Cargando el espacio 3D…')} />
    </div>
  )
}

function useBoot(): void {
  useEffect(() => {
    if (!api) return
    const st = useCowork.getState()
    const offDictation = listenDictation(api)
    const off = api.onEvent((e) => {
      useCowork.getState().applyEvent(e)
      // Otro dispositivo cambió el tema: este lo sigue al momento (salvo que use un tema propio).
      if (e.kind === 'config.updated') followServerTheme(e.config.uiTheme)
    })
    let alive = true
    // Aviso de actualización pendiente (el botón ⚙ brilla en amarillo).
    const stopUpdateWatch = startUpdateWatch()
    // kywai Cloud: avisa de que alguien usa la interfaz, para que una actualización de la nube espere.
    const stopCloudActivity = startCloudActivity()
    ;(async () => {
      const [config, runtime, projects] = await Promise.all([api.getConfig(), api.getRuntime(), api.listProjects()])
      if (!alive) return
      st.hydrateLive(config, runtime.runtimes, runtime.quotas)
      // El idioma sigue a la persona: sin elegir aquí, el del motor (su cuenta); elegido o con ?lang, se lo dice al motor.
      if (syncWithEngine(config.language, (id) => api?.setLanguage?.(id) ?? Promise.resolve()) === 'reload') return
      // El tema lo guarda el servidor y lo siguen todos sus dispositivos (escritorio, clientes, navegador y Órbita).
      onThemeChosen((id) => void api?.setUiTheme?.(id).catch(() => {}))
      if (config.uiTheme) followServerTheme(config.uiTheme)
      else if (!ownTheme()) api.setUiTheme?.(storedTheme()).catch(() => {})
      st.setProjects(projects)
      // Bandeja «Te necesita» (lo nuevo llega por eventos inbox.updated).
      api.listInbox().then(
        (list) => {
          if (alive) useCowork.setState({ inbox: list.filter((i) => !i.resolvedAt).map((i) => localizeInbox(i, lang())) })
        },
        () => undefined
      )
      // Pizarras (kywai Cloud): si la cuenta tiene la función, la pestaña «Pizarras» sale en el espacio.
      api.pizarrasState?.().then(
        (st) => {
          if (alive) useCowork.setState({ pizarrasAvailable: st.available })
        },
        () => undefined
      )
      // Plantillas de tareas (la fila de encima del chat; los cambios llegan por templates.updated).
      api.listTemplates?.().then(
        (list) => {
          if (alive) useCowork.setState({ templates: list })
        },
        () => undefined
      )
      // Registro de consumo (para el resumen bajo cada plan y el panel ⚙ → Consumo).
      api.getUsageRuns().then(
        (list) => {
          if (!alive) return
          const usageRuns = { ...useCowork.getState().usageRuns }
          for (const r of list) usageRuns[r.runId] ??= r
          useCowork.setState({ usageRuns })
        },
        () => undefined
      )
      // Se vuelve al último proyecto abierto; si ya no existe, al más reciente.
      const last = lastProjectId()
      const first = projects.find((p) => p.id === last) ?? projects[0]
      if (first) {
        const state = await api.loadProject(first.id)
        if (alive) useCowork.getState().loadProjectState(state)
      }
    })().catch((err) => console.error('No se pudo conectar con el motor de agentes', err))
    return () => {
      alive = false
      off()
      offDictation()
      stopUpdateWatch()
      stopCloudActivity()
    }
  }, [])

  // La demo arranca al entrar en modo Demo (si está vacía) y se detiene al salir.
  const mode = useCowork((st) => st.mode)
  useEffect(() => {
    if (mode === 'demo') {
      if (useCowork.getState().demo.messages.length === 0 && !demoEngine.getState().running) demoEngine.start()
    } else demoEngine.stop()
  }, [mode])
}

export function App() {
  useEffect(initAudio, [])
  // Aviso de lo nuevo en «Te necesita»: campanita que palpita, su timbre y el coordinador que te llama en el 3D.
  useEffect(startInboxAlert, [])
  // Amigos (kywai Cloud): número del botón, marimba de amigos y aviso del sistema cuando un amigo te escribe.
  useEffect(startFriendsAlert, [])
  useEffect(startSupportAlert, [])
  // La zona horaria de la persona, para kywai pocket (si la placa no sabe la suya, dice la hora y la agenda con esta).
  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      if (tz) void api?.zonaUsuario?.(tz).catch(() => undefined)
    } catch {
      // Sin zona: nada.
    }
  }, [])
  // Llamadas de voz entre amigos: mira si te llaman (el timbre y la tarjeta «te está llamando»).
  useEffect(startCallWatch, [])
  useBoot()
  // Tema de colores que trae un mod, si elegiste uno en este dispositivo.
  const installedMods = useMods()
  useModThemeApplier(installedMods)
  useModSoundsApplier(installedMods)
  useModStylesApplier(installedMods)
  useModScriptsLoader(installedMods)
  const mode = useCowork((st) => st.mode)
  const expanded = useCowork((st) => st.spaceExpanded)
  const mobileView = useCowork((st) => st.mobileView)
  const spaceHidden = useCowork((st) => st.spaceHidden)
  // Con el 3D cerrado, abrir un archivo vuelve a partir la ventana: chat a la izquierda y vista previa a la derecha.
  const previewOpen = useCowork((st) => st.preview != null && !st.previewMaximized)
  // Primer arranque en este equipo (o abierto desde el menú ⚙): asistente de configuración.
  // Solo en el propio equipo: instala programas y abre ventanas de inicio de sesión allí.
  const restarting = useCowork((st) => st.restarting)
  const modelosOpen = useCowork((st) => st.modelosOpen)
  const qualityOpen = useCowork((st) => st.qualityOpen)
  const knowledgeOpen = useCowork((st) => st.knowledgeOpen)
  const galleryOpen = useCowork((st) => st.galleryOpen)
  const storeOpen = useCowork((st) => st.storeOpen)
  const hermesModelOpen = useCowork((st) => st.hermesModelOpen)
  const searchOpen = useCowork((st) => st.searchOpen)
  const searchSeed = useCowork((st) => st.searchSeed)
  const historyOpen = useCowork((st) => st.historyOpen)
  const supportOpen = useCowork((st) => st.supportOpen)
  const friendsOpen = useCowork((st) => st.friendsOpen)
  const ajustesProyecto = useCowork((st) => (st.ajustesProyectoId ? st.projects.find((p) => p.id === st.ajustesProyectoId) : undefined))
  const shareProject = useCowork((st) => (st.shareProjectId ? st.projects.find((p) => p.id === st.shareProjectId) : undefined))
  const teamLiveProject = useCowork((st) => (st.teamLiveProjectId ? st.projects.find((p) => p.id === st.teamLiveProjectId) : undefined))
  const importOpen = useCowork((st) => st.importOpen)
  const problemOpen = useCowork((st) => st.problemOpen)
  const helpOpen = useCowork((st) => st.helpOpen)
  // Instalación nueva sin agentes: «Tu primer agente» (paso a paso). Se queda hasta terminarlo aunque ya se haya
  // añadido el agente a mitad; el asistente de siempre queda para «Configurar agentes» del menú ⚙.
  const firstRunNow = useCowork(isFirstRun)
  const setupDone = useCowork((st) => !!st.config.setupDone)
  const [firstRunSeen, setFirstRunSeen] = useState(false)
  useEffect(() => {
    if (firstRunNow) setFirstRunSeen(true)
  }, [firstRunNow])
  const showFirstAgent = (firstRunNow || firstRunSeen) && !setupDone
  const showSetup = useCowork((st) => st.hasBackend && st.configLoaded && (st.setupOpen || (!isWeb && !st.config.setupDone && !showFirstAgent)))
  // Ajustes se monta al abrirse por primera vez y se queda montado (como antes), para no perder su estado al cerrarla.
  const settingsOpen = useCowork((st) => !!st.settingsTab)
  const settingsMounted = useRef(false)
  if (settingsOpen) settingsMounted.current = true
  const [settingsFailed, setSettingsFailed] = useState(false)
  const [colabFailed, setColabFailed] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => void loadSettings().catch(() => {}), 4000)
    return () => window.clearTimeout(timer)
  }, [])
  // Ventana estrecha: el chat ocupa todo y el 3D pasa a la pestaña «Espacio» de la cabecera (el chat manda).
  const narrow = useMediaQuery(TABS_QUERY)
  const left = useRef<HTMLElement>(null)
  // Espacio 3D cerrado del todo (arrastrando el borde del chat a la derecha o con su botón): en ventana ancha, el chat
  // ocupa todo. En ventana estrecha manda la pestaña Chat / Espacio.
  // Chat de al lado (arrastrado desde la barra lateral): ocupa el sitio del 3D, que se para. En ventana estrecha no
  // hay sitio para dos chats: se queda guardado para cuando vuelva a ser ancha.
  const splitChat = useCowork((st) => st.splitChat)
  const split = splitChat && !narrow ? splitChat : null
  // Navegador de kywai: también en el sitio del 3D (en ventana estrecha no cabe: se queda para cuando sea ancha).
  const browserOpen = useCowork((st) => st.browserOpen) && !narrow && !expanded
  // Secciones de arriba: en Chats el chat ocupa todo (el equipo quitó el resumen de la derecha); el 3D se abre con
  // «Espacio digital» y entonces la vista pasa a 'equipo' (Chats sigue marcado arriba).
  const vistaRemolino = useRemolinoVista()
  const rv = !narrow ? vistaRemolino : undefined
  // Con «Grabaciones» (o la sección que sea) abierta, su aviso ya está visto: se va de «Te necesita» y de la píldora.
  useAvisosVistos(rv)
  const hidden = (spaceHidden || rv === 'chats') && !narrow && !split && !browserOpen
  // Mientras el 3D no se ve, la escena se para del todo: ni se dibuja ni se mueve nada (ahorra CPU y GPU). En Órbita el
  // 3D se ve detrás del chat de cristal, así que solo se para si está cerrado.
  const reduced = useCowork((st) => st.reducedEffects)
  // 3D o 2D (botón de la cabecera del espacio): en 2D no se carga ni se dibuja nada de Three.js.
  const flat = useSpaceMode() === '2d'
  // Ajustes → General → «Agentes»: apagado, no hay 3D ni 2D ni tarjeta de equipo en vivo; en su sitio, el fondo de ondas.
  const agents = useAgentsOn()
  // Secciones de arriba (Inicio, Chats, Calendario, Colab, Equipo), en todas las Interfaces desde dic 2026 («quiero que
  // la primera ventana sea de inicio»): Inicio es la portada a toda página; Chats, el chat con un resumen a la derecha;
  // Equipo, el espacio 3D/2D de siempre, en segundo plano. En ventana estrecha (pestañas Chat / Espacio) solo las usa
  // Remolino, como antes.
  const portada = rv === 'inicio' || rv === 'calendario' || rv === 'afondo' || rv === 'grabaciones' || rv === 'codigo' || rv === 'colab'
  // Inicio lleva su propio brillo suave detrás del saludo (diseño «A», 8 dic 2026): la cinta de seda solo en Calendario y Colab.
  const cinta = rv === 'calendario' || rv === 'grabaciones' || rv === 'colab'
  // Con Amigos o Pizarras abiertos en el panel del espacio (sin cristal, donde el 3D queda tapado), la escena también se para.
  const pizarrasOpen = useCowork((st) => st.pizarrasOpen)
  // «En vivo»: la pantalla de lo que hace cada agente, en el mismo sitio. No depende del interruptor «Agentes»: con él
  // apagado (sin 3D ni 2D) sigue ahí, sobre el fondo de ondas.
  const liveOpen = useCowork((st) => st.liveOpen)
  // La música a pantalla completa en el panel del espacio (no la minimizada) también tapa el 3D, como Amigos y kywai Colab.
  const musicShown = useMusic((st) => st.open && !st.mini)
  // Con el cristal puesto, Amigos, kywai Colab, Música o el espacio oculto no enseñan el 3D de los agentes detrás: el
  // cristal se apoya en el fondo de ondas (estilo PSP). El 3D solo se ve con la pestaña «Espacio».
  const tabCover = friendsOpen || pizarrasOpen || liveOpen || musicShown
  // Inicio, Calendario y Colab, igual: con las mismas ondas detrás, su cristal tiene el mismo color que el del chat
  // (7 dic 2026: «que todos los efectos de cristal tengan el mismo color y densidad»).
  // «Hablar con kywai» en la mitad de abajo de la columna de la derecha: lo que ocupa.
  const callH = useLiveHalf((h) => h.h)
  const waveBehind = agents && !flat && (hidden || tabCover || portada)
  const sceneOff = hidden || !!split || browserOpen || waveBehind || portada
  // En la demo de la web (vite.demo-web.config.ts) el 3D no se descarga hasta que se abre el Espacio digital.
  const mundoPedido = useRef(!import.meta.env.VITE_DEMO_WEB)
  if (!sceneOff) mundoPedido.current = true
  // Amigos y Pizarras son pestañas del panel del espacio: al abrir cualquiera se asegura de que ese panel se vea
  // (cierra el chat de al lado y el navegador, abre el 3D si estaba oculto, y en estrecho pasa a «Espacio»). Si luego
  // se oculta el panel, se cierran con él.
  const tabAbierta = friendsOpen || pizarrasOpen || liveOpen
  useEffect(() => {
    if (!tabAbierta) return
    const st = useCowork.getState()
    if (st.splitChat) st.setSplitChat(null)
    if (st.browserOpen) st.setBrowserOpen(false)
    if (st.spaceHidden) st.setSpaceHidden(false)
    if (remolinoVistaActual() === 'chats') setRemolinoVista('equipo')
    if (st.mobileView !== 'space') st.setMobileView('space')
  }, [tabAbierta])
  // Investigación y Revisar código ocupan el sitio del chat con la barra lateral a la vista: abrir otro chat, una pestaña, un archivo o
  // cualquier panel del espacio los quita.
  useEffect(
    () =>
      useCowork.subscribe((a, b) => {
        const otroChat = a.live.conversation?.id !== b.live.conversation?.id && !!b.live.conversation
        const panel = (a.friendsOpen && !b.friendsOpen) || (a.liveOpen && !b.liveOpen) || (a.browserOpen && !b.browserOpen) || (!!a.splitChat && a.splitChat !== b.splitChat)
        if (otroChat || panel || a.leftTab !== b.leftTab) cerrarModulo()
      }),
    []
  )
  const spaceCovered = hidden || !!split || browserOpen
  // Remolino · Colab es la pizarra a toda página: al volver a la app en esa vista se abre; si se cierra, vuelve a Inicio.
  const colabListo = useRef(false)
  useEffect(() => {
    if (rv !== 'colab') {
      colabListo.current = false
      return
    }
    if (pizarrasOpen) colabListo.current = true
    else if (!colabListo.current) {
      colabListo.current = true
      useCowork.setState({ pizarrasOpen: true })
    } else setRemolinoVista('inicio')
  }, [rv, pizarrasOpen])
  useEffect(() => {
    const st = useCowork.getState()
    if (spaceCovered && st.friendsOpen) useCowork.setState({ friendsOpen: false })
    if (spaceCovered && st.pizarrasOpen) useCowork.setState({ pizarrasOpen: false, pizarraActiva: null })
    if (spaceCovered && st.liveOpen) useCowork.setState({ liveOpen: false })
  }, [spaceCovered])
  // Una sola pestaña a la vez: abrir «En vivo» cierra Amigos y kywai Colab, y abrir cualquiera de las dos cierra «En vivo».
  const otherTab = friendsOpen || pizarrasOpen
  useEffect(() => {
    if (otherTab && useCowork.getState().liveOpen) useCowork.setState({ liveOpen: false })
  }, [otherTab])
  useEffect(() => {
    const st = useCowork.getState()
    if (liveOpen && (st.friendsOpen || st.pizarrasOpen)) useCowork.setState({ friendsOpen: false, pizarrasOpen: false, pizarraActiva: null })
  }, [liveOpen])
  const onClose = (side: 'space' | 'chat'): void => {
    const st = useCowork.getState()
    // Con un chat al lado, llevar el borde a la derecha lo cierra y el chat principal ocupa todo; a la izquierda, nada.
    if (split || browserOpen) {
      if (side === 'space') {
        st.setSplitChat(null)
        st.setBrowserOpen(false)
        st.setSpaceHidden(true)
      }
      return
    }
    if (side === 'space') st.setSpaceHidden(true)
    else st.setSpaceExpanded(true)
  }
  // Con dos chats a la vez, la ✕ del principal lo cierra y el de al lado pasa a ser el principal (vuelve el 3D a la
  // derecha). Si no se puede abrir esa conversación, se quedan los dos como estaban.
  const closeMain = async (): Promise<void> => {
    const ref = useCowork.getState().splitChat
    if (!api || !ref) return
    try {
      useCowork.getState().loadProjectState(await api.openConversation(ref.projectId, ref.conversationId))
    } catch {
      return
    }
    const st = useCowork.getState()
    st.setSplitChat(null)
    st.setLeftTab('chat')
  }
  // Ancho del chat elegido arrastrando su borde (null = automático). Mientras se arrastra no hay animación.
  const [chatWidth, setChatWidth] = useState<number | null>(readChatWidth)
  const [resizing, setResizing] = useState(false)
  const onResize = (width: number | null, done: boolean): void => {
    setChatWidth(width)
    setResizing(!done)
    if (done) saveChatWidth(width)
  }
  // Ancho de la vista previa de archivos elegido arrastrando su divisor (null = automático). Se guarda en este equipo.
  const [previewWidth, setPreviewWidth] = useState<number | null>(readPreviewWidth)
  const onPreviewResize = (width: number | null, done: boolean): void => {
    setPreviewWidth(width)
    setResizing(!done)
    if (done) savePreviewWidth(width)
  }
  // Con la vista previa abierta (y sitio para repartir) la ventana son dos columnas: chat y archivo.
  const previewSplit = previewOpen && !narrow && !expanded
  // El espacio 3D se cierra y se abre con movimiento: al cerrarlo, su panel se va hacia la derecha mientras funde (la
  // columna se cierra a la vez); al volver, llega desde la derecha y se asienta con muelle. Con un chat o el navegador
  // al lado, el 3D vuelve igual al cerrarlos.
  const spaceRef = useRef<HTMLElement>(null)
  const spaceGone = hidden || !!split || browserOpen
  const wasGone = useRef(spaceGone)
  useLayoutEffect(() => {
    const before = wasGone.current
    wasGone.current = spaceGone
    const el = spaceRef.current
    if (before === spaceGone || !el || narrow) return
    playUi(spaceGone ? 'close' : 'open')
    if (!spaceGone) enter(el, { x: 40, scale: 0.98, spring: SPRING_SOFT })
    else if (hidden && !reducedMotion()) playGhost(el, calm() ? {} : { x: 48, scale: 0.97 })
  }, [spaceGone, hidden, narrow])
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const el = left.current
    if (!el) return
    const measure = (): void => setInset(expanded ? 0 : Math.round(el.getBoundingClientRect().right))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [expanded])

  return (
    <div className={s.app}>
      {/* El espacio 3D ocupa toda la ventana y la interfaz flota encima. */}
      <div className={s.world} data-mundo="" data-hidden={waveBehind || undefined}>
        {/* El centro del mundo, en la zona que deja libre el chat. */}
        {/* En 2D no hay mundo detrás: el dibujo va dentro del panel del espacio, como en los demás temas. Con el cristal
            puesto, detrás va un fondo de cristal líquido animado (alternativa al 3D: el vidrio tiene algo que doblar y reflejar). */}
        {(flat || !agents) && (
          <Suspense fallback={null}>
            <GlassBackdrop paused={agents && sceneOff && !hidden} still={reduced} cinta={cinta} />
          </Suspense>
        )}
        {!flat && agents && mundoPedido.current && (
          // Si el 3D falla, kywai pasa al 2D y lo dice (ViewGuard): la ventana no se queda en blanco.
          <ViewGuard view="3d">
            <Suspense fallback={<WorldLoading reduced={reduced} />}>
              <World paused={sceneOff} view={narrow ? undefined : { left: inset, top: 140, bottom: 14 + callH }} />
            </Suspense>
            {!sceneOff && <SceneLabels />}
          </ViewGuard>
        )}
      </div>
      {/* Con el panel del espacio oculto el 3D se esconde y el cristal se quedaba sin nada detrás (toda la interfaz sólida):
          un fondo propio de ondas ocupa su sitio mientras tanto. En 2D ya es el propio fondo, que no se esconde. */}
      {waveBehind && (
        <div className={s.world}>
          <Suspense fallback={null}>
            <GlassBackdrop still={reduced} cinta={cinta} />
          </Suspense>
        </div>
      )}
      <Header />
      <div className={s.main} data-narrow={narrow || undefined} data-rv={rv}>
      {!expanded && (
        <div className={s.side}>
          <Sidebar />
        </div>
      )}
      <div
        className={s.body}
        data-rv={rv}
        data-expanded={expanded}
        data-space-hidden={hidden || undefined}
        data-live-half={callH > 0 || undefined}
        data-split={split || browserOpen ? true : undefined}
        data-preview={(hidden && previewOpen) || undefined}
        data-preview-split={previewSplit || undefined}
        data-mobile={mobileView}
        data-custom-width={chatWidth != null || undefined}
        data-resizing={resizing || undefined}
        style={
          chatWidth != null || previewWidth != null || callH > 0
            ? ({
                ...(chatWidth != null && { '--chat-w': `${chatWidth}px` }),
                ...(previewWidth != null && { '--preview-w': `${previewWidth}px` }),
                ...(callH > 0 && { '--live-h': `${callH}px` })
              } as CSSProperties)
            : undefined
        }
      >
        <div className={s.leftCol} data-live-chat-col="">
          <aside ref={left} className={s.left} data-refract="before" aria-label={t('Chat, archivos, tareas y resultados')} aria-hidden={expanded || undefined}>
            <LeftPanel onClose={split && !browserOpen && !expanded ? () => void closeMain() : undefined} />
          </aside>
          {!narrow && !expanded && !hidden && !previewOpen && <ChatResizer panel={left} width={chatWidth} onResize={onResize} onClose={onClose} />}
          {!previewOpen && (
            <EdgeTabs
              space={hidden}
              onOpenSpace={() => {
                // Uno u otro (19 dic 2026): al desplegar el Espacio digital se cierra el Espacio de trabajo.
                useWorkspace.getState().setOpen(false)
                if (rv === 'chats') setRemolinoVista('equipo')
                else useCowork.getState().setSpaceHidden(false)
              }}
              onOpenWorkspace={() => {
                // Con el Espacio digital desplegado, abrir el de trabajo lo recoge y el panel ocupa su sitio.
                if (hidden || narrow || split || browserOpen) return
                if (rv === 'equipo') setRemolinoVista('chats')
                else useCowork.getState().setSpaceHidden(true)
              }}
            />
          )}
        </div>
        <section
          ref={spaceRef}
          className={s.space}
          data-tour="espacio"
          data-demo={mode === 'demo'}
          aria-label={t('Espacio digital')}
          aria-hidden={hidden || !!split || browserOpen || undefined}
          inert={hidden || !!split || browserOpen || undefined}
        >
          {!portada && <SpaceHeader />}
          <div className={s.stage}>
            {/* Interfaz Remolino (en prueba): una portada encima del espacio; «Ver el espacio» la quita. */}
            {rv === 'inicio' && <RemolinoPortada />}
            {rv === 'calendario' && <RemolinoCalendario />}
            {rv === 'grabaciones' && <Grabaciones />}
            {rv === 'afondo' && (
              <Suspense fallback={<div className={s.worldLoading}><SeDibuja forma="documento" label={t('Abriendo…')} /></div>}>
                <AFondo />
              </Suspense>
            )}
            {rv === 'codigo' && <RevisarCodigo />}
            {/* En 2D, con Amigos, kywai Colab o Música y el cristal puesto, el dibujo del 2D tampoco va detrás: solo las ondas. */}
            {/* En Inicio, Calendario y Colab el 2D no se pinta debajo: con los paneles sin caja se mezclaba con la portada. */}
            {agents && flat && !portada && !tabCover && (
              <ViewGuard view="2d">
                <Suspense fallback={null}>
                  <Space2D paused={sceneOff} />
                </Suspense>
              </ViewGuard>
            )}
            {agents && !portada && <ViewNotice />}
            {agents && !portada && <SelectionPanel />}
            <MusicPanel />
            {/* Los controles del espacio (zoom, ver todo) no pintan nada en Inicio, Calendario ni Colab: solo con el espacio a la vista.
                Con Colaboradores o las pizarras abiertos el panel tapa el espacio y la botonera quedaba encima del envío del chat. */}
            {!portada && !friendsOpen && !pizarrasOpen && <BottomBar />}
            {agents && !portada && !friendsOpen && !pizarrasOpen && !liveOpen && <LivePresence />}
            {liveOpen && <LiveScreensTab />}
            {friendsOpen && <FriendsPanel />}
            {pizarrasOpen && !colabFailed && (
              <ChunkGuard
                onFail={(e) => {
                  console.error('[kywai] Colab no se pudo cargar', e)
                  setColabFailed(true)
                }}
              >
                <Suspense fallback={<div className={s.worldLoading}><SeDibuja forma="pizarra" label={t('Abriendo…')} /></div>}>
                  <PizarrasPanel directo={rv === 'colab'} />
                </Suspense>
              </ChunkGuard>
            )}
          </div>
        </section>
        {split && !browserOpen && <SplitChat chat={split} />}
        {browserOpen && <BrowserPane />}
        {!narrow && !expanded && <SplitDropZone wide={hidden} />}
        {/* Vista previa de archivos: encima del espacio 3D, a la derecha del chat. */}
        <FilePreview width={previewWidth} onResize={onPreviewResize} />
      </div>
      </div>
      <StatusBar />
      {searchOpen && <SearchDialog initialQuery={searchSeed} onClose={() => useCowork.setState({ searchOpen: false, searchSeed: '' })} />}
      {historyOpen && <HistoryDialog onClose={() => useCowork.setState({ historyOpen: false })} />}
      {supportOpen && <SupportDialog onClose={() => useCowork.setState({ supportOpen: false })} />}
      {ajustesProyecto && <NewProjectDialog key={ajustesProyecto.id} project={ajustesProyecto} onClose={() => useCowork.setState({ ajustesProyectoId: null })} />}
      {shareProject && <ShareProjectDialog project={shareProject} onClose={() => useCowork.setState({ shareProjectId: null })} />}
      {teamLiveProject && <TeamLiveDialog project={teamLiveProject} onClose={() => useCowork.setState({ teamLiveProjectId: null })} />}
      {importOpen && <ImportDialog onClose={() => useCowork.setState({ importOpen: false })} />}
      {problemOpen && <ProblemReportDialog onClose={() => useCowork.setState({ problemOpen: false })} />}
      {helpOpen && (
        <Suspense fallback={null}>
          <HelpDialog onClose={() => useCowork.setState({ helpOpen: false })} />
        </Suspense>
      )}
      {showSetup && <SetupWizard />}
      {showFirstAgent && !showSetup && <FirstAgent />}
      {/* App de escritorio recién instalada: «Inicia sesión» con kywai Cloud o alojarlo en este ordenador. */}
      <EntradaPantalla />
      {/* Mac y Windows: pide el micrófono y guía paso a paso para darle permiso (una vez). */}
      <PermisosPrimeraVez />
      {modelosOpen && <ModelosDialog tab={modelosOpen} onClose={() => useCowork.setState({ modelosOpen: null, usageRunId: null })} />}
      {qualityOpen && <QualityDialog onClose={() => useCowork.setState({ qualityOpen: false })} />}
      {knowledgeOpen && <KnowledgeDialog onClose={() => useCowork.setState({ knowledgeOpen: false })} />}
      {galleryOpen && <GalleryDialog onClose={() => useCowork.setState({ galleryOpen: false })} />}
      {storeOpen && <StoreDialog onClose={() => useCowork.setState({ storeOpen: false })} />}
      {settingsMounted.current && !settingsFailed && (
        <ChunkGuard
          onFail={(e) => {
            // Se queda «abierto» para que salga el aviso; al cerrarlo, se cierra Ajustes.
            console.error('[kywai] Ajustes no se pudo cargar', e)
            setSettingsFailed(true)
          }}
        >
          <Suspense fallback={null}>
            <SettingsDialog />
          </Suspense>
        </ChunkGuard>
      )}
      {settingsFailed && settingsOpen && (
        <ChunkFailedNotice text={t('Ajustes no se pudo cargar. Vuelve a cargar la ventana para abrirlo.')} onClose={() => useCowork.setState({ settingsTab: null })} />
      )}
      {colabFailed && pizarrasOpen && (
        <ChunkFailedNotice text={t('kywai Colab no se pudo cargar. Vuelve a cargar la ventana para abrirlo.')} onClose={() => useCowork.setState({ pizarrasOpen: false })} />
      )}
      <ServerFiles />
      {hermesModelOpen && <HermesModelDialog onClose={() => useCowork.setState({ hermesModelOpen: false })} />}
      <TareasFallidasDialog />
      <TaskTraceDialog />
      <WhatsNewDialog />
      <LocalSetupToast />
      <DeviceSwitchToast />
      <UpdateToast />
      <CallBar />
      <IntroTour />
      {restarting && <RestartOverlay />}
    </div>
  )
}
