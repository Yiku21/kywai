// Antes que nada, la marca de sesión en cada línea de log (sessionLog.ts).
import { cuandoDespierte, enReposo, startReposo } from './reposo'
import { startLoginEndWatch } from './sesionPorCaducar'
import './sessionLogInstall'
// Primero los diccionarios: hay textos que se traducen al cargar cada módulo.
import { inLang } from './i18nMain'
import { problemConversation, problemDetails, problemSession, sendProblemReport, sessionTag } from './problemReport'
import { askKywaiHelp } from './ayudaBot'
import { spawn } from 'node:child_process'
import { privacyPaneCommand } from '@shared/micPermission'
import { CONNECTED_APPS_ID } from './appsConectadas'
import { checkAgentPresence, isLocalProvider, isOpenModel, isTextOnly, runAgent, setCloudCredentials } from './agents'
import { diagnoseAgent, diagnoseAll, diagnosisReport, type DiagDeps, type ProbeOutcome } from './diagnostics'
import { stopWarm } from './agents/geminiWarm'
import { stopCodexWarm } from './agents/codexWarm'
import { stopCliWarm } from './agents/cliWarm'
import { PROBE_PHRASE, cleanProbeReply } from './probeReply'
import { endpointAgent, normalizeEndpoint } from '@shared/agentEndpoint'
import { endpointModels } from './agentEndpoint'
import { changeProvider, connectProvider, forgetProviders, providerKeyFor, reserveOf } from './agentProviders'
import { clearProviderPauses, setReserveResolver } from './agents/providerReserve'
import type { AgentProviderChange } from '@shared/agentProviders'
// Primero: fija la carpeta de datos («AI Cowork») antes de que ningún módulo la lea.
import './dataDir'
// Solo en las pruebas de pantalla: se cierra si la prueba muere.
import './modoPrueba'
import { app, powerSaveBlocker, shell } from './sistema'
import { existsSync, promises as fsp, readFileSync, statSync, writeFileSync } from 'node:fs'
import { flushUiSettings, initUiSettings, saveUiSettingsCopy, uiSetting, uiSettingsCopy } from './uiSettings'
import { basename, isAbsolute, join } from 'node:path'
import { homedir, hostname, tmpdir } from 'node:os'
import type { BoardCommand } from '@shared/board'
import type { AddAgentInput, AgentAccess, AgentId, ConversationSummary, ElevenStatus, ImportResult, ProjectFileRef, ProjectSecretInput, ProjectState, SearchOptions, QuotaBudget, SendMessageInput, VoiceNoteInput, LiveTranscriptInput, LiveReadInput, SetAgentModelsInput, SetLocalAgentInput, SetWebAccessInput, AgentConfig, ProblemReportInput, ProblemWhere, AgentCheckResult, DiagnosisResult } from '@shared/types'
import { MCP_AGENT_KINDS, type McpServerInput } from '@shared/extensions'
import type { HermesSetupChoice } from '@shared/imports'
import { parseSetupToolId } from '@shared/setupTool'
import { modelLabelOf } from '@shared/modelAdvisor'
import { finishSetup, getConfig, loadConfig, saveConfig, setAgentAccess, setCommandRules, setAgentModels, setAgentThinking, setAgentLook, setAgentFigure, setHermesModel, setPlanApproval, setPlanReview, setSinDormir, setVigilarPr, setAvisarIssues, setAgentesAlDia, setNoEstoy, setTurnoNoche, setResumenManana, setRestate, setPermissionOptions, removeFixedPermission, setFastRouter, setHilos, setTaskAdvice, setLocalTurbo, setParallel, setCostSettings, setLanguage, setUiTheme, setServerName, setFace, setColibriUrl, UI_THEME_RE, addAgent, removeAgent, setCoordinator, setAgentsEnabled, setLocalAgent, setQuotaBudget, setQuotaUnlimited, setRestrictClients, setWebAccessConfig, defaultWorkspaceRoot, validBudget } from './config'
import { applyUpdate, checkForUpdates, sourceDir, startUpdateWatch, updatePending } from './selfUpdate'
import { getWhatsNew, latestWhatsNew, markWhatsNewSeen } from './whatsNew'
import { manualHelp, setGuideEnv } from './coordinatorGuide'
import { NoLibreOfficeError, officeToPdf, previewCacheDir } from './officePreview'
import { prepareTranscription, transcribeAudio } from './voice'
import { corregirTexto } from './corregirTexto'
import { interpretarVoz } from './interpretarVoz'
import { INTERPRETAR_MS } from '@shared/interpretarVoz'
import { residentHands, stopWhisper } from './whisperCaliente'
import { stopPowershell, warmPowershell } from './powershellCaliente'
import { dictationResult } from './dictation'
import { LiveVoice, LIVE_KEY_ID } from './liveVoice'
import { liveRead } from './liveRead'
import { liveVoiceTool } from './liveVoiceTools'
import { isLiveEngine } from '@shared/liveVoice'
import { KywaiVoiceBridge } from './vozKywaiPuente'
import { isLocalEngine } from '@shared/localEngines'
import { bridgeActive, deviceBridge } from './deviceBridge'
import { OMNIROUTE_ORIGIN, hermesOmniRouteUrl, isLocalOmniRoute, omniRouteResponds, omniRouteState, panelPassword, prepareOmniRoute, stopOmniRoute, teamUsesLocalOmniRoute } from './omniroute'
import { spaceHermesKey, spaceApiHeaders } from './omniRouteSpace'
import { readOmniRouteQuota } from './omnirouteQuota'
import { stopOmniRouteRelay } from './omnirouteRelay'
import { lookupTempo } from './musicTempo'
import { searchMusic } from './musicSearch'
import { stopYtmrs, ytmrs } from './ytmrs'
import { lyrics } from './lyrics'
import { hayVentanaAbierta, mobilePairingPin, newWebToken, origenNube, revokeMobileDevice, setKywaiVoiceBridge, setExtraBind, setFsAccess, shareBaseUrl, stopWebServer, tailscaleIPv4, webAccessInfo, webHttpsPort, webMethods, deskMethods, type WebMethod } from './webServer'
import { normalizePath, withinAny } from './serverFiles'
import { withoutSecrets } from './configPublica'
import { disableHttps, enableHttps, httpsInfo } from './tailscale'
import { setAgentKeyResolver } from './agents/generic'
import { setAccountsRoot } from './agents/accounts'
import { setColibriUrlSource } from './agents/colibri'
import { recoverCliMcp } from './agents/cliMcp'
import { agentKey, keys, projectSecrets, systemCipher } from './keys'
import { githubTareas, LINEAR_KEY_ID, linearTareas, validLinearKey } from './repoTareas'
import { secretAdded, setSecretStore } from './pedirSecreto'
import { appsChanged, connectAskedApp, createAppSource, setAppSource } from './pedirApp'
import { setBoundSecretProvider, setSecretAlwaysProvider, setSecretEnvProvider, setSecretRedactor } from './agents/secretScope'
import { parseSecretCommand } from '@shared/chatCommands'
import { elevenAccount, setElevenKeyResolver } from './elevenlabs'
import { setLocalTurboSource } from './agents/lmstudio'
import { agentPackages, builtinKeyEnv, checkAuth, claudeLoginEnd, codexOutdated, detectObscura, detectTools, installTool, npmOutdated, openLogin, refreshPath, saveAgentKey, saveGeminiKey, skillScanStatus, updateAgentProgram } from './setup'
import { connectFreeLlmApi, freeLlmApiStatus } from './freeLlmApi'
import { claudeModelOptions } from './claudeModels'
import { hermesSubscriptionProvider, modelOptions } from './models'
import { hermesHome, hermesModelLabel, hermesModelsInfo } from './hermesModels'
import { HERMES_ENDPOINT_NAMES, setHermesModelsFile, hermesModelsFor, OMNIROUTE_URL, fetchEndpointModels, rememberHermesModels } from './hermesEndpoint'
import { registerMoveToCloud } from './mudanzaEnvio'
import { placeLoadedBackup, registerBackup } from './copiaLocalApp'
import { emit, tapEvents } from './events'
import { tryProviderKey } from './providerKey'
import { searchLocalModels } from './modelSearch'
import { PASTE_ROOT, cancelLocalPull, listLocalEngines, localHardware, measureLocalModel, prepareLocalDevice, pullOllamaModel, startLocalServer } from './local'
import { activeRunsFor, approvePlan, doFueraHere, decideRoutineProposal, decideTemplateProposal, decideSkillProposal, rateMessage, getTaskChanges, pushMessage, undoTask, taskPullRequest, openAgentTerminal, rejectPlan, unblockProvider, noteAgentCheck, allAgents, cancelAll, cancelRun, discardRun, initOrchestrator, checkPresence, refreshPresence, resetAgent, resumeRun, runtimeSnapshot, runState, schedule, sendMessage, answerPending, switchMessageVersion, sendVoiceNote, saveLiveTranscript, retitleOldChats, untitledChatCount, teamHealth, runStartedAt, workingNow, liveRunCount, quickAsk, leerYExplicar, lecturasALaVez, agentName, onRateLimit, runner, usable, workers } from './orchestrator'
import { hacerArreglo, prsVigilados, startVigiaPr, stopVigiaPr, VIGIA_PR_INTENTOS } from './vigiaPr'
import { lineasDeDiagnostico } from './diagnosticoPr'
import { IssuesNuevos } from './issuesNuevos'
import { startAgentesAlDia } from './agentesAlDia'
import { startDespierto, type Vigia } from './despierto'
import { noteActivity, readPending, requestUpdateNow } from './cloudBusy'
import { liveJobs } from './longJob'
import { createTemplate, deleteTemplate, forgetProjectTemplates, initTemplates, listTemplates, restoreBuiltinTemplates, updateTemplate } from './templates'
import { boardCommand, forgetProjectBoard, getBoard, initBoard, nightCards, noteCard, pumpAll, stopBoard } from './board'
import { TurnoNoche } from './turnoNoche'
import { resumenDeNoche } from './turnoNocheAviso'
import { turnoValido } from '@shared/turnoNoche'
import { CLAVE_RESUMEN, ResumenManana } from './resumenManana'
import { datosDeResumen, equipoDelProyecto } from './equipoProyecto'
import { resumenValido } from '@shared/resumenManana'
import { htmlFileToPdf } from './htmlShot'
import { aPngEstrecho } from './imagenes'
import { AFondo } from './aFondo'
import { TOPE, TOPE_MODELO_ABIERTO } from './aFondo/encargos'
import { instalarGh } from './instalarGh'
import { RevisarPr, type PrAccion } from './revisarPr'
import { PILOTO_INTENTOS, PilotoPr } from './pilotoPr'
import { prId, validPrRef, type PrRef } from '@shared/revisarPr'
import { effortFor } from '@shared/modelCatalog'
import { borrarNota, cambiarNota, crearNota, guardarZona, initCalendario, notasCalendario, stopCalendario } from './calendario'
import { anadirIcal, colorGoogleCalendario, proveedorDe, quitarIcal, refrescarEnlaces, crearEventoGoogle, estadoGoogleCalendario, initGoogleCalendario, sincronizarGoogleCalendario, stopGoogleCalendario, verCalendarioGoogle } from './googleCalendario'
import { zonaValida } from '@shared/calendario'
import { SLUG_PROVEEDOR, type NuevoEventoGoogle } from '@shared/googleCalendario'
import { createRoutine, deleteRoutine, initRoutines, publicRoutines, routineFields, routineWebhook, runRoutineNow, stopObserving, stopRoutines, updateRoutine } from './routines'
import { initWebWatch, stopWebWatch } from './webWatch'
import { obsidianStatus, setObsidianVault, syncObsidian } from './obsidian'
import { addMemory, deleteMemory, isMemoryKind, setAdhdMode, setInstructions, setPrivateNotes, setLeanCode, setRestateMode, updateMemory } from './memory'
import { buildMap, mapSavings, mapStatus } from './projectMap'
import { ensurePonytail, initPonytail } from './ponytail'
import { verifiedSeal } from './verifiedSeal'
import { equipoEnlazar, equipoModelos, equipoOlvidar, espacioDeLaApp, startPuenteNucleo } from './puenteNucleo'
import { screenListening } from './pantallaEncima'
import { clearControls } from './manosAccesibles'
import { stopDexter, warmDexter } from './dexter'
import { ACCESS_FILE, bindHost, cerrarConSenal, puertoPedido, writeAccessFile } from './headless'
import * as store from './projects'
import { contextoDeProyecto, createProjectWithContext } from './nuevoProyecto'
import { anadirRepo, pararRepos, quitarRepo, reposDeCuenta } from './reposDeProyecto'
import { buildProjectCards } from './projectCard'
import * as conversations from './conversations'
import { withSemantic } from './semanticSearch'
import { importArchive, importedIds, importLocal, initImports, previewArchive, scanImports } from './importChats'
import { systemStats } from './systemStats'
import { repoInstructionFiles } from './repoInstructions'
import { computeQuotas, initQuota, latestQuotas, recordUsage, recomputeQuotas, refreshQuotas, startQuotaTimer, stopQuota, setKywaiCreditsReader, setOmniRouteQuotaReader } from './quota'
import { claudeAuthMethod, removeClaudeOverrides } from './quotaProbe'
import { flushUsageLog, initUsageLog, usageRuns } from './usageLog'
import { initChatSummaries } from './chatSummary'
import { flushHealthLog, initHealthLog } from './healthLog'
import { recordView } from './viewHealth'
import { initRunJournal } from './runJournal'
import { initAgentSessions } from './agentSessions'
import { initDondeMirar } from './dondeMirar'
import { initKywaiAlterZero } from './agents/kywaiAlterZero'
import { dayBrief } from './dayBrief'
import { ensureWeeklyReview } from './mejoraContinua'
import { dropHiloAsks, hiloBaseline, hilosOn, hiloSummary, openHilo, resolveHilo, startProposedHilos } from './hilos'
import { actInbox, addInbox, flushInbox, initInbox, listInbox, openInbox, limpiarInbox, notifyMacPermission, onInboxAction, replyInput, resolveInboxWhere, startInboxCleanup, setScreenShareUrl, watchLongJobs } from './inbox'
import { createResultShare, initShares, setShareBase, SHARE_DAYS, shareUrl } from './shareLinks'
import { getSidebarOrder, initSidebarOrder, setSidebarOrder } from './sidebarOrder'
import { startCoworkMcp, stopCoworkMcp } from './coworkMcp'
import { installSqueeze, squeezeFolder, squeezeScript, useRustHooks } from './outputSqueeze'
import { checkCommand, commandRulesDefaults, commandRulesHook, installCommandRules, reglasBinary, rustHooks } from './reglasComandos'
import { installHermesAhorro } from './hermesAhorro'
import { setKywaiHost } from './kywaiControl'
import { prefetchCua, stopCua } from './cuaDriver'
import { prefetchAd, stopAd } from './agentDesktop'
import { initWebApi, webApiForget, webApiLearnStart, webApiSave, webApiSetFields, webApiStatus, webApiTry } from './webApi'
import { clearChatWebSession, browserCommand, browserFrame, browserRemoteInput, browserState, clearBrowserSession, holdBrowser, navigateBrowser, pickElementForUser, stopBrowserAgent } from './browser'
import { browserIceServers } from './browserTurn'
import { addressToUrl, browserFrameArg, browserInputArg } from '@shared/browser'
import { confirmLearnedSkill, initSkills, learnedSkills, listSkills, removeLearnedSkill, skillsDir } from './skills'
import { applyHermesSetup, applyHermesSetupFile, readHermesSetup, scanHermesSetup } from './hermesSetup'
import { autoInstallAgentBrowser } from './agentBrowser'
import { autoInstallBlood } from './blood'
import { autoInstallObscura } from './obscura'
import { autoInstallWordcraft } from './wordcraft'
import { initVoz, listReadVoices, speakLine, wavToVoiceNote, readAloudClip } from './voz'
// Las imágenes de los robots van empaquetadas con la app (videoAssets.ts las pone en marcha para el estudio de vídeo).
import lookStyleImage from '../renderer/src/assets/aspecto/estilo-liquido.jpg?asset'
import { applyCommunityLook, canShareLooks, clearAgentLook, communityLooks, restoreAgentLook, shareAgentLook, hasMeshyKey, lookAllowance, lookPayer, MESHY_KEY_ID, lookJob, setLookDeps, startAgentLook, startAgentLook3d } from './agentLook'
import { cleanChoices } from '@shared/agentLook'
import { cleanFigure } from '@shared/agentFigure'
import { lookDir } from './agentLookFiles'
import { createFriends, friendsPortal } from './friends'
import { createPizarras, pizarrasPortal } from './pizarras'
import { createSupport, supportPortal } from './support'
import { createSharedProjects, sharedPortal, SYNC_EVERY_MS } from './sharedProjects'
import { createTeamLive, setTeamLive, TEAM_SYNC_MS } from './teamLive'
import { createTeamTasks, setTeamTasks } from './teamTasks'
import { createTeamContext, setTeamContext } from './teamContext'
import { installCatalogSkill, installSkillLink, installedSkills, mcpCatalog, removeSkill, repoInfo, repoStars, skillCatalog } from './catalog'
import { removePackSkill, removeSkillPack, restoreSkillPack, seedSkillPack, skillPackStatus } from './skillPack'
import { allowModHooks, allowModScript, initMods, installModFolder, installModLink, listMods, modData, modPanelHtml, modSound, modStyle, setModData, removeMod, setModEnabled } from './mods'
import { addPluginLink, initPlugins, installCatalogPlugin, listPlugins, pluginCatalog, removeMarketplace, removePlugin } from './plugins'
import { agentMcpInput, findAgentMcp, publicFound } from './agentMcpImport'
import { McpRegistry, initExtensions, listMcp, mcpRegistry, removeMcp, replaceLightpanda, saveMcp, setMcpAgents, testMcp } from './extensions'
import { APPS_TOKEN_KEY, KywaiApps } from './kywaiApps'
import { TelegramBridge } from './telegram'
import { WaitingCall } from './waitingCall'
import { WhatsAppBridge } from './whatsapp'
import { SlackBridge, type SocketLike } from './slack'
import { TeamsBridge, type Tokens as TeamsTokens } from './teams'
import { baileysTransport } from './whatsappBaileys'
import { AppTriggers, portalFrom } from './appTriggers'
import { creditsPortal, kywaiCredits } from './kywaiCredits'
import { kywaiAgentInfo, kywaiChat, setKywaiLinkedAccount } from './agents/kywai'
import { VigilanteMensajes, nombreApp } from './vigilanteMensajes'
import { kywaiIaInfo } from './kywaiIa'
import { connectedAppsFreshener } from './appsAlDia'
import { AppsDirectas } from './appsDirectas'
import { autoInstallReach, reachAccion, reachClave, reachEstado } from './agentReach'
import type { DatosDirecta } from '@shared/appsDirectas'
import { Connectors } from './connectors'
import { pageFingerprint } from './cheapCheck'
import { mirarRadar } from './radar'
import { CLOUD_PORTAL } from './clientConfig'
import type { KywaiAppsStatus } from '@shared/kywaiApps'
import { limpiarBorrados, proyectosPorLimpiar } from './borrarChat'
import { deleteTraces, flushTaskTraces, getTaskTrace, initTaskTraces } from './taskTrace'
import { limpiarMarcas } from './agents/guardaMain'
import { initPermissionLog, recentPermissions } from './autoPermisos'
import { setIsolateCommands } from './agents/aislar'
import { setKywaiDataDirs } from './agents/frontera'
import { setRutasPrivadas } from './rutasPrivadas'
import { onMacPermissionPrompt, startMacPermissionWatch, stopMacPermissionWatch } from './macPermissions'
import { isLang, lang, tl, tr, type Lang } from '@shared/i18n'
import { cloudEnsureProgram, cloudForgetProgram, CLOUD } from './cloudAgentKeys'
import { hermesModelsAsked, refreshHermesAccountModels, connectHermesEndpoint, autoStartOmniRoute } from './hermesConnect'
import { ponerAbrirAlIniciar } from './inicioSesion'
import { accessLog, projectFolders, devices, applyWebAccess, currentWebAccess } from './webAccessSetup'
import { adoptCloudKeys, cloudApps, placeCloudMoves, registerCloudSpace, startCloudAgents, startCloudPlan, startCloudRuntime, startCloudSpaceToken } from './cloudEspacio'
import { arrancaPocket, paraPocket, quienPasaNia, registerPocket } from './pocketApp'

// Ajustes de la interfaz de este dispositivo en disco: no se pierden al actualizar.
initUiSettings(join(app.getPath('userData'), 'ajustes-interfaz.json'))

/** No deja dormirse el equipo mientras los agentes trabajan (despierto.ts). */
let despierto: Vigia | null = null

// Parar el proceso (el contenedor, Ctrl+C) es un cierre normal: guarda lo pendiente.
cerrarConSenal(() => app.quit())

boot().catch((e) => {
  console.error('[cowork] fallo al arrancar', e)
  app.exit(1)
})

function encodeRel(relPath: string): string {
  return relPath
    .split('/')
    .filter(Boolean)
    .map((s) => encodeURIComponent(s))
    .join('/')
}

const TEXT_CAP = 400 * 1024

async function readArtifact(projectId: unknown, relPath: unknown, opts?: unknown): Promise<{ text?: string; url?: string }> {
  // El panel de vista previa pide el texto de un HTML o un SVG para enseñar su código.
  const asText = !!opts && typeof opts === 'object' && (opts as { text?: unknown }).text === true
  // …o un PDF hecho con LibreOffice para los documentos que no sabe pintar (.doc, .ppt…).
  const asPdf = !!opts && typeof opts === 'object' && (opts as { pdf?: unknown }).pdf === true
  if (!store.isValidProjectId(projectId) || typeof relPath !== 'string') throw new Error(tr('Ruta no válida'))
  const rel = relPath.replace(/\\/g, '/')
  const abs = store.resolveProjectFile(projectId, rel)
  if (!abs) throw new Error(tr('No se encontró el archivo en el proyecto'))
  const st = await fsp.stat(abs)
  if (!st.isFile()) throw new Error('No es un archivo')
  if (asPdf) {
    try {
      const name = await officeToPdf(abs, previewCacheDir(app.getPath('userData')))
      return { url: `cowork://preview/${name}` }
    } catch (e) {
      // El panel reconoce este texto y explica cómo instalar LibreOffice.
      if (e instanceof NoLibreOfficeError) throw new Error('NO_LIBREOFFICE')
      throw e
    }
  }
  const kind = store.artifactKind(rel)
  const url = `cowork://file/${projectId}/${encodeRel(rel)}`
  if (!asText && (kind === 'html' || kind === 'image')) return { url }
  if (asText && kind === 'image' && !/\.svg$/i.test(rel)) throw new Error(tr('No es un archivo de texto'))
  const fh = await fsp.open(abs, 'r')
  try {
    const len = Math.min(st.size, TEXT_CAP)
    const buf = Buffer.alloc(len)
    await fh.read(buf, 0, len, 0)
    if (kind === 'other' && buf.includes(0)) return { url } // binary
    let text = buf.toString('utf8')
    if (st.size > TEXT_CAP) text += tr('\n\n…(archivo truncado)')
    // Si un agente dejó el valor de un secreto en un archivo, la vista previa lo enseña tapado.
    return { text: projectSecrets().redact(text) }
  } finally {
    await fh.close()
  }
}

/** Quita un proyecto de kywai: va a la Papelera de este equipo todo lo suyo (si no se puede, se borra del todo). */
async function removeProject(projectId: string): Promise<void> {
  const { dirs, taskIds } = store.forgetProject(projectId, true)
  try {
    deleteTraces(taskIds)
    for (const dir of dirs) {
      try {
        await shell.trashItem(dir)
      } catch {
        await fsp.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch((e) => {
          // Sin la carpeta interna (la primera) el proyecto ya no existe: que falle la .ai-cowork no lo deja en la lista.
          if (dir === dirs[0]) throw e
          console.warn('[cowork] no se pudo borrar', dir, (e as Error).message)
        })
      }
    }
  } finally {
    store.projectRemovalDone(projectId)
  }
  forgetProjectTemplates(projectId)
  forgetProjectBoard(projectId)
  projectSecrets().forgetProject(projectId)
  store.ensureFirstProject()
  emit({ kind: 'project.deleted', projectId })
}

const limpiezas = new Map<string, NodeJS.Timeout>()

/**
 * Borra lo que dejaron los chats eliminados de un proyecto (borrarChat.ts). Si el equipo está trabajando o un archivo está
 * abierto, lo vuelve a intentar cada poco; si kywai se cierra antes, sigue al arrancar.
 */
function limpiarChatsBorrados(projectId: string, waitMs = 20_000): void {
  clearTimeout(limpiezas.get(projectId))
  limpiezas.delete(projectId)
  void limpiarBorrados(projectId, { busy: (id) => activeRunsFor(id).length > 0, trash: (path) => shell.trashItem(path) })
    .catch((e) => {
      console.warn('[cowork] no se pudo terminar de borrar un chat', (e as Error).message)
      return false
    })
    .then((pending) => {
      if (!pending) return
      const timer = setTimeout(() => limpiarChatsBorrados(projectId, Math.min(waitMs * 2, 10 * 60_000)), waitMs)
      timer.unref()
      limpiezas.set(projectId, timer)
    })
}

let kywaiAppsInstance: KywaiApps | null = null


/** Apps conectadas por la cuenta kywai (self host): el token va cifrado con las claves de los agentes. */
function kywaiApps(): KywaiApps {
  return (kywaiAppsInstance ??= new KywaiApps({
    portal: CLOUD_PORTAL,
    fetch: (...args) => fetch(...args),
    token: { get: () => agentKey(APPS_TOKEN_KEY), set: (v) => keys().set(APPS_TOKEN_KEY, v), clear: () => keys().clear(APPS_TOKEN_KEY) },
    mcp: { list: listMcp, save: saveMcp, remove: removeMcp, setAgents: setMcpAgents },
    agents: MCP_AGENT_KINDS,
    deviceName: hostname().replace(/\.local$/i, '').slice(0, 60) || 'kywai',
    platform: process.platform
  }))
}

/** Ajustes → Conectores: en kywai Cloud con el secreto del espacio; en la instalación propia con el token del equipo enlazado. */
const connectors = new Connectors(
  () => {
    const token = CLOUD ? null : agentKey(APPS_TOKEN_KEY)
    return creditsPortal(token ? { base: CLOUD_PORTAL, headers: { Authorization: `Bearer ${token}` } } : null)
  },
  (...args) => fetch(...args),
  // En la nube el portal avisa él solo al espacio; aquí se pone al día la extensión «Apps conectadas».
  () => (CLOUD || !kywaiApps().status().linked ? Promise.resolve() : kywaiApps().refresh())
)
// Antes de cada tarea, la lista de apps conectadas recién leída de Composio si toca (appsAlDia.ts). En la nube el portal
// se la vuelve a mandar al espacio (cloudSetConnectedApps) antes de responder; aquí, «changed» pone al día la extensión.
connectedAppsFreshener.setRefresher(() => connectors.list('', true))

/** Apps que se conectan iniciando sesión en ellas, sin Composio (appsDirectas.ts). */
const appsDirectas = new AppsDirectas({
  file: join(app.getPath('userData'), 'apps-directas.json'),
  cipher: systemCipher,
  fetch: (...args) => fetch(...args),
  mcp: { list: listMcp, save: saveMcp, remove: removeMcp, setAgents: setMcpAgents },
  agents: MCP_AGENT_KINDS,
  origen: origenNube,
  idioma: () => getConfig().language ?? 'es'
})

// El botón «Conectar» del chat cuando a un agente le falta una app (pedirApp.ts).
setAppSource(createAppSource({ directas: appsDirectas, connectors, cloud: () => !!origenNube() }))

/** Disparadores de las apps conectadas: hablan con el portal con el acceso de la extensión «Apps conectadas». */
const appTriggers = new AppTriggers(() => portalFrom(mcpRegistry()?.get(CONNECTED_APPS_ID)), (...args) => fetch(...args))

/** Las apps conectadas ahora (kywai Cloud o la instalación propia enlazada). */
function connectedAppSlugs(): string[] {
  try {
    return (CLOUD ? cloudApps() : kywaiApps().status().apps).map((a) => a.slug)
  } catch {
    return []
  }
}

let vigilanteInstance: VigilanteMensajes | null = null

/** Las apps de correo del vigilante: en el Pocket van con «Correos importantes». */
const ES_CORREO = new Set(['gmail', 'outlook', 'zoho_mail'])


function vigilante(): VigilanteMensajes {
  return (vigilanteInstance ??= new VigilanteMensajes({
    dataDir: () => app.getPath('userData'),
    apps: () => connectedAppSlugs(),
    disparadores: appTriggers,
    preguntar: async (sistema, usuario) => {
      try {
        const r = await kywaiChat(
          [
            { role: 'system', content: sistema },
            { role: 'user', content: usuario }
          ],
          { maxTokens: 160, signal: AbortSignal.timeout(25_000) }
        )
        return r.content || null
      } catch {
        return null
      }
    },
    idioma: () => lang(),
    avisar: (m, d) => {
      const appName = nombreApp(m.app)
      const title = d.mas
        ? tl('{app}: {n} mensajes nuevos más', { app: appName, n: d.mas })
        : d.de
          ? tl('{app} · {de}: {resumen}', { app: appName, de: d.de, resumen: d.resumen })
          : tl('{app}: {resumen}', { app: appName, resumen: d.resumen })
      addInbox({
        kind: 'message',
        key: `msg:${m.id}`,
        title,
        ...(d.urgente ? { detail: tl('Parece urgente.') } : {}),
        origen: {
          ...(d.de ? { de: d.de } : {}),
          ...(d.urgente ? { urgente: true } : {}),
          ...(d.promo ? { promo: true } : {}),
          ...(ES_CORREO.has(m.app) ? { correo: true } : {}),
          ...(d.regla !== undefined ? { regla: d.regla } : {})
        }
      })
    },
    quienPasa: quienPasaNia
  }))
}

let telegramInstance: TelegramBridge | null = null
let waitingCall: WaitingCall | null = null
const TELEGRAM_KEY_ID = 'telegram-bot'

/** Hablar con kywai por Telegram: el token del bot va cifrado con las claves de los agentes. */
function telegram(): TelegramBridge {
  return (telegramInstance ??= new TelegramBridge({
    fetch: (...args) => fetch(...args),
    getToken: () => agentKey(TELEGRAM_KEY_ID),
    setToken: (v) => (v ? keys().set(TELEGRAM_KEY_ID, v) : keys().clear(TELEGRAM_KEY_ID)),
    dataDir: () => app.getPath('userData'),
    projects: () => store.listProjects().map((p) => ({ id: p.id, name: p.name })),
    send: (input) => sendMessage(input),
    artifactFile: (projectId, artifactId) => {
      const a = store.getProject(projectId).artifacts.find((x) => x.id === artifactId)
      return a ? store.resolveProjectFile(projectId, a.relPath) : null
    },
    tap: (fn) => tapEvents(fn),
    answerInbox: async (id, actionId) => (await actInbox(id, actionId)).message
  }))
}

let slackInstance: SlackBridge | null = null
const SLACK_BOT_KEY = 'slack-bot'
const SLACK_APP_KEY = 'slack-app'

/** Hablar con kywai desde Slack (slack.ts): los dos tokens van cifrados con las claves de los agentes. */
function slack(): SlackBridge {
  return (slackInstance ??= new SlackBridge({
    fetch: (...args) => fetch(...args),
    openSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    getTokens: () => {
      const bot = agentKey(SLACK_BOT_KEY)
      const app = agentKey(SLACK_APP_KEY)
      return bot && app ? { bot, app } : null
    },
    setTokens: (v) => {
      if (v) {
        keys().set(SLACK_BOT_KEY, v.bot)
        keys().set(SLACK_APP_KEY, v.app)
      } else {
        keys().clear(SLACK_BOT_KEY)
        keys().clear(SLACK_APP_KEY)
      }
    },
    dataDir: () => app.getPath('userData'),
    projects: () => store.listProjects().map((p) => ({ id: p.id, name: p.name })),
    send: (input) => sendMessage(input),
    artifactFile: (projectId, artifactId) => {
      const a = store.getProject(projectId).artifacts.find((x) => x.id === artifactId)
      return a ? store.resolveProjectFile(projectId, a.relPath) : null
    },
    tap: (fn) => tapEvents(fn),
    answerInbox: async (id, actionId) => (await actInbox(id, actionId)).message,
    newChat: (projectId, title) => conversations.createBackgroundConversation(projectId, title)
  }))
}

let teamsInstance: TeamsBridge | null = null
const TEAMS_KEY = 'teams-graph'
/**
 * App de Microsoft Entra de kywai (cliente público, sin secreto: el id no es una clave). Mientras esté vacía, Teams
 * pide en Ajustes el id de una app propia; KYWAI_TEAMS_CLIENT_ID la cambia sin recompilar.
 */
const TEAMS_CLIENT_ID = ''

/** Hablar con kywai desde Teams (teams.ts): los tokens de Microsoft van cifrados con las claves de los agentes. */
function teams(): TeamsBridge {
  return (teamsInstance ??= new TeamsBridge({
    fetch: (...args) => fetch(...args),
    clientId: () => process.env.KYWAI_TEAMS_CLIENT_ID?.trim() || TEAMS_CLIENT_ID || null,
    getTokens: () => {
      const raw = agentKey(TEAMS_KEY)
      try {
        return raw ? (JSON.parse(raw) as TeamsTokens) : null
      } catch {
        return null
      }
    },
    setTokens: (v) => (v ? keys().set(TEAMS_KEY, JSON.stringify(v)) : keys().clear(TEAMS_KEY)),
    dataDir: () => app.getPath('userData'),
    projects: () => store.listProjects().map((p) => ({ id: p.id, name: p.name })),
    send: (input) => sendMessage(input),
    artifactFile: (projectId, artifactId) => {
      const a = store.getProject(projectId).artifacts.find((x) => x.id === artifactId)
      return a ? store.resolveProjectFile(projectId, a.relPath) : null
    },
    tap: (fn) => tapEvents(fn)
  }))
}

/** Piloto automático de los pull requests: se crea en registerIpc y se pone en marcha con el Tablero ya cargado. */
let pilotoPr: PilotoPr | null = null
let issuesNuevos: IssuesNuevos | null = null
let turnoNoche: TurnoNoche | null = null
let resumenManana: ResumenManana | null = null

let whatsappInstance: WhatsAppBridge | null = null

/** Hablar con kywai por WhatsApp: vinculado como WhatsApp Web, solo tu chat contigo mismo (whatsapp.ts). */
function whatsapp(): WhatsAppBridge {
  return (whatsappInstance ??= new WhatsAppBridge({
    transport: () => baileysTransport(),
    dataDir: () => app.getPath('userData'),
    projects: () => store.listProjects().map((p) => ({ id: p.id, name: p.name })),
    send: (input) => sendMessage(input),
    artifactFile: (projectId, artifactId) => {
      const a = store.getProject(projectId).artifacts.find((x) => x.id === artifactId)
      return a ? store.resolveProjectFile(projectId, a.relPath) : null
    },
    tap: (fn) => tapEvents(fn),
    qrImage: async (text) => (await import('qrcode')).toDataURL(text, { margin: 1, width: 240 })
  }))
}

function registerIpc(): void {
  /** Registra una función para la interfaz: la ventana de este equipo, la web y los dispositivos emparejados. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handle = (name: string, fn: (...args: any[]) => unknown): void => {
    // Lo que devuelven (también por web y a Órbita) nunca lleva secretos de la configuración (configPublica.ts).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const safe = (...args: any[]): unknown => {
      const r = fn(...args)
      return r instanceof Promise ? r.then(withoutSecrets) : withoutSecrets(r)
    }
    webMethods.set(name, safe as WebMethod)
  }
  /**
   * Lo que es del propio equipo (acceso desde otros dispositivos, abrir carpetas…):
   * solo para la ventana de Tauri de este equipo (deskMethods en webServer.ts), nunca para el móvil ni la web.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const desk = (name: string, fn: (...args: any[]) => unknown): void => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const safe = (...args: any[]): unknown => {
      const r = fn(...args)
      return r instanceof Promise ? r.then(withoutSecrets) : withoutSecrets(r)
    }
    deskMethods.set(name, safe as WebMethod)
  }
  /** Dónde guarda su clave un agente: en kywai Cloud van aparte. */
  const providerKeyId = (id: string): string => (CLOUD ? 'cloud:' : '') + id
  /** Guarda el agente con sus proveedores ya cambiados y deja que vuelva a trabajar si estaba apartado por el de antes. */
  const saveProviders = async (agent: AgentConfig, next: AgentConfig): Promise<void> => {
    const moved = next.cli?.endpoint !== agent.cli?.endpoint
    Object.assign(agent, next)
    saveConfig()
    clearProviderPauses(agent.id)
    if (moved) noteAgentCheck(agent.id, true)
    emit({ kind: 'config.updated', config: getConfig() })
    await refreshPresence()
  }
  setReserveResolver((id) => {
    const agent = getConfig().agents.find((a) => a.id === id)
    try {
      return agent ? reserveOf(agent, providerKeyId(id), keys()) : []
    } catch {
      return []
    }
  })
  handle('getConfig', () => getConfig())
  // Copia de los ajustes de la interfaz en el espacio (ver main/uiSettings.ts): se pide al abrir y recibe cada cambio.
  handle('getUiSettings', () => uiSettingsCopy())
  handle('saveUiSettings', (patch: unknown) => saveUiSettingsCopy(patch))
  // Tempo de la música del espacio digital (por web; el escritorio usa cowork://music/tempo).
  handle('lookupTrackTempo', (query: unknown) => lookupTempo(query))
  handle('searchMusic', (query: unknown, kind?: unknown) =>
    searchMusic(query, kind === 'videos' || kind === 'radio' ? kind : 'songs')
  )
  // ytm-rs instalada en este equipo: kywai solo le manda órdenes por su mando a distancia local.
  handle('ytmrs', (action: unknown) => ytmrs(action))
  // Letras de la canción que suena (LRCLib).
  handle('lyrics', (query: unknown) => lyrics(query))

  handle('listProjects', () => store.listProjects().map((p) => (activeRunsFor(p.id).length ? { ...p, busy: true } : p)))
  // Ficha de estado de cada proyecto: solo lee (git y AGENTS.md/CLAUDE.md); nada se escribe ni se borra.
  handle('getProjectCards', () => buildProjectCards(store.listProjects()))
  handle('createProject', (name: unknown, extra?: unknown) => createProjectWithContext(name, extra))
  handle('reposDeCuenta', () => reposDeCuenta())
  handle('proyectoRepoAnadir', (projectId: unknown, repo: unknown) => {
    const id = projectArg(projectId)
    anadirRepo(id, repo)
    return { ...store.getProject(id).project }
  })
  handle('proyectoRepoQuitar', (projectId: unknown, repo: unknown) => {
    const id = projectArg(projectId)
    if (activeRunsFor(id).length) throw new Error(tr('Este proyecto tiene trabajo en marcha: detenlo antes de quitar un repositorio'))
    quitarRepo(id, repo)
    return { ...store.getProject(id).project }
  })
  handle('proyectoContexto', (projectId: unknown, cambio?: unknown) => contextoDeProyecto(projectArg(projectId), cambio))
  /** Conversaciones donde el equipo trabaja ahora en un proyecto (la abierta o alguna en segundo plano). */
  const busyConversations = (projectId: string): Set<string> =>
    new Set(activeRunsFor(projectId).map((runId) => conversations.conversationOfRun(projectId, runId)))
  /** Las peticiones en marcha de la conversación abierta («Detener» es para ellas, no para las de otra en segundo plano). */
  /** La conversación a la que va un envío desde el chat de al lado u otra ventana (sin ella, la abierta). */
  const chatTarget = (conversationId: unknown): string | undefined => {
    if (conversationId === undefined || conversationId === null || conversationId === '') return undefined
    if (!conversations.isValidConversationId(conversationId)) throw new Error(tr('Conversación no válida'))
    return conversationId
  }
  const openRuns = (projectId: string): string[] => {
    const cid = store.getProject(projectId).conversation?.id
    return activeRunsFor(projectId).filter((runId) => conversations.conversationOfRun(projectId, runId) === cid)
  }
  /** Marca las conversaciones en las que el equipo trabaja (punto verde en la barra). */
  const withBusy = (list: ConversationSummary[]): ConversationSummary[] => {
    const busy = new Map<string, Set<string>>()
    return list.map((c) => {
      let set = busy.get(c.projectId)
      if (!set) busy.set(c.projectId, (set = busyConversations(c.projectId)))
      if (!set.has(c.id)) return c
      // Un hilo con el equipo trabajando está «trabajando», salvo que ya espere algo tuyo.
      return { ...c, busy: true, ...(c.hilo && c.hilo.state !== 'te_necesita' && c.hilo.state !== 'resuelto' ? { hilo: { ...c.hilo, state: 'trabajando' as const } } : {}) }
    })
  }
  handle('loadProject', (projectId: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    conversations.ensureOpenConversation(projectId)
    const active = openRuns(projectId)
    const snap = store.snapshotProject(projectId)
    // Las rutinas van sin el secreto de su webhook (se pide aparte con getRoutineWebhook).
    return { ...snap, routines: publicRoutines(snap.routines), activeRunId: active[active.length - 1], activeRunIds: active }
  })
  // Eliminar un proyecto: va a la Papelera de este equipo todo lo suyo (si no se puede, se borra del todo).
  handle('deleteProject', async (projectId: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    if (activeRunsFor(projectId).length) throw new Error(tr('Este proyecto tiene trabajo en marcha: detenlo antes de eliminarlo'))
    pararRepos(projectId)
    await removeProject(projectId)
    return store.listProjects()
  })
  handle('renameProject', (projectId: unknown, name: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return store.renameProject(projectId, name)
  })
  handle('getRuntime', () => {
    const quotas = latestQuotas().length ? latestQuotas() : computeQuotas(getConfig(), allAgents())
    return { runtimes: runtimeSnapshot(), quotas }
  })
  /**
   * Conversación nueva o volver a otra. Se puede aunque el equipo esté trabajando: la conversación que deja sigue
   * en segundo plano y lo que llegue de sus peticiones va a ella (ver «Segundo plano» en conversations.ts).
   */
  const switchConversation = (projectId: unknown, change: (id: string) => void): ProjectState => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    // Las peticiones en marcha quedan atadas a la conversación donde empezaron antes de cambiar.
    for (const runId of activeRunsFor(projectId)) conversations.conversationOfRun(projectId, runId)
    change(projectId)
    const cid = store.getProject(projectId).conversation?.id
    emit({ kind: 'chat.cleared', projectId, conversationId: cid })
    emit({ kind: 'conversations.updated', projectId })
    conversations.ensureOpenConversation(projectId)
    const snap = store.snapshotProject(projectId)
    const active = openRuns(projectId)
    return { ...snap, routines: publicRoutines(snap.routines), activeRunId: active[active.length - 1], activeRunIds: active }
  }
  handle('clearChat', (projectId: unknown) => {
    switchConversation(projectId, (id) => conversations.newConversation(id))
    return store.getProject(projectId as string).conversation?.id ?? ''
  })
  handle('newConversation', (projectId: unknown) => switchConversation(projectId, (id) => conversations.newConversation(id)))
  handle('openConversation', (projectId: unknown, conversationId: unknown) => {
    if (!conversations.isValidConversationId(conversationId)) throw new Error(tr('Conversación no válida'))
    return switchConversation(projectId, (id) => conversations.openConversation(id, conversationId))
  })
  /**
   * Una conversación para el chat de al lado o el de otra ventana, sin abrirla: así el chat principal sigue en la
   * suya. Lo de sus peticiones llega luego por message.upsert o conversation.message con su conversationId.
   */
  handle('sentMessage', (projectId: unknown, clientMessageId: unknown) => conversations.sentMessage(String(projectId), String(clientMessageId)) ?? null)
  handle('getConversation', (projectId: unknown, conversationId: unknown) => {
    if (!store.isValidProjectId(projectId) || !conversations.isValidConversationId(conversationId)) throw new Error(tr('Conversación no válida'))
    let view: ReturnType<typeof conversations.conversationView>
    try {
      view = conversations.conversationView(projectId, conversationId)
    } catch {
      throw new Error(tr('Esa conversación ya no existe: la borraron o la movieron a otro proyecto'))
    }
    const snap = store.snapshotProject(projectId)
    const active = activeRunsFor(projectId).filter((r) => conversations.conversationOfRun(projectId, r) === conversationId)
    return {
      ...snap,
      routines: publicRoutines(snap.routines),
      messages: structuredClone(view.messages),
      tasks: structuredClone(view.tasks),
      conversation: { ...view.conversation },
      activeRunId: active[active.length - 1],
      activeRunIds: active
    }
  })
  handle('listConversations', (projectId: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return withBusy(conversations.listConversations(projectId))
  })
  handle('recentConversations', (limit?: unknown) => withBusy(conversations.recentConversations(typeof limit === 'number' ? limit : 12)))
  handle('renameConversation', (projectId: unknown, conversationId: unknown, title: unknown) => {
    if (!store.isValidProjectId(projectId) || !conversations.isValidConversationId(conversationId)) throw new Error(tr('Conversación no válida'))
    conversations.renameConversation(projectId, conversationId, title)
    emit({ kind: 'conversations.updated', projectId })
    return conversations.listConversations(projectId)
  })
  handle('deleteConversation', (projectId: unknown, conversationId: unknown) => {
    if (!store.isValidProjectId(projectId) || !conversations.isValidConversationId(conversationId)) throw new Error(tr('Conversación no válida'))
    // Con un chat se van sus hilos: son parte de él.
    const chats = conversations.listConversations(projectId)
    const hilos = chats.filter((c) => c.hilo?.parentId === conversationId)
    const working = busyConversations(projectId)
    if ([conversationId, ...hilos.map((h) => h.id)].some((id) => working.has(id))) throw new Error(tr('El equipo está trabajando en esta conversación: espera a que termine o detenlo'))
    // La abierta no se borra: se comprueba antes de tocar sus hilos.
    if (chats.some((c) => c.current && c.id === conversationId)) throw new Error('Es la conversación abierta: abre otra o empieza una nueva antes de borrarla')
    if (hilos.some((h) => h.current)) switchConversation(projectId, (id) => conversations.newConversation(id))
    for (const id of [...hilos.map((h) => h.id), conversationId]) conversations.deleteConversation(projectId, id)
    limpiarChatsBorrados(projectId)
    emit({ kind: 'conversations.updated', projectId })
    return conversations.listConversations(projectId)
  })
  handle('setConversationPinned', (projectId: unknown, conversationId: unknown, pinned: unknown) => {
    if (!store.isValidProjectId(projectId) || !conversations.isValidConversationId(conversationId)) throw new Error(tr('Conversación no válida'))
    conversations.setConversationPinned(projectId, conversationId, pinned === true)
    emit({ kind: 'conversations.updated', projectId })
    return conversations.listConversations(projectId)
  })
  // Clic derecho → Eliminar en Archivos o Resultados (escritorio, web, cliente y Órbita).
  handle('deleteProjectFile', (projectId: unknown, ref: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return store.deleteProjectFile(projectId, ref as ProjectFileRef)
  })
  // Editor de hojas de cálculo (vista previa): «Guardar copia».
  handle('saveSheetCopy', (projectId: unknown, sourceRelPath: unknown, name: unknown, base64: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return store.saveSheetCopy(projectId, sourceRelPath, name, base64)
  })
  handle('pinnedConversations', () => withBusy(conversations.pinnedConversations()))
  // Flechas ‹ › de un mensaje tuyo editado: enseña otra de sus versiones en el mismo chat.
  handle('switchMessageVersion', (projectId: unknown, messageId: unknown, to: unknown, conversationId?: unknown) => {
    if (!store.isValidProjectId(projectId) || typeof messageId !== 'string' || !Number.isInteger(to)) throw new Error(tr('Versión no válida'))
    // En el chat de al lado, en su conversación.
    return conversations.inConversation(projectId, chatTarget(conversationId), async () => switchMessageVersion(projectId, messageId, to as number))
  })
  handle('forkConversation', (projectId: unknown, conversationId: unknown, from?: unknown) => {
    if (!store.isValidProjectId(projectId) || !conversations.isValidConversationId(conversationId)) throw new Error(tr('Conversación no válida'))
    const f = from as { messageId?: unknown; before?: unknown } | undefined
    const at = f && typeof f.messageId === 'string' ? { messageId: f.messageId, before: f.before === true } : undefined
    const id = conversations.forkConversation(projectId, conversationId, at)
    emit({ kind: 'conversations.updated', projectId })
    return id
  })
  handle('moveConversation', (projectId: unknown, conversationId: unknown, toProjectId: unknown) => {
    if (!store.isValidProjectId(projectId) || !store.isValidProjectId(toProjectId) || !conversations.isValidConversationId(conversationId)) {
      throw new Error(tr('Conversación no válida'))
    }
    const wasOpen = store.getProject(projectId).conversation?.id === conversationId
    if (busyConversations(projectId).has(conversationId)) throw new Error(tr('El equipo está trabajando en esta conversación: espera a que termine o detenlo para moverla'))
    const id = conversations.moveConversation(projectId, conversationId, toProjectId)
    if (wasOpen) emit({ kind: 'chat.cleared', projectId, conversationId: store.getProject(projectId).conversation?.id })
    emit({ kind: 'conversations.updated', projectId })
    emit({ kind: 'conversations.updated', projectId: toProjectId })
    return id
  })
  handle('setProjectPinned', (projectId: unknown, pinned: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    conversations.setPinned(projectId, pinned === true)
    return { ...store.getProject(projectId).project }
  })
  // Orden de la barra lateral al arrastrar (proyectos, Favoritos y chats de cada proyecto): ver sidebarOrder.ts.
  handle('getSidebarOrder', () => getSidebarOrder())
  handle('setSidebarOrder', (patch: unknown) => setSidebarOrder(patch))
  handle('search', (query: unknown, projectId?: unknown) => conversations.search(query, typeof projectId === 'string' ? projectId : undefined))
  handle('searchHistory', (query: unknown, options?: unknown) => {
    const opts = options && typeof options === 'object' ? (options as SearchOptions) : {}
    return withSemantic(query, opts, conversations.searchHistory(query, opts))
  })
  handle('allConversations', () => withBusy(conversations.allConversations()))
  // Historial → «Poner título con IA»: los chats de antes que siguen con el comienzo del primer mensaje.
  handle('untitledChatCount', () => untitledChatCount())
  handle('retitleOldChats', () => retitleOldChats())
  // Importar de otras apps (Claude Code, Codex, ChatGPT, Claude.ai): ver importChats.ts.
  const afterImport = async (r: ImportResult): Promise<ImportResult> => {
    // Reimportar Claude.ai deja vacíos el proyecto «Claude.ai» y los que se crearon sin nada: van a la Papelera.
    for (const projectId of r.emptyProjectIds ?? []) {
      if (activeRunsFor(projectId).length) continue
      try {
        await removeProject(projectId)
      } catch (e) {
        console.warn('[cowork] no se pudo quitar el proyecto vacío', projectId, (e as Error).message)
      }
    }
    // Si se quitó la conversación abierta, el proyecto abre otra antes del aviso: la ventana nunca se queda sin ninguna.
    for (const projectId of r.clearedProjectIds ?? []) {
      conversations.ensureOpenConversation(projectId)
      emit({ kind: 'chat.cleared', projectId, conversationId: store.getProject(projectId).conversation?.id })
    }
    for (const projectId of r.projectIds) emit({ kind: 'conversations.updated', projectId })
    return r
  }
  handle('scanImports', () => scanImports())
  handle('importLocal', (ids: unknown) => afterImport(importLocal(ids, getConfig().agents)))
  handle('importedIds', (ids: unknown) => importedIds(ids))
  // La configuración de Hermes de este servidor (skills, memoria, MCP), o la que sube un PC cliente.
  const haveSetup = (): { skills: string[]; mcp: string[] } => ({ skills: listSkills(skillsDir()).map((s) => s.name), mcp: listMcp().map((s) => s.id) })
  const saveImportedMcp = (s: McpServerInput): void => void saveMcp(s)
  handle('hermesSetupStatus', () => haveSetup())
  handle('scanHermesSetup', () => scanHermesSetup(undefined, haveSetup()))
  handle('importHermesSetup', (choice: unknown) =>
    applyHermesSetup(readHermesSetup(choice as HermesSetupChoice, hostname().replace(/\.local$/i, '')), skillsDir(), saveImportedMcp, haveSetup().mcp)
  )
  handle('importHermesSetupFile', (path: unknown) => applyHermesSetupFile(path, skillsDir(), saveImportedMcp, haveSetup().mcp))
  handle('previewArchive', (paths: unknown) => previewArchive(paths))
  handle('importArchive', (paths: unknown, choices?: unknown) => afterImport(importArchive(paths, getConfig().agents, choices)))
  handle('sendMessage', (input: SendMessageInput) => {
    if (!input || typeof input !== 'object') throw new Error(tr('Mensaje no válido'))
    // Chat al lado o en otra ventana: va a su conversación aunque no sea la abierta del proyecto.
    const { conversationId, ...rest } = input
    if (!store.isValidProjectId(rest.projectId)) throw new Error(tr('Proyecto no válido'))
    // «/secreto NOMBRE valor» desde el móvil o una versión anterior de la interfaz: se guarda y no llega al chat.
    const secret = typeof rest.text === 'string' ? parseSecretCommand(rest.text) : null
    if (secret && !('error' in secret)) {
      projectSecrets().set(rest.projectId, secret)
      return { runId: '' }
    }
    if (secret) throw new Error(secret.error)
    return conversations.inConversation(rest.projectId, chatTarget(conversationId), async () => {
      // Proyecto compartido en modo «Con mi aprobación»: lo que escribe un invitado va al chat del dueño sin lanzar
      // nada (también desde el chat al lado, otra ventana u Órbita, y en ese mismo chat); quien solo ve no lanza nada.
      let held
      try {
        held = shared.holdForApproval(rest.projectId, typeof rest.text === 'string' ? rest.text : '', {
          clientMessageId: typeof rest.clientMessageId === 'string' ? rest.clientMessageId : undefined,
          files: !!(rest.filePaths?.length || rest.attachmentIds?.length || rest.artifactIds?.length)
        })
      } catch (e) {
        throw new Error(tr((e as Error).message))
      }
      if (held) return { runId: '' }
      return sendMessage(rest)
    })
  })
  handle('cancelRun', (runId: unknown) => {
    if (typeof runId === 'string') cancelRun(runId)
  })
  // La pausa móvil usa la reanudación existente; cancelar desde escritorio conserva su comportamiento.
  webMethods.set('mobileStopRun', (runId: unknown) => {
    if (typeof runId !== 'string') throw new Error(tr('Petición no válida'))
    cancelRun(runId, 'pause')
  })
  // «Quitar» en Órbita: lo que quedó en pausa no se reanudará.
  webMethods.set('mobileDiscardRun', (projectId: unknown, runId: unknown) => {
    if (typeof runId !== 'string') throw new Error(tr('Petición no válida'))
    discardRun(projectArg(projectId), runId)
  })
  // Proyectos con peticiones en marcha (lista de conversaciones del móvil).
  webMethods.set('mobileRunningProjects', () => store.listProjects().filter((p) => activeRunsFor(p.id).length).map((p) => p.id))
  handle('readArtifact', (projectId: unknown, relPath: unknown, opts?: unknown) => readArtifact(projectId, relPath, opts))
  desk('openPath', async (projectId: unknown, relPath?: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    let target = store.workRoot(projectId)
    if (typeof relPath === 'string' && relPath) {
      const abs = store.resolveProjectFile(projectId, relPath.replace(/\\/g, '/'))
      if (!abs) throw new Error(tr('No se encontró el archivo en el proyecto'))
      target = abs
    }
    const err = await shell.openPath(target)
    if (err) throw new Error(err)
  })
  handle('setQuotaBudget', async (groupId: unknown, budget: unknown) => {
    if (typeof groupId !== 'string') throw new Error(tr('Grupo no válido'))
    if (budget !== null && !validBudget(budget)) throw new Error(tr('Presupuesto no válido'))
    setQuotaBudget(groupId, budget as QuotaBudget | null)
    await refreshQuotas()
  })
  handle('refreshQuotas', async () => {
    await refreshPresence()
    await refreshQuotas({ codex: true, probe: true })
  })
  handle('getUsageRuns', () => usageRuns())
  // Créditos kywai en «Uso y coste»: en la nube con el secreto del espacio; en tu equipo, con la cuenta enlazada en Apps conectadas.
  handle('getKywaiCredits', (sinceMs: unknown) => kywaiCredits(sinceMs, creditsPortal(portalFrom(mcpRegistry()?.get(CONNECTED_APPS_ID)))))
  // El Agente kywai (el modelo propio de kywai): si este espacio lo tiene y cuánto cuesta. Solo en kywai Cloud.
  handle('getKywaiAgent', (fresh: unknown) => kywaiAgentInfo(undefined, undefined, fresh === true))
  // «Con créditos kywai» (IAs con créditos): si se puede usar y lo que cuesta cada nivel cada 10 mensajes.
  handle('getKywaiIa', () => kywaiIaInfo())
  // Parte de salud de este equipo (solo datos): lo lee «Salud» de Administrar cuentas en kywai cloud.
  handle('getHealth', () => teamHealth())
  // CPU, memoria y disco de este equipo para la barra de estado de abajo (solo números).
  handle('getSystemStats', () => systemStats(getConfig().workspaceRoot))
  // «Qué sabe cada agente»: los AGENTS.md / CLAUDE.md / GEMINI.md de la carpeta del proyecto (sin su texto).
  handle('repoInstructionFiles', (projectId: unknown) => repoInstructionFiles(store.workRoot(String(projectId))))
  // Las vistas del equipo (3D, 2D) y la ventana cuentan cómo abrieron: solo datos, para el mismo registro de salud.
  handle('reportView', (view: unknown, ok: unknown, why?: unknown) => {
    recordView(view, ok, why)
  })
  handle('getTaskTrace', (taskId: unknown) => (typeof taskId === 'string' ? getTaskTrace(taskId) : []))
  handle('conversationOfRun', (projectId: unknown, runId: unknown) => (typeof runId === 'string' ? (conversations.findConversationOfRun(projectArg(projectId), runId) ?? null) : null))
  handle('getTaskChanges', (projectId: unknown, taskId: unknown) => {
    if (typeof taskId !== 'string') throw new Error(tr('Tarea no válida'))
    return getTaskChanges(projectArg(projectId), taskId)
  })
  handle('taskPullRequest', (projectId: unknown, taskId: unknown) => {
    if (typeof taskId !== 'string') throw new Error(tr('Tarea no válida'))
    return taskPullRequest(projectArg(projectId), taskId)
  })
  // «Abrir Ajustes del micrófono» (paso «Permisos» y voz sin permiso): abre el ajuste de privacidad de este equipo.
  desk('openPrivacySettings', (pane: unknown) => {
    const run = privacyPaneCommand(process.platform, pane === 'camera' ? 'camera' : 'microphone')
    if (!run) return false
    const child = spawn(run.cmd, run.args, { detached: true, stdio: 'ignore' })
    child.on('error', () => {})
    child.unref()
    return true
  })
  // Abre una ventana en este equipo: solo desde su propia app (no desde el móvil ni la web).
  desk('openAgentTerminal', (projectId: unknown, taskId: unknown) => {
    if (typeof taskId !== 'string') throw new Error(tr('Tarea no válida'))
    return openAgentTerminal(projectArg(projectId), taskId)
  })
  handle('repoTareas', async (projectId: unknown) => {
    const dir = store.workRoot(projectArg(projectId))
    const [github, linear] = await Promise.all([githubTareas(dir), linearTareas(agentKey(LINEAR_KEY_ID))])
    return { github, linear }
  })
  // Una clave solo se escribe desde la app de este equipo, como las de los agentes.
  desk('setLinearKey', (key: unknown) => {
    if (key === null || key === '') {
      keys().clear(LINEAR_KEY_ID)
      return { connected: false }
    }
    if (typeof key !== 'string' || !validLinearKey(key)) throw new Error(tr('Esa no parece una clave de API de Linear (empieza por «lin_api_»).'))
    keys().set(LINEAR_KEY_ID, key.trim())
    return { connected: true }
  })
  // «Revisar código» (revisarPr.ts): los pull requests de tu cuenta de GitHub y su revisión por un agente.
  const prs = new RevisarPr({
    file: join(app.getPath('userData'), 'revisiones-pr.json'),
    proyectos: () => store.listProjects().map((p) => ({ id: p.id, dir: store.workRoot(p.id) })),
    agentes: () => {
      const orden = getConfig().plannerOrder
      const puesto = (a: AgentConfig): number => (isTextOnly(a.provider) || isOpenModel(a.provider) ? 1000 : 0) + (orden.indexOf(a.id) + 1 || 100)
      return workers().filter(usable).sort((a, b) => puesto(a) - puesto(b))
    },
    preguntar: async (agent, prompt, cwd) => {
      const out = await runner({ agent, model: agent.model, effort: effortFor(agent, 'hard'), prompt, cwd, mode: 'plan', signal: AbortSignal.timeout(20 * 60_000), onRateLimit })
      recordUsage(agent.quotaGroupId, out.usage.input + out.usage.output, 1)
      return { ok: out.ok, text: out.text, ...(out.errorMessage ? { error: out.errorMessage } : {}) }
    },
    cambio: () => emit({ kind: 'prs.updated' }),
    instalar: instalarGh
  })
  const prArg = (v: unknown): PrRef => {
    const ref = validPrRef(v)
    if (!ref) throw new Error(tr('Pull request no válido'))
    return ref
  }
  handle('prLista', () => prs.lista())
  handle('prDetalle', (ref: unknown) => prs.detalle(prArg(ref)))
  handle('prEncargo', (ref: unknown) => prs.encargo(prArg(ref)))
  handle('prRevisar', (ref: unknown, agentId?: unknown) => prs.revisar(prArg(ref), typeof agentId === 'string' && agentId ? agentId : undefined))
  handle('prAccion', (ref: unknown, accion: unknown, sha: unknown) => {
    if (!['listo', 'aprobar', 'repetir', 'actualizar', 'fusionar'].includes(String(accion)) || typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha)) throw new Error(tr('Pull request no válido'))
    return prs.accion(prArg(ref), accion as PrAccion, sha)
  })
  const piloto = (pilotoPr = new PilotoPr({
    file: join(app.getPath('userData'), 'piloto-pr.json'),
    lista: () => prs.lista(),
    detalle: (ref) => prs.detalle(ref),
    encargo: (ref, solo) => prs.encargo(ref, solo),
    revisar: (ref) => prs.revisar(ref),
    ponerAlDia: (ref, sha) => prs.accion(ref, 'actualizar', sha),
    encargar: (projectId, text) => void boardCommand(projectId, { type: 'add', text }),
    yaEncargado: (ref, sha) => prsVigilados().some((p) => p.sha === sha && prId(p).toLowerCase() === prId(ref).toLowerCase()),
    rendirse: (projectId, d) =>
      void addInbox({
        kind: 'message',
        key: `piloto-pr:${prId(d)}`,
        projectId,
        title: tl('El PR #{n} no queda listo tras {k} intentos', { n: d.number, k: PILOTO_INTENTOS }),
        detail: tl('kywai deja de intentarlo solo: «{title}» ({url}).', { title: d.title, url: d.url })
      }),
    cambio: () => emit({ kind: 'prs.updated' })
  }))
  handle('prPiloto', () => piloto.estado())
  handle('setPrPiloto', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    return piloto.poner(on)
  })
  handle('setPrPilotoEn', (ref: unknown, modo: unknown) => {
    if (modo !== 'si' && modo !== 'no') throw new Error(tr('Valor no válido'))
    return piloto.ponerEn(prArg(ref), modo)
  })
  handle('prConectar', () => prs.conectar())
  handle('prConexion', () => prs.estadoConexion())
  handle('browserPickElement', () => pickElementForUser())
  handle('undoTask', (projectId: unknown, taskId: unknown) => {
    if (typeof taskId !== 'string') throw new Error(tr('Tarea no válida'))
    return undoTask(projectArg(projectId), taskId)
  })
  handle('listInbox', () => listInbox())
  // «Tu día» al abrir kywai: rutinas de hoy, lo que acabó mientras no estabas y dónde te quedaste.
  handle('getDayBrief', (since: unknown) => dayBrief(since))
  handle('actInbox', (id: unknown, actionId: unknown, input: unknown) => {
    if (typeof id !== 'string' || typeof actionId !== 'string') throw new Error(tr('Aviso no válido'))
    return actInbox(id, actionId, replyInput(input))
  })
  handle('resetAgent', (id: unknown) => {
    if (typeof id !== 'string') throw new Error(tr('Agente no válido'))
    return resetAgent(id)
  })
  handle('setAgentThinking', (id: unknown, enabled: unknown) => {
    setAgentThinking(id, enabled)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  // «Crea tu agente»: Meshy dibuja el aspecto del agente y sus expresiones (agentLook.ts).
  setLookDeps({
    dir: lookDir,
    key: () => agentKey(MESHY_KEY_ID),
    // En kywai Cloud lo paga kywai, con cupo gratis, por el portal (el mismo secreto que la voz incluida).
    portal: () => {
      const url = process.env.KYWAI_VOZ_URL?.trim()
      const token = process.env.KYWAI_VOZ_SECRETO?.trim()
      return url && token && /^https:\/\//.test(url) ? { url: url.replace(/\/api\/voz\/?$/, '') + '/api/aspecto', token } : null
    },
    styleImage: lookStyleImage,
    current: (agentId) => getConfig().agents.find((a) => a.id === agentId)?.look,
    save: (agentId, look) => {
      setAgentLook(agentId, look)
      emit({ kind: 'config.updated', config: getConfig() })
    },
    shrink: (png) => aPngEstrecho(png, 512)
  })
  const lookAgent = (id: unknown): string => {
    if (typeof id !== 'string' || !getConfig().agents.some((a) => a.id === id)) throw new Error(tr('Agente desconocido'))
    return id
  }
  const lookError = (e: unknown): never => {
    throw new Error(tr((e as Error).message))
  }
  handle('agentLookStart', (id: unknown, choices: unknown) => {
    const c = cleanChoices(choices)
    if (!c) throw new Error(tr('Datos no válidos'))
    try {
      return startAgentLook(lookAgent(id), c)
    } catch (e) {
      return lookError(e)
    }
  })
  handle('agentLookStatus', async (id: unknown) => {
    const agentId = lookAgent(id)
    return { job: lookJob(agentId), hasKey: hasMeshyKey(), payer: lookPayer(), free: await lookAllowance(agentId), canShare: canShareLooks() }
  })
  handle('agentLook3d', (id: unknown) => {
    try {
      return startAgentLook3d(lookAgent(id))
    } catch (e) {
      return lookError(e)
    }
  })
  handle('agentLookClear', (id: unknown) => {
    try {
      clearAgentLook(lookAgent(id))
    } catch (e) {
      lookError(e)
    }
  })
  handle('agentLookRestore', (id: unknown, version: unknown) => {
    if (typeof version !== 'number' || !Number.isSafeInteger(version)) throw new Error(tr('Datos no válidos'))
    try {
      restoreAgentLook(lookAgent(id), version)
    } catch (e) {
      lookError(e)
    }
  })
  handle('setAgentFigure', (id: unknown, figure: unknown) => {
    const fig = figure === null ? null : cleanFigure(figure)
    if (figure !== null && !fig) throw new Error(tr('Datos no válidos'))
    setAgentFigure(lookAgent(id), fig)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('agentLookCommunity', async () => {
    try {
      return await communityLooks()
    } catch (e) {
      return lookError(e)
    }
  })
  handle('agentLookCommunityUse', async (id: unknown, design: unknown) => {
    if (typeof design !== 'number' || !Number.isSafeInteger(design)) throw new Error(tr('Datos no válidos'))
    try {
      await applyCommunityLook(lookAgent(id), design)
    } catch (e) {
      lookError(e)
    }
  })
  handle('agentLookShare', async (id: unknown, name: unknown) => {
    if (typeof name !== 'string') throw new Error(tr('Datos no válidos'))
    try {
      return await shareAgentLook(lookAgent(id), name)
    } catch (e) {
      return lookError(e)
    }
  })
  // Amigos de kywai Cloud (panel «Amigos»): lista, solicitudes y mensajes en el portal de Mi cuenta (friends.ts).
  const friends = createFriends({ portal: () => friendsPortal() })
  // Pizarras colaborativas (apartado «Pizarras»): la capa social en el portal (pizarras.ts); el lienzo en vivo
  // lo abre la interfaz contra colab-server con la url y el uid que devuelve state().
  const pizarras = createPizarras({ portal: () => pizarrasPortal() })
  const shared = createSharedProjects({
    portal: () => sharedPortal(),
    agentName: (id) => getConfig().agents.find((a) => a.id === id)?.name ?? id,
    // Lo que aprueba el dueño de lo que pidió un amigo: corre aquí, en el chat donde llegó la petición.
    launch: (projectId, text, conversationId) => conversations.inConversation(projectId, conversationId, () => sendMessage({ projectId, text, filePaths: [] })),
    // Cada chat del proyecto viaja como chat propio a las demás copias.
    chats: conversations.sharedChats
  })
  const friendsError = (e: unknown): never => {
    throw new Error(tr((e as Error).message))
  }
  const friendsTry =
    <A extends unknown[], R>(fn: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      try {
        return await fn(...args)
      } catch (e) {
        return friendsError(e)
      }
    }
  // Soporte (solo administradores): avisos de «Reportar un problema» y chat con quien avisó (support.ts).
  const support = createSupport({ portal: () => supportPortal() })
  handle('supportState', friendsTry((estado?: unknown) => support.state(estado)))
  handle('supportThread', friendsTry((id: unknown) => support.thread(id)))
  handle('supportReply', friendsTry((id: unknown, text: unknown) => support.reply(id, text)))
  handle('supportSetState', friendsTry((id: unknown, estado: unknown) => support.setState(id, estado)))
  handle('friendsState', friendsTry(() => friends.state()))
  handle('friendsAdd', friendsTry((code: unknown) => friends.add(code)))
  handle('friendsAct', friendsTry((code: unknown, action: unknown) => friends.act(code, action)))
  handle('friendsName', friendsTry((name: unknown) => friends.name(name)))
  handle('friendsEmails', friendsTry((on: unknown) => friends.emails(on)))
  handle('friendsMessages', friendsTry((code: unknown, since: unknown) => friends.messages(code, since)))
  handle('friendsSend', friendsTry((code: unknown, text: unknown) => friends.send(code, text)))
  // Chats grupales entre amigos (solo texto): el portal los guarda en /api/grupos.
  handle('friendsGroupCreate', friendsTry((name: unknown, codes: unknown) => friends.groupCreate(name, codes)))
  handle('friendsGroupMessages', friendsTry((id: unknown, since: unknown) => friends.groupMessages(id, since)))
  handle('friendsGroupSend', friendsTry((id: unknown, text: unknown) => friends.groupSend(id, text)))
  handle('friendsGroupAct', friendsTry((id: unknown, action: unknown, value: unknown) => friends.groupAct(id, action, value)))
  // Llamadas de voz entre amigos: el portal pasa la señal de WebRTC y las direcciones del servidor de paso salen de browserTurn.ts.
  handle('friendsCallStart', friendsTry((code: unknown) => friends.callStart(code)))
  handle('friendsCallPoll', friendsTry((since: unknown) => friends.callPoll(since)))
  handle('friendsCallAct', friendsTry((id: unknown, action: unknown) => friends.callAct(id, action)))
  handle('friendsCallSignal', friendsTry((id: unknown, type: unknown, data: unknown) => friends.callSignal(id, type, data)))
  handle('friendsCallIce', () => browserIceServers())
  // Pizarras colaborativas (solo kywai Cloud): la capa social en el portal (pizarras.ts); el lienzo en vivo lo
  // abre la interfaz contra colab-server con la url y el uid que devuelve pizarrasState.
  handle('pizarrasState', friendsTry(() => pizarras.state()))
  handle('pizarrasDetail', friendsTry((id: unknown) => pizarras.detail(id)))
  handle('pizarrasCreate', friendsTry((nombre: unknown, plantilla: unknown) => pizarras.create(nombre, plantilla)))
  handle('pizarrasInvite', friendsTry((id: unknown, codigo: unknown, permiso: unknown) => pizarras.invite(id, codigo, permiso)))
  handle('pizarrasRename', friendsTry((id: unknown, nombre: unknown) => pizarras.rename(id, nombre)))
  handle('pizarrasSetPermiso', friendsTry((id: unknown, codigo: unknown, permiso: unknown) => pizarras.setPermiso(id, codigo, permiso)))
  handle('pizarrasRemove', friendsTry((id: unknown, codigo: unknown) => pizarras.remove(id, codigo)))
  handle('pizarrasAct', friendsTry((id: unknown, accion: unknown) => pizarras.act(id, accion)))
  // Agentes de kywai en la pizarra (D22): el dueño invita al agente y le saca su acceso (token del portal).
  handle('pizarrasAgentAccess', friendsTry((id: unknown, como: unknown) => pizarras.agentAccess(id, como)))
  // Proyectos compartidos con amigos (solo kywai Cloud): cada uno tiene su copia y el portal hace de buzón (sharedProjects.ts).
  handle('sharedState', friendsTry(() => shared.state()))
  handle('sharedShare', friendsTry((projectId: unknown, codes: unknown, permission: unknown, mode: unknown) => shared.share(projectId, codes, permission, mode)))
  handle('sharedAccept', friendsTry((sharedId: unknown) => shared.accept(sharedId)))
  handle('sharedDecline', friendsTry((sharedId: unknown) => shared.decline(sharedId)))
  handle('sharedLeave', friendsTry((projectId: unknown) => shared.leave(projectId)))
  handle('sharedMode', friendsTry((projectId: unknown, mode: unknown) => shared.setMode(projectId, mode)))
  handle('sharedPermission', friendsTry((projectId: unknown, code: unknown, permission: unknown) => shared.setPermission(projectId, code, permission)))
  handle('sharedRemove', friendsTry((projectId: unknown, code: unknown) => shared.remove(projectId, code)))
  handle('sharedDecide', friendsTry((projectId: unknown, messageId: unknown, decision: unknown) => shared.decide(projectId, messageId, decision)))
  if (sharedPortal()) {
    const tick = (): void => void shared.syncAll().catch((e) => console.error('[cowork] proyectos compartidos', e))
    setTimeout(tick, 5000)
    setInterval(tick, SYNC_EVERY_MS).unref?.()
  }
  // Colaboradores en vivo (fase 1): qué hacen los agentes de cada persona en un proyecto compartido (teamLive.ts).
  const teamLive = createTeamLive({ portal: () => sharedPortal(), agentName: (id) => getConfig().agents.find((a) => a.id === id)?.name ?? id })
  setTeamLive(teamLive)
  handle('teamLiveGet', (projectId: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return teamLive.get(projectId)
  })
  handle('teamLiveAll', () =>
    store
      .listProjects()
      .filter((p) => p.shared && !p.shared.cerrado)
      .map((p) => ({ ...teamLive.get(p.id), projectId: p.id, nombre: p.name, dueno: p.shared!.soy === 'dueno', colabora: p.shared!.permiso === 'colaborar' }))
  )
  handle('teamLiveSetActive', friendsTry((projectId: unknown, on: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return teamLive.setActive(projectId, on === true)
  }))
  handle('teamLiveSetDiscreet', (projectId: unknown, on: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return teamLive.setDiscreet(projectId, on === true)
  })
  // «Programar en equipo» (fase 3): el tablero de tareas del equipo (teamTasks.ts).
  const teamTasks = createTeamTasks({ portal: () => sharedPortal() })
  setTeamTasks(teamTasks)
  handle('teamBoardGet', friendsTry((projectId: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return teamTasks.get(projectId)
  }))
  handle('teamBoardAct', friendsTry((projectId: unknown, req: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    if (!req || typeof req !== 'object') throw new Error(tr('Datos no válidos'))
    const r = req as Record<string, unknown>
    const s = (x: unknown): string | undefined => (typeof x === 'string' ? x : undefined)
    return teamTasks.act(projectId, { accion: r.accion as never, id: s(r.id), titulo: s(r.titulo), detalle: s(r.detalle) })
  }))
  if (sharedPortal()) setInterval(() => void teamTasks.renewAll(), 90_000).unref?.()
  // «Programar en equipo» (fase 2): el contexto compartido del equipo (teamContext.ts).
  const teamContext = createTeamContext({ portal: () => sharedPortal() })
  setTeamContext(teamContext)
  handle('teamContextGet', friendsTry((projectId: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return teamContext.get(projectId)
  }))
  handle('teamContextAct', friendsTry((projectId: unknown, req: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    if (!req || typeof req !== 'object') throw new Error(tr('Datos no válidos'))
    const r = req as Record<string, unknown>
    const s = (x: unknown): string | undefined => (typeof x === 'string' ? x : undefined)
    if (r.accion === 'caducar') throw new Error(tr('Datos no válidos'))
    return teamContext.act(projectId, { accion: r.accion as never, id: s(r.id), tipo: s(r.tipo) as never, titulo: s(r.titulo), texto: s(r.texto), ruta: s(r.ruta) })
  }))
  handle('teamContextSetAgents', (projectId: unknown, on: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return teamContext.setAgents(projectId, on === true)
  })
  if (sharedPortal()) {
    setTimeout(() => void teamLive.syncAll(), 6000)
    setInterval(() => void teamLive.syncAll(), TEAM_SYNC_MS).unref?.()
  }
  handle('setMeshyKey', (key: unknown) => {
    if (typeof key !== 'string') throw new Error(tr('Datos no válidos'))
    const k = key.trim()
    if (k && !/^[A-Za-z0-9_\-.]{8,200}$/.test(k)) throw new Error(tr('Esa clave de Meshy no parece válida'))
    if (k) keys().set(MESHY_KEY_ID, k)
    else keys().clear(MESHY_KEY_ID)
  })
  // Memoria e instrucciones del proyecto (lo que escribe el usuario queda confirmado).
  const projectArg = (projectId: unknown): string => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return projectId
  }
  /** Para quién es una nota: un agente que existe (o nadie: es de todos). */
  const memoryAgentArg = (id: unknown): string | undefined => {
    if (id === undefined || id === null) return undefined
    if (typeof id !== 'string' || !getConfig().agents.some((a) => a.id === id && !a.isSubagent)) throw new Error(tr('Ese agente ya no existe'))
    return id
  }
  handle('addMemory', (projectId: unknown, input: unknown) => {
    const i = (input ?? {}) as { kind?: unknown; text?: unknown; privateTo?: unknown }
    if (typeof i.text !== 'string' || !isMemoryKind(i.kind)) throw new Error(tr('Entrada no válida'))
    return addMemory(projectArg(projectId), { kind: i.kind, text: i.text }, { status: 'confirmed', by: 'user', byName: 'Tú', privateTo: memoryAgentArg(i.privateTo) })
  })
  handle('updateMemory', (projectId: unknown, id: unknown, patch: unknown) => {
    if (typeof id !== 'string' || !patch || typeof patch !== 'object') throw new Error(tr('Cambio no válido'))
    const p = patch as { kind?: unknown; text?: unknown; status?: unknown; privateTo?: unknown }
    updateMemory(projectArg(projectId), id, {
      text: typeof p.text === 'string' ? p.text : undefined,
      kind: isMemoryKind(p.kind) ? p.kind : undefined,
      status: p.status === 'confirmed' || p.status === 'provisional' || p.status === 'superseded' ? p.status : undefined,
      privateTo: p.privateTo === null ? null : memoryAgentArg(p.privateTo)
    })
  })
  handle('answerMemory', (projectId: unknown, id: unknown, answer: unknown) => {
    if (typeof id !== 'string' || typeof answer !== 'string' || answer.length > 20_000) throw new Error(tr('Respuesta no válida'))
    return answerPending(projectArg(projectId), id, answer)
  })
  handle('deleteMemory', (projectId: unknown, id: unknown, forever: unknown) => {
    if (typeof id !== 'string') throw new Error(tr('Entrada no válida'))
    deleteMemory(projectArg(projectId), id, forever === true)
  })
  handle('setInstructions', (projectId: unknown, text: unknown) => {
    if (typeof text !== 'string') throw new Error(tr('Instrucciones no válidas'))
    setInstructions(projectArg(projectId), text)
  })
  registerPocket({ handle, connectors })
  handle('setLeanCode', async (projectId: unknown, on: unknown) => {
    const id = projectArg(projectId)
    if (on === true) await ensurePonytail()
    setLeanCode(id, on === true)
  })
  handle('setAdhdMode', (projectId: unknown, on: unknown) => setAdhdMode(projectArg(projectId), on === true))
  handle('setRestateMode', (projectId: unknown, on: unknown) => setRestateMode(projectArg(projectId), on === true))
  handle('setPrivateNotes', (projectId: unknown, on: unknown) => setPrivateNotes(projectArg(projectId), on === true))
  // Carpeta de Obsidian del proyecto (obsidian.ts). La carpeta la elige el usuario en el explorador del equipo de kywai.
  handle('obsidianStatus', (projectId: unknown) => obsidianStatus(projectArg(projectId)))
  handle('setObsidianVault', (projectId: unknown, dir: unknown) => {
    if (dir !== null && (typeof dir !== 'string' || dir.length > 4096)) throw new Error(tr('Carpeta no válida'))
    return setObsidianVault(projectArg(projectId), dir)
  })
  handle('syncObsidian', (projectId: unknown) => syncObsidian(projectArg(projectId)))
  // Plantillas de tareas (la fila de botones de encima del chat y «/orden …»): de todos los proyectos o de uno.
  handle('listTemplates', () => listTemplates())
  handle('createTemplate', (input: unknown) => createTemplate(input))
  handle('updateTemplate', (id: unknown, patch: unknown) => updateTemplate(id, patch))
  handle('deleteTemplate', (id: unknown) => deleteTemplate(id))
  handle('restoreTemplates', () => restoreBuiltinTemplates())
  // Tablero de tareas del proyecto (Kanban): las tarjetas de «Por hacer» las va cogiendo el equipo, una tras otra.
  handle('getBoard', (projectId: unknown) => getBoard(projectArg(projectId)))
  // Navegador de kywai (browser.ts): la interfaz lo ve con imágenes.
  handle('browserState', () => browserState())
  handle('browserNavigate', (address: unknown) => {
    const url = typeof address === 'string' ? addressToUrl(address.slice(0, 4000)) : null
    if (!url) throw new Error(tr('Esa dirección no se puede abrir'))
    return navigateBrowser(url)
  })
  handle('browserCommand', (cmd: unknown) => {
    if (cmd !== 'back' && cmd !== 'forward' && cmd !== 'reload' && cmd !== 'stop' && cmd !== 'home') throw new Error(tr('Orden no válida'))
    return browserCommand(cmd)
  })
  handle('browserStopAgent', () => stopBrowserAgent())
  handle('browserHold', (on: unknown) => holdBrowser(on === true))
  handle('browserClearSession', () => clearBrowserSession())
  handle('browserClearChat', (id: unknown) => clearChatWebSession(id))
  handle('webApiStatus', () => webApiStatus())
  handle('webApiSave', (input: unknown) => webApiSave(input))
  handle('webApiLearn', (input: unknown) => webApiLearnStart(input))
  handle('webApiForget', (site: unknown) => webApiForget(site))
  handle('webApiTry', (site: unknown) => webApiTry(site))
  handle('webApiFields', (site: unknown, campos: unknown) => webApiSetFields(site, campos))
  handle('browserFrame', (req: unknown) => browserFrame(browserFrameArg(req)))
  // La vista en vídeo era de la app 1.x (grababa su ventana). null: quien la pida (interfaz, móvil) sigue con imágenes.
  handle('browserRtc', () => null)
  // Servidores de paso (TURN de Cloudflare) para que el vídeo conecte también sin camino directo (kywai Cloud).
  handle('browserIce', () => browserIceServers())
  // Uno o varios en orden (la vista remota junta lo que pasó mientras esperaba la respuesta anterior).
  handle('browserInput', (input: unknown) => {
    const list = (Array.isArray(input) ? input.slice(0, 60) : [input]).map(browserInputArg)
    if (!list.length || list.some((i) => !i)) throw new Error(tr('Orden no válida'))
    for (const i of list) browserRemoteInput(i!)
  })
  handle('boardCommand', (projectId: unknown, cmd: unknown) => {
    if (!cmd || typeof cmd !== 'object') throw new Error(tr('Orden del tablero no válida'))
    return boardCommand(projectArg(projectId), cmd as BoardCommand)
  })
  // Rutinas del proyecto (peticiones que se lanzan solas). El secreto del webhook solo sale con getRoutineWebhook.
  handle('appTriggerApps', () => connectedAppSlugs())
  handle('appTriggerOptions', (app: unknown) => appTriggers.options(String(app ?? '')))
  handle('createAppTrigger', (slug: unknown) => {
    if (typeof slug !== 'string' || !/^[A-Z][A-Z0-9_]{2,99}$/.test(slug)) throw new Error(tr('Disparador no válido'))
    return appTriggers.create(slug)
  })
  handle('createRoutine', (projectId: unknown, input: unknown) => {
    if (!input || typeof input !== 'object') throw new Error(tr('Rutina no válida'))
    return createRoutine(projectArg(projectId), { name: '', request: '', trigger: undefined as never, ...routineFields(input) })
  })
  handle('updateRoutine', (projectId: unknown, id: unknown, patch: unknown) => {
    if (typeof id !== 'string' || !patch || typeof patch !== 'object') throw new Error(tr('Cambio no válido'))
    return updateRoutine(projectArg(projectId), id, routineFields(patch))
  })
  // Notas y recordatorios del calendario (calendario.ts). Los cambios llegan por el evento calendario.updated.
  handle('crearNotaCalendario', (projectId: unknown, input: unknown, zona?: unknown) => crearNota(projectArg(projectId), input, { zona }))
  handle('guardarZonaCalendario', (projectId: unknown, zona: unknown) => guardarZona(projectArg(projectId), zona))
  handle('cambiarNotaCalendario', (projectId: unknown, id: unknown, input: unknown) => {
    if (typeof id !== 'string') throw new Error(tr('Nota no válida'))
    return cambiarNota(projectArg(projectId), id, input)
  })
  // Para el reloj (GET /calendar de la API móvil): lo de las últimas 12 h y las dos próximas semanas de todos los proyectos.
  handle('calendarioProximo', () => {
    const now = Date.now()
    return store
      .listProjects()
      .flatMap((p) =>
        notasCalendario(p.id)
          .filter((n) => n.at >= now - 12 * 3_600_000 && n.at <= now + 14 * 86_400_000)
          .map((n) => ({ id: n.id, tipo: n.tipo, at: n.at, titulo: n.titulo, ...(n.texto ? { texto: n.texto } : {}), ...(n.agente ? { agente: n.agente } : {}), proyecto: p.name }))
      )
      .sort((a, b) => a.at - b.at)
      .slice(0, 60)
  })
  // Google Calendar con varias cuentas (googleCalendario.ts): de toda la app, no de un proyecto.
  handle('googleCalendario', () => estadoGoogleCalendario())
  handle('googleCalendarioSincronizar', (opts: unknown) => {
    const o = (opts ?? {}) as Record<string, unknown>
    if (o.enlaces === true) return refrescarEnlaces()
    return sincronizarGoogleCalendario({ todas: o.todas === true, comprobar: o.comprobar === true })
  })
  handle('googleCalendarioAnadirCuenta', async (proveedor: unknown) => {
    // Google Calendar u Outlook. La primera cuenta se conecta como cualquier app; las siguientes se añaden sin quitar las que hay.
    const p = proveedor === 'microsoft' ? 'microsoft' : 'google'
    const hay = (estadoGoogleCalendario().cuentas ?? []).some((c) => (c.proveedor ?? 'google') === p)
    return connectors.connect(SLUG_PROVEEDOR[p], hay)
  })
  handle('googleCalendarioAnadirIcal', (url: unknown, nombre: unknown) => anadirIcal(url, nombre))
  handle('googleCalendarioQuitarCuenta', async (cuenta: unknown) => {
    const p = proveedorDe(cuenta)
    if (p === 'ical') return quitarIcal(cuenta)
    const out = await connectors.disconnectAccount(SLUG_PROVEEDOR[p === 'microsoft' ? 'microsoft' : 'google'], cuenta)
    if (out.status !== 'ok') throw new Error(out.status === 'error' && out.message ? out.message : tr('No se pudo quitar la cuenta.'))
    return sincronizarGoogleCalendario({ comprobar: true })
  })
  handle('googleCalendarioColor', (cuenta: unknown, calendario: unknown, color: unknown) => colorGoogleCalendario(cuenta, calendario, color))
  handle('vigilanteMensajes', () => vigilante().estado())
  handle('vigilanteMensajesEncender', (on: unknown) => vigilante().encender(on === true))
  handle('googleCalendarioVer', (cuenta: unknown, calendario: unknown, visible: unknown) => verCalendarioGoogle(cuenta, calendario, visible))
  handle('googleCalendarioCrear', (input: unknown, zona: unknown) => crearEventoGoogle((input ?? {}) as NuevoEventoGoogle, zonaValida(zona)))
  handle('notasDelProyecto', (projectId: unknown) => notasCalendario(projectArg(projectId)))
  // «Investigación» (por dentro, aFondo): explica un repositorio, una carpeta o un proyecto por páginas (main/aFondo).
  const aFondo = new AFondo({
    dir: () => join(getConfig().workspaceRoot, 'a-fondo'),
    proyecto: (id) => {
      if (!store.isValidProjectId(id)) return null
      const p = store.listProjects().find((x) => x.id === id)
      return p ? { nombre: p.name, raiz: store.workRoot(id) } : null
    },
    ruta: (valor) => {
      const abs = normalizePath(valor)
      if (!abs) throw new Error(tr('Ruta no válida'))
      // Lo que acaba de subir el propio cliente sí vale.
      if (getConfig().webAccess.restrictClients && !withinAny(abs, [...projectFolders(), PASTE_ROOT])) throw new Error(tr('Este servidor limita a los clientes a las carpetas de los proyectos'))
      return existsSync(abs) && statSync(abs).isDirectory() ? store.validateWorkDir(abs) : abs
    },
    preguntar: (encargo, opts) => leerYExplicar((abierto) => encargo(abierto ? TOPE_MODELO_ABIERTO : TOPE), opts),
    aLaVez: lecturasALaVez,
    dePaso: (ruta) => withinAny(ruta, [PASTE_ROOT]),
    cambio: (id) => emit({ kind: 'aFondo.updated', guia: id }),
    lista: (d) => addInbox({ kind: 'message', key: `afondo:${d.id}`, title: d.origen.tipo === 'tema' ? tl('Investigación terminada: «{nombre}»', { nombre: d.nombre }) : tl('«{nombre}» ya está explicado', { nombre: d.nombre }), detail: d.origen.tipo === 'tema' ? tl('Lo tienes en «Investigación», en la barra lateral, con la respuesta corta delante y sus fuentes.') : d.origen.tipo === 'documento' ? tl('Lo tienes en «Investigación», en la barra lateral, por páginas y con la página del documento de donde sale cada cosa.') : d.origen.tipo === 'web' ? tl('Lo tienes en «Investigación», en la barra lateral, por páginas y con enlaces a la web.') : tl('Lo tienes en «Investigación», en la barra lateral, por páginas y con su mapa del código.') })
  })
  handle('aFondoLista', () => aFondo.listar())
  handle('aFondoDetalle', (id: unknown) => aFondo.detalle(id))
  handle('aFondoMapa', (id: unknown) => aFondo.mapa(id))
  handle('aFondoTrozo', (id: unknown, ruta: unknown) => aFondo.trozo(id, ruta))
  handle('aFondoCrear', (input: unknown) => aFondo.crear(input))
  handle('aFondoReescribir', (id: unknown, pagina?: unknown, agente?: unknown) => aFondo.reescribir(id, pagina, agente))
  handle('aFondoSeguir', (id: unknown) => aFondo.seguir(id))
  handle('aFondoCubrir', (id: unknown, carpeta: unknown) => aFondo.cubrir(id, carpeta))
  handle('aFondoParar', (id: unknown) => aFondo.parar(id))
  handle('aFondoBorrar', (id: unknown) => aFondo.borrar(id))
  handle('aFondoPreguntar', (id: unknown, input: unknown) => aFondo.preguntar(id, input))
  handle('aFondoOlvidarPregunta', (id: unknown, pregunta: unknown) => aFondo.olvidarPregunta(id, pregunta))
  handle('borrarNotaCalendario', (projectId: unknown, id: unknown) => {
    if (typeof id !== 'string') throw new Error(tr('Nota no válida'))
    borrarNota(projectArg(projectId), id)
  })
  handle('deleteRoutine', (projectId: unknown, id: unknown) => {
    if (typeof id !== 'string') throw new Error(tr('Rutina no válida'))
    deleteRoutine(projectArg(projectId), id)
  })
  // Secretos del proyecto: el valor entra al guardarlo y no vuelve a salir (ni por la web ni por el móvil).
  const secretInput = (input: unknown): ProjectSecretInput => {
    const i = (input ?? {}) as Record<string, unknown>
    if (typeof i.name !== 'string') throw new Error(tr('Secreto no válido'))
    return {
      name: i.name,
      ...(typeof i.value === 'string' ? { value: i.value } : {}),
      ...(typeof i.note === 'string' ? { note: i.note } : {}),
      ...(typeof i.host === 'string' ? { host: i.host } : {}),
      ...(typeof i.always === 'boolean' ? { always: i.always } : {}),
      ...(typeof i.previous === 'string' ? { previous: i.previous } : {})
    }
  }
  handle('listSecrets', (projectId: unknown) => projectSecrets().list(projectArg(projectId)))
  handle('setSecret', (projectId: unknown, input: unknown) => {
    const pid = projectArg(projectId)
    const list = projectSecrets().set(pid, secretInput(input))
    // Guardada a mano en la pestaña: el cuadro que la pedía (pedirSecreto.ts) se cierra y el agente sigue.
    for (const s of list) secretAdded(pid, s.name)
    return list
  })
  handle('deleteSecret', (projectId: unknown, name: unknown) => projectSecrets().remove(projectArg(projectId), name))
  handle('runRoutineNow', (projectId: unknown, id: unknown) => {
    if (typeof id !== 'string') throw new Error(tr('Rutina no válida'))
    return runRoutineNow(projectArg(projectId), id)
  })
  handle('getRoutineWebhook', (projectId: unknown, id: unknown, regenerate?: unknown) => {
    if (typeof id !== 'string') throw new Error(tr('Rutina no válida'))
    return routineWebhook(projectArg(projectId), id, regenerate === true)
  })
  handle('resumeRun', (projectId: unknown, runId: unknown) => {
    if (typeof runId !== 'string') throw new Error(tr('Petición no válida'))
    return resumeRun(projectArg(projectId), runId)
  })
  // Plan que propone el coordinador: tu visto bueno lo pone en marcha; descartarlo no hace nada.
  handle('approvePlan', (projectId: unknown, messageId: unknown) => {
    if (typeof messageId !== 'string') throw new Error(tr('Plan no válido'))
    return approvePlan(projectArg(projectId), messageId)
  })
  // Rutina que propuso Hermes: «Crear rutina» la crea activa; «Descartar», no.
  handle('decideRoutineProposal', (projectId: unknown, messageId: unknown, action: unknown) => {
    if (typeof messageId !== 'string') throw new Error(tr('No se encontró esa propuesta de rutina'))
    return decideRoutineProposal(projectArg(projectId), messageId, action === 'create' ? 'create' : 'dismiss')
  })
  handle('decideTemplateProposal', (projectId: unknown, messageId: unknown, action: unknown) => {
    if (typeof messageId !== 'string') throw new Error(tr('No se encontró esa propuesta de plantilla'))
    return decideTemplateProposal(projectArg(projectId), messageId, action === 'create' ? 'create' : 'dismiss')
  })
  // ElevenLabs (la voz que más actúa, de pago): la clave se guarda cifrada en el llavero, como la de Instagram.
  // Secretos del proyecto: las tareas los reciben como variables y lo que devuelven los agentes sale tapado.
  setSecretEnvProvider((projectId) => projectSecrets().env(projectId))
  setSecretAlwaysProvider((projectId) => projectSecrets().alwaysNames(projectId))
  setBoundSecretProvider((projectId) => projectSecrets().bound(projectId))
  setSecretRedactor((text) => projectSecrets().redact(text))
  // El cuadro que sale cuando un agente necesita una clave guarda aquí lo que escribes (cifrado, con su nota).
  setSecretStore({
    has: (projectId, name) => projectSecrets().list(projectId).some((s) => s.name === name),
    save: (projectId, input) => void projectSecrets().set(projectId, input),
    remove: (projectId, name) => void projectSecrets().remove(projectId, name)
  })
  setElevenKeyResolver(() => agentKey('elevenlabs'))
  const elevenNow = async (): Promise<ElevenStatus> => {
    const key = agentKey('elevenlabs')
    if (!key) return { connected: false }
    try {
      return { connected: true, ...(await elevenAccount(key)) }
    } catch (e) {
      return { connected: true, error: (e as Error).message }
    }
  }
  handle('elevenStatus', () => elevenNow())
  // «Hablar con kywai» (voz en directo con Gemini Live): la clave se queda aquí; la interfaz solo recibe un token de un
  // solo uso para cada conversación.
  // Dos formas: la clave de Gemini del usuario o, en kywai Cloud, el Gemini de kywai (minutos del plan y créditos).
  // «En tu equipo», Groq y el gratis de Cloudflare se quitaron el 21 nov: eran lentos y fallaban.
  const liveEngineFile = join(app.getPath('userData'), 'voz-en-vivo.json')
  // La voz de kywai (17 dic 2026): donde el espacio la tiene (KYWAI_POCKET_VOZ_URL), la página habla con ella a través de
  // este puente.
  const kywaiVoiceBridge = new KywaiVoiceBridge()
  setKywaiVoiceBridge((req, socket, head) => kywaiVoiceBridge.upgrade(req, socket, head))
  const liveVoice = new LiveVoice({
    bridge: kywaiVoiceBridge,
    savedKey: () => agentKey(LIVE_KEY_ID),
    saveKey: (k) => keys().set(LIVE_KEY_ID, k),
    clearKey: () => keys().clear(LIVE_KEY_ID),
    engine: () => {
      try {
        const e = (JSON.parse(readFileSync(liveEngineFile, 'utf8')) as { engine?: string }).engine
        return isLiveEngine(e) ? e : 'gemini'
      } catch {
        return 'gemini'
      }
    },
    setEngine: (engine) => writeFileSync(liveEngineFile, JSON.stringify({ engine })),
    sampleDir: join(app.getPath('userData'), 'voz-muestras')
  })
  handle('setLiveVoiceEngine', (engine: unknown) => liveVoice.setEngine(engine))
  handle('liveVoiceStatus', () => liveVoice.status())
  // «Reportar un problema»: llega al panel de administración de kywai con la versión, el sistema y los agentes.
  // Con el ID de sesión de la conversación desde la que se abre (o «sin sesión»), nunca su contenido.
  const problemDeps = { version: app.getVersion(), agents: () => getConfig().agents, language: () => getConfig().language ?? 'es', sessionOf: conversations.chatSessionOf, messagesOf: conversations.conversationMessages }
  handle('problemDetails', (where: unknown) => problemDetails(problemDeps, where && typeof where === 'object' ? (where as ProblemWhere) : undefined))
  handle('problemConversation', (where: unknown) => problemConversation(problemDeps, where && typeof where === 'object' ? (where as ProblemWhere) : undefined))
  handle('sendProblemReport', (input: unknown) => sendProblemReport(input as ProblemReportInput, problemDeps))
  // El robot de «Ayuda y guía»: contesta con la base de conocimiento de kywai (y el manual donde viaja con la app).
  handle('askKywaiHelp', (input: unknown) => askKywaiHelp(input, { ask: quickAsk, manual: (q) => manualHelp(q) }))
  handle('connectLiveVoice', (key: unknown) => liveVoice.connect(key))
  handle('disconnectLiveVoice', () => liveVoice.disconnect())
  handle('liveVoiceTicket', () => liveVoice.ticket())
  handle('pocketVoiceAccount', () => liveVoice.pocketAccount())
  handle('pocketVoiceUsage', (seconds: unknown) => liveVoice.pocketAccount(seconds))
  handle('liveVoiceUsage', (seconds: unknown) => liveVoice.usage(seconds))
  handle('liveVoiceSample', (voice: unknown, language: unknown) => liveVoice.sample(voice, language))
  handle('saveLiveTranscript', (input: LiveTranscriptInput) => {
    if (!input || typeof input !== 'object') throw new Error(tr('Conversación por voz no válida'))
    const { conversationId, ...rest } = input
    if (!store.isValidProjectId(rest.projectId)) throw new Error(tr('Proyecto no válido'))
    // En otra conversación (la de al lado), el tramo se escribe en ella, no en la abierta.
    return conversations.inConversation(rest.projectId, chatTarget(conversationId), async () => saveLiveTranscript(rest))
  })
  handle('liveVoiceTool', (input: { name?: unknown; args?: unknown; lang?: unknown; offset?: unknown }) =>
    liveVoiceTool(input, {
      // Su agenda: los calendarios conectados (Google/Outlook/iCal) y las notas de kywai de todos los proyectos.
      agenda: (from, to) => {
        const st = estadoGoogleCalendario()
        return {
          conectado: !!st.cuentas?.length,
          eventos: st.eventos ?? [],
          notas: store.listProjects().flatMap((p) =>
            notasCalendario(p.id)
              .filter((n) => n.at >= from && n.at < to)
              .map((n) => ({ tipo: n.tipo, at: n.at, titulo: n.titulo, proyecto: p.name }))
          )
        }
      }
    })
  )
  handle('liveRead', (input: LiveReadInput) => {
    if (!input || typeof input !== 'object' || typeof input.que !== 'string') throw new Error(tr('Petición no válida'))
    const { projectId, conversationId, que } = input
    const buscar = typeof input.buscar === 'string' ? input.buscar.slice(0, 120) : undefined
    const desde = typeof input.desde === 'number' && Number.isInteger(input.desde) && input.desde >= 0 ? input.desde : undefined
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    // Lee en la conversación de la llamada (puede ser la de al lado, no la abierta).
    return conversations.inConversation(projectId, chatTarget(conversationId), async () => {
      const st = store.getProject(projectId)
      const names = new Map(getConfig().agents.map((a) => [a.id, a.name]))
      return liveRead(st.messages, st.artifacts, que.slice(0, 300), {
        resolve: (rel) => store.resolveProjectFile(projectId, rel.replace(/\\/g, '/')),
        redact: (t) => projectSecrets().redact(t),
        agentName: (id) => names.get(id)
      }, { buscar, desde })
    })
  })
  handle('connectEleven', async (key: unknown) => {
    if (typeof key !== 'string' || !key.trim()) throw new Error(tr('Pega la clave de API de ElevenLabs'))
    await elevenAccount(key.trim())
    keys().set('elevenlabs', key.trim())
    return elevenNow()
  })
  handle('disconnectEleven', () => {
    keys().clear('elevenlabs')
    return { connected: false }
  })
  // Habilidades que sugirió Hermes: «Instalar» una (por su posición) o «Descartar» la tarjeta.
  handle('decideSkillProposal', (projectId: unknown, messageId: unknown, action: unknown, index: unknown) => {
    if (typeof messageId !== 'string') throw new Error(tr('No se encontró esa propuesta de habilidades'))
    const i = typeof index === 'number' && Number.isInteger(index) && index >= 0 ? index : 0
    return decideSkillProposal(projectArg(projectId), messageId, action === 'install' ? 'install' : 'dismiss', i)
  })
  // «Compartir con un enlace»: la respuesta, sus pasos y sus entregables en una página de solo lectura (shareLinks.ts).
  handle('shareMessage', (projectId: unknown, messageId: unknown) => {
    if (typeof messageId !== 'string') throw new Error('messageId inválido')
    const pid = projectArg(projectId)
    const st = store.getProject(pid)
    const m = st.messages.find((x) => x.id === messageId)
    if (!m || m.author.type === 'user') throw new Error(tr('No se encontró ese mensaje'))
    const base = shareBaseUrl()
    if (!base) throw new Error(tr('Para compartir con un enlace, enciende ⚙ → Ajustes → «Acceso desde otros dispositivos…».'))
    const tasks = st.tasks.filter((t) => (m.taskIds ?? []).includes(t.id) || (!!m.runId && t.runId === m.runId))
    const artifactIds = [...new Set([...(m.artifactIds ?? []), ...tasks.flatMap((t) => t.artifactIds)])]
    const files = artifactIds
      .map((id) => st.artifacts.find((a) => a.id === id))
      .map((a) => (a ? store.resolveProjectFile(pid, a.relPath) : null))
      .filter((f): f is string => !!f)
    const userAsk = m.runId ? st.messages.find((x) => x.runId === m.runId && x.author.type === 'user')?.text : undefined
    const title = (userAsk || m.text || st.project.name).replace(/\s+/g, ' ').trim().slice(0, 100)
    const steps = tasks.map((t) => ({ title: t.title, agent: getConfig().agents.find((a) => a.id === t.agentId)?.name ?? t.agentId }))
    const token = createResultShare({ title, text: m.text ?? '', steps, files })
    if (!token) throw new Error(tr('Este mensaje no tiene nada que compartir'))
    return { url: shareUrl(base, token), days: SHARE_DAYS, public: /^https:\/\//.test(base) }
  })
  handle('rateMessage', (projectId: unknown, messageId: unknown, rating: unknown) => {
    if (typeof messageId !== 'string') throw new Error('messageId inválido')
    rateMessage(projectArg(projectId), messageId, rating === 'up' || rating === 'down' ? rating : null)
  })
  handle('rejectPlan', (projectId: unknown, messageId: unknown) => {
    if (typeof messageId !== 'string') throw new Error(tr('Plan no válido'))
    rejectPlan(projectArg(projectId), messageId)
  })
  // Claude Code desviado a otro servidor (OmniRoute…): se quita el desvío para que use tu cuenta y dé la cuota.
  handle('fixClaudeDirect', async () => {
    const r = removeClaudeOverrides()
    const auth = await claudeAuthMethod()
    const quotas = await refreshQuotas({ probe: true })
    const claude = quotas.find((q) => q.agentIds.includes('claude'))
    const parts: string[] = []
    if (r.removed.length) parts.push(tr('Quitado de ~/.claude/settings.json: {v1} (copia en {basename}).', { v1: r.removed.join(', '), basename: basename(r.backup ?? '') }))
    else parts.push(tr('En ~/.claude/settings.json no había nada que desviara a Claude Code.'))
    if (r.stillInEnv.length) parts.push(tr('Siguen definidas en el entorno de la app: {v1} (quítalas de donde las configuraste).', { v1: r.stillInEnv.join(', ') }))
    if (!auth.loggedIn || auth.method !== 'claude.ai') {
      parts.push(tr('Falta iniciar sesión en Claude Code con tu cuenta de Claude: en el Terminal del equipo, «claude auth login».'))
    } else if (claude?.remainingPct != null) {
      parts.push(tr('Listo: Claude va directo a tu cuenta. Cuota restante: {v1}%.', { v1: Math.round(claude.remainingPct) }))
    } else {
      parts.push(tr('Claude ya va directo a tu cuenta; la cuota aparecerá en unos minutos.'))
    }
    return parts.join(' ')
  })

  // ---- Ejecución local (Ollama / LM Studio) ----
  const afterLocalChange = async (): Promise<void> => {
    emit({ kind: 'config.updated', config: getConfig() })
    await checkPresence(true, true)
    await refreshQuotas()
  }
  handle('listLocalEngines', () => listLocalEngines())
  handle('localHardware', () => localHardware())
  handle('prepareLocalDevice', (engine: unknown) => prepareLocalDevice(engine))
  handle('measureLocalModel', (engine: unknown, model: unknown) => measureLocalModel(engine, model))
  handle('searchLocalModels', (query: unknown) => searchLocalModels(query))
  handle('startLocalServer', async (engine: unknown) => {
    if (!isLocalEngine(engine)) throw new Error(tr('Motor no válido'))
    await startLocalServer(engine)
    await checkPresence(true, true)
  })
  handle('setColibriUrl', async (url: unknown) => {
    if (typeof url !== 'string' || url.length > 300) throw new Error(tr('Valor no válido'))
    setColibriUrl(url)
    await afterLocalChange()
  })
  handle('pullLocalModel', (model: unknown, agentId?: unknown) => {
    if (typeof model !== 'string') throw new Error(tr('Modelo no válido'))
    const target = typeof agentId === 'string' ? (agentId as AgentId) : undefined
    pullOllamaModel(
      model,
      async (m, aid) => {
        if (aid) setLocalAgent({ agentId: aid, engine: 'ollama', model: m, modelLabel: modelLabelOf(m) }, bridgeActive() ? deviceBridge.device() : null)
        await afterLocalChange()
      },
      target
    )
  })
  handle('cancelLocalPull', () => cancelLocalPull())
  handle('setLocalAgent', async (input: SetLocalAgentInput) => {
    if (!input || typeof input !== 'object') throw new Error(tr('Datos no válidos'))
    setLocalAgent(input, bridgeActive() ? deviceBridge.device() : null)
    await afterLocalChange()
  })
  handle('setQuotaUnlimited', async (groupId: unknown, unlimited: unknown) => {
    if (typeof groupId !== 'string') throw new Error(tr('Grupo no válido'))
    setQuotaUnlimited(groupId, unlimited === true)
    emit({ kind: 'config.updated', config: getConfig() })
    await refreshQuotas()
  })
  handle('setCommandRules', (rules: unknown) => {
    if (rules !== null && !Array.isArray(rules)) throw new Error(tr('Reglas no válidas'))
    setCommandRules(rules)
    installCommandRules(getConfig().workspaceRoot, getConfig().commandRules)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('commandRulesDefaults', () => commandRulesDefaults())
  handle('checkCommand', (command: unknown, shell: unknown) => {
    if (typeof command !== 'string') throw new Error(tr('Comando no válido'))
    return checkCommand(command, shell === 'powershell' ? 'powershell' : 'bash')
  })
  handle('setAgentAccess', (access: unknown) => {
    if (access !== 'full' && access !== 'project' && access !== 'ask') throw new Error(tr('Permiso no válido'))
    setAgentAccess(access)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setProjectAccess', (projectId: unknown, access: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    if (access !== null && access !== 'full' && access !== 'project' && access !== 'ask') throw new Error(tr('Permiso no válido'))
    const project = store.setProjectAccess(projectId, access)
    emit({ kind: 'projects.updated' })
    return project
  })
  // «/model» en el chat: el modelo con el que coordina Hermes y los de sus proveedores con sesión.
  const hermesAgent = () => getConfig().agents.find((a) => a.provider === 'hermes')
  // Con el modelo de Hermes: los de su caché y, si no tiene el proveedor (kywai cloud no tiene terminal para `hermes model`),
  // los que kywai guardó al conectarlo. Con el OmniRoute del espacio y sin lista guardada, se pide al OmniRoute encendido.
  const hermesModels = async () => {
    const agent = hermesAgent()
    if (agent && CLOUD && agent.modelProvider === HERMES_ENDPOINT_NAMES.omniroute && !hermesModelsFor(agent.id, agent.modelProvider).length && isLocalOmniRoute(hermesOmniRouteUrl()) && (await omniRouteResponds())) {
      const key = await spaceHermesKey().catch(() => '')
      const listed = key ? await fetchEndpointModels(OMNIROUTE_URL, key) : null
      if (listed?.ok && listed.models.length) rememberHermesModels(agent.id, agent.modelProvider, listed.models)
    }
    return hermesModelsInfo(agent, undefined, (p) => (agent ? hermesModelsFor(agent.id, p) : []))
  }
  handle('getHermesModels', () => hermesModels())
  handle('setHermesModel', (choice: unknown) => {
    const c = choice && typeof choice === 'object' ? (choice as { provider?: unknown; model?: unknown }) : null
    if (c && (typeof c.provider !== 'string' || typeof c.model !== 'string')) throw new Error(tr('Modelo no válido'))
    setHermesModel(c ? { provider: c.provider as string, model: c.model as string } : null, hermesModelLabel)
    emit({ kind: 'config.updated', config: getConfig() })
    return hermesModels()
  })
  handle('setLanguage', (id: unknown) => {
    if (!isLang(id)) throw new Error(tr('Idioma no válido'))
    setLanguage(id)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setUiTheme', (id: unknown) => {
    if (typeof id !== 'string' || !UI_THEME_RE.test(id)) throw new Error(tr('Valor no válido'))
    if (getConfig().uiTheme === id) return
    setUiTheme(id)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  // Extensiones: servidores MCP del usuario y a qué agentes llegan. Las claves solo entran (nunca vuelven a la interfaz).
  handle('listMcpServers', () => listMcp())
  handle('saveMcpServer', (input: unknown, replaces?: unknown) => saveMcp(input as McpServerInput, typeof replaces === 'string' ? replaces : undefined))
  handle('removeMcpServer', (id: unknown) => removeMcp(String(id)))
  // «En tus agentes» (idea de Orca): los MCP de Claude Code, Codex y Gemini CLI de este equipo, para traerlos con un botón.
  handle('listAgentMcp', () => publicFound(findAgentMcp(listMcp())))
  handle('importAgentMcp', async (id: unknown) => {
    const found = agentMcpInput(String(id), listMcp())
    if (!found) throw new Error(tr('Ese servidor ya no está en tus agentes'))
    saveMcp(found.input)
    return setMcpAgents(found.input.id, found.from)
  })
  handle('testMcpServer', (id: unknown) => testMcp(String(id)))
  handle('setMcpServerAgents', (id: unknown, agents: unknown) => setMcpAgents(String(id), agents))
  // Apps conectadas a través de la cuenta kywai (self host). En kywai Cloud las configura el portal (Mi cuenta).
  const inCloud = process.env['KYWAI_CLOUD'] === '1'
  if (residentHands) void prepareTranscription()
  const cloudOnly = (): KywaiAppsStatus => ({ linked: false, apps: [], inCloud: true })
  handle('telegramStatus', () => telegram().status())
  handle('telegramSetToken', (token: unknown) => telegram().setToken(typeof token === 'string' ? token : null))
  handle('telegramSetProject', (projectId: unknown) => telegram().setProject(String(projectId)))
  handle('telegramUnpair', () => telegram().unpair())
  handle('slackStatus', () => slack().status())
  handle('slackSetTokens', (t: unknown) => {
    const v = t as { bot?: unknown; app?: unknown } | null
    return slack().setTokens(v && typeof v.bot === 'string' && typeof v.app === 'string' ? { bot: v.bot, app: v.app } : null)
  })
  handle('slackSetProject', (projectId: unknown) => slack().setProject(String(projectId)))
  handle('slackSetAllowAll', (on: unknown) => slack().setAllowAll(on === true))
  handle('slackUnpair', () => slack().unpair())
  handle('teamsStatus', () => teams().status())
  handle('teamsSignIn', () => teams().signIn())
  handle('teamsSignOut', () => teams().signOut())
  handle('teamsChats', () => teams().chats())
  handle('teamsSetChat', (chatId: unknown, chatName: unknown) => teams().setChat(String(chatId), String(chatName ?? '')))
  handle('teamsSetProject', (projectId: unknown) => teams().setProject(String(projectId)))
  handle('teamsSetAllowAll', (on: unknown) => teams().setAllowAll(on === true))
  handle('teamsSetClientId', (id: unknown) => teams().setClientId(typeof id === 'string' ? id : null))
  handle('whatsappStatus', () => whatsapp().status())
  handle('whatsappEnable', () => whatsapp().enable())
  handle('whatsappDisable', () => whatsapp().disable())
  handle('whatsappSetProject', (projectId: unknown) => whatsapp().setProject(String(projectId)))
  handle('kywaiAppsStatus', () => (inCloud ? cloudOnly() : kywaiApps().status()))
  handle('kywaiAppsLink', () => (inCloud ? cloudOnly() : kywaiApps().link()))
  handle('kywaiAppsCancel', () => (inCloud ? cloudOnly() : kywaiApps().cancel()))
  handle('kywaiAppsRefresh', () => (inCloud ? cloudOnly() : kywaiApps().refresh()))
  handle('kywaiAppsUnlink', () => (inCloud ? cloudOnly() : kywaiApps().unlink()))
  handle('connectorsList', async (query: unknown, check: unknown) => {
    const st = await connectors.list(query, check)
    // Se conectó desde Ajustes algo que esperaba una tarea: sigue sola.
    if (check === true) void appsChanged('composio')
    return st
  })
  handle('conectarAppPedida', (inboxId: unknown, act: unknown) => connectAskedApp(inboxId, act))
  handle('connectorsConnect', (slug: unknown) => connectors.connect(slug))
  handle('connectorsDisconnect', (slug: unknown) => connectors.disconnect(slug))
  handle('appsDirectasEstado', () => {
    void appsChanged('directa')
    return appsDirectas.estado()
  })
  handle('appsDirectasConectar', (slug: unknown, datos?: unknown) => appsDirectas.conectar(slug, datos as DatosDirecta | undefined))
  handle('appsDirectasVuelta', (direccion: unknown) => appsDirectas.vuelta(direccion))
  handle('appsDirectasCancelar', () => appsDirectas.cancelar())
  handle('appsDirectasDesconectar', (slug: unknown) => appsDirectas.desconectar(slug))
  handle('appsDirectasPermitir', async (slug: unknown, act: unknown) => {
    const st = await appsDirectas.permitir(slug, act)
    void appsChanged('directa')
    return st
  })
  handle('reachEstado', () => reachEstado())
  handle('reachAccion', (canal: unknown, accion: unknown) => reachAccion(canal, accion))
  handle('reachClave', (clave: unknown) => reachClave(clave))
  handle('connectorsPermission', (slug: unknown, act: unknown) => connectors.permission(slug, act))
  // Catálogo: servidores del registro oficial de MCP y habilidades de skills.sh o de un enlace de GitHub.
  handle('mcpCatalog', (query: unknown, cursor?: unknown) => mcpCatalog(query, cursor))
  handle('skillCatalog', (query: unknown) => skillCatalog(query))
  // La tienda: estrellas de GitHub de los repositorios que enseña (para «Más estrellas»).
  handle('repoStars', (repos: unknown) => repoStars(repos))
  handle('repoInfo', (repos: unknown) => repoInfo(repos))
  handle('listSkills', () => installedSkills())
  // Las que aprendieron los agentes al terminar una tarea: se revisan en la pestaña Memoria.
  handle('learnedSkills', (projectId: unknown) => learnedSkills(projectArg(projectId)))
  handle('confirmLearnedSkill', (name: unknown) => confirmLearnedSkill(name))
  handle('removeLearnedSkill', (name: unknown) => removeLearnedSkill(name))
  handle('installSkill', (source: unknown, skillId: unknown) => installCatalogSkill(source, skillId))
  handle('installSkillLink', (url: unknown) => installSkillLink(url))
  // Revisión de seguridad con SkillSpector: si está y, si no, se instala con uv en el equipo donde trabajan los agentes.
  handle('skillScanStatus', () => skillScanStatus())
  handle('freeLlmApiStatus', () => freeLlmApiStatus())
  handle('connectFreeLlmApi', (key: unknown) => connectFreeLlmApi(key))
  handle('installSkillScanner', async () => {
    const r = await installTool('skillspector')
    return { ...r, status: await skillScanStatus() }
  })
  handle('removeSkill', (name: unknown) => removeSkill(name))
  // El paquete «kywai default skills»: viene puesto; se quita una a una o entero, y lo quitado no vuelve.
  handle('skillPackStatus', () => skillPackStatus(skillsDir()))
  handle('removePackSkill', (source: unknown, name: unknown) => removePackSkill(skillsDir(), source, name))
  handle('removeSkillPack', () => removeSkillPack(skillsDir()))
  handle('restoreSkillPack', (all: unknown) => restoreSkillPack(skillsDir(), all === true))
  // Plugins (formato de Claude Code): sus catálogos, instalar desde uno o desde un enlace, y quitarlos.
  handle('listPlugins', () => listPlugins())
  handle('pluginCatalog', (query: unknown) => pluginCatalog(query))
  handle('installPlugin', (marketplace: unknown, name: unknown) => installCatalogPlugin(marketplace, name))
  handle('addPluginLink', (url: unknown) => addPluginLink(url))
  handle('removePlugin', (name: unknown) => removePlugin(name))
  handle('removeMarketplace', (repo: unknown) => removeMarketplace(repo))
  // El altavoz del chat: un trozo de la respuesta final leído con la voz elegida (o la del idioma de la app).
  handle('listReadVoices', () => listReadVoices(lang()))
  handle('readAloud', (text: unknown, voice?: unknown, opts?: unknown) =>
    readAloudClip(text, voice, lang(), {
      strict: !!opts && typeof opts === 'object' && (opts as { strict?: unknown }).strict === true,
      reserve: !!opts && typeof opts === 'object' && (opts as { reserve?: unknown }).reserve === true,
      sample: !!opts && typeof opts === 'object' && (opts as { sample?: unknown }).sample === true
    })
  )
  // «Escuchar» desde Órbita: la voz elegida en la ventana de este equipo para leer el chat (Órbita no tiene selector).
  webMethods.set('readVoiceChoice', () => uiSetting('aicowork.lectura.voz'))
  // kywai pocket (la placa): contesta con la voz elegida en «Hablar con kywai» de este equipo.
  webMethods.set('liveVoiceChoice', () => uiSetting('aicowork.voz-en-vivo.voz'))
  // Mods: órdenes «/…», hooks (con permiso) y paneles aislados junto al chat.
  handle('listMods', () => listMods())
  handle('installModLink', (url: unknown) => installModLink(url))
  handle('installModFolder', (folder: unknown) => installModFolder(folder))
  handle('removeMod', (name: unknown) => removeMod(name))
  handle('setModEnabled', (name: unknown, enabled: unknown) => setModEnabled(name, enabled))
  handle('allowModHooks', (name: unknown, allow: unknown) => allowModHooks(name, allow))
  handle('modPanel', (name: unknown, panelId: unknown) => modPanelHtml(name, panelId))
  handle('modData', (name: unknown) => modData(name))
  handle('modSound', (name: unknown, on: unknown) => modSound(name, on))
  handle('modStyle', (name: unknown) => modStyle(name))
  handle('allowModScript', (name: unknown, allow: unknown) => allowModScript(name, allow))
  handle('setModData', (name: unknown, data: unknown) => setModData(name, data))
  handle('setServerName', (name: unknown) => {
    if (typeof name !== 'string' || name.length > 200) throw new Error(tr('Valor no válido'))
    setServerName(name)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setFace', (seed: unknown) => {
    if (typeof seed !== 'string' || seed.length > 200) throw new Error(tr('Valor no válido'))
    setFace(seed)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setCostSettings', (costs: unknown) => {
    setCostSettings(costs)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setParallel', (agentId: unknown, n: unknown) => {
    if ((agentId !== null && typeof agentId !== 'string') || typeof n !== 'number') throw new Error(tr('Valor no válido'))
    setParallel(agentId, n)
    emit({ kind: 'config.updated', config: getConfig() })
    // Con más huecos, lo que esperaba puede empezar ya.
    schedule()
  })
  handle('setPlanApproval', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setPlanApproval(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setSinDormir', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setSinDormir(on)
    despierto?.mirar()
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setVigilarPr', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setVigilarPr(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setAvisarIssues', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setAvisarIssues(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setAgentesAlDia', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setAgentesAlDia(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setNoEstoy', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setNoEstoy(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setTurnoNoche', (turno: unknown) => {
    const t = turno === null ? null : turnoValido(turno)
    if (turno !== null && !t) throw new Error(tr('Valor no válido'))
    setTurnoNoche(t)
    emit({ kind: 'config.updated', config: getConfig() })
    void turnoNoche?.mirar()
  })
  handle('setResumenManana', (ajustes: unknown) => {
    const a = ajustes === null ? null : resumenValido(ajustes)
    if (ajustes !== null && !a) throw new Error(tr('Valor no válido'))
    setResumenManana(a)
    resumenManana?.cambio()
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('resumenMananaAhora', () => resumenManana?.ahora())
  handle('equipoDelProyecto', (projectId: unknown) => equipoDelProyecto(projectArg(projectId)))
  handle('setPlanReview', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setPlanReview(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setPermissionOptions', (opts: unknown) => {
    const o = opts && typeof opts === 'object' ? (opts as Record<string, unknown>) : {}
    const pick = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined)
    setPermissionOptions({ lectura: pick(o.lectura), revisor: pick(o.revisor), aislar: pick(o.aislar) })
    setIsolateCommands(getConfig().aislarComandos === true)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('removeFixedPermission', (key: unknown) => {
    if (typeof key !== 'string') throw new Error(tr('Valor no válido'))
    removeFixedPermission(key)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('permissionLog', (projectId: unknown) => recentPermissions(200, typeof projectId === 'string' && projectId ? projectId : undefined))
  handle('setRestate', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setRestate(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setFastRouter', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setFastRouter(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setHilos', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setHilos(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  // Abrir un hilo a mano (título, encargo y los mensajes del chat que lleva). La interfaz ya no lo ofrece desde 1.473.0 (los abre quien coordina); queda para otras vías.
  handle('hiloCreate', async (input: unknown) => {
    const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
    if (!store.isValidProjectId(r.projectId)) throw new Error(tr('Proyecto no válido'))
    const projectId = r.projectId
    const parentId = typeof r.parentId === 'string' && conversations.isValidConversationId(r.parentId) ? r.parentId : conversations.currentConversationId(projectId)
    const agentId = typeof r.agentId === 'string' && r.agentId ? r.agentId : undefined
    const made = await openHilo(
      {
        projectId,
        title: String(r.title ?? ''),
        brief: String(r.brief ?? ''),
        attach: Array.isArray(r.attachedMessageIds) ? r.attachedMessageIds.filter((x): x is string => typeof x === 'string') : [],
        parentId,
        ...(agentId ? { agentId, agentPinned: true } : {}),
        by: 'usuario'
      },
      (msg) => sendMessage(msg)
    )
    return hiloSummary(projectId, made.conversationId)
  })
  handle('hiloResolve', (projectId: unknown, conversationId: unknown, resolved: unknown) => {
    if (!store.isValidProjectId(projectId) || !conversations.isValidConversationId(conversationId)) throw new Error(tr('Conversación no válida'))
    // Resuelto: sus preguntas copiadas en el chat principal dejan de pedir respuesta.
    if (resolved === true) void dropHiloAsks(projectId, conversationId, pushMessage).catch(() => undefined)
    return withBusy(resolveHilo(projectId, conversationId, resolved === true))
  })
  handle('hiloStartProposals', async (input: unknown) => {
    const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
    if (!store.isValidProjectId(r.projectId) || !conversations.isValidConversationId(r.conversationId)) throw new Error(tr('Conversación no válida'))
    if (typeof r.messageId !== 'string' || !r.messageId) throw new Error(tr('Esa propuesta ya no está en el chat'))
    const index = typeof r.index === 'number' && Number.isInteger(r.index) && r.index >= 0 ? r.index : undefined
    return startProposedHilos({ projectId: r.projectId, conversationId: r.conversationId, messageId: r.messageId, ...(index !== undefined ? { index } : {}) }, (msg) => sendMessage(msg), pushMessage)
  })
  handle('hiloDoHere', async (input: unknown) => {
    const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
    if (!store.isValidProjectId(r.projectId) || !conversations.isValidConversationId(r.conversationId) || !conversations.isValidConversationId(r.hilo)) throw new Error(tr('Conversación no válida'))
    if (typeof r.messageId !== 'string' || !r.messageId) throw new Error(tr('Ese aviso ya no está en el chat'))
    return doFueraHere({ projectId: r.projectId, conversationId: r.conversationId, messageId: r.messageId, hilo: r.hilo, ...(r.confirmed === true ? { confirmed: true } : {}) })
  })
  handle('hiloBaseline', (days?: unknown) => hiloBaseline(typeof days === 'number' ? days : 14))
  setLocalTurboSource(() => getConfig().localTurbo !== false)
  handle('setLocalTurbo', (on: unknown) => {
    if (typeof on !== 'boolean') throw new Error(tr('Valor no válido'))
    setLocalTurbo(on)
    emit({ kind: 'config.updated', config: getConfig() })
  })
  handle('setTaskAdvice', (opts: unknown) => {
    const o = (opts && typeof opts === 'object' ? opts : {}) as { atStart?: unknown; saver?: unknown; context?: unknown; map?: unknown }
    if ([o.atStart, o.saver, o.context, o.map].some((v) => v !== undefined && typeof v !== 'boolean')) throw new Error(tr('Valor no válido'))
    setTaskAdvice({ atStart: o.atStart as boolean | undefined, saver: o.saver as boolean | undefined, context: o.context as boolean | undefined, map: o.map as boolean | undefined })
    emit({ kind: 'config.updated', config: getConfig() })
  })
  // «Mapa del proyecto» (projectMap.ts): cómo está, crearlo ahora y lo que ahorra.
  handle('projectMapStatus', (projectId: unknown) => {
    const id = projectArg(projectId)
    return mapStatus(store.workRoot(id), id)
  })
  handle('buildProjectMap', async (projectId: unknown) => {
    const id = projectArg(projectId)
    const root = store.workRoot(id)
    await buildMap(root, true)
    return mapStatus(root, id)
  })
  handle('projectMapSavings', (from: unknown, projectId: unknown) =>
    mapSavings(typeof from === 'number' && Number.isFinite(from) ? from : 0, typeof projectId === 'string' && store.isValidProjectId(projectId) ? projectId : undefined)
  )
  // Extensiones: si un servidor MCP no arranca porque falta uv (uvx) o Node.js (npx), se instala aquí, en el equipo
  // donde corren los agentes (también si se pide desde la web u Órbita), y se vuelve a probar.
  handle('installMcpRuntime', async (id: unknown) => {
    const server = listMcp().find((x) => x.id === id)
    const runtime = server?.test?.runtime
    if (!server || !runtime) throw new Error(tr('Este servidor no necesita instalar nada'))
    const r = await installTool(runtime)
    if (r.ok) await refreshPresence()
    return { ok: r.ok, message: r.message, servers: await testMcp(server.id) }
  })
  // ---- Asistente de configuración ----
  const toolId = parseSetupToolId
  // «Probar» (Mis agentes de Mi cuenta y la ventana «Añadir un agente» de la app): un mensaje corto al agente tal y
  // como está (su cuenta o su clave), sin cambiar el equipo. Devuelve su respuesta o, si falla, el motivo en palabras sencillas.
  const checking = new Set<string>()
  // La prueba en sí: un mensaje corto al agente tal y como está, en una carpeta temporal.
  const probeAgent = async (agent: AgentConfig): Promise<ProbeOutcome> => {
    let dir = ''
    try {
      dir = await fsp.mkdtemp(join(tmpdir(), 'kywai-prueba-'))
      const cli = agent.cli
      const probe = cli?.command === 'aider' ? { ...agent, cli: { ...cli, args: [...cli.args, '--no-git'] } } : agent
      const result = await runAgent({
        agent: probe, model: agent.model, cwd: dir, mode: 'plan',
        onlyProvider: true,
        prompt: 'Es una prueba de conexión. No uses herramientas. Responde solo con esta frase: ' + PROBE_PHRASE,
        signal: AbortSignal.timeout(45_000)
      })
      // Solo la respuesta final: sin la cabecera de su programa ni su razonamiento (probeReply.ts).
      const reply = cleanProbeReply(result.text).slice(0, 300) || (result.text.trim() ? tr('Ha respondido (solo con su razonamiento, sin la frase).') : '')
      if (result.ok && reply) {
        noteAgentCheck(agent.id, true)
        return { ok: true, reply }
      }
      const error = result.errorMessage?.trim() || (result.ok ? tr('Respondió sin texto.') : tr('No respondió a tiempo.'))
      noteAgentCheck(agent.id, false, result.errorKind, error)
      return { ok: false, error: error.slice(0, 400), kind: result.errorKind }
    } catch {
      return { ok: false, error: tr('No respondió a tiempo.') }
    } finally {
      if (dir) await fsp.rm(dir, { recursive: true, force: true })
    }
  }
  // Paso a paso (diagnostics.ts): su programa → internet → cuenta o clave → responde.
  const diagDeps: DiagDeps = {
    presence: (agent) => checkAgentPresence(agent, true),
    online: async () => {
      try {
        await fetch(CLOUD_PORTAL, { method: 'HEAD', signal: AbortSignal.timeout(8000) })
        return true
      } catch {
        return false
      }
    },
    probe: probeAgent,
    isLocal: (agent) => isLocalProvider(agent.provider)
  }
  // `lang`: el idioma de la ventana que pide la prueba (el motor guarda uno solo para toda la cuenta).
  const checkAgentNow = (id: unknown, lang?: unknown): Promise<AgentCheckResult> => inLang(lang, () => checkAgentIn(id))
  const checkAgentIn = async (id: unknown): Promise<AgentCheckResult> => {
    const agent = typeof id === 'string' ? getConfig().agents.find((item) => item.id === id && !item.isSubagent) : undefined
    if (!agent) return { ok: false, error: tr('Ese agente no está en tu equipo.') }
    if (checking.has(agent.id)) return { ok: false, error: tr('Ya lo estamos probando. Espera unos segundos.') }
    checking.add(agent.id)
    try {
      const d = await diagnoseAgent(agent, diagDeps)
      const failed = d.steps.find((x) => x.ok === false)
      const reply = d.ok ? d.steps.find((x) => x.id === 'reply')?.detail?.replace(/^«|»$/g, '') : undefined
      return { ok: d.ok, ...(reply ? { reply } : {}), ...(failed ? { error: failed.detail || failed.label, stuckAt: d.stuckAt } : {}), steps: d.steps }
    } finally {
      checking.delete(agent.id)
    }
  }
  handle('checkAgent', checkAgentNow)
  // «Probar paso a paso» de Reportar un problema: internet y todos los agentes activos, con el informe sin claves.
  let diagnosing: Promise<DiagnosisResult> | null = null
  handle('diagnose', (where: unknown) => {
    const session = problemSession(problemDeps, where && typeof where === 'object' ? (where as ProblemWhere) : undefined)
    diagnosing ??= (async () => {
      const internet = await diagDeps.online()
      const agents = getConfig().agents.filter((a) => a.enabled && !a.isSubagent && !checking.has(a.id)).slice(0, 30)
      for (const a of agents) checking.add(a.id)
      try {
        const list = await diagnoseAll(agents, diagDeps)
        const d = problemDetails(problemDeps)
        const head = [`kywai ${d.version} · ${d.where} · ${d.language}`, sessionTag(session), d.system, `${tr('Conexión a internet')}: ${internet ? '✓' : '✗'}`]
        return { internet, agents: list, report: diagnosisReport(head, list) }
      } finally {
        for (const a of agents) checking.delete(a.id)
      }
    })().finally(() => {
      diagnosing = null
    })
    return diagnosing
  })
  if (CLOUD) registerCloudSpace({ providerKeyId, saveProviders, toolId, checkAgentNow })
  handle('setupDetect', () => detectTools())
  // Instalar, iniciar sesión y las claves: `desk`, la ventana de este equipo (sin
  // esto, la app decía «conéctalo desde la app de ese equipo» estando en ella). Nunca un móvil, la web ni un proxy.
  desk('setupInstall', async (id: unknown) => {
    const r = await installTool(toolId(id))
    if (r.ok) await refreshPresence()
    return r
  })
  desk('setupLogin', (id: unknown) => openLogin(toolId(id)))
  handle('setupAuth', (id: unknown) => checkAuth(toolId(id)))
  handle('setupGeminiKey', async (key: unknown, agentId?: unknown) => {
    // Con agentId, la clave de una «otra cuenta» de Gemini (va a su carpeta).
    const r = await saveGeminiKey(typeof key === 'string' ? key : '', typeof agentId === 'string' && agentId ? agentId : undefined)
    // Con la clave nueva, Gemini (y sus becarios) vuelven a estar disponibles sin esperar.
    if (r.ok) unblockProvider('gemini')
    return r
  })
  // Igual que la clave: el proveedor de Hermes solo se cambia desde la app de escritorio del servidor (en la nube, también
  // desde la app conectada al espacio: ver connectHermesEndpoint en el bloque de la nube).
  desk('connectHermesEndpoint', (agentId: unknown, kind: unknown, url: unknown, key: unknown) => connectHermesEndpoint(agentId, kind, url, key))
  // OmniRoute en este equipo (instalarlo, ponerle contraseña y encenderlo): solo desde la app de escritorio, como instalar.
  desk('omniRouteState', () => omniRouteState())
  desk('prepareOmniRoute', () => prepareOmniRoute())
  // «Otra dirección» compatible con OpenAI (Qwen Code, Aider, Goose, gptme): como la clave, solo desde la app del
  // servidor. En kywai cloud lo hace el espacio con los mismos nombres (webMethods, más abajo).
  desk('agentEndpointModels', async (agentId: unknown, base: unknown, key: unknown) => {
    const agent = getConfig().agents.find((a) => a.id === agentId)
    if (!agent || typeof base !== 'string') throw new Error(tr('Datos no válidos'))
    const typed = typeof key === 'string' ? key.trim() : ''
    // La clave guardada solo vuelve a su misma dirección: nunca se manda a otra que se esté probando.
    return endpointModels(base, typed || providerKeyFor(agent, agent.id, normalizeEndpoint(base) ?? '', keys()))
  })
  desk('setAgentEndpoint', async (agentId: unknown, base: unknown, key: unknown, model: unknown) => {
    const cfg = getConfig()
    const agent = cfg.agents.find((a) => a.id === agentId)
    const preset = agent?.cli?.presetId ?? (typeof agentId === 'string' ? agentId : '')
    if (!agent?.cli || !endpointAgent(preset) || typeof base !== 'string' || typeof model !== 'string') throw new Error(tr('Datos no válidos'))
    const typed = typeof key === 'string' ? key.trim() : ''
    await saveProviders(agent, connectProvider(agent, agent.id, { base, key: typed, model }, keys()))
  })
  // «Uso y modelos» → «Proveedores»: solo desde la app de este equipo, porque también escribe claves.
  desk('changeAgentProvider', async (agentId: unknown, change: unknown) => {
    const agent = getConfig().agents.find((a) => a.id === agentId)
    if (!agent) throw new Error(tr('Agente no válido'))
    await saveProviders(agent, changeProvider(agent, agent.id, change as AgentProviderChange, keys()))
  })
  // La clave de API de un agente solo se escribe desde la app de escritorio del servidor (no por web ni por móvil).
  desk('setAgentKey', async (agentId: unknown, key: unknown) => {
    if (typeof agentId !== 'string' || typeof key !== 'string') throw new Error(tr('Datos no válidos'))
    const r = await saveAgentKey(agentId, key)
    await refreshPresence()
    return r
  })
  // «Modelos» → «Claves»: qué agentes tienen clave guardada (solo sus ids, nunca la clave) y comprobar una nueva.
  desk('savedAgentKeys', () => getConfig().agents.filter((a) => !a.isSubagent && !!agentKey(a.id)).map((a) => a.id))
  desk('tryProviderKey', (id: unknown, key: unknown, base?: unknown) => tryProviderKey(id, key, base))
  handle('setAgentsEnabled', async (ids: unknown) => {
    if (!Array.isArray(ids) || ids.some((x) => typeof x !== 'string')) throw new Error(tr('Lista de agentes no válida'))
    setAgentsEnabled(ids as AgentId[])
    emit({ kind: 'config.updated', config: getConfig() })
    recomputeQuotas()
    await refreshPresence()
  })
  // Agentes que el usuario añade o quita, y cuál coordina (la lista de agentes es suya, no solo la de fábrica).
  handle('addAgent', async (input: unknown) => {
    if (!input || typeof input !== 'object') throw new Error(tr('Datos no válidos'))
    const before = new Set(getConfig().agents.map((a) => a.id))
    const cfg = addAgent(input as AddAgentInput)
    emit({ kind: 'config.updated', config: cfg })
    recomputeQuotas()
    await refreshPresence()
    if (CLOUD) for (const a of cfg.agents) if (!before.has(a.id) && a.cli) cloudEnsureProgram(a.id)
    return cfg
  })
  handle('removeAgent', async (agentId: unknown) => {
    if (typeof agentId !== 'string') throw new Error(tr('Agente no válido'))
    const forget = cloudForgetProgram(agentId)
    const gone = getConfig().agents.find((a) => a.id === agentId)
    const cfg = removeAgent(agentId)
    if (gone) forgetProviders(gone, providerKeyId(gone.id), keys())
    forget()
    emit({ kind: 'config.updated', config: cfg })
    emit({ kind: 'agent.removed', agentId })
    recomputeQuotas()
    await refreshPresence()
    return cfg
  })
  // Los agentes también pueden cambiar Mis agentes y Ajustes (kywaiControl.ts): lo mismo que hacen estos botones.
  setKywaiHost({
    removeAgent: async (id) => {
      const forget = cloudForgetProgram(id)
      const gone = getConfig().agents.find((a) => a.id === id)
      const cfg = removeAgent(id)
      if (gone) forgetProviders(gone, providerKeyId(gone.id), keys())
      forget()
      emit({ kind: 'config.updated', config: cfg })
      emit({ kind: 'agent.removed', agentId: id })
      recomputeQuotas()
      await refreshPresence()
    },
    setAgentEnabled: async (id, enabled) => {
      const ids = getConfig().agents.filter((a) => (a.id === id ? enabled : a.enabled)).map((a) => a.id)
      setAgentsEnabled(ids)
      emit({ kind: 'config.updated', config: getConfig() })
      recomputeQuotas()
      await refreshPresence()
    },
    setCoordinator: async (id) => {
      emit({ kind: 'config.updated', config: setCoordinator(id) })
    },
    setSetting: async (key, value) => {
      if (key === 'idioma') setLanguage(value as Lang)
      else if (key === 'tema') setUiTheme(String(value))
      else if (key === 'agentes_a_la_vez') setParallel(null, Number(value))
      else if (key === 'permisos_agentes') setAgentAccess(value as AgentAccess)
      else if (key === 'visto_bueno_planes') setPlanApproval(value === true)
      emit({ kind: 'config.updated', config: getConfig() })
      if (key === 'agentes_a_la_vez') schedule()
    }
  })
  handle('setCoordinator', (agentId: unknown) => {
    if (typeof agentId !== 'string') throw new Error(tr('Agente no válido'))
    const cfg = setCoordinator(agentId)
    emit({ kind: 'config.updated', config: cfg })
    return cfg
  })
  handle('setupFinish', () => {
    finishSetup()
    emit({ kind: 'config.updated', config: getConfig() })
  })
  // ---- Actualizaciones desde GitHub (también desde el móvil, por el acceso web) ----
  handle('checkForUpdates', () => CLOUD
    ? { cloud: { version: app.getVersion() }, canUpdate: false, commits: [], reason: '' }
    : checkForUpdates())
  // En kywai Cloud lo dice el servidor: deja un aviso en la carpeta de datos cuando hay una versión nueva esperando a que
  // este espacio esté libre (ver cloudBusy.ts).
  handle('updatePending', () => CLOUD ? readPending(app.getPath('userData')) : updatePending())
  // El canal Estable/Beta era de la app 1.x: null para la interfaz y los móviles que todavía lo preguntan.
  handle('getUpdateChannel', () => null)
  handle('setUpdateChannel', () => null)
  // Sello «Verificado» del catálogo: qué agentes contestaron anoche una consulta real (lo publica kywai cloud).
  handle('getVerifiedAgents', () => verifiedSeal())
  // ---- Reiniciar (por si se queda pillada; también desde el navegador) ----
  handle('restartApp', () => {
    setTimeout(() => {
      app.relaunch()
      // Cierre ordenado (se guardan los proyectos); si algo lo impide, se fuerza a los 8 s.
      app.quit()
      setTimeout(() => app.exit(0), 8000).unref()
    }, 400)
  })
  // ---- Pasar esta self host a kywai Cloud: también solo desde la ventana de este equipo ----
  if (!CLOUD) registerMoveToCloud()
  // kywai 2.0 con tu espacio de la nube en la ventana: este PC se enlaza solo para «Manos libres» (puenteNucleo.ts).
  if (!CLOUD) {
    webMethods.set('equipoEnlazar', (origin: unknown, pass: unknown) => equipoEnlazar(origin, pass))
    webMethods.set('equipoOlvidar', () => equipoOlvidar())
    // «Usar los modelos de este ordenador»: lo pide la página de tu espacio y contesta la ventana (lib.rs, `/modelos`).
    webMethods.set('equipoModelos', (on: unknown, origin: unknown, pass: unknown) => equipoModelos(on, origin, pass))
    // La ventana de Rust al pulsar la mano (o al pararla): el logo «te escucho» encima de la pantalla y, con tu espacio
    // de la nube abierto, enlazar este PC si aún no lo está.
    webMethods.set('equipoManos', async (on: unknown, origin: unknown, pass: unknown) => {
      screenListening(on === true)
      // El ratón, el teclado y las capturas de este PC: abiertos y preparados mientras la mano está encendida, y se
      // cierran al apagarla (17 dic 2026).
      if (on === true) {
        warmPowershell()
        // Dexter listo antes del primer clic (si no, ese clic va por las coordenadas).
        warmDexter()
      } else {
        clearControls()
        stopDexter()
        stopPowershell()
      }
      if (on === true && typeof origin === 'string' && origin) return equipoEnlazar(origin, pass)
      return 'ok'
    })
    startPuenteNucleo()
  }
  // La copia de seguridad, en todas: self host, cliente, navegador y kywai Cloud.
  registerBackup()
  // ---- Dictado (también desde el móvil: el audio se sube al equipo y se transcribe aquí) ----
  handle('transcribeAudio', (path: unknown, language?: unknown) => transcribeAudio(path, language))
  handle('corregirTexto', (input: unknown) => corregirTexto(input, (p) => quickAsk(p)))
  handle('interpretarVoz', (input: unknown) => interpretarVoz(input, (p) => quickAsk(p, undefined, INTERPRETAR_MS)))
  handle('sendVoiceNote', (input: VoiceNoteInput) => {
    if (!input || typeof input !== 'object') throw new Error(tr('Mensaje no válido'))
    const { conversationId, ...rest } = input
    if (!store.isValidProjectId(rest.projectId)) throw new Error(tr('Proyecto no válido'))
    // En otra conversación, se queda en ella mientras se pasa a texto y se manda (hasta que acaba todo).
    let reply: { messageId: string } | undefined
    return conversations
      .inConversation(rest.projectId, chatTarget(conversationId), () => new Promise<void>((done) => (reply = sendVoiceNote(rest, (work) => void work.finally(done)))))
      .then(() => reply!)
  })
  // En kywai Cloud, «Actualizar ahora» se apunta para el servidor: cambia este espacio en un par de minutos aunque haya
  // trabajo en marcha (lo que estaba a medias sigue solo al volver).
  handle('applyUpdate', (setAside?: unknown) => {
    if (!CLOUD) return applyUpdate(setAside === true)
    return requestUpdateNow().pending ? '' : tr('Tu espacio ya tiene la última versión.')
  })
  // La interfaz de kywai Cloud avisa de que alguien la usa (como mucho una vez por minuto): así no se actualiza el espacio
  // mientras escribes o hablas por voz.
  handle('cloudActivity', (input?: unknown) => {
    if (CLOUD) noteActivity(input && typeof input === 'object' ? (input as { voice?: unknown; tz?: unknown }) : {})
  })
  handle('getWhatsNew', () => getWhatsNew())
  handle('markWhatsNewSeen', () => markWhatsNewSeen())
  // Para la web, el cliente de escritorio y Órbita: las novedades de la versión de este servidor.
  handle('latestWhatsNew', () => latestWhatsNew())
  // Qué equipo es este (el cliente de escritorio lo muestra: su interfaz es la de este servidor).
  handle('getHostInfo', () => ({ name: getConfig().serverName || hostname().replace(/\.local$/i, ''), platform: process.platform }))
  desk('getWebAccess', () => currentWebAccess())
  // Solo en el Mac: código corto para emparejar la app del móvil.
  desk('mobilePairingPin', () => mobilePairingPin())
  desk('getAccessLog', (limit: unknown) => accessLog().read(typeof limit === 'number' && limit > 0 ? Math.min(limit, 500) : 100))
  // Dispositivos emparejados: solo se ven y se gestionan desde este equipo (nunca por la API remota).
  desk('listDevices', () => devices().list())
  desk('revokeDevice', (id: unknown) => {
    if (typeof id !== 'string') throw new Error(tr('Dispositivo no válido'))
    if (!revokeMobileDevice(id) && !devices().revoke(id)) throw new Error(tr('Ese dispositivo ya no está en la lista'))
  })
  desk('forgetDevice', (id: unknown) => {
    if (typeof id !== 'string') throw new Error(tr('Dispositivo no válido'))
    revokeMobileDevice(id)
    devices().revoke(id)
    devices().forget(id)
  })
  // Desde el navegador por http:// (sin micrófono): enlace a la versión HTTPS. La de Tailscale Serve si está
  // activa (certificado válido); si no, la propia de kywai en el puerto siguiente (avisa la primera vez).
  handle('getHttpsLink', async (host?: unknown) => {
    const w = getConfig().webAccess
    if (!w.enabled) return null
    const t = `/?t=${encodeURIComponent(w.token)}`
    const info = await httpsInfo(w.port).catch(() => null)
    if (info?.active && info.url) return { url: `${info.url}${t}`, selfSigned: false }
    const port = webHttpsPort()
    // La misma dirección con la que entró el navegador (IP o nombre), o la IP de Tailscale.
    const h = typeof host === 'string' && /^[a-z0-9.-]{1,253}$/i.test(host) ? host : tailscaleIPv4()
    return port && h ? { url: `https://${h}:${port}${t}`, selfSigned: true } : null
  })
  desk('setWebAccess', async (input: SetWebAccessInput) => {
    if (!input || typeof input !== 'object') throw new Error(tr('Datos no válidos'))
    if (typeof input.openAtLogin === 'boolean') ponerAbrirAlIniciar(input.openAtLogin)
    if (typeof input.restrictClients === 'boolean') {
      setRestrictClients(input.restrictClients)
      return currentWebAccess()
    }
    if (typeof input.https === 'boolean') {
      const port = getConfig().webAccess.port
      return currentWebAccess(input.https ? await enableHttps(port) : await disableHttps(port))
    }
    // kywai 2.0: la ventana de Tauri es el propio acceso web; apagarlo dejaría la app en blanco.
    if (input.enabled === false) throw new Error(tr('En kywai 2.0 el acceso no se apaga: la ventana de kywai lo usa. Para cortar el paso a los demás, genera un código nuevo.'))
    if (typeof input.enabled === 'boolean' || input.regenerateToken) {
      setWebAccessConfig(typeof input.enabled === 'boolean' ? input.enabled : undefined, input.regenerateToken === true, newWebToken)
      // Un código nuevo anula todos los tokens: que la lista no los siga mostrando como vigentes.
      if (input.regenerateToken === true) for (const d of devices().list()) devices().revoke(d.id)
      // Sin pantalla el código vive en su archivo: que no se quede con el anterior.
      if (input.regenerateToken === true) writeAccessFile(join(app.getPath('userData'), ACCESS_FILE), getConfig().webAccess.token)
      try {
        return await applyWebAccess()
      } catch (e) {
        // Puerto ocupado u otro fallo: se deja apagado y se explica.
        setWebAccessConfig(false, false, newWebToken)
        await applyWebAccess()
        throw new Error(tr('No se pudo abrir el acceso web: {message}', { message: (e as Error).message }))
      }
    }
    return currentWebAccess()
  })
  // Lo que pesa cada adjunto pendiente (para las gotas junto al cuadro de escribir). Solo el tamaño, nada del contenido.
  handle('fileSizes', async (paths: unknown) => {
    if (!Array.isArray(paths)) return []
    return Promise.all(
      paths.slice(0, 100).map(async (p) => {
        if (typeof p !== 'string' || !isAbsolute(p)) return null
        try {
          const s = await fsp.stat(p)
          return s.isFile() ? s.size : null
        } catch {
          return null
        }
      })
    )
  })

  // ---- Modelos por dificultad ----
  handle('listModelOptions', (agentId: unknown) => {
    const a = getConfig().agents.find((x) => x.id === agentId)
    // Hermes con tu suscripción y sin la lista de tu cuenta (se conectó con una versión anterior): se le pregunta una
    // vez en segundo plano; mientras, su catálogo de respaldo.
    const p = a?.provider === 'hermes' ? hermesSubscriptionProvider(a) : undefined
    if (a && (p === 'anthropic' || p === 'openai-codex') && !hermesModelsFor(a.id, p).length && !hermesModelsAsked.has(a.id)) {
      hermesModelsAsked.add(a.id)
      void refreshHermesAccountModels(a.id, p, a.model).catch(() => undefined)
    }
    if (a?.provider === 'claude') return claudeModelOptions(a)
    return a ? modelOptions(a) : []
  })
  handle('setAgentModels', (input: SetAgentModelsInput) => {
    if (!input || typeof input !== 'object') throw new Error(tr('Datos no válidos'))
    setAgentModels(input)
    emit({ kind: 'config.updated', config: getConfig() })
  })

  // Desde un cliente o el navegador: la carpeta se elige en el explorador del servidor y llega aquí.
  handle('setProjectFolder', (projectId: unknown, dir: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    const abs = normalizePath(dir)
    if (!abs) throw new Error(tr('Ruta no válida'))
    if (getConfig().webAccess.restrictClients && !withinAny(abs, projectFolders())) {
      throw new Error(tr('Este servidor limita a los clientes a las carpetas de los proyectos'))
    }
    const summary = store.setWorkDir(projectId, abs)
    accessLog().append({ device: 'Interfaz remota o local', action: 'folder', path: abs, note: tr('carpeta de trabajo del proyecto {name}', { name: summary.name }) })
    return summary
  })
  handle('clearProjectFolder', (projectId: unknown) => {
    if (!store.isValidProjectId(projectId)) throw new Error(tr('Proyecto no válido'))
    return store.setWorkDir(projectId, null)
  })
}

/**
 * El acceso web se enciende siempre: es por donde entran la ventana de Tauri, el navegador y los dispositivos. El código
 * de acceso se deja en un archivo de la carpeta de datos, nunca en el registro.
 */
async function abrirAcceso(): Promise<void> {
  setExtraBind(bindHost())
  const puerto = puertoPedido()
  if (puerto) getConfig().webAccess.port = puerto
  const w = setWebAccessConfig(true, false, newWebToken)
  const file = join(app.getPath('userData'), ACCESS_FILE)
  writeAccessFile(file, w.token)
  startCloudSpaceToken()
  await applyWebAccess()
  console.log(`[cowork] acceso web en el puerto ${w.port}; el código de acceso está en ${file}`)
}

async function boot(): Promise<void> {
  // Antes de buscar los CLIs: el PATH actual del sistema (en macOS, el de la terminal del usuario).
  await refreshPath()
  if (CLOUD) {
    await placeCloudMoves()
    await placeLoadedBackup().catch((e) => console.error('[cowork] no se pudo colocar la copia de seguridad cargada', e))
  } else {
    // Una copia de seguridad que se cargó antes de reiniciar: se coloca antes de leer ajustes y proyectos.
    await placeLoadedBackup().catch((e) => console.error('[cowork] no se pudo colocar la copia de seguridad cargada', e))
  }
  const cfg = loadConfig()
  if (CLOUD) adoptCloudKeys(cfg.agents.map((a) => a.id))
  // Los modelos que deja la cuenta de cada Hermes se guardan junto a su sesión, así no se pierden al reiniciar.
  setHermesModelsFile(join(hermesHome(), 'kywai-modelos.json'))
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initQuota(cfg.workspaceRoot, getConfig, allAgents)
  // Hermes con el OmniRoute de este equipo: su cuota es la de las suscripciones conectadas allí, y se la pregunta a él.
  setOmniRouteQuotaReader({
    inUse: () => teamUsesLocalOmniRoute(allAgents()),
    read: () => {
      const hermes = allAgents().find((a) => a.provider === 'hermes' && a.enabled && !a.isSubagent && a.modelProvider === HERMES_ENDPOINT_NAMES.omniroute)
      return readOmniRouteQuota({ origin: OMNIROUTE_ORIGIN, password: panelPassword(), model: hermes?.model, headers: CLOUD ? spaceApiHeaders : undefined })
    }
  })
  // El Agente kywai: su «cuota» son los créditos kywai que le quedan a quien lo usa (el portal de Mi cuenta).
  setKywaiCreditsReader(() => kywaiCredits(0, creditsPortal(portalFrom(mcpRegistry()?.get(CONNECTED_APPS_ID)))))
  // El Agente kywai en la app del equipo: llega al modelo con la cuenta kywai enlazada (la misma de Apps conectadas).
  setKywaiLinkedAccount(() => portalFrom(mcpRegistry()?.get(CONNECTED_APPS_ID)))
  initUsageLog(cfg.workspaceRoot)
  initChatSummaries(cfg.workspaceRoot)
  initHealthLog(cfg.workspaceRoot)
  initRunJournal(cfg.workspaceRoot)
  initAgentSessions(cfg.workspaceRoot)
  initDondeMirar(cfg.workspaceRoot)
  initKywaiAlterZero(cfg.workspaceRoot)
  initImports(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  // Un programa de fondo que lleva 10 min callado sale en «Te necesita» (longJob.ts).
  watchLongJobs()
  initShares(cfg.workspaceRoot)
  setShareBase(shareBaseUrl)
  initSidebarOrder(cfg.workspaceRoot)
  initSkills(cfg.workspaceRoot)
  initPonytail(cfg.workspaceRoot)
  initVoz(cfg.workspaceRoot)
  if (!CLOUD)
    startReposo({
      quieto: () => !!espacioDeLaApp() && !hayVentanaAbierta() && liveRunCount() === 0 && liveJobs().length === 0,
      // El OmniRoute que encendió kywai se apaga, y vuelve al volver.
      alDormir: () => {
        stopOmniRoute()
        cuandoDespierte(() => void autoStartOmniRoute())
      }
    })
  // WordCraft (Word y PDF para los agentes, wordcraft.ts) también viene de serie: se baja solo si falta.
  setTimeout(() => cuandoDespierte(() => void autoInstallWordcraft().catch(() => undefined)), 60_000)
  // Los navegadores de los agentes también vienen de serie: Blood Browser por defecto (blood.ts), Obscura de respaldo
  // para leer (obscura.ts) y agent-browser, con Chrome, para recorrer (agentBrowser.ts). Al final, Agent Reach (agentReach/). Se instalan solos si faltan, uno detrás de otro (no puede haber dos instalaciones a la vez).
  setTimeout(() => cuandoDespierte(() => void autoInstallBlood().catch(() => false).then(() => autoInstallObscura()).catch(() => false).then(() => autoInstallAgentBrowser()).catch(() => false).then(() => autoInstallReach()).catch(() => undefined)), 75_000)
  // Las habilidades del paquete «kywai default skills» se descargan solas la primera vez (y las nuevas que se añadan).
  setTimeout(() => cuandoDespierte(() => void seedSkillPack(skillsDir()).catch(() => undefined)), 30_000)
  initExtensions(new McpRegistry(join(app.getPath('userData'), 'mcp-servers.json'), systemCipher))
  // Las apps directas: su servidor local cambia de puerto y de llave en cada arranque.
  void appsDirectas.registrar().catch((e: unknown) => console.warn('[cowork] apps directas:', (e as Error).message))
  // «Webs como API» (solo kywai Cloud): sus ajustes y su carpeta de API Anything viven en los datos de este espacio.
  initWebApi(app.getPath('userData'))
  // Lightpanda se cambió por Obscura (20 nov 2026): quien lo tenía encendido lo sigue teniendo, ahora con Obscura.
  const lightpandaAgents = replaceLightpanda()
  if (lightpandaAgents?.length) {
    setTimeout(() => {
      void (async () => {
        if (!(await detectObscura())) await installTool('obscura').catch(() => undefined)
        await setMcpAgents('obscura', lightpandaAgents).catch(() => undefined)
      })()
    }, 30_000)
  }
  // Apps conectadas por la cuenta kywai: al arrancar y cada 15 min se lee qué apps conectó la persona en Mi cuenta.
  if (process.env['KYWAI_CLOUD'] !== '1') {
    const refreshApps = (): void => void (!enReposo() && kywaiApps().status().linked ? kywaiApps().refresh().catch(() => undefined) : undefined)
    setTimeout(refreshApps, 20_000)
    setInterval(refreshApps, 15 * 60_000).unref()
  }
  startCloudPlan()
  initPlugins(app.getPath('userData'))
  initTemplates(app.getPath('userData'), { isProject: (id) => store.isValidProjectId(id) && store.listProjects().some((p) => p.id === id) })
  initMods(app.getPath('userData'), {
    project: (id) => {
      try {
        const p = store.getProject(id).project
        return { name: p.name, dir: store.workRoot(id) }
      } catch {
        return null
      }
    }
  })
  void startCoworkMcp(cfg.workspaceRoot)
  // Salidas recortadas y aviso de bucle (Claude Code con sus ganchos; Hermes con un plugin), v1.30.42–43.
  // Reglas de comandos (motor en Rust, rust/reglas-comandos): antes que el recorte, que lleva su gancho en los mismos ajustes.
  installCommandRules(cfg.workspaceRoot, cfg.commandRules)
  useRustHooks(rustHooks())
  if (!reglasBinary()) console.warn('[reglas] no está kywai-reglas: los comandos de los agentes no pasan por las reglas (npm run reglas)')
  // La frontera de secretos (agents/frontera.ts): antes de escribir los ajustes de Claude, que la llevan.
  setKywaiDataDirs(app.getPath('userData'), defaultWorkspaceRoot())
  // …y lo mismo para lo que piden los clientes: archivos del disco, adjuntos y archivos de un proyecto (rutasPrivadas.ts).
  setRutasPrivadas({ data: app.getPath('userData'), workspaces: [defaultWorkspaceRoot(), cfg.workspaceRoot], otras: [join(homedir(), '.kywai-mudanza')] })
  installSqueeze(cfg.workspaceRoot, undefined, commandRulesHook())
  installHermesAhorro(squeezeScript(), squeezeFolder())
  // El botón «Abrir Compartir pantalla» de los avisos de permisos: solo tiene sentido con el servidor en un Mac.
  if (process.platform === 'darwin') setScreenShareUrl(() => {
    const ip = tailscaleIPv4()
    return ip ? `vnc://${ip}` : null
  })
  // Lo que quedó en las carpetas de los proyectos si la app se cerró a mitad de una tarea.
  recoverCliMcp(app.getPath('userData'))
  initTaskTraces(cfg.workspaceRoot)
  initPermissionLog(cfg.workspaceRoot)
  // Marcas de rutinas que quedaron de una sesión cerrada a mitad (agents/guardaMain.ts).
  limpiarMarcas()
  setIsolateCommands(cfg.aislarComandos === true)
  // Ventanas de permisos de macOS que la app o sus agentes dejan pendientes en la pantalla del Mac (para avisar al móvil).
  // Cada ventana de permisos de macOS pendiente en la pantalla del servidor sale en «Te necesita» (y en el móvil).
  onMacPermissionPrompt((p) => notifyMacPermission(p))
  startMacPermissionWatch()
  // «Tu ordenador»: el control avanzado (Cua Driver) se descarga en segundo plano para que la primera tarea no espere.
  if (!CLOUD) setTimeout(() => cuandoDespierte(prefetchCua), 60_000).unref?.()
  if (!CLOUD) setTimeout(() => cuandoDespierte(prefetchAd), 75_000).unref?.()
  // Las claves de API de los agentes conectados salen de este equipo (cifradas) y solo van al suyo.
  setAgentKeyResolver(agentKey)
  // En la app: Claude Code y Codex con la clave que se les guardó en «Configura» (si no, usan la sesión de su cuenta).
  if (!CLOUD) setCloudCredentials(builtinKeyEnv)
  // Mientras haya trabajo en marcha el equipo no se suspende (en la nube no hace falta).
  if (!CLOUD)
    despierto = startDespierto({
      trabajando: () => workingNow() || turnoNoche?.velando() === true,
      permitido: () => getConfig().sinDormir !== false,
      bloqueo: { start: () => powerSaveBlocker.start('prevent-app-suspension'), stop: (id) => powerSaveBlocker.stop(id) }
    })
  // Los programas de los agentes, al día (en la nube los pone la imagen del espacio).
  if (!CLOUD)
    startAgentesAlDia(app.getPath('userData'), {
      permitido: () => getConfig().agentesAlDia !== false && !enReposo(),
      trabajando: () => workingNow() || liveJobs().length > 0,
      paquetes: agentPackages,
      anticuados: npmOutdated,
      codex: codexOutdated,
      instalar: (p) => {
        // Los que esperan en caliente tienen abierto el programa viejo: se cierran y vuelven solos con el nuevo.
        for (const a of getConfig().agents) {
          stopWarm(a.id)
          stopCodexWarm(a.id)
          stopCliWarm(a.id)
        }
        return updateAgentProgram(p)
      },
      hecho: (puestos) => console.log(`[agentes al día] ${puestos.map((p) => `${p.paquete} ${p.actual} → ${p.nueva}`).join(', ')}`)
    })
  if (CLOUD) {
    startCloudRuntime()
  } else {
    // Hermes trabaja con el OmniRoute de este equipo: se enciende ya, en segundo plano (si no estaba abierto).
    setTimeout(() => cuandoDespierte(() => void autoStartOmniRoute()), 8_000)
  }
  if (CLOUD) startCloudAgents()
  // «Otras cuentas» de Claude, Codex y Gemini: cada una con su carpeta de sesión aquí (src/main/agents/accounts.ts).
  setAccountsRoot(join(app.getPath('userData'), 'cuentas'))
  // La dirección de Colibri que se eligió en el indicador Local (sin ella, la de su instalación).
  setColibriUrlSource(() => getConfig().colibriUrl)
  setFsAccess({
    // Por defecto los clientes ven todo el disco (eres tú desde otro sitio); con el interruptor, solo los proyectos.
    allowedRoots: () => (getConfig().webAccess.restrictClients ? projectFolders() : null),
    projects: () => store.listProjects().map((p) => ({ name: p.name, dir: p.workDir || p.dir })),
    log: (entry) => accessLog().append(entry),
    trash: (path) => shell.trashItem(path)
  })
  registerIpc()
  // Lo que el coordinador sabe de este equipo: dónde está el código de kywai y las direcciones del acceso web.
  setGuideEnv({
    codeDir: sourceDir(),
    ...(CLOUD ? { cloudProfile: join(app.getPath('userData'), 'perfil-cloud.json'), manual: join(app.getAppPath(), 'MANUAL.md') } : { profile: join(app.getPath('userData'), 'perfil-cloud.json') }),
    webUrls: () => {
      const w = getConfig().webAccess
      if (!w.enabled) return []
      const info = webAccessInfo(true, w.port, w.token)
      return [...info.urls, ...(info.secureUrl ? [tr('{secureUrl} (con micrófono)', { secureUrl: info.secureUrl })] : [])]
    }
  })
  initOrchestrator()
  // «Te necesita» sin repetidos ni restos de hace días (inbox.ts).
  limpiarInbox(conversations.findConversationOfRun)
  startInboxCleanup()
  // Unos días antes de que caduque la sesión de un agente, lo dice «Te necesita».
  startLoginEndWatch({
    agents: () => getConfig().agents,
    endOf: claudeLoginEnd,
    login: (a) => openLogin(parseSetupToolId(a.accountId ? `account:${a.id}` : a.provider)),
    paused: enReposo
  })
  for (const id of proyectosPorLimpiar()) limpiarChatsBorrados(id)
  // Rutinas: lanzan peticiones solas (a su hora, por webhook o al cambiar archivos) como si las escribieras tú.
  // Avisos de las rutinas en «Te necesita»: pasar a actuar o reactivar (la clave lleva el proyecto y la rutina).
  const routineOf = (key?: string): { projectId: string; id: string } | null => {
    const m = /^routine:(.+):([^:]+)$/.exec(key ?? '')
    return m ? { projectId: m[1]!, id: m[2]! } : null
  }
  onInboxAction('routine-act', (i) => {
    const r = routineOf(i.key)
    if (!r) return tr('No encuentro esa rutina')
    stopObserving(r.projectId, r.id)
    return tr('Listo: desde la próxima vez la rutina actúa')
  })
  onInboxAction('routine-enable', (i) => {
    const r = routineOf(i.key)
    if (!r) return tr('No encuentro esa rutina')
    updateRoutine(r.projectId, r.id, { enabled: true })
    return tr('Reactivada')
  })
  arrancaPocket()
  initCalendario({
    // La vista rápida del «Resumen del día» la redacta quien coordina (con su tiempo: es una vez al día).
    redactar: async (pedido) => {
      const r = await quickAsk(pedido, undefined, 90_000)
      return r.ok ? r.text : null
    },
    aPdf: (html, pdf) => htmlFileToPdf(html, pdf),
    nombreAgente: (id) => agentName(id)
  })
  initGoogleCalendario({ workspaceRoot: cfg.workspaceRoot, portal: connectors, avisar: (estado) => emit({ kind: 'googleCalendario.updated', estado }) })
  initRoutines({
    send: (input, routine) => sendMessage(input, { routine }),
    appEvents: () => appTriggers.events(),
    fingerprint: (url) => pageFingerprint(url),
    radar: mirarRadar,
    dropAppTrigger: (id) => appTriggers.drop(id),
    // El vigilante de mensajes recibe los avisos de la misma vuelta de un minuto (y mira cada 10 min las apps nuevas).
    otherAppEvents: {
      wants: () => {
        void vigilante().revisarApps().catch(() => undefined)
        return vigilante().quiereAvisos()
      },
      take: (events) => vigilante().recibir(events)
    },
    notify: (kind, projectId, r) =>
      addInbox(
        kind === 'propose-act'
          ? {
              kind: 'question',
              key: `routine:${projectId}:${r.id}`,
              projectId,
              title: tl('La rutina «{name}» acertó 3 veces seguidas observando. ¿La paso a actuar?', { name: r.name }),
              detail: tl('Hasta ahora solo contaba lo que haría, sin hacerlo. Mira sus últimas respuestas en el chat antes de decidir.'),
              actions: [
                { id: 'routine-act', label: tl('Pasar a actuar') },
                { id: 'dismiss', label: tl('Que siga observando') }
              ]
            }
          : kind === 'goal-done'
            ? {
                kind: 'done',
                key: `routine:${projectId}:${r.id}`,
                projectId,
                title: tl('Objetivo cumplido: «{name}»', { name: r.name }),
                detail: tl('Hermes dice que el objetivo ya está conseguido, así que el equipo deja de trabajar en él. Mira el último turno en el chat; si falta algo, reactívalo.'),
                actions: [
                  { id: 'routine-enable', label: tl('Reactivarlo') },
                  { id: 'dismiss', label: tl('Entendido') }
                ]
              }
            : {
              kind: 'failed',
              key: `routine:${projectId}:${r.id}`,
              projectId,
              title: tl('Pausé la rutina «{name}»: falló 3 veces seguidas', { name: r.name }),
              detail: tl('No se volverá a lanzar sola hasta que la reactives. Mira en Rutinas qué pasó en cada intento.'),
              actions: [
                { id: 'routine-enable', label: tl('Reactivarla') },
                { id: 'dismiss', label: tl('Entendido') }
              ]
            }
      ),
    runState,
    projectBusy: (projectId) => activeRunsFor(projectId).length > 0,
    webBases: () => {
      const w = getConfig().webAccess
      if (!w.enabled) return []
      const info = webAccessInfo(true, w.port, w.token)
      return [...info.urls, ...(info.secureUrl ? [info.secureUrl] : [])]
    }
  })
  // Telegram: si hay un bot guardado, escucha lo que le escribes y te contesta por allí (telegram.ts).
  telegram().start()
  // Si algo lleva más de 30 min en «Te necesita», una nota de voz por Telegram (waitingCall.ts).
  waitingCall = new WaitingCall({
    openInbox,
    canCall: () => telegram().canCall(),
    send: (text, voice) => telegram().notifyByVoice(text, voice),
    speak: (text, l, wav) => speakLine(text, l, wav),
    toOgg: wavToVoiceNote,
    dir: join(cfg.workspaceRoot, 'avisos-voz')
  })
  waitingCall.start()
  // WhatsApp: si está vinculado, vuelve a conectar con la sesión guardada (whatsapp.ts).
  whatsapp().start()
  // Slack: si hay una app guardada, abre su conexión Socket Mode (slack.ts).
  slack().start()
  // Teams: si entraste y elegiste un chat, lo mira cada pocos segundos (teams.ts).
  teams().start()
  // «/vigilar»: al terminar cada comprobación, el aviso de «Te necesita» si cambió lo que vigilas (webWatch.ts).
  initWebWatch()
  // Mejora continua: la rutina del repaso semanal (habilidades y lecciones), creada sola una vez (mejoraContinua.ts).
  try {
    ensureWeeklyReview()
  } catch (e) {
    console.warn('[mejora continua] no se pudo dejar la rutina del repaso:', (e as Error).message)
  }

  // Tablero: coge las tarjetas de «Por hacer» una tras otra y las envía al chat como si las escribieras tú.
  initBoard(app.getPath('userData'), {
    send: (input, routine) => sendMessage(input, { routine }),
    // De noche, cada tarjeta en su hilo: al terminar, sus cambios van a su rama y a su PR en borrador (hiloEntrega.ts).
    sendNight: (projectId, text, routine) => {
      const send = (input: SendMessageInput): Promise<{ runId: string }> => sendMessage(input, { routine: { ...routine, noche: true } })
      if (!hilosOn()) return send({ projectId, text, filePaths: [] })
      return openHilo({ projectId, title: text, brief: text, words: text, parentId: conversations.currentConversationId(projectId), by: 'usuario' }, send)
    },
    night: () => turnoNoche?.abierto() === true,
    runState,
    projectExists: (projectId) => store.isValidProjectId(projectId) && store.listProjects().some((p) => p.id === projectId)
  })
  turnoNoche = new TurnoNoche(join(app.getPath('userData'), 'turno-noche.json'), {
    ajustes: () => getConfig().turnoNoche ?? null,
    tarjetas: nightCards,
    cuotas: () => refreshQuotas({ codex: true, probe: true }),
    parar: ({ projectId, card }) => {
      if (!card.runId) return
      cancelRun(card.runId, 'noche')
      noteCard(projectId, card.id, tr('Parada al llegar al tope de cuota de la noche.'))
    },
    empezar: pumpAll,
    resumen: (r) => void addInbox(resumenDeNoche(r))
  })
  turnoNoche.start()
  resumenManana = new ResumenManana(join(app.getPath('userData'), 'resumen-manana.json'), {
    ajustes: () => getConfig().resumenManana ?? null,
    datos: datosDeResumen,
    avisar: (input) => {
      // Solo queda el último: el de ayer ya no dice nada nuevo.
      resolveInboxWhere((i) => !!i.key?.startsWith(CLAVE_RESUMEN), tr('Hay un resumen más nuevo'))
      addInbox(input)
    }
  })
  resumenManana.start()
  // Los pull requests que abre el equipo: si falla una comprobación, dice qué fue y ofrece arreglarlo (vigiaPr.ts).
  onInboxAction('pr-rojo-hacer', (i) => {
    const n = Number(/:(\d+)$/.exec(i.key ?? '')?.[1])
    return i.projectId && n && hacerArreglo(i.projectId, n) ? tr('Encargado: está en el Tablero') : tr('Ya no hace falta: el PR cambió desde este aviso')
  })
  startVigiaPr(app.getPath('userData'), {
    solo: () => getConfig().vigilarPr === true,
    carpeta: (projectId) => (store.isValidProjectId(projectId) && store.listProjects().some((p) => p.id === projectId) ? store.workRoot(projectId) : null),
    empezo: (projectId, runId) => runStartedAt(projectId, runId),
    otroLoLleva: (repo, number) => pilotoPr?.lleva({ repo, number }) ?? false,
    encargar: (projectId, text) => void boardCommand(projectId, { type: 'add', text }),
    preguntar: (projectId, pr) =>
      void addInbox({
        kind: 'message',
        key: `pr-rojo:${projectId}:${pr.number}`,
        projectId,
        title: pr.diagnostico.ajeno ? tl('GitHub no arrancó las comprobaciones del PR #{n}', { n: pr.number }) : tl('Fallan las comprobaciones del PR #{n}', { n: pr.number }),
        detail: [pr.title, ...lineasDeDiagnostico(pr.diagnostico)],
        actions: [...(pr.diagnostico.ajeno ? [] : [{ id: 'pr-rojo-hacer', label: tl('Hacerlo') }]), { id: 'open', label: tl('Ver el PR'), url: pr.url }, { id: 'dismiss', label: tl('Ahora no') }]
      }),
    yaNo: (projectId, n) => void resolveInboxWhere((i) => i.key === `pr-rojo:${projectId}:${n}`, tr('El PR cambió')),
    rendirse: (projectId, pr) =>
      void addInbox({
        kind: 'message',
        key: `vigia-pr:${projectId}:${pr.number}`,
        projectId,
        title: tl('El PR #{n} sigue fallando tras {k} intentos', { n: pr.number, k: VIGIA_PR_INTENTOS }),
        detail: tl('kywai deja de intentarlo solo: «{title}» ({url}).', { title: pr.title, url: pr.url })
      })
  })
  pilotoPr?.start()
  onInboxAction('issue-hacer', (i) => {
    const url = i.actions.find((a) => a.id === 'open')?.url
    if (!i.projectId || !url) return tr('No sé qué tarea')
    boardCommand(i.projectId, { type: 'add', text: `${i.detail ?? ''}\n${url}`.trim() })
    return tr('Encargado: está en el Tablero')
  })
  issuesNuevos = new IssuesNuevos({
    file: join(app.getPath('userData'), 'issues-vistos.json'),
    activo: () => getConfig().avisarIssues !== false,
    proyectos: () => store.listProjects().map((p) => ({ id: p.id, dir: store.workRoot(p.id) })),
    avisar: (projectId, repo, nuevos) => {
      const uno = nuevos.length === 1 ? nuevos[0]! : null
      addInbox({
        kind: 'message',
        key: `issues:${repo.toLowerCase()}:${Math.max(...nuevos.map((i) => i.number))}`,
        projectId,
        title: uno ? tl('Issue nuevo en {repo}', { repo }) : tl('{n} issues nuevos en {repo}', { n: nuevos.length, repo }),
        detail: uno ? `GitHub ${uno.key}: ${uno.title}` : nuevos.slice(0, 5).map((i) => `${i.key} ${i.title}`),
        actions: [...(uno ? [{ id: 'issue-hacer', label: tl('Hacerlo') }] : []), { id: 'open', label: tl('Ver en GitHub'), url: uno?.url ?? `https://github.com/${repo}/issues` }, { id: 'dismiss', label: tl('Ahora no') }]
      })
    }
  })
  issuesNuevos.start()

  await abrirAcceso()
  // Con tu espacio de kywai Cloud en la ventana y nadie usando este equipo, no se abren Codex, Claude… solo para leer una
  // cuota que no se ve (28 dic 2026: «por qué kywai ve mi Codex de mi ordenador cuando está corriendo la nube»).
  startQuotaTimer(enReposo)
  // En la nube la versión nueva llega con otra imagen del espacio; en el equipo, el aviso de versión nueva.
  if (process.env.KYWAI_TAURI === '1') startUpdateWatch()
  // Dictado con atajo global: el atajo lo registra la app de Tauri (atajos.rs); el texto vuelve aquí para pegarlo.
  deskMethods.set('dictationResult', (r: unknown) => dictationResult(r))
}

app.on('before-quit', () => {
  flushUiSettings()
  // El OmniRoute que encendió kywai (también como cliente, al prestarlo a la nube) se apaga con él; el tuyo, no.
  stopOmniRoute()
  stopOmniRouteRelay()
  stopCua()
  stopWhisper()
  stopPowershell()
  stopYtmrs()
  clearControls()
  stopAd()
  stopDexter()
  // Antes de detener las peticiones: así las de las rutinas quedan como interrumpidas, no como fallidas.
  stopRoutines()
  stopCalendario()
  paraPocket()
  stopGoogleCalendario()
  telegramInstance?.stop()
  waitingCall?.stop()
  whatsappInstance?.stop()
  slackInstance?.stop()
  teamsInstance?.stop()
  stopWebWatch()
  stopBoard()
  turnoNoche?.stop()
  resumenManana?.stop()
  stopVigiaPr()
  pilotoPr?.stop()
  issuesNuevos?.stop()
  stopCoworkMcp()
  try {
    cancelAll()
  } catch (e) {
    console.error(e)
  }
  stopQuota()
  stopMacPermissionWatch()
  void stopWebServer()
  conversations.flushBackground()
  store.flushAll()
  flushUsageLog()
  flushHealthLog()
  flushInbox()
  flushTaskTraces()
})
