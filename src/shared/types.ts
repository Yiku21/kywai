import type { AgentProvider, AgentProviderChange } from './agentProviders'
import type { NotaCalendario, NotaCalendarioInput, TareaDelDia } from './calendario'
import type { TurnoNoche } from './turnoNoche'
import type { AjustesDeResumen } from './resumenManana'
import type { EquipoDeProyecto } from './equipoProyecto'
import type { AFondoDetalle, AFondoMapa, AFondoPregunta, AFondoResumen, AFondoTrozo } from './aFondo'
import type { Grabacion, GrabacionDetalle } from './grabaciones'
import type { VozConocida } from './vocesConocidas'
import type { MemoriaNia } from './niaMemoria'
import type { PocketMarco, PocketSuena } from './pocketMarco'
import type { PrConexion, PrDetalle, PrLista, PrPiloto, PrRef, PrRevision } from './revisarPr'
import type { EstadoGoogleCalendario, EventoGoogle, NuevoEventoGoogle } from './googleCalendario'
import type { TeamLive } from './teamLive'
import type { TeamBoard, TeamTaskAction } from './teamTasks'
import type { TeamContext, TeamNoteAction, TeamNoteKind } from './teamContext'
import type { SharedAuthor, SharedLink, SharedMode, SharedPermission, SharedResult, SharedState } from './sharedProjects'
import type { Lang } from './i18n'
import type { HiloBaseline, HiloCreateInput, HiloInfo, HiloSummary, ProposedHilo } from './hilos'
import type { AyudaTurno } from './ayudaBot'
import type { TrailFile } from './taskTrail'
import type { PttWatchStatus } from './pushToTalk'
import type { PatchNote } from './patchNotes'
import type { AgentLookSaved, CommunityGallery, LookChoices, LookJob, LookStatus } from './agentLook'
import type { AgentFigure } from './agentFigure'
import type { ProjectCard } from './projectCard'
import type { RepoDeProyecto, ReposDeCuenta } from './reposDeProyecto'
import type {
  CallAction,
  CallIceServer,
  CallPoll,
  CallSignalType,
  FriendAction,
  FriendCall,
  FriendMessage,
  FriendsResult,
  FriendsState,
  GroupAction,
  GroupMessage,
  GroupResult
} from './friends'
import type { PizarraAcceso, PizarraAccion, PizarraDetalle, PizarraPermiso, PizarraResult, PizarrasState } from './pizarras'
import type { SupportInbox, SupportResult, SupportStatus, SupportThread } from './support'
import type { KywaiAppsStatus } from './kywaiApps'
import type { AccionReach, EstadoReach } from './agentReach'
import type { ConectarDirecta, DatosDirecta, EstadoDirectas } from './appsDirectas'
import type { ConnectorLink, ConnectorsState } from './connectors'
import type { HardwareInfo } from './modelAdvisor'
import type { ModelSpeed } from './modelSpeed'
import type { FoundModel } from './modelSearch'
import type { FoundAgentMcp, McpAgentKind, McpCatalogItem, McpServerInfo, McpServerInput, ModInfo, PluginCatalogItem, PluginInfo, SkillCatalogItem, SkillInfo, SkillPackStatus } from './extensions'
import type { TaskTemplate, TaskTemplateInput } from './templates'
import type { Board, BoardCommand } from './board'
import type { BrowserFrame, BrowserFrameRequest, BrowserRect, BrowserRemoteInput, BrowserState } from './browser'
import type { WebApiLearnInput, WebApiStatus, WebApiTryResult } from './webApi'
import type { ArchivePreview, HermesSetupChoice, HermesSetupResult, HermesSetupScan, ImportResult, ImportScan } from './imports'
import type { YtmrsAction, YtmrsStatus } from './ytmrs'
import type { Lyrics, LyricsQuery } from './lyrics'
import type { LiveReadResult, LiveVoiceEngine, LiveVoiceSample, LiveVoiceStatus, LiveVoiceTicket } from './liveVoice'
export type { ArchivePreview, ImportResult, ImportScan } from './imports'
export type { TaskTemplate, TaskTemplateInput } from './templates'
// Contrato compartido entre el motor de agentes (proceso main) y la interfaz (renderer).
// Todo lo que cruza IPC está definido aquí.

export type AgentId = string
export type ProviderKind = 'claude' | 'codex' | 'gemini' | 'qwen' | 'ollama' | 'lmstudio' | 'colibri' | 'kywai' | 'hermes' | 'muse' | 'cli'

/**
 * Cómo se lanza un agente «de catálogo» (cualquier programa de terminal que atienda un encargo y devuelva texto):
 * kywai lo ejecuta en la carpeta del proyecto con la sesión que el usuario ya tiene iniciada en él.
 */
/** Lo que responde una dirección compatible con OpenAI al pedirle sus modelos. */
export type EndpointModels = { ok: true; models: string[] } | { ok: false; reason: 'offline' | 'auth' | 'bad' | 'empty' }

/**
 * Por dónde lee un CLI de catálogo sus servidores MCP:
 * - file: un archivo de la carpeta de trabajo (se mezcla con lo que ya tenga y se quita lo de kywai al terminar);
 * - args: argumentos que añadir; «{mcpFile}» es un archivo solo de esta tarea (en .ai-cowork/mcp) y «{gooseExt}» el
 *   servidor como lo pide Goose («VAR=valor orden argumentos»);
 * - env: variables para el programa («{mcpFile}» igual que arriba).
 * format: la forma del archivo (mcpServers por defecto; bare = el mapa sin envolver; copilot, crush y vibe (TOML)).
 */
export interface CliMcpSpec {
  file?: string
  args?: string[]
  env?: Record<string, string>
  format?: 'mcpServers' | 'bare' | 'copilot' | 'crush' | 'vibe'
}

export interface CliAgentSpec {
  /** Id del catálogo del que viene (vacío: un agente a medida). */
  presetId?: string
  /** Programa (en el PATH). */
  command: string
  /** Argumentos para comprobar que está instalado y su versión. */
  versionArgs: string[]
  /**
   * stdin: el encargo entra por la entrada estándar. file: va en un archivo que se pasa con {promptFile}.
   * arg: el programa lo recibe como argumento; para no meter texto del usuario en la línea de órdenes se le pide
   * que lea el archivo del encargo ({prompt} es esa instrucción corta).
   */
  promptVia: 'stdin' | 'file' | 'arg'
  /** Argumentos de una consulta no interactiva ({prompt}, {promptFile} y {model} se sustituyen). */
  args: string[]
  /** Se añaden al trabajar (por ejemplo, para que pueda editar archivos; sin ellos algunos programas solo leen). */
  workArgs?: string[]
  /** Con «Acceso completo» al trabajar sustituyen a workArgs (aprobar todo sin preguntar). */
  fullAccessArgs?: string[]
  /** Se añaden al planificar (solo lectura). */
  planArgs?: string[]
  /** Se añaden si hay modelo elegido ({model}). */
  modelArgs?: string[]
  /** Variable de entorno donde lee el modelo elegido un programa sin opción para él (Alter Zero: ALTER_ZERO_MODEL). */
  modelEnv?: string
  /** Se añaden con el esfuerzo de razonamiento que elige kywai ({effort}: low, medium, high o xhigh). */
  effortArgs?: string[]
  /**
   * Qué valor recibe {effort} para cada esfuerzo de kywai, si el programa usa otros nombres. Un esfuerzo que no está
   * aquí no pasa effortArgs (el programa razona como siempre). OpenCode con NVIDIA: «--variant none» en la charla corta.
   */
  effortValues?: Partial<Record<Effort, string>>
  /**
   * Cómo se queda encendido en kywai cloud (los que no se usan se apagan al rato: agents/cliWarm.ts):
   * - acp: un programa con Agent Client Protocol abierto (`args`, p. ej. ['--acp']); cada encargo es una sesión.
   * - serve: un servidor local (`args` con {port}) y cada encargo se engancha a él con `attach` ({port}, {cwd}).
   *   La contraseña del servidor va en `passwordEnv`, la misma para el servidor y para cada encargo.
   */
  warm?: { kind: 'acp'; args: string[]; /** Otro programa para quedarse encendido (Mistral Vibe: «vibe-acp»; Claude: el adaptador «claude-agent-acp»). */ command?: string } | { kind: 'serve'; args: string[]; attach: string[]; passwordEnv?: string }
  /** Variables de entorno extra. */
  env?: Record<string, string>
  /**
   * Cómo recibe servidores MCP en una tarea. Con esto, kywai le pone sus herramientas (pizarra, Colab, calendario,
   * el equipo, Mis agentes…) en cada tarea y lo deja todo como estaba al terminar (agents/cliMcp.ts).
   */
  mcp?: CliMcpSpec
  /**
   * Cómo sale su respuesta. Sin nada: la salida entera es la respuesta. «openhands»: un evento JSON por línea
   * (openhands --headless --json); la respuesta es su mensaje final y un error del modelo se cuenta como tal.
   */
  output?: 'openhands'
  /**
   * Cómo pedirle que cuente sus pasos mientras trabaja (qué lee, qué escribe, qué ejecuta), un evento JSON por línea:
   * es lo que enseña «En vivo». Los argumentos van al final; si su versión no los conoce, se lanza sin ellos.
   */
  live?: { args: string[]; format: 'agy' | 'opencode' | 'claude' | 'alter-zero' }
  /** Expresiones (texto de una RegExp, sin distinguir mayúsculas) de sus errores de sesión y de límite de uso. */
  authPattern?: string
  quotaPattern?: string
  /** Puede abrir las capturas adjuntas. */
  seesImages?: boolean
  /** Orden que abre su inicio de sesión (en una terminal). */
  login?: string
  /** Orden no interactiva que termina bien (código 0) si ya hay sesión iniciada. */
  authCheck?: string
  /**
   * Funciona con una clave de API: la variable de entorno donde la lee el programa y dónde se consigue. kywai
   * guarda la clave en este equipo (cifrada) y se la pasa solo a este agente al lanzarlo.
   */
  apiKey?: { env: string; label: string; url: string }
  /** Conectado a «Otra dirección» compatible con OpenAI (OpenRouter, OmniRoute, Ollama…): esa dirección. */
  endpoint?: string
  /** Los proveedores guardados de ese agente, por orden: el primero es el que usa y los demás, su reserva (shared/agentProviders.ts). */
  providers?: AgentProvider[]
  /** Cómo se instala en cada sistema, y qué hace falta antes. */
  install?: { windows?: string; mac?: string; linux?: string; needs?: 'node' | 'python' }
  /** Su página, para saber más o instalarlo a mano. */
  url?: string
}

/**
 * Permisos de los agentes al trabajar. 'full': ejecutan comandos, instalan dependencias y usan internet
 * sin pedir permiso. 'project': solo editan la carpeta del proyecto y se deniegan los comandos que pedirían aprobación.
 */
/**
 * Permisos de los agentes al trabajar. full: hacen lo que necesiten sin preguntar · project: solo la carpeta del
 * proyecto (lo demás se deniega) · ask: «Preguntarme antes», lo que no tienen permitido te lo piden (Denegar,
 * Permitir una vez, Permitir siempre en esta sesión) y esperan tu respuesta.
 */
export type AgentAccess = 'full' | 'project' | 'ask'

/**
 * Motores de ejecución local. Colibri (github.com/JustVugg/colibri) sirve modelos MoE grandes leyendo del disco lo que
 * no cabe en memoria; como habla la API de OpenAI, su dirección se puede cambiar para usar otro servidor parecido
 * (llama.cpp, MLX…).
 */
export type LocalEngine = 'ollama' | 'lmstudio' | 'colibri'

/** Apariencia del robot. Si falta, se elige según el proveedor (sub-agentes: "becario"). */
export interface RobotAvatar {
  body: 'capsule' | 'egg' | 'blob' | 'cube' | 'dome' | 'bulb'
  accessory: 'ears' | 'antenna' | 'tuft' | 'vents' | 'hair' | 'halo' | 'none'
  eyes: 'round' | 'pill' | 'arc' | 'chevron' | 'dots' | 'wave'
  logo: 'gemini' | 'qwen' | 'claude' | 'openai' | 'becario' | 'local' | 'hermes' | 'muse' | 'none'
  /** Color de ojos y logo. */
  eyeColor: string
  /** Color secundario (orejas, antena, pelo). */
  accentColor?: string
  /** Remates metálicos: marco del visor, aro de la base y botones. */
  trimColor?: string
}

/** Agente configurable: nombre, modelo, color y estación salen de la configuración. */
export interface AgentConfig {
  id: AgentId
  name: string
  /** Agente local: su nombre sigue al del modelo y cambia solo con él. false: la persona lo renombró y se respeta. */
  nameAuto?: boolean
  provider: ProviderKind
  /** Modelo que se pasa al CLI ('' = el predeterminado del CLI). */
  model: string
  /** Texto corto que se muestra (p. ej. "Sonnet", "3.6 Flash"). */
  modelLabel: string
  /** Modelo ligero para sub-agentes ("becarios"). Sin él, el agente no crea sub-agentes. */
  lightModel?: string
  lightModelLabel?: string
  /** Modelo para tareas difíciles (si falta, se usa el habitual). */
  strongModel?: string
  strongModelLabel?: string
  /** Color de acento en hex (#rrggbb). */
  color: string
  avatar?: RobotAvatar
  /** Aspecto propio hecho con «Crea tu agente» (shared/agentLook.ts). Si está, sustituye al robot en todas partes. */
  look?: AgentLookSaved
  /** «Forma animada» elegida (shared/agentFigure.ts). Sin ella, con el aspecto «Formas animadas» sale una de su nombre. */
  figure?: AgentFigure
  /** Estación donde vive el robot. */
  stationId: string
  role: string
  /** Lo que se le da mejor (frases concretas: el coordinador las lee al repartir). */
  strengths: string[]
  /** Lo que conviene no darle (más lento, peor resultado o gasta una cuota que conviene guardar). */
  avoid?: string[]
  enabled: boolean
  /** Grupo de cuota (varios agentes pueden compartir una). */
  quotaGroupId?: string
  /** Solo coordina (planifica y reparte): nunca recibe tareas. */
  plannerOnly?: boolean
  /** Proveedor del modelo elegido con «/model» (solo Hermes: se le pasa con --provider). */
  modelProvider?: string
  /** Cómo se lanza (solo en los agentes de catálogo, con proveedor 'cli'). */
  cli?: CliAgentSpec
  /**
   * Solo el agente de LM Studio: razonamiento («think») del modelo. Sin indicar o false, apagado (responde antes);
   * se enciende desde su tarjeta para lo que necesite pensar más.
   */
  thinking?: boolean
  /**
   * Solo los agentes locales en kywai cloud: el programa y el modelo elegidos en cada equipo que presta sus modelos
   * (por id de dispositivo). Al cambiar de equipo (del PC al MacBook) el agente pasa al que elegiste allí, y al volver
   * recupera el del otro, sin tener que configurarlo de nuevo (src/main/localByDevice.ts).
   */
  onDevices?: Record<string, LocalDeviceChoice>
  /**
   * Tareas a la vez de este agente (1–4; sin indicar, 2). Si ya está ocupado y llega otra tarea, la hace una copia
   * suya («Claude 2») con el mismo modelo y nivel, en una copia aparte de la carpeta. Los locales, siempre 1.
   */
  maxInstances?: number
  /** Solo en sub-agentes creados en tiempo de ejecución. */
  isSubagent?: boolean
  parentId?: AgentId
  /** Sub-agente que es una copia de su agente (mismo modelo y nivel), no un becario de tareas fáciles. */
  twin?: boolean
  /**
   * «Otra cuenta» (solo Claude, Codex y Gemini): nombre de su carpeta de sesión propia (en los datos de kywai,
   * cuentas/<accountId>). Se lanza siempre con ella, así que inicia sesión con otra cuenta que el de siempre.
   * Sus copias y becarios la heredan. Ver src/shared/accounts.ts.
   */
  accountId?: string
  /**
   * Especialista de la bienvenida (shared/especialistas.ts): su oficio y el agente que le hace de motor. Trabaja con el
   * programa, la sesión y la cuota de ese agente, y recibe en cada encargo las reglas y habilidades de su oficio.
   */
  specialty?: { id: string; engine: AgentId }
}

/** Estación en el espacio digital. Posición en el plano del suelo (x, z) en unidades de mundo. */
export interface StationConfig {
  id: string
  label: string
  position: [number, number]
  /** Estación reservada para sub-agentes. */
  forSubagents?: boolean
}

/** Estado real del agente según el motor. Los estados visuales transitorios (enviar, recibir,
 *  celebrar, desplazarse) los deriva la escena a partir de los eventos. */
export type AgentActivity = 'idle' | 'thinking' | 'working' | 'waiting' | 'error' | 'offline'

export interface AgentRuntime {
  agentId: AgentId
  activity: AgentActivity
  taskId?: string
  /** Agente al que espera (estado waiting). */
  waitingFor?: AgentId
  /** Última actividad legible ("Leyendo brief.pdf"). */
  lastActivity?: string
  lastActivityAt?: number
  /** Motivo breve de error u offline. */
  reason?: string
  /** Dónde está el robot: su estación o el núcleo compartido. */
  location: 'station' | 'core'
  /** Tokens de contexto usados en la tarea actual y capacidad, si el CLI lo informa. */
  context?: { used: number; capacity?: number }
  /** Lo que lleva escrito para ti mientras prepara el plan o te contesta (se ve en directo en el chat). */
  draft?: string
  /**
   * Quien coordina te está contestando él mismo (respuesta al momento, sin plan): el chat dice «te está contestando»
   * y no «prepara el plan». Se quita si al final hace falta un plan.
   */
  replying?: boolean
  /**
   * Aviso que se queda en la tarjeta del agente aunque esté disponible: se bloqueó en una tarea («BLOQUEADA: …») y
   * espera tu decisión en «Te necesita». No es un error del agente. Se quita al decidir o al empezar otra tarea.
   */
  notice?: AgentNotice
}

/** always: «Permitir siempre» (solo en lo que lo ofrece, como ver la pantalla o usar el ratón; se recuerda tras reiniciar). */
export type PermissionAnswer = 'deny' | 'once' | 'session' | 'always'

/** Quién decidió un permiso: tú, lo permitido en la sesión, una regla fija, solo lectura, el revisor o la tarea terminó. */
export type PermissionVia = 'tu' | 'sesion' | 'fija' | 'lectura' | 'revisor' | 'fin'

/** Una línea del registro de permisos (Ajustes → Agentes → «Registro de permisos»). */
export interface PermissionLogEntry {
  at: number
  projectId: string
  taskId: string
  taskTitle: string
  agentName: string
  /** Qué quería hacer («ejecutar un comando»), en español. */
  action: string
  detail: string
  allowed: boolean
  via: PermissionVia
  /** once / session / always cuando lo decidiste tú. */
  answer?: string
  /** Por qué (el motivo del revisor, del límite fijo…). */
  reason?: string
}

export interface ChatPermission {
  /** El aviso de «Te necesita» con los mismos botones (los del chat lo contestan). */
  inboxId: string
  state: 'pending' | PermissionAnswer
  /** Ofrece también «Permitir siempre» (se recuerda tras reiniciar kywai). */
  always?: boolean
  /** Un límite fijo (el Alma de kywai lo pide cada vez): solo «Denegar» y «Permitir una vez». */
  onlyOnce?: boolean
  /** Ofrece «Permitir siempre en este proyecto» (queda como regla fija). */
  project?: boolean
}

export interface ChatSecretAsk {
  /** El aviso de «Te necesita» con el mismo cuadro (los dos lo contestan). */
  inboxId: string
  /** Con qué nombre se guarda (GHL_PIT…). */
  name: string
  /** Solo para esta web (el agente nunca la ve). */
  host?: string
  /** La página https donde se inicia sesión y se copia (botones «navegador de kywai» y «mi navegador»). */
  url?: string
  state: 'pending' | 'saved' | 'declined'
}

/** Un agente necesita una app sin conectar: el botón «Conectar» del chat (src/main/pedirApp.ts). */
export interface ChatAppAsk {
  /** El aviso de «Te necesita» que lo acompaña. */
  inboxId: string
  slug: string
  name: string
  /** ajustes: hace falta algo más que iniciar sesión y se hace en Ajustes → Conectores. */
  via: 'directa' | 'composio' | 'ajustes'
  /** Necesita crear o enviar, no solo leer. */
  act: boolean
  /** Ya está conectada: solo falta dejarle crear y enviar. */
  connected: boolean
  /** Por qué falló el último intento (ya traducido). */
  error?: string
  /** readonly: conectada, solo para leer. */
  state: 'pending' | 'connected' | 'readonly' | 'declined'
}

export interface AgentNotice {
  kind: 'blocked'
  taskId: string
  title: string
  /** Lo que explicó el agente, entero (Markdown, con enlaces a los archivos). */
  text: string
}

export type TaskStatus = 'pending' | 'blocked' | 'running' | 'done' | 'failed' | 'cancelled'
export type Difficulty = 'easy' | 'medium' | 'hard'
/** Esfuerzo de razonamiento que admiten Claude Code (--effort) y Codex (model_reasoning_effort). */
export type Effort = 'low' | 'medium' | 'high' | 'xhigh'

/** Etapa real de una tarea en marcha (ver Task.phase). */
export type TaskPhase = 'work' | 'fix' | 'tests' | 'verify'

export interface Task {
  id: string
  projectId: string
  runId: string
  /** Número de la tarea en el proyecto (#1, #2…), para distinguirla en el chat y en la lista de tareas. */
  seq?: number
  title: string
  description: string
  agentId: AgentId
  /** Agente al que se asignó originalmente (si se reasignó o se delegó a un sub-agente). */
  assignedBy?: AgentId
  /** Por qué la lleva este agente, si kywai cambió el que puso el orquestador (validatePlan); sin él, lo eligió el orquestador. */
  why?: string
  /** Se la quitaron a este agente después de repartir (sin cuota, sin conexión, falló…): el hilo enseña el relevo. */
  passedFrom?: AgentId
  dependsOn: string[]
  status: TaskStatus
  difficulty: Difficulty
  model?: string
  createdAt: number
  startedAt?: number
  finishedAt?: number
  /** 0..1 SOLO si existe una medida real. null/undefined = indicador de actividad. */
  progress?: number | null
  /**
   * Etapa real en la que está una tarea en marcha: trabajando, corrigiendo lo que vio el verificador, pasando las
   * pruebas del proyecto o en la verificación. La interfaz la enseña como pasos (Trabajando → Pruebas → Verificación).
   */
  phase?: TaskPhase
  lastActivity?: string
  /** Cuándo (hora del servidor) llegó la última acción real del agente en esta tarea: «Editando pagos.ts · hace 8 s». */
  lastActivityAt?: number
  /** Último archivo que el agente creó o editó en esta tarea (ruta dentro del proyecto), para decir cuál toca ahora. */
  lastFile?: string
  /** Archivos que va tocando (los más recientes primero), con cuántas veces y cuándo: la tarjeta «en vivo» (ver taskTrail.ts). */
  trail?: TrailFile[]
  /**
   * Una tarea «Lista» cuyos archivos volvieron a cambiar: otra tarea (by = su número) tocó `file`. La tarea sigue
   * terminada (no se vuelve a ejecutar sola), pero se ve como reabierta hasta que se repita o se compruebe.
   */
  reopened?: { at: number; file: string; by?: number }
  result?: string
  artifactIds: string[]
  error?: string
  usage?: TokenUsage
  /** Cuándo está hecha: algo que el agente comprueba antes de terminar («npm test pasa»…). */
  acceptance?: string
  /** Archivos o carpetas que esta tarea puede crear o modificar (vacío = sin límite declarado). */
  files?: string[]
  /** Archivos de otras tareas que modificó (se avisa en el chat). */
  outOfScope?: string[]
  /** Entrega un archivo o basta con la respuesta (para poder reanudarla). */
  deliverable?: 'file' | 'text'
  /** Comprobación del resultado por un agente de otra familia, con contexto fresco (ver verifyTask). */
  verification?: TaskVerification
  /** Continúa o corrige lo que ese mismo agente hizo en la petición anterior: retoma su sesión del CLI si puede. */
  continues?: boolean
  /**
   * Consulta rápida: una pregunta de solo mirar el proyecto («¿dónde está…?», «¿qué versión usa…?»). Va con el modelo
   * rápido y un encargo corto, empieza aunque el agente esté ocupado y no toca archivos.
   */
  quick?: boolean
  /** Habilidades del equipo que recibió completas en su encargo (las que encajaban con la tarea). */
  skills?: string[]
  /** Lo que cambió en la carpeta del proyecto (instantáneas de antes y después): se puede ver y deshacer. */
  changes?: TaskChanges
  /**
   * Mensaje directo del usuario a este agente («@Qwen …»): recibe el texto tal cual, sin plan de Hermes, sin
   * verificador y sin relevo a otro agente si falla. Su respuesta sale en el chat sin retocar.
   */
  direct?: boolean
  /**
   * La hace quien coordina (Hermes u otro), no un agente del equipo: un trabajo corto de una pieza (convertir un archivo,
   * un dato de hoy, un cambio pequeño). Sin revisión de otro agente; si le falta algo, pide ayuda por detrás
   * (consultar_agente, generar_imagen). El equipo, 15 dic 2026.
   */
  own?: boolean
  /**
   * Solo junta las partes que otros hicieron a la vez: kywai pasa antes las pruebas del conjunto y, si salen bien, la da
   * por hecha sin llamar a nadie. Si fallan o no hay, la hace su agente (joinWithoutAgent).
   */
  joins?: boolean
  /** Directa pero con el navegador de kywai (los pasos de «/manual»): lleva sus herramientas navegador_*. */
  withBrowser?: boolean
  /**
   * «Manos libres» (lo dicho en voz alta al Agente kywai): lleva siempre las herramientas «ordenador_…» sencillas, que
   * mueven el ratón a la vista.
   */
  withComputer?: boolean
  /** «/guardar-habilidad»: la sección «## Habilidad nueva» de su respuesta se guarda, aunque sea un mensaje directo. */
  savesSkill?: boolean
  /**
   * El agente la declaró «BLOQUEADA» (le falta algo que no puede conseguir solo) y espera tu decisión en «Te necesita»:
   * darla por buena, contestarle en el chat o pasársela a otro agente. Va con status «failed» y el motivo en error,
   * pero no es un fallo del agente: lo que dejó hecho está en artifactIds.
   */
  needsYou?: boolean
  /** Lo que dijo el agente al bloquearse, para quien la retome (se le cuenta en el encargo). */
  blockedNote?: { by: string; text: string }
  /** Lo que le contestaste desde «Te necesita» al retomarla: el agente lo lee en su encargo. */
  userAnswer?: string
  /** Un intento de «/explorar»: el mismo encargo lo hacen varios agentes en copias y solo se integra el ganador. */
  explore?: { n: number; total: number }
  /** Cómo quedó ese intento (dos instantáneas y cuántas líneas cambió), para elegir el ganador aunque kywai se reinicie. */
  exploreResult?: { base: string; after: string; lines: number }
  /** No pasaba la revisión y ya se retomó una vez al acabar las demás tareas. */
  retaken?: boolean
  /** Quién la intentó ya (sobrevive a un reinicio). */
  triedBy?: AgentId[]
  /** Hasta cuándo se espera a que quede libre otro agente para retomarla; 0: ya no se espera a nadie. */
  retakeWhenFree?: number
  /** Terminó, pero sus cambios no se pudieron pasar a la carpeta del proyecto: la copia donde están guardados. */
  unmerged?: { dir: string; key: string; base: string }
  /** «/aprende»: un enlace, documentos, imágenes, vídeos, audios o texto que se estudian y se convierten en una habilidad y/o en notas de memoria (src/main/learn.ts). */
  learn?: {
    url?: string
    /** Texto pegado tras «/aprende» (si es largo, es el propio material). */
    text?: string
    note: string
    /** Carpeta de trabajo (relativa al proyecto): el audio, la transcripción y los fotogramas. */
    work: string
    /** Ya está transcrito (transcripcion.txt en la carpeta). */
    ready?: boolean
    title?: string
    frames?: string[]
    /** La habilidad que se guardó. */
    skill?: string
    /** Cuántas notas de memoria se dejaron. */
    notes?: number
    /** Lo que no se pudo leer del material, con el motivo. */
    problems?: string[]
  }
}

/** Cambios de una tarea en la carpeta del proyecto, guardados como dos instantáneas (ver checkpoints.ts). */
export interface TaskChanges {
  before: string
  after: string
  files: number
  add: number
  del: number
  /** Trabajó en una copia aparte (otra tarea usaba la carpeta) y sus cambios se integraron al terminar. */
  isolated?: boolean
  /** Archivos que chocaron con otra tarea al integrar. */
  conflicts?: string[]
  /** Se deshizo (cuándo). */
  undoneAt?: number
}

/** Una comprobación (CI) de un pull request que falla. */
export interface RepoCheck {
  name: string
  url?: string
}

/** Un comentario de revisión de un pull request (por línea si trae archivo y línea). */
export interface RepoPrComment {
  author: string
  body: string
  path?: string
  line?: number
  at?: number
}

/** Un pull request abierto del repositorio del proyecto, con su CI y sus comentarios (repoTareas.ts). */
export interface RepoPr {
  number: number
  title: string
  url: string
  branch: string
  draft: boolean
  failing: RepoCheck[]
  /** Comprobaciones que siguen en marcha. */
  pending: number
  /** Comprobaciones en total. */
  checks: number
  comments: RepoPrComment[]
  /** El encargo de «Arreglar el CI» (solo si algo falla o hay comentarios). */
  fixText?: string
}

/** Una incidencia abierta de GitHub o de Linear, para pasarla al Tablero. */
export interface RepoIssue {
  source: 'github' | 'linear'
  /** «#12» en GitHub, «ABC-12» en Linear. */
  key: string
  title: string
  url: string
  state?: string
  /** El texto de la tarjeta que se deja en «Por hacer». */
  cardText?: string
}

/** «GitHub y Linear» del Tablero. */
export interface RepoTareas {
  github: { repo: string | null; prs: RepoPr[]; issues: RepoIssue[]; error?: string }
  linear: { connected: boolean; issues: RepoIssue[]; error?: string }
}

/** «Modo diseño» del navegador de kywai: el elemento que pulsaste, para pegarlo en el chat. */
export interface DesignPick {
  selector: string
  html: string
  styles: Record<string, string>
  text: string
  url: string
  width: number
  height: number
}

/** Detalle de los cambios de una tarea para verlos en el chat. */
export interface TaskChangeSet {
  files: { path: string; status: 'A' | 'M' | 'D'; add: number; del: number; binary?: boolean }[]
  patch: string
  truncated: boolean
  undoneAt?: number
}

/** Veredicto del verificador sobre una tarea que cambió archivos. */
/**
 * Estado de la verificación, aparte de la ejecución: una tarea puede haber hecho bien sus archivos (terminada) y seguir
 * sin verificar o con fallos. passed: el revisor dijo «CUMPLE» · failed: dijo «FALLOS» · unverified: no dio un veredicto
 * reconocible ni al pedírselo otra vez (no cuenta como aprobada).
 */
export type VerificationStatus = 'passed' | 'failed' | 'unverified'

export interface TaskVerification {
  /** Agente que verificó. */
  by: AgentId
  byName: string
  status: VerificationStatus
  /** Cumple la petición y el criterio de aceptación (status === 'passed'). */
  ok: boolean
  /** Fallos concretos que vio (si no cumple), o su comentario. */
  notes?: string
  /** Correcciones pedidas por el verificador en toda la tarea (0 a 2). No se reinicia con el relevo. */
  fixes: number
  /** Tras agotar las correcciones del autor, otro agente fuerte retomó la tarea (solo una vez por tarea). */
  relayedTo?: string
  /** Agotó correcciones y relevo y sigue con fallos: queda en «Te necesita» como «requiere intervención». */
  needsAttention?: boolean
  /** Sigue con fallos, pero kywai la retoma sola al acabar las demás tareas: aún no se te pide nada. */
  willRetake?: boolean
  /** Ningún revisor pudo revisar por un fallo de su herramienta (caja de arena, permisos): no es un fallo de la tarea. */
  reviewerBlocked?: boolean
  /** Se corrigió después de la última revisión y nadie más pudo volver a mirarla: no se sabe si quedan fallos. */
  notRechecked?: boolean
  /** Pruebas que se ejecutaron de verdad tras el último cambio (no lo que contó el agente). */
  tests?: TaskTests
}

/**
 * Pruebas de una tarea verificada. passed / failed: resultado real tras el último cambio; none: el proyecto no tiene
 * pruebas o no se pudieron ejecutar, así que un «cumple» queda como «cumple, sin pruebas ejecutadas».
 */
export interface TaskTests {
  status: 'passed' | 'failed' | 'none'
  /** Quién las ejecutó: el agente durante la tarea o kywai antes de verificar. */
  by?: 'agent' | 'cowork'
  /** Los comandos (npm test, npx tsc --noEmit…). */
  commands?: string[]
  /** Fallan, pero kywai comprobó que esas mismas ya fallaban antes de la tarea (pruebasDeAntes.ts). */
  alreadyFailing?: boolean
  /** Por qué no hay pruebas (sin pruebas en el proyecto, faltan dependencias, tardaron demasiado…). */
  reason?: string
}

// ---------- Memoria del proyecto ----------

/** ruled_out: lo que se probó y no sirvió, o se descartó y por qué (para que el siguiente agente no lo repita). */
export type MemoryKind = 'decision' | 'fact' | 'preference' | 'pending' | 'ruled_out'
/** confirmed: lo validó el usuario; provisional: lo aportó un agente; superseded: lo sustituyó otra entrada. */
export type MemoryStatus = 'confirmed' | 'provisional' | 'superseded'

/** Una decisión, hecho, preferencia o pendiente del proyecto, con su procedencia. */
export interface MemoryEntry {
  /** Corto y estable dentro del proyecto («m12»): los agentes lo citan para sustituir una entrada. */
  id: string
  kind: MemoryKind
  text: string
  status: MemoryStatus
  /** 'user' o el id del agente que lo aportó. */
  by: 'user' | AgentId
  /** Nombre legible del autor («Tú», «Codex»). */
  byName: string
  /** Agente que lo anotó por el usuario (el coordinador al leer la petición). */
  via?: string
  taskId?: string
  taskTitle?: string
  runId?: string
  /** Solo la ve este agente (y el usuario). Sin él, es compartida: la leen todos los agentes del proyecto. */
  privateTo?: AgentId
  createdAt: number
  updatedAt: number
  /** Entrada que la sustituye. */
  supersededBy?: string
  /** Un pendiente que el usuario contestó con «Responder» (pasa a sustituido y su respuesta va al coordinador). */
  answer?: string
  answeredAt?: number
}

/** Una habilidad que escribió un agente al terminar una tarea (pestaña Memoria). */
export interface LearnedSkill {
  name: string
  description: string
  /** Quién la escribió y en qué tarea («Codex, «Desplegar»»). */
  origin: string
  /** Aún sin confirmar: solo la ven los agentes de su proyecto. */
  provisional: boolean
  /** El procedimiento (sin el encabezado). */
  text: string
  updatedAt: number
}

export interface MemoryInput {
  kind: MemoryKind
  text: string
  /** Agente que la ve; `null` o sin él, todos. Solo lo elige el usuario. */
  privateTo?: AgentId | null
}

// ---------- Rutinas del proyecto ----------

/**
 * Qué lanza una rutina. Las horas son las del reloj del equipo servidor (zona horaria local).
 * - daily: cada día a una hora («09:00»).
 * - weekly: unos días de la semana a una hora (0 = domingo … 6 = sábado, como Date.getDay()).
 * - interval: cada N horas (contando desde la última vez).
 * - once: una sola vez, un día («2026-11-08») a una hora; al lanzarse se desactiva sola.
 * - webhook: cuando llega una petición a su dirección propia en el acceso web (con su secreto).
 * - folder: cuando cambian archivos de una carpeta del proyecto (ruta relativa a su carpeta de trabajo; '' = toda).
 */
export type RoutineTrigger =
  | { type: 'daily'; time: string }
  | { type: 'weekly'; days: number[]; time: string }
  | { type: 'interval'; hours: number }
  | { type: 'once'; date: string; time: string }
  | { type: 'webhook' }
  | { type: 'folder'; path: string }
  /** Cuando pasa algo en una app conectada (Composio avisa al portal y kywai lo recoge): triggerId es el del portal. */
  | { type: 'app'; app: string; slug: string; triggerId: string; label: string }

export type RoutineTriggerType = RoutineTrigger['type']

/** Algo que puede pasar en una app conectada y lanzar una rutina (un correo nuevo, un evento…). */
export interface AppTriggerOption {
  slug: string
  name: string
  description?: string
}

/** running: en marcha · waiting: el plan espera tu visto bueno · skipped: la anterior seguía en marcha · interrupted: se cerró la app. */
export type RoutineRunStatus = 'running' | 'waiting' | 'ok' | 'failed' | 'skipped' | 'interrupted'

/** Por qué se lanzó: a su hora, por webhook, por cambios en la carpeta, a mano o para recuperar una hora perdida. */
export type RoutineRunReason = 'schedule' | 'catchup' | 'webhook' | 'folder' | 'app' | 'manual'

/** Una ejecución de la rutina (se guardan las últimas). */
export interface RoutineRun {
  at: number
  status: RoutineRunStatus
  reason: RoutineRunReason
  /** Petición que lanzó (no hay si se saltó o falló al lanzarla). */
  runId?: string
  /** Se lanzó en modo «Primero observa». */
  observed?: boolean
  /** «Objetivo del equipo»: la primera línea de lo que contestó en este turno (para la línea de turnos). */
  summary?: string
  /** En ese turno Hermes dijo que el objetivo está cumplido. */
  goalDone?: boolean
  /** Detalle para el historial («Se perdieron 3 ejecuciones…», el error…). */
  note?: string
  finishedAt?: number
}

/** Una tarea que se repite: una petición al chat que se lanza sola (a una hora, por webhook o al cambiar archivos). */
export interface Routine {
  id: string
  name: string
  /** Texto que se envía al chat como si lo escribieras tú. */
  request: string
  enabled: boolean
  trigger: RoutineTrigger
  createdAt: number
  updatedAt: number
  /** Desde cuándo cuenta el horario (al crearla, cambiar el disparador o volver a activarla). */
  scheduleFrom: number
  /** Última hora programada ya atendida (lanzada o saltada): la siguiente se calcula desde aquí. */
  lastSlotAt?: number
  /** Últimas ejecuciones, la más reciente al final. */
  runs: RoutineRun[]
  /**
   * Su plan espera tu visto bueno antes de empezar. Por defecto no (nadie está delante cuando se lanza sola), aunque
   * «Pedir mi visto bueno a cada plan» esté encendido: esa opción es para lo que escribes tú.
   */
  askApproval?: boolean
  /**
   * Puede publicar en la rama principal: sin esto, sus agentes no pueden hacer push a main o master ni subir
   * etiquetas (versiones); lo dejan en una rama con su PR (src/main/agents/guardaMain.ts).
   */
  allowMain?: boolean
  /**
   * Secreto del webhook. Solo lo guarda el motor (project.json): a la interfaz llega sin él (hasSecret) y se pide
   * aparte con getRoutineWebhook. Nunca se escribe en documentos, registros ni mensajes.
   */
  webhookSecret?: string
  hasSecret?: boolean
  /**
   * Vigía barato: antes de lanzarla a su hora, kywai lee esta página sin IA y solo la lanza si cambió desde la vez
   * anterior (o si no se pudo leer). Vacío = se lanza siempre.
   */
  onlyIfChanged?: string
  /** Huella de la página la última vez (solo el motor). */
  precheckHash?: string
  /**
   * Radar de novedades: los temas, separados por comas. Antes de lanzarla, kywai mira sin IA qué hay nuevo de ellos
   * (src/main/radar.ts) y se lo entrega a los agentes; si no hay nada nuevo, no despierta a ninguno.
   */
  radar?: string
  /** Lo que el radar ya contó, para no repetirlo (solo el motor). */
  radarSeen?: string[]
  /** Lo que va en la ejecución en marcha: cuenta como visto si termina bien (solo el motor). */
  radarPending?: string[]
  /** La última comprobación sin IA que no lanzó nada (para enseñarla). */
  lastQuietCheckAt?: number
  /** Próxima hora programada, calculada en el servidor (su zona horaria); null si no va por horario o está desactivada. */
  nextAt?: number | null
  /**
   * «Primero observa» (v1.21.8, idea de AnyModelBot): la rutina no actúa, solo cuenta lo que haría. Tras 3 pasadas
   * buenas seguidas, «Te necesita» propone pasarla a actuar.
   */
  observe?: boolean
  /** Ya se propuso pasarla a actuar (no se repite hasta que vuelva a observar). */
  observeProposed?: boolean
  /** Se pausó sola por fallar 3 veces seguidas (para enseñarlo). */
  autoPausedAt?: number
  /**
   * «Objetivo del equipo» (v1.27.0, idea de Paperclip): `request` es un objetivo, no una orden. En cada turno Hermes
   * recuerda los turnos anteriores, hace el siguiente paso, pide tu visto bueno para lo grande y la rutina se para sola
   * cuando el objetivo está cumplido.
   */
  goal?: boolean
  /** Se paró sola porque Hermes dijo que el objetivo está cumplido (para enseñarlo). */
  goalDoneAt?: number
}

/** Un secreto del proyecto tal como lo ve la interfaz: nunca lleva el valor. */
export interface ProjectSecretInfo {
  /** Nombre de la variable de entorno (GHL_PIT…). */
  name: string
  /** Para qué es («token PIT de GHL, solo lectura»). */
  note?: string
  /**
   * Solo para esta web («api.openai.com»): el agente nunca recibe el valor. Lo pone kywai en las peticiones a esa web
   * (herramienta peticion_api) o al escribir en una página suya del navegador de kywai.
   */
  host?: string
  /**
   * «Todas las tareas»: cada tarea lo recibe en su entorno. Si falta, solo las tareas que lo nombran o cuyo código lo usa
   * (frontera de secretos, 15 dic 2026). Nunca con `host`.
   */
  always?: boolean
  updatedAt: number
}

/** Crear o cambiar un secreto. Sin `value` al cambiar uno existente, se conserva el valor guardado. */
export interface ProjectSecretInput {
  name: string
  value?: string
  note?: string
  /** El nombre que tenía, si se renombra. */
  previous?: string
  /** Solo para esta web (ver ProjectSecretInfo.host). Vacío lo quita. Sin el campo, se queda como estaba. */
  host?: string
  /** «Todas las tareas» (ver ProjectSecretInfo.always). Sin el campo, se queda como estaba. */
  always?: boolean
}

export interface RoutineInput {
  name: string
  request: string
  trigger: RoutineTrigger
  enabled?: boolean
  /** Ver Routine.askApproval. */
  askApproval?: boolean
  /** Ver Routine.allowMain. */
  allowMain?: boolean
  /** Ver Routine.onlyIfChanged ("" lo quita). */
  onlyIfChanged?: string
  /** Ver Routine.radar ("" lo quita). */
  radar?: string
  /** Ver Routine.observe. */
  observe?: boolean
  /** Ver Routine.goal. */
  goal?: boolean
}

/** Direcciones del webhook de una rutina (con su secreto): solo se piden para enseñarlas o copiarlas. */
export interface RoutineWebhookInfo {
  /** El acceso web está encendido (si no, el webhook no recibe nada). */
  webAccess: boolean
  /** Direcciones completas, con el secreto en la ruta (http por Tailscale y, si está, https). */
  urls: string[]
  /** La misma dirección sin el secreto, para mandarlo en la cabecera X-Cowork-Secret o firmar como GitHub. */
  bareUrls: string[]
  secret: string
}

export interface TokenUsage {
  input: number
  output: number
  cached?: number
  /** Coste en dólares que informa el propio CLI (Claude Code lo da al terminar, a precios de API). */
  costUsd?: number
  /** Los tokens no los dio el CLI: se calcularon por la longitud del encargo y la respuesta (Hermes, catálogo). */
  estimated?: boolean
  /** Tokens que el agente no tuvo que leer porque kywai recortó salidas largas (unos 4 caracteres por token). */
  trimmedTokens?: number
  /** Veces que kywai le avisó de un bucle (o le bloqueó una llamada repetida). */
  loops?: number
}

// ---------- Registro de lo que hace un agente en una tarea ----------

export type TraceKind = 'thinking' | 'text' | 'tool' | 'note' | 'error' | 'files'
export type TraceTool = 'command' | 'edit' | 'write' | 'read' | 'search' | 'web' | 'todo' | 'agent' | 'other'

/** Un paso del agente: lo que piensa, lo que escribe, cada herramienta que usa (con su resultado) y avisos. */
export interface TraceEntry {
  /** Único dentro de la tarea: un evento con el mismo id actualiza la entrada (resultado, texto que sigue llegando). */
  id: string
  ts: number
  kind: TraceKind
  tool?: TraceTool
  /** Línea corta («Ejecutando: npm test», «Editando app.js»). */
  title: string
  /** Detalle: el comando, los cambios, el razonamiento o el texto. */
  body?: string
  /** Lo que devolvió la herramienta (el final, si es largo). */
  output?: string
  /** Resultado de la herramienta; sin indicar = todavía sin resultado. */
  ok?: boolean
}

export interface Attachment {
  id: string
  name: string
  /** Ruta relativa dentro de la carpeta del proyecto. */
  relPath: string
  mime: string
  size: number
  /** Un .zip adjunto se abre aparte (safeUnzip.ts): la carpeta con lo que traía o por qué no se abrió. */
  zip?: { dir: string; files: number } | { refused: string }
}

export type ArtifactKind = 'html' | 'markdown' | 'code' | 'image' | 'text' | 'other'

export interface Artifact {
  id: string
  projectId: string
  taskId?: string
  agentId?: AgentId
  name: string
  relPath: string
  kind: ArtifactKind
  size: number
  createdAt: number
}

export type MessageAuthor = { type: 'user' } | { type: 'agent'; agentId: AgentId } | { type: 'system' }

/** El puente con Telegram (Ajustes → Conexión). */
export interface TelegramStatus {
  /** Hay un token de bot guardado. */
  configured: boolean
  /** Está preguntando a Telegram por mensajes nuevos. */
  running: boolean
  botName?: string
  /** El último fallo al hablar con Telegram. */
  error?: string
  /** Ya hay un chat enlazado. */
  paired: boolean
  chatName?: string
  /** El código para enlazar el chat (mientras no hay ninguno). */
  pairCode?: string
  /** Cuándo caduca ese código (ms); después sale uno nuevo. */
  pairCodeExpiresAt?: number
  /** Enlace bloqueado hasta este momento (ms) por demasiados códigos incorrectos. */
  pairLockedUntil?: number
  /** Alguien intentó enlazar el bot desde un grupo (solo se permite un chat privado). */
  groupAttempt?: { at: number; title?: string }
  /** El proyecto al que va lo que se escribe. */
  projectId?: string
  /** Mensajes o archivos esperando para salir (Telegram no contestaba); se reintentan solos. */
  pending?: number
}

/** Hablar con kywai desde Slack (src/main/slack.ts): una app con Socket Mode, enlazada a un canal o un mensaje directo. */
export interface SlackStatus {
  /** Están los dos tokens (bot y app). */
  configured: boolean
  /** La conexión con Slack está abierta o reintentando. */
  running: boolean
  /** Enlace que abre Slack con la app ya rellenada (manifiesto). */
  createUrl: string
  /** Nombre del espacio de Slack. */
  team?: string
  error?: string
  paired: boolean
  /** «#canal» o «mensaje directo». */
  channelName?: string
  /** Todo el canal puede pedir trabajo (si no, solo quien lo enlazó). */
  allowAll: boolean
  pairCode?: string
  projectId?: string
}

/** Hablar con kywai desde Microsoft Teams (src/main/teams.ts): con tu cuenta por Microsoft Graph, en un chat que eliges. */
export interface TeamsStatus {
  /** Hay una app de Microsoft Entra con la que entrar (la de kywai o una propia). */
  available: boolean
  /** Se usa la app de Entra que pegó el usuario. */
  ownApp: boolean
  signedIn: boolean
  running: boolean
  /** Nombre de la cuenta de Microsoft. */
  account?: string
  /** Mientras se entra: el código y dónde escribirlo. */
  loginCode?: string
  loginUrl?: string
  error?: string
  chatId?: string
  chatName?: string
  /** Todos los del chat pueden pedir trabajo (si no, solo tú). */
  allowAll: boolean
  projectId?: string
}

/** Hablar con kywai por WhatsApp (src/main/whatsapp.ts): vinculado con un QR, solo tu chat contigo mismo. */
export interface WhatsAppStatus {
  /** Está encendido en Ajustes (se vuelve a conectar al abrir kywai). */
  enabled: boolean
  /** off: apagado o sin conexión; connecting: conectando; qr: esperando a que escanees el QR; open: vinculado. */
  state: 'off' | 'connecting' | 'qr' | 'open'
  /** El QR que escanear (data:image/png…), mientras state es «qr». */
  qr?: string
  /** Tu número vinculado (+34600…). */
  phone?: string
  name?: string
  error?: string
  /** El proyecto al que va lo que escribes. */
  projectId?: string
}

export interface ChatMessage {
  id: string
  projectId: string
  runId?: string
  /** Identificador del cliente móvil para reintentos sin duplicar mensajes o ejecuciones. */
  clientMessageId?: string
  author: MessageAuthor
  text: string
  createdAt: number
  attachments?: Attachment[]
  /** Tareas que este mensaje presenta (mensaje del planificador). */
  taskIds?: string[]
  /** Un agente pide permiso (modo «Preguntarme antes»): el chat enseña los botones mientras espera. */
  permission?: ChatPermission
  /** Un agente necesita una clave que el proyecto no tiene: el chat enseña el cuadro para escribirla (pedirSecreto.ts). */
  secretAsk?: ChatSecretAsk
  /** Traía una clave: se guardó en Secretos y aquí el texto va sin ella (claveEnElChat.ts). */
  keyHidden?: true
  /** Un agente necesita una app sin conectar: el chat enseña el botón para conectarla (pedirApp.ts). */
  appAsk?: ChatAppAsk
  artifactIds?: string[]
  /** El texto se está recibiendo en streaming. */
  streaming?: boolean
  tone?: 'normal' | 'error'
  /** Llegó de la copia de un amigo en un proyecto compartido: quién lo escribió (no se vuelve a mandar). */
  sharedFrom?: SharedAuthor
  /**
   * Petición de un invitado en un proyecto compartido en modo «Con mi aprobación»: espera a que el dueño la lance
   * (pending), la lanzó (approved) o no (rejected). La lleva el mensaje en las dos copias.
   */
  sharedAsk?: 'pending' | 'approved' | 'rejected'
  /** Respuesta rápida del triaje: direct = la contestó quien coordina; agent = la miró un solo agente, sin plan ni revisión. */
  lane?: 'direct' | 'agent'
  /** Lo que el coordinador cree que pedirás ahora (sale en gris en el cuadro de escribir; Tab lo acepta). */
  next?: string
  /** 1.26.2: lo que acaba de hacer el equipo tiene partes delicadas; el chat ofrece «Revisar seguridad». */
  securityOffer?: { surfaces: ('login' | 'pagos' | 'subidas' | 'ia' | 'datos')[] }
  /** El equipo cambió código sin tocar ninguna prueba: el chat ofrece «Crear pruebas» para estos archivos. */
  testsOffer?: { files: string[] }
  /** Fallan las comprobaciones del PR de este hilo: el chat ofrece «Hacerlo», que manda `request`. */
  ciOffer?: { number: number; request: string }
  /** Contrato común del plan (mensaje del planificador que reparte en paralelo). */
  contract?: string
  /** Plan que el coordinador propone y que espera tu visto bueno antes de empezar (al aprobarlo, taskIds). */
  proposal?: PlanProposal
  /** Mensaje de una tarea: lo que el agente va contando mientras la hace; al acabar, `text` es su resultado. */
  work?: TaskWork
  /** Tu valoración del resultado (👍/👎): va al registro de consumo y a la ficha del agente que lo hizo. */
  rating?: MessageRating
  /** Mensaje que lanzó una rutina (no lo escribiste tú en ese momento): el chat enseña «Rutina: <nombre>». */
  routine?: { id: string; name: string }
  /** Lo que podía hacer esa rutina al lanzarlo (pedir visto bueno, publicar en la rama principal): vale al aprobar su plan o retomarla. */
  routineCan?: { askApproval?: boolean; allowMain?: boolean; noche?: boolean }
  /**
   * Orden de kywai que lanzó quien coordina desde su plan porque la pediste con tus palabras (no la escribiste tú): el
   * chat enseña «Orden lanzada por <nombre>».
   */
  launchedBy?: { agentId: AgentId; name: string }
  /**
   * Mensaje de un agente que trabaja en una orden de kywai («/arreglar», «/seguridad», «/seo»…): el chat lo firma «kywai» (con
   * la cotorra) y deja al agente como detalle («kywai · con Claude»). Lo pone el motor (pushMessage).
   */
  viaKywai?: boolean
  /**
   * Lo escribió quien coordina en ese momento (el plan o la respuesta al momento), aunque no sea el primero del orden de
   * coordinadores: el chat lo firma como kywai, el orquestador, con su cotorra («kywai · con Claude»), no como «Claude».
   */
  coordinated?: boolean
  /** Rutina que Hermes propone crear porque le pediste algo que se repite o para más tarde («Crear rutina»). */
  routineProposal?: RoutineProposal
  /** Encargo que ya pediste varias veces: kywai propone guardarlo como plantilla fija («Guardar» / «Descartar»). */
  templateProposal?: TemplateProposal
  /** Habilidades de skills.sh que Hermes sugiere instalar para esta petición (nunca se instalan sin tu «Instalar»). */
  skillProposal?: SkillProposal
  /** Agentes que el coordinador te ayuda a conectar desde el chat: una fila por agente con «Conectar» y sus pasos. */
  connectGuide?: ConnectGuide
  /** Mensaje tuyo enviado directo a un agente («@Qwen …» o «/directo Qwen …»): no pasó por Hermes. */
  direct?: { agentId: AgentId; name: string }
  /**
   * Hilos que este mensaje abrió o a los que mandó tu texto: el chat enseña una tarjeta por hilo (su conversación) que
   * se actualiza sola. `sent` = tu mensaje se reenvió tal cual a ese hilo ya abierto. `from` = salió de ese otro hilo
   * porque era otro tema («Salió de…»). `fuera` = en el hilo de origen: el aviso «Esto va en otro hilo» con «Abrir
   * hilo» y «Hacerlo aquí»; `stayed`, ya se pulsó «Hacerlo aquí». `origin` = en el hilo nuevo, el enlace a su origen.
   */
  hilos?: Array<{ conversationId: string; sent?: boolean; done?: 'ok' | 'fallo' | 'espera'; note?: string; from?: string; fuera?: boolean; text?: string; stayed?: boolean; origin?: boolean; ask?: HiloAsk }>
  /** «Hilos que propongo» (vista 4, 26 dic 2026): hilos que quien coordina sugiere sin abrirlos, con «Iniciar». */
  hiloProposals?: ProposedHilo[]
  /**
   * Mensaje tuyo editado (como en Claude): las otras versiones de este punto del chat, cada una con lo que vino
   * después. `current` es la que se ve (desde 0); con las flechas ‹ › se cambia (switchMessageVersion).
   */
  versions?: ChatVersions
  /** «Responder» bajo la respuesta de un agente: este mensaje va a ese mismo agente sobre esa respuesta (cita corta). */
  replyTo?: ChatReplyRef
  /** Mensaje lanzado con una plantilla de tareas (botón de encima del chat o «/orden …»): el chat la nombra. */
  template?: { id: string; name: string }
  /** Tus palabras llevadas a otro hilo (cambio de tema, «Hacerlo aquí»): no cuentan como una petición nueva tuya. */
  moved?: boolean
  /** Mensaje traído de otra app (⚙ → «Importar de otras apps…»): el chat enseña ese nombre como autor de la respuesta. */
  importedFrom?: string
  /**
   * Nota de voz enviada al momento: se ve en el chat mientras el equipo la pasa a texto (transcribing); al tenerla, el
   * mensaje lleva lo dicho y va al equipo (sent). failed: no se pudo pasar a texto (el motivo va en un aviso aparte).
   */
  voiceNote?: 'transcribing' | 'sent' | 'failed'
  /**
   * Preguntas con opciones que te hace el agente (o el coordinador) al final de su respuesta: el chat las enseña como
   * una tarjeta (una cada vez, la recomendada marcada y un campo para escribir la tuya). Ver src/shared/agentQuestions.ts.
   */
  questions?: ChatQuestions
  /** Tarjeta entre dos pasos de una receta (plantilla por pasos): qué receta, sus pasos y el que acaba de terminar. */
  recipe?: RecipeState
  /**
   * «Hablar con kywai»: lo que se dice en una conversación por voz, escrito en el chat según se habla (`live` mientras
   * dura) y guardado después como historial. Una conversación puede tener varios tramos si entre medias se encargó algo.
   */
  liveTranscript?: LiveTranscript
  /** Contesta sobre un resultado que ya está en el chat: en vez de repetirlo, lleva a él (resultRef.ts). */
  about?: MessageAbout
}

/** Quién habla en una conversación por voz: tú, la voz de kywai o un aviso del equipo (un encargo enviado, un fallo). */
export type LiveTranscriptWho = 'user' | 'voice' | 'team'

export interface LiveTranscriptLine {
  who: LiveTranscriptWho
  text: string
  /** El equipo terminó este encargo: el chat enseña un botón que lleva a su resultado, sin copiarlo aquí. */
  runId?: string
}

export interface LiveTranscript {
  lines: LiveTranscriptLine[]
  /** La conversación sigue: el chat lo marca «en directo». */
  live?: boolean
}

/** Lo que manda la interfaz (o Órbita) para escribir o actualizar un tramo de conversación por voz en el chat. */
/** «Hablar con kywai» → leer_del_chat: qué abrir («el borrador de Claude») en qué conversación. */
export interface LiveReadInput {
  projectId: string
  conversationId?: string
  que: string
  /** Un documento largo: empieza a leer donde sale esto («D6», «preguntas», un título). */
  buscar?: string
  /** Sigue leyendo desde aquí (el «siguiente» que devolvió la lectura anterior). */
  desde?: number
}

export interface LiveTranscriptInput {
  projectId: string
  conversationId?: string
  /** El mismo id en cada actualización del tramo (lo crea quien habla). */
  id: string
  lines: LiveTranscriptLine[]
  live: boolean
}

/** Una receta en marcha: sus pasos (ya con los huecos rellenos), el paso que toca (desde 0) y si sigue sola. */
export interface RecipeState {
  name: string
  templateId?: string
  steps: string[]
  index: number
  auto?: boolean
}

/** Una opción de una pregunta del agente. */
export interface AgentQuestionOption {
  label: string
  /** Qué pasa si la eliges, en una frase. */
  detail?: string
  /** La que el agente elegiría (una por pregunta; en las de varias, puede marcar más). */
  recommended?: boolean
}

export interface AgentQuestion {
  question: string
  options: AgentQuestionOption[]
  /** Se pueden elegir varias opciones a la vez (casillas); si no, una sola. */
  multiple?: boolean
}

/** Tu respuesta a una pregunta: una opción (su índice), lo que escribiste o nada (Omitir). */
export interface AgentQuestionAnswer {
  choice?: number
  /** Las elegidas en una pregunta de varias (con o sin texto escrito además). */
  choices?: number[]
  text?: string
  skipped?: boolean
}

/**
 * Las preguntas con las que un hilo te espera, copiadas en su aviso del chat principal (como en Claude: te lo pregunta
 * quien coordina y contestas ahí mismo). messageId es el mensaje del hilo que las hizo; la respuesta va a ese hilo.
 */
export interface HiloAsk {
  messageId: string
  questions: ChatQuestions
}

export interface ChatQuestions {
  items: AgentQuestion[]
  /** Ya contestadas: cuándo y qué (la tarjeta se queda plegada con el resumen). */
  answered?: { at: number; answers: AgentQuestionAnswer[] }
}

/** La respuesta de un agente a la que contestas con «Responder»: el chat enseña la cita encima de tu mensaje. */
export interface ChatVersions {
  /** La versión que se ve, desde 0 (de la más antigua a la más nueva). */
  current: number
  /** Las demás versiones: su número y su parte del chat (el mensaje tuyo y lo que vino después, con sus tareas). */
  others: ChatVersion[]
}

export interface ChatVersion {
  at: number
  messages: ChatMessage[]
  tasks: Task[]
}

export interface ChatReplyRef {
  messageId: string
  agentId: AgentId
  name: string
  /** El principio de esa respuesta, en una línea. */
  excerpt: string
}

/** Te sirvió (up) o no (down). */
export type MessageRating = 'up' | 'down'

/** Un paso de lo que cuenta un agente mientras trabaja. */
/** Un archivo nuevo que el agente ha creado o abierto mientras trabaja (una captura, un documento). */
export interface WorkFile {
  /** Ruta relativa al proyecto (su carpeta de trabajo o la interna). */
  relPath: string
  name: string
  image: boolean
  size: number
}

/** Una herramienta de un grupo: con su id se pide su detalle (comando, cambios, resultado) al registro de la tarea. */
export interface WorkToolRef {
  /** Id de su entrada en el registro de la tarea (GET /tasks/{taskId}/trace). */
  id: string
  tool: TraceTool
  /** Resultado; sin indicar = todavía sin resultado. */
  ok?: boolean
  /** Líneas que añade y quita, si cambia un archivo. */
  add?: number
  del?: number
}

/** Lo hecho en toda la tarea, para el resumen de una línea que se despliega. */
export interface WorkTotals {
  /** «Ejecutó 14 comandos, editó 3 archivos y creó 2 archivos». */
  summary: string
  failed?: number
  add?: number
  del?: number
}

export type WorkStep =
  /** Lo que dice que hace, qué problema encontró, cómo lo resuelve (una o dos frases). */
  | { kind: 'note'; text: string }
  /** Herramientas seguidas, en una línea («Ejecutó 3 comandos y editó 2 archivos»); `items`, cada una. */
  | {
      kind: 'tools'
      summary: string
      items: string[]
      more?: number
      failed?: number
      /** Una por cada item (mismo orden): su id para pedir el detalle, su resultado y sus líneas. */
      refs?: WorkToolRef[]
      /** Líneas que añade y quita el grupo entero. */
      add?: number
      del?: number
    }
  /** Archivos que acaba de crear o abrir (las imágenes se ven en el chat para saber por dónde va). */
  | { kind: 'files'; files: WorkFile[] }

export interface TaskWork {
  taskId: string
  title: string
  /**
   * running mientras trabaja; stopped si se detuvo o se cerró la app antes de acabar; blocked si el agente dijo que le
   * falta algo («BLOQUEADA») y espera tu decisión (no es un fallo: puede traer resultado parcial).
   */
  status: 'running' | 'done' | 'failed' | 'stopped' | 'blocked'
  steps: WorkStep[]
  /** Pasos del principio que ya no caben (están en el registro completo de la tarea). */
  hidden?: number
  /** Todo lo que hizo hasta ahora (también lo que ya no cabe en steps), en una línea. */
  totals?: WorkTotals
  /** Número de la tarea en el proyecto (#7): distingue dos tareas en paralelo del mismo agente. */
  seq?: number
  /** Quién la hace de verdad si no es el autor del mensaje (un becario de ese agente): «Claude · Becario». */
  by?: string
  /** Su lista de pasos (la última que escribió el agente), para tacharla en el chat como hace Claude. */
  todo?: WorkTodo[]
  /** La respuesta final ya cuenta este resultado: su informe sale plegado («Ver informe completo»). */
  folded?: true
}

/** Un paso de la lista del agente: hecho, en curso o por hacer. */
export interface WorkTodo {
  text: string
  state: 'done' | 'active' | 'pending'
}

/** El resultado ya mostrado del que habla una respuesta: el chat enseña un botón que lleva a él. */
export interface MessageAbout {
  messageId: string
  /** Si está en otra conversación (un hilo de este chat). */
  conversationId?: string
  title: string
}

/** Una tarea del plan propuesto: todavía no existe; se crea al aprobar el plan. */
export interface ProposedTask {
  key: string
  title: string
  description: string
  agentId: AgentId
  difficulty: Difficulty
  /** keys de las tareas de este plan que tienen que terminar antes. */
  dependsOn: string[]
  deliverable: 'file' | 'text'
  acceptance?: string
  files?: string[]
  /** Continúa lo que ese mismo agente hizo en la petición anterior (retoma su sesión del CLI). */
  continues?: boolean
  /** Solo junta las partes (Task.joins). */
  joins?: boolean
  /** Consulta rápida de solo mirar el proyecto (modelo rápido, encargo corto, sin cola). */
  quick?: boolean
}

/** Un proveedor de modelos de Hermes y sus modelos (los que lista `hermes model`). */
export interface HermesProvider {
  /** Lo que se le pasa con --provider (un proveedor propio de Hermes o un nombre de `providers:` de su config). */
  id: string
  label: string
  models: string[]
}

/** «/model»: con qué modelo coordina Hermes y cuáles puede usar. */
export interface HermesModelsInfo {
  /** Hermes Agent está instalado (tiene su config.yaml). */
  installed: boolean
  /** fromApp: elegido con «/model» en kywai; si no, el de la configuración de Hermes. */
  current: { provider: string; model: string; fromApp: boolean }
  /** El de su configuración (lo que eliges con `hermes model` en la terminal). */
  hermesDefault: { provider: string; model: string } | null
  providers: HermesProvider[]
  /** Cuándo actualizó Hermes estas listas por última vez (ms). */
  updatedAt: number | null
}

/**
 * Plan del coordinador a la espera de tu visto bueno. pending: espera tu respuesta; approved: aprobado (ya en
 * marcha); revised: le pediste cambios y propuso otro; rejected: lo descartaste.
 */
/**
 * Rutina que propone Hermes. pending: espera que la crees o la descartes · created: creada (routineId) ·
 * dismissed: descartada. `command` es la orden «/rutina …» equivalente (para cambiarla en el cuadro de texto).
 */
/** Plantilla fija que kywai propone cuando el mismo encargo sale por tercera vez (src/shared/repeatRequests.ts). */
export interface TemplateProposal {
  status: 'pending' | 'created' | 'dismissed'
  name: string
  prompt: string
  /** Veces que lo pediste (contando la última). */
  count: number
  /** El agente que lo hizo bien la última vez: la plantilla irá directa a él. */
  agentId?: string
  agentName?: string
  templateId?: string
  /** «/orden» con la que también se lanza. */
  command?: string
  decidedAt?: number
}

export interface RoutineProposal {
  status: 'pending' | 'created' | 'dismissed'
  name: string
  request: string
  trigger: RoutineTrigger
  command: string
  routineId?: string
  decidedAt?: number
}

/**
 * Habilidades que propone Hermes antes de una tarea. pending: esperan a que instales alguna o las descartes ·
 * done: instalaste alguna · dismissed: descartadas. `query` es lo que buscó en skills.sh.
 */
/** Un agente que conectar desde el chat: su id, el programa que se instala y abre su inicio de sesión, y su nombre. */
export interface ConnectGuideItem {
  agentId: AgentId
  tool: SetupToolId
  name: string
}

export interface ConnectGuide {
  items: ConnectGuideItem[]
  /**
   * La tarjeta va con un fallo de ese agente: «auth» (falta iniciar sesión o su clave) o «missing» (falta su programa).
   * Se explica en palabras sencillas y con un solo botón para arreglarlo.
   */
  fix?: 'auth' | 'missing'
  /** En kywai cloud, dónde se arregla: la página de agentes de Mi cuenta (allí se pega la clave o se inicia sesión). */
  fixUrl?: string
}

export interface SkillProposal {
  status: 'pending' | 'done' | 'dismissed'
  query: string
  items: SkillSuggestion[]
  decidedAt?: number
}

/** La clave de ElevenLabs de este equipo (nunca la clave en sí). */
export interface ElevenStatus {
  connected: boolean
  /** Caracteres que quedan este mes (null si no se sabe). */
  left?: number | null
  error?: string
}

export interface SkillSuggestion {
  source: string
  skillId: string
  name: string
  installs: number
  verified: boolean
  /** Ya la instalaste desde esta tarjeta. */
  installed?: boolean
}

export interface PlanProposal {
  status: 'pending' | 'approved' | 'revised' | 'rejected'
  tasks: ProposedTask[]
  /** Petición completa (con los cambios pedidos al revisarlo): es la que reciben los agentes al aprobarlo. */
  request: string
  /** Adjuntos de la petición (van con las tareas al aprobarlo). */
  attachmentIds?: string[]
  contract?: string
  /** Lo que se anota en la memoria del proyecto al aprobarlo (son tus palabras). */
  memory?: Array<{ kind: MemoryKind; text: string; replaces?: string }>
  /** Los huecos que vieron otros agentes al revisar el plan: van en el encargo de cada tarea al aprobarlo. */
  findings?: string[]
  decidedAt?: number
  /** Va aparte de lo que se habla (lo visto en otro PR): un mensaje nuevo no la cambia ni la aprueba, solo su botón. */
  aparte?: boolean
}

export interface Transfer {
  id: string
  fromId: AgentId | 'core' | 'user'
  toId: AgentId | 'core'
  label: string
  taskId?: string
  payload: { title: string; summary?: string; files?: string[] }
  createdAt: number
}

// ---------- Cuotas ----------

/** Qué representa el indicador. */
export type QuotaKind =
  | 'usage' // cuota de uso de una suscripción (ventana de horas / semana)
  | 'tokens' // presupuesto de tokens configurado por ti
  | 'requests' // presupuesto de solicitudes configurado por ti
  | 'local' // ejecución local
  | 'credits' // créditos kywai (el Agente kywai de kywai Cloud)

export type QuotaSource = 'real' | 'estimate' | 'config' | 'demo' | 'none'

export interface QuotaInfo {
  id: string
  label: string
  kind: QuotaKind
  agentIds: AgentId[]
  /** 0..100 restante. null = No disponible. */
  remainingPct: number | null
  remaining?: number | null
  limit?: number | null
  unit?: string
  /** Descripción del periodo ("Ventana semanal", "Diario"). */
  period?: string
  resetsAt?: number | null
  updatedAt?: number | null
  source: QuotaSource
  /** Ejecución local configurada como ilimitada. Única situación en la que se muestra ∞. */
  unlimited?: boolean
  note?: string
  /** Consumo registrado por la app en el periodo actual. */
  usedTokens?: number
  usedRequests?: number
  /** Consumo registrado por la app en los últimos 7 días (para los que no tienen dato de cuota). */
  usedWeekTokens?: number
  usedWeekRequests?: number
  /** Arreglo que la app puede hacer sola: 'claude-direct' = Claude Code pasa por otro servidor (p. ej. OmniRoute). */
  fix?: 'claude-direct'
  /** Saldo de la cuenta en vez de un %: los que pagan por uso (Codewhale con DeepSeek). */
  money?: { amount: number; currency: string; available: boolean }
  /** Créditos kywai que le quedan a quien usa el Agente kywai (en vez de un % de cuota de suscripción). */
  credits?: { total: number; month: number; bought: number; unlimited: boolean; perCredit: number; answers: number }
}

/** Presupuesto configurable para grupos sin datos reales. */
export interface QuotaBudget {
  limit: number
  unit: 'tokens' | 'solicitudes'
  period: 'diario' | '5h' | 'semanal'
}

export interface QuotaGroupConfig {
  id: string
  label: string
  provider: ProviderKind | 'local'
  budget?: QuotaBudget
  unlimited?: boolean
}

export interface QuotaThresholds {
  /** Por debajo o igual: advertencia. */
  warn: number
  /** Por debajo: alerta roja. */
  alert: number
}

// ---------- Modelos locales ----------

export interface LocalModel {
  /** Identificador que se usa para ejecutarlo (p. ej. "qwen3:14b" o "google/gemma-4-12b-qat"). */
  id: string
  /** Nombre legible. */
  label: string
  sizeBytes?: number
  params?: string
  quantization?: string
}

export interface LocalEngineStatus {
  engine: LocalEngine
  /** El programa está instalado en este equipo. */
  installed: boolean
  /** Su servidor local responde. */
  running: boolean
  models: LocalModel[]
  /** Se puede encender el servidor desde la app. */
  canStart: boolean
  /** Se pueden descargar modelos desde la app. */
  canPull: boolean
  /** Solo en «colibri»: otros servidores compatibles con OpenAI que responden en este equipo (llama.cpp, Jan…). */
  found?: LocalServerFound[]
  /**
   * En kywai cloud el motor no está aquí: corre en el equipo que presta sus modelos (la app de escritorio, por el
   * puente). `bridge` lo marca; `device` es el nombre de ese equipo (sin él, no hay ninguno conectado).
   */
  bridge?: true
  device?: string
}

/** Un servidor de modelos local encontrado en este equipo (localServers.ts). */
export interface LocalServerFound {
  /** Qué es: «llama.cpp», «KoboldCpp», «Jan»… */
  name: string
  /** Su dirección, «http://127.0.0.1:<puerto>». */
  url: string
  /** Los modelos que sirve (sus ids). */
  models: string[]
}

export type LocalPullStatus = 'starting' | 'downloading' | 'verifying' | 'done' | 'error' | 'cancelled'

export interface LocalPullState {
  model: string
  status: LocalPullStatus
  completed?: number
  total?: number
  message?: string
}

/** Lo que usa un agente local en un equipo concreto (AgentConfig.onDevices). */
export interface LocalDeviceChoice {
  engine: LocalEngine
  model: string
  modelLabel: string
  /** Nombre del equipo cuando se eligió (para enseñarlo). */
  device?: string
  at: number
}

/** Cambió el equipo que presta sus modelos a kywai cloud: qué hizo cada agente local (aviso «Ahora usas tu MacBook»). */
export interface BridgeDeviceChange {
  device: { id: string; name: string }
  previous?: { id: string; name: string }
  agents: {
    agentId: AgentId
    name: string
    engine: LocalEngine
    model: string
    modelLabel: string
    /** saved: lo que elegiste en este equipo; kept: lo que ya usaba también está aquí; auto: kywai eligió lo que hay aquí; none: aquí no hay nada listo. */
    how: 'saved' | 'kept' | 'auto' | 'none'
  }[]
}

export interface SetLocalAgentInput {
  agentId: AgentId
  engine: LocalEngine
  model: string
  modelLabel: string
  name?: string
}

// ---------- Modelos por dificultad ----------

/** Con qué proveedor trabaja Hermes (paso «Conéctalo» de su ventana). */
export type HermesEndpointKind = 'openrouter' | 'omniroute' | 'custom' | 'kywai'

export type HermesEndpointResult =
  | { ok: true; provider: string; model: string; models: number }
  /** key: clave con formato raro · url: dirección no válida · offline: no responde · auth: no acepta la clave · bad: no parece compatible con OpenAI · empty: contesta, pero sin modelos (OmniRoute sin ningún proveedor conectado). */
  | { ok: false; reason: 'key' | 'url' | 'offline' | 'auth' | 'bad' | 'empty' | 'prueba' | 'cuenta' | 'plan' }

/** OmniRoute en este equipo («Instalar y preparar OmniRoute» en «Configura Hermes»). */
export interface OmniRouteState {
  installed: boolean
  /** Contesta en su puerto (lo encendiera kywai o tú). */
  running: boolean
  /** Lo encendió kywai (lo apaga al cerrar). */
  startedByKywai: boolean
  /** Su panel, donde se conecta un proveedor. */
  panelUrl: string
  /** La contraseña del panel que puso kywai (no está si ya tenía una tuya). */
  password?: string
}

/** Lo que devuelve «Instalar y preparar OmniRoute». */
export interface OmniRoutePrepared {
  ok: boolean
  message: string
  cancelled?: boolean
  state?: OmniRouteState
}

export interface ModelOption {
  id: string
  label: string
  /** «El más nuevo» de una familia: cuál es ahora («opus» → «Opus 5.6»). */
  now?: string
  note?: string
}

export interface ModelChoice {
  model: string
  label: string
}

export interface AgentCheckResult {
  ok: boolean
  /** Lo que contestó (si respondió). */
  reply?: string
  /** Por qué falló, en palabras sencillas. */
  error?: string
  /** Paso a paso (diagnostics.ts): en qué paso se atasca. */
  steps?: DiagStep[]
  stuckAt?: DiagStepId
}

/** Diagnóstico paso a paso (src/main/diagnostics.ts). */
export type DiagStepId = 'program' | 'internet' | 'account' | 'reply'
export interface DiagStep {
  id: DiagStepId
  label: string
  /** true bien, false se atasca aquí, null sin probar (o no hace falta). */
  ok: boolean | null
  detail?: string
  /** Qué hacer, si se atasca aquí. */
  hint?: string
}
export interface AgentDiagnosis {
  agentId: string
  name: string
  ok: boolean
  stuckAt?: DiagStepId
  steps: DiagStep[]
}
export interface DiagnosisResult {
  internet: boolean
  agents: AgentDiagnosis[]
  /** Para copiar o enviar con el aviso: sin claves ni el texto de los chats. */
  report: string
}

/** Cómo se conecta un agente desde la app en kywai cloud. */
export interface CloudAgentSetup {
  /** Entra con su cuenta o suscripción (enlace de su web): de quién es. */
  account: { provider: string } | null
  /** Se conecta pegando una clave: cuál («la clave de OpenRouter») y dónde se crea; `user`, si también pide el correo. */
  key: { label: string; url: string; user?: string } | null
  /** Funciona sin cuenta ni clave. */
  none: boolean
  /** Lo recomendado es la clave (gratis, o no tiene cuenta). */
  keyFirst: boolean
  /** Ya tiene una clave guardada. */
  keySaved: boolean
}

export interface CloudAgentJob {
  status: 'installing' | 'testing' | 'connected' | 'failed'
  /** key: no parece una clave · rejected: el proveedor no la acepta · quota: sin saldo o fuera del nivel gratuito ·
   *  model: ese modelo no existe para la clave · busy: el proveedor está saturado (503) · network: el espacio no llega
   *  al proveedor · test: no respondió a la prueba. */
  reason?: 'install' | 'test' | 'key' | 'rejected' | 'quota' | 'model' | 'busy' | 'network'
  /** Lo que dijo el programa al fallar (recortado, sin la clave). */
  detail?: string
  /** Gemini se quedó con otro modelo porque el elegido no iba con esa clave (su nombre para enseñar). */
  model?: string
}

export interface CloudAgentLogin {
  status: 'idle' | 'starting' | 'pending' | 'checking' | 'connected' | 'cancelled' | 'expired' | 'failed'
  url?: string
  code?: string
  paste?: boolean
  /** Lo que se pega es la dirección de la página final (http://localhost…), no un código. */
  pasteUrl?: boolean
  sent?: boolean
  reason?: string
}

export interface SetAgentModelsInput {
  agentId: AgentId
  /** Tareas fáciles (becarios). null = sin modelo ligero. */
  light: ModelChoice | null
  /** Tareas normales. */
  standard: ModelChoice
  /** Tareas difíciles. null = usar el habitual. */
  strong: ModelChoice | null
}

// ---------- Proyecto ----------

/** Lo opcional de la ventana «Nuevo proyecto»: de qué trata (va a sus instrucciones) y rutas de archivos o carpetas. */
export interface NewProjectExtra {
  about?: string
  filePaths?: string[]
  /** Repositorios de GitHub («dueño/repo»); el primero es la carpeta de trabajo. */
  repos?: string[]
  /** Permisos solo en este proyecto; sin él, el ajuste general. */
  agentAccess?: AgentAccess
}

/** Lo que se puso en «Contexto» de un proyecto. */
export interface ProjectContext {
  about: string
  documentos: Array<{ id: string; name: string }>
}

export interface ProjectSummary {
  id: string
  name: string
  /** Carpeta interna del proyecto (chat, adjuntos, resultados). */
  dir: string
  /** Carpeta del usuario donde los agentes pueden leer y editar (acceso concedido explícitamente). */
  workDir?: string
  /** Permisos de los agentes solo en este proyecto («/permisos»); sin él, vale el ajuste general (AppConfig.agentAccess). */
  agentAccess?: AgentAccess
  /** Repositorios de GitHub con los que trabaja el equipo. */
  repos?: RepoDeProyecto[]
  createdAt: number
  updatedAt: number
  /** En «Favoritos» de la barra lateral. */
  pinned?: boolean
  /** El equipo está trabajando en él ahora (solo en la lista de proyectos; no se guarda). */
  busy?: boolean
  /** Copia de un proyecto compartido con amigos (kywai Cloud): se sincroniza con las de los demás. */
  shared?: SharedLink
}

/**
 * Orden manual de la barra lateral (al arrastrar). `favorites` mezcla proyectos (`p:<id>`) y chats
 * (`c:<proyecto>:<chat>`); `chats` guarda el orden de los chats de cada proyecto. Lo que no sale va arriba, por fecha.
 */
export interface SidebarOrder {
  projects: string[]
  favorites: string[]
  chats: Record<string, string[]>
}

/** Una conversación de un proyecto. La abierta vive en el proyecto; las demás, guardadas en conversaciones/. */
/** Quién puso el título de una conversación: tú a mano («user») o el coordinador al leer el primer mensaje («ai»). */
export type TitleBy = 'user' | 'ai'

export interface ConversationSummary {
  id: string
  projectId: string
  /** Lo pone el coordinador (de qué trata) o, mientras tanto, el comienzo de tu primer mensaje; se puede renombrar. */
  title: string
  createdAt: number
  updatedAt: number
  /** Mensajes que tiene (para no listar conversaciones vacías como si tuvieran algo). */
  messageCount: number
  /** Es la abierta ahora en el proyecto. */
  current?: boolean
  /** En «Favoritos» de la barra lateral. */
  pinned?: boolean
  /** Traída de otra app («Claude Code», «Codex», «ChatGPT», «Claude.ai»). */
  importedFrom?: string
  /** El equipo está trabajando en ella (aunque no sea la abierta: sigue en segundo plano). */
  busy?: boolean
  /** ID de sesión: no cambia nunca y es lo que copia «Copiar session id» (src/shared/chatSession.ts). */
  chatSessionId?: string
  /** Es un hilo del chat principal (ver src/shared/hilos.ts): su encargo, su estado y de qué chat nació. */
  hilo?: HiloSummary
}

/** Un resultado del buscador (Ctrl+K): conversaciones, tareas, resultados y memoria de todos los proyectos. */
export interface SearchHit {
  kind: 'conversation' | 'task' | 'artifact' | 'memory' | 'project'
  projectId: string
  projectName: string
  /** Conversación donde está (las tareas y los mensajes); vacío si es la abierta o no aplica. */
  conversationId?: string
  title: string
  /** Trozo del texto alrededor de lo encontrado. */
  snippet: string
  at: number
  /** Id de la tarea o del resultado, para abrirlo. */
  ref?: string
  /** Conversaciones: el mensaje encontrado (al abrir, el chat baja hasta él y lo resalta). */
  messageId?: string
  /** Conversaciones: cuántos mensajes de esa conversación coinciden. */
  matchCount?: number
  /** Conversaciones: los primeros mensajes que coinciden (hasta 5), para elegir a cuál ir. */
  matches?: SearchMatch[]
  /** Encontrado por significado (no lleva las palabras buscadas tal cual). */
  semantic?: boolean
}

/** Un mensaje que coincide dentro de una conversación encontrada. */
export interface SearchMatch {
  messageId: string
  snippet: string
  at: number
  /** Quién lo escribió: 'user', 'system' o el id del agente. */
  by: string
}

/** Quién escribió lo buscado: tú, cualquier agente o uno en concreto (su id). */
export type SearchAuthor = 'user' | 'agents' | AgentId

/** Opciones del buscador del historial. */
export interface SearchOptions {
  /** Solo en este proyecto. */
  projectId?: string
  /** Solo lo de esta fecha en adelante (ms). */
  since?: number
  /** Solo mensajes de quien sea (con esto no salen resultados, memoria ni nombres de proyecto). */
  author?: SearchAuthor
  /** Cuántos resultados como mucho (40 si no se dice; hasta 400). */
  limit?: number
}

/** Resultado del buscador: los primeros `limit` y cuántos hay en total (para «Ver más»). */
export interface SearchResult {
  hits: SearchHit[]
  total: number
  /** Aviso para enseñar debajo (p. ej. que la búsqueda por significado se está preparando). */
  note?: string
  /** La nota es un aviso fijo (algo no arrancó): no hace falta volver a buscar solo dentro de un rato. */
  noteStays?: boolean
}

export interface ProjectState {
  project: ProjectSummary
  /** Conversación abierta: su id, título y cuándo empezó (los proyectos antiguos no lo tienen hasta el primer cambio). */
  conversation?: { id: string; title: string; createdAt: number; pinned?: boolean; importedFrom?: string; titleBy?: TitleBy; chatSessionId?: string; hilo?: HiloInfo }
  /** Conversaciones guardadas (no la abierta), de la más reciente a la más antigua. */
  conversations?: ConversationSummary[]
  /** Ya se pasaron a conversaciones las copias antiguas de historial/ (las de «Limpiar el chat»). */
  historyImported?: boolean
  /** Ya se borraron las copias antiguas de avances/ y se quitaron de Entregables (una vez por proyecto). */
  avancesCleaned?: boolean
  /** Ya se quitaron de Entregables y Resultados los archivos de repos/ y graphify-out/ (una vez por proyecto). */
  reposCleaned?: boolean
  /** Ya se quitaron de Entregables y Resultados los archivos de conversaciones/ (una vez por proyecto). */
  conversacionesCleaned?: boolean
  messages: ChatMessage[]
  tasks: Task[]
  artifacts: Artifact[]
  attachments: Attachment[]
  /** Memoria del proyecto: decisiones, hechos, preferencias y pendientes con su procedencia. */
  memory?: MemoryEntry[]
  /** «No volver a recordarlo»: textos (normalizados) que los agentes ya no pueden anotar en la memoria. */
  memoryForgotten?: string[]
  /** Último número de entrada de la memoria dado (m12 → 12): un id borrado no se vuelve a usar. */
  memorySeq?: number
  /** Instrucciones del usuario para todos los agentes de este proyecto (cómo probar, estilo, qué no tocar…). */
  instructions?: string
  /** Adjuntos que el usuario dio como contexto al crear el proyecto (ventana «Nuevo proyecto»): los agentes los leen. */
  contextIds?: string[]
  /** «Código escueto (Ponytail)»: los agentes reciben las reglas de Ponytail (el código mínimo que resuelve la tarea). Opción apagada de fábrica: solo `true` = lo encendió el usuario. */
  leanCode?: boolean
  /** «Respuestas para TDAH»: las respuestas al usuario empiezan por lo que puede hacer ya, con pasos numerados y sin rodeos. Opción ENCENDIDA de fábrica: solo `false` = la apagó el usuario. */
  adhdMode?: boolean
  /** «Repetir lo que entendí»: si la petición es larga o ambigua, la respuesta empieza con una línea «Entendí: …». Encendida de fábrica: solo `false` = la apagó el usuario. */
  restateMode?: boolean
  /** «Notas privadas hasta que las compartas»: lo que anota un agente solo lo ve él hasta que el usuario lo comparte. Apagada de fábrica: solo `true` = la encendió el usuario. */
  privateNotes?: boolean
  /** Carpeta de Obsidian (bóveda) del proyecto: kywai escribe allí la memoria como notas .md y los agentes leen las notas del usuario (obsidian.ts). */
  obsidianVault?: string
  /** Cuándo se escribieron por última vez las notas en Obsidian, y el error si la última vez falló. */
  obsidianSyncedAt?: number
  obsidianError?: string
  /** Rutinas: peticiones que se lanzan solas (a una hora, por webhook o al cambiar archivos). */
  routines?: Routine[]
  /** Notas y recordatorios del calendario (shared/calendario.ts), de la persona y de los agentes. */
  calendario?: NotaCalendario[]
  /** Zona horaria de quien usa el calendario (IANA), para leer y escribir las horas que dan los agentes. */
  calendarioZona?: string
  /** Tareas terminadas que esperan el «Resumen del día» (shared/calendario.ts): al acabar el día se vuelven una sola nota. */
  calendarioDiario?: TareaDelDia[]
  /** Ejecución en curso al abrir el proyecto (la más reciente; no se guarda). */
  activeRunId?: string
  /** Todas las peticiones en marcha del proyecto, de la más antigua a la más reciente (no se guarda). */
  activeRunIds?: string[]
}

/** Qué hacer con un comando de terminal que encaja con una regla. Gana la más fuerte. */
export type CommandRuleAction = 'permitir' | 'avisar' | 'preguntar' | 'bloquear'

/** Una regla de comandos (el mismo JSON que lee el motor en Rust, rust/reglas-comandos). */
export interface CommandRule {
  /** Programa sin ruta ni .exe; admite * y ?. También encaja con sudo/env… y con el cmdlet de un alias de PowerShell. */
  programa: string
  /** Cada patrón tiene que encajar con algún argumento (en Bash, «-r» encaja con «-rf»; en PowerShell, «-recurse» con «-Rec»). */
  contiene?: string[]
  /** Solo si recibe por tubería lo de otro programa (curl … | sh). */
  trasTubo?: boolean
  accion: CommandRuleAction
  nota?: string
  /** Apagada: se queda en la lista pero no cuenta. */
  activa?: boolean
}

/** Lo que el motor decide para un comando (probar una regla en Ajustes). */
export interface CommandRuleCheck {
  accion: CommandRuleAction
  regla: number | null
  programa: string | null
  motivo: string
}

export interface AppConfig {
  /** Versión del formato (para migrar configuraciones antiguas). */
  configVersion?: number
  workspaceRoot: string
  agents: AgentConfig[]
  stations: StationConfig[]
  quotaGroups: QuotaGroupConfig[]
  thresholds: QuotaThresholds
  /** Agente que planifica y reparte. Si no está disponible se usa el siguiente de la lista. */
  plannerOrder: AgentId[]
  maxParallel: number
  /** Solo en kywai Cloud: agentes a la vez que permite el plan (Cloud 3, Pro 6, Pro Max 10). Lo pone la app al leer el plan. */
  planParallel?: number
  agentAccess: AgentAccess
  /**
   * Reglas de comandos de terminal (⚙ → Agentes → Reglas de comandos): bloquear, preguntar o avisar antes de que un
   * agente ejecute algo. Sin él, valen las de fábrica (rust/reglas-comandos). El motor es Rust (`kywai-reglas`).
   */
  commandRules?: CommandRule[]
  /**
   * «Permitir siempre» de «Tu ordenador» (ordenador:ver, ordenador:usar): no se vuelve a preguntar, ni tras reiniciar.
   * Se olvida al cambiar los permisos de los agentes o con «Olvidar» en Ajustes → Agentes.
   */
  computerAlways?: string[]
  /**
   * «Permitir siempre en este proyecto» (permissions.ts): «idProyecto|clave» («Bash:npm», «WebFetch»…). No se vuelve a
   * preguntar, ni tras reiniciar; se ven y se quitan en Ajustes → Agentes. Los límites fijos nunca entran aquí.
   */
  permisosFijos?: string[]
  /** «Preguntarme antes»: los comandos de solo lectura (ls, cat, git status…) pasan sin preguntar. Si falta, encendido. */
  permisosLectura?: boolean
  /** «Preguntarme antes»: un revisor automático deja pasar lo rutinario y solo te pregunta lo dudoso (autoPermisos.ts). */
  revisorPermisos?: boolean
  /**
   * Aislar los comandos de los agentes en la caja de arena de cada programa (solo la carpeta del proyecto). Apagado si
   * falta (24 dic 2026: con ella no podían instalar programas): solo se guarda `true`, cuando el usuario la enciende.
   */
  aislarComandos?: boolean
  /** Agentes de fábrica que el usuario quitó (para que no vuelvan a aparecer al actualizar). */
  removedAgents?: AgentId[]
  /** El coordinador te enseña el plan (qué hará cada agente) y espera tu visto bueno antes de empezar. */
  planApproval: boolean
  /**
   * «Repetir lo que entendí» en todo kywai (Ajustes → Agentes): antes de trabajar en una petición larga o ambigua, el
   * coordinador y los agentes dicen con sus palabras qué quieren lograr y qué problema resuelven (estiloRespuesta.ts).
   * Encendido de fábrica: si falta, encendido; solo `false` = lo apagó el usuario. Además cada proyecto tiene el suyo (Memoria).
   */
  restate?: boolean
  /**
   * Antes de enseñarte un plan para tu visto bueno, uno o dos agentes de otra familia que no han visto la conversación
   * buscan sus huecos («ojos nuevos», planReview.ts). Si falta, encendido.
   */
  planReview?: boolean
  /**
   * «Ruta rápida»: un mensaje corto de trabajo para un solo agente no espera al plan completo; una llamada corta elige el
   * agente (fastRoute.ts). Encendida de fábrica desde la 1.437.0: solo un `false` guardado la apaga.
   */
  fastRouter?: boolean
  /** El equipo no se suspende mientras los agentes trabajan (despierto.ts). Si falta, encendido; false lo apaga. */
  sinDormir?: boolean
  /**
   * Arreglar solo los pull requests que abre kywai si falla una comprobación (vigiaPr.ts, hiloEntrega.ts). Apagado de
   * fábrica: kywai dice qué falla y espera «Hacerlo».
   */
  vigilarPr?: boolean
  /** Avisar de los issues nuevos de GitHub, como mucho una vez al día por repositorio (issuesNuevos.ts). Encendido si falta. */
  avisarIssues?: boolean
  /** Poner al día solos los programas de los agentes, una vez al día y sin nadie trabajando. Encendido si falta. */
  agentesAlDia?: boolean
  /** «No estoy»: no preguntan, eligen lo más prudente y dicen qué supusieron; no borran, pagan, publican ni envían. */
  noEstoy?: boolean
  /** Turno de noche del Tablero (turnoNoche.ts): horas y tope de cuota. Si falta, apagado. */
  turnoNoche?: TurnoNoche
  /** «Resumen de mañana» (resumenManana.ts): a qué hora. Si falta, apagado. */
  resumenManana?: AjustesDeResumen
  /**
   * «El orquestador lee cada mensaje» es una regla del programa (24 dic 2026): siempre encendida, no se puede
   * cambiar y kywai no la lee del archivo. Solo las pruebas de los filtros antiguos ponen `false`.
   */
  orquestadorLee?: boolean
  /**
   * Encargo pequeño con un solo agente (soloEncargo.ts): un encargo corto de crear algo va directo al mejor agente, sin
   * plan del coordinador ni revisión de otro agente, para gastar la mitad. Si falta, encendido; false lo apaga.
   */
  soloEncargo?: boolean
  /**
   * «Hilos»: el coordinador puede abrir un hilo con su propio chat para lo grande y mandar tus mensajes al hilo al que
   * van (src/main/hilos.ts). Si falta, encendido (22 dic 2026); false lo apaga.
   */
  hilos?: boolean
  /**
   * En las tareas difíciles, kywai pide consejo a otro agente antes de lanzarlas y se lo pone en el encargo
   * (advisor.ts, «consejo al empezar»). Si falta, encendido.
   */
  adviceAtStart?: boolean
  /**
   * Modo ahorro: las tareas difíciles las hace el modelo habitual del agente y su modelo potente solo da el consejo
   * de antes de empezar (como «Sonnet trabaja y Fable aconseja»). Si falta, apagado.
   */
  adviceSaver?: boolean
  /**
   * «Modo contexto» (src/main/contextMode.ts): las tareas llevan la herramienta «leer_grande» para leer registros y
   * archivos grandes por partes, sin llenar el contexto del agente. Si falta, encendido.
   */
  contextMode?: boolean
  /**
   * «Mapa del proyecto» (src/main/projectMap.ts): en las carpetas con mucho código kywai crea un mapa con Graphify y
   * los agentes lo consultan con «consultar_mapa» antes de abrir archivos. Si falta, encendido.
   */
  projectMap?: boolean
  /**
   * «Turbo local»: con LM Studio, el agente local usa un modelo borrador pequeño de la misma familia si está descargado
   * (decodificación especulativa, src/shared/speculative.ts). Si falta, encendido.
   */
  localTurbo?: boolean
  /**
   * Habilidades que se instalan solas: cuando el coordinador ve que una de skills.sh ayudaría y es de una fuente de
   * confianza o la usan miles, se instala sin esperar a «Instalar». Si falta, encendido.
   */
  autoSkills?: boolean
  /**
   * Lo que kywai va aprendiendo de cómo te gusta trabajar (respuestas cortas o detalladas, cómo pides las cosas):
   * el «alma» del coordinador, que se pone al día sola. Si falta, encendido.
   */
  learnStyle?: boolean
  /**
   * Mejora continua (src/main/mejoraContinua.ts): al arrancar, kywai deja creada una vez la rutina del repaso semanal
   * (habilidades y lecciones de cada proyecto). Si falta, encendido; false lo apaga.
   */
  mejoraContinua?: boolean
  /** Cuándo se creó sola esa rutina: con él no se vuelve a crear (aunque la borres). */
  repasoAuto?: number
  /**
   * Al acabar cada respuesta, el coordinador adivina tu próxima petición y la enseña en gris en el cuadro de escribir
   * (Tab la acepta). Si falta, encendido.
   */
  suggestNext?: boolean
  /** El asistente de configuración ya se completó (o se omitió) en este equipo. */
  setupDone: boolean
  /** Idioma de los avisos del motor y de las respuestas de los agentes (el último elegido en Ajustes; si no, español). */
  language?: Lang
  /**
   * Tema de la interfaz y del espacio (el id de lib/theme.ts: «grafito», «mundo-bosque»…). Lo elige el escritorio y lo
   * sigue Órbita, para que el móvil se vea igual. Sin él, el clásico.
   */
  uiTheme?: string
  /**
   * Nombre que el usuario le ha puesto a este ordenador (el servidor), para verlo así abajo en la barra lateral del
   * escritorio, la web y Órbita. Sin él, el nombre del equipo en la red («macmini.lan»).
   */
  serverName?: string
  /**
   * De qué texto sale tu cara en el chat (blobatar: el mismo texto, la misma cara). Sin ella, la del nombre del
   * ordenador. En kywai cloud empieza siendo tu correo (KYWAI_CARA), la misma cara que en Mi cuenta.
   */
  face?: string
  /**
   * Dirección del servidor de Colibri (o de otro compatible con la API de OpenAI: llama.cpp, MLX…), p. ej.
   * «http://127.0.0.1:8080». Sin ella, la que guardó la instalación de Colibri (127.0.0.1:8000 de fábrica).
   */
  colibriUrl?: string
  /** Acceso desde otros dispositivos de Tailscale (navegador del móvil o del portátil). */
  webAccess: WebAccessConfig
  /** Cómo pagas cada agente, precios por modelo y presupuesto del mes (panel «Uso y coste»). */
  costs?: CostSettings
}

// ---------- Uso y coste ----------

/** subscription: cuota fija al mes · api: pagas lo que gastas · free: gratis · local: en tu equipo. */
export type BillingMode = 'subscription' | 'api' | 'free' | 'local'

export type CostCurrency = 'USD' | 'EUR'

/** Cómo pagas una suscripción o un agente (la clave es su grupo de cuota o, si no tiene, el id del agente). */
export interface BillingPlan {
  mode: BillingMode
  /** Solo suscripciones: lo que pagas al mes, en `currency`. */
  monthly?: number
  currency?: CostCurrency
}

/** Precio de un modelo en dólares por millón de tokens. */
export interface ModelPrice {
  input: number
  output: number
  /** Entrada leída de caché (sin indicar: la décima parte de la entrada). */
  cached?: number
}

export interface CostSettings {
  /** Moneda en la que se enseña todo (los precios de API van en dólares y se convierten). */
  currency: CostCurrency
  /** Euros por dólar, para convertir. */
  usdToEur: number
  plans: Record<string, BillingPlan>
  /** Precios que cambiaste o añadiste (clave: el id de la tabla o el nombre de un modelo). */
  prices?: Record<string, ModelPrice>
  /** Presupuesto del mes para lo que pagas por uso (API), en `budgetCurrency`. */
  monthlyBudget?: number
  /**
   * Tope de gasto por API de UNA petición, en `budgetCurrency`: al llegar, kywai la pone en pausa y pregunta si sigue
   * (idea de las misiones con presupuesto de Replit). Solo cuenta lo que pagas por uso, no las suscripciones.
   */
  runBudget?: number
  budgetCurrency?: CostCurrency
  /** Último aviso de presupuesto dado («2026-11:80»), para no repetirlo. */
  budgetAlerted?: string
  /**
   * Tope al mes de CADA agente (v1.27.1, idea de Paperclip), en `budgetCurrency`, por id de agente. Solo cuenta lo que
   * pagas por uso. Al 80 % avisa; al 100 % ese agente descansa hasta el mes siguiente (sus tareas pasan a otro) y
   * «Te necesita» pregunta si le das otro tanto.
   */
  agentBudgets?: Record<string, number>
  /** Lo que le diste de más este mes a un agente con «Darle … más» (en dólares, solo vale ese mes). */
  agentBudgetExtra?: Record<string, { month: string; usd: number }>
  /** Último aviso dado por agente («2026-11:80»), para no repetirlo. */
  agentBudgetAlerted?: Record<string, string>
}

export interface WebAccessConfig {
  enabled: boolean
  port: number
  /** Los clientes de escritorio solo ven las carpetas de los proyectos (por defecto, todo el disco del servidor). */
  restrictClients?: boolean
  /** Código de acceso (va en el enlace; cambiarlo invalida los enlaces anteriores). */
  token: string
}

/** Un móvil o cliente de escritorio emparejado con este kywai. */
export interface PairedDevice {
  id: string
  name: string
  kind: 'mobile' | 'client'
  platform?: string
  /** Identificador fijo del aparato (la MAC de kywai pocket, por ejemplo). */
  hardwareId?: string
  createdAt: number
  lastSeenAt: number
  lastIp?: string
  /** Revocado: ya no puede entrar; sigue en la lista hasta que se quite. */
  revokedAt?: number
}

/** Resultado de buscar una versión nueva del propio cliente de escritorio (la app instalada, no el servidor). */
export interface ClientUpdateState {
  /** current: al día · available: hay una versión nueva · unsupported: este equipo no se actualiza así · error. */
  state: 'current' | 'available' | 'unsupported' | 'error'
  /** Versión instalada. */
  current: string
  /** Versión publicada en el servidor, si hay una nueva. */
  latest?: string
  message?: string
  /** Qué hace ahora con la versión nueva (la interfaz lo dice en su idioma; message va en el del sistema). */
  phase?: 'downloading' | 'downloaded' | 'manual'
  /** Cuánto lleva bajado (0–100), si se sabe. */
  progress?: number
  /** Bytes bajados y tamaño total, si se saben (app 2.0). */
  received?: number
  total?: number
}

/** Lo último que se supo de la app de este equipo (cliente de escritorio): para saber si ya tiene lista la misma versión que la nube. */
export interface DeviceUpdateInfo {
  state: ClientUpdateState['state']
  /** Versión instalada ('' si no se pudo mirar). */
  current: string
  /** Versión nueva publicada, si la hay. */
  latest: string | null
  /** Esta app solo puede abrir la página de descarga (Mac abierto desde el .dmg): no se instala sola. */
  manual: boolean
}

/** El equipo donde corre el motor: para distinguir el servidor de un cliente o un navegador. */
export interface HostInfo {
  /** Nombre del equipo: el que le puso el usuario o, si no, el de la red (sin «.local»). */
  name: string
  platform: string
}

export interface WebAccessInfo {
  /** Los clientes solo ven las carpetas de los proyectos. */
  restrictClients?: boolean
  enabled: boolean
  running: boolean
  port: number
  token: string
  tailscaleIp: string | null
  /** Direcciones para abrir kywai (sin el código). */
  urls: string[]
  listeningOnTailscale: boolean
  /** La app se abre sola al iniciar sesión en el equipo. */
  openAtLogin?: boolean
  /** HTTPS con Tailscale Serve (necesario para el micrófono en el navegador del móvil). */
  https?: WebHttpsInfo
  /**
   * Versión HTTPS con el certificado propio de kywai (https://<ip>:<puerto+1>, sin el código). Funciona sin
   * Tailscale Serve y deja usar el micrófono, pero el navegador avisa la primera vez.
   */
  secureUrl?: string | null
}

/** Enlace a la versión HTTPS (con el código): la de Tailscale Serve o, si no está, la del certificado propio. */
export interface HttpsLink {
  url: string
  /** Certificado propio de kywai: el navegador avisa la primera vez y hay que aceptarlo. */
  selfSigned: boolean
}

export interface WebHttpsInfo {
  /** Se encontró el programa de Tailscale en este equipo (hace falta para activar HTTPS). */
  available: boolean
  /** Tailscale Serve ya publica kywai por HTTPS. */
  active: boolean
  /** https://<equipo>.<red>.ts.net (sin el código), si está activo. */
  url: string | null
  /** Enlace de Tailscale para permitir HTTPS en tu red, si todavía no lo permite. */
  enableUrl?: string
  /** Por qué no se puede activar ahora mismo. */
  problem?: string
}

// ---------- Consumo (para ver si compensa) ----------

/** Una llamada a un agente dentro de una petición (planificar o hacer una tarea). */
export interface UsageCall {
  ts: number
  /** plan: planificar; task: hacer la tarea; verify: comprobar el resultado (otra familia, solo lectura). */
  kind: 'plan' | 'task' | 'verify'
  taskId?: string
  agentId: AgentId
  agentName: string
  provider: ProviderKind
  model?: string
  /** Esfuerzo de razonamiento con el que se lanzó (Claude Code y Codex). */
  effort?: Effort
  /** Tokens de entrada (incluye los leídos de caché). */
  /** Dónde se fue el tiempo (RunAgentResult.timing): programa ya encendido, primera señal y primera palabra (ms). */
  warm?: boolean
  startupMs?: number
  /** Reintentos de conexión del programa con su servicio (Codex). */
  retries?: number
  firstTextMs?: number
  input: number
  output: number
  /** Parte de la entrada leída de caché (mucho más barata). */
  cached: number
  durationMs: number
  ok: boolean
  /** El CLI no informa tokens (Hermes): la llamada cuenta, los tokens no. */
  noTokens?: boolean
  /**
   * Si no informa tokens: estimación por la longitud del encargo y de la respuesta (unos 4 caracteres por token). Es
   * un mínimo: no cuenta lo que el agente leyó o pensó por dentro. Solo sirve para estimar el coste.
   */
  estInput?: number
  estOutput?: number
  /** Coste en dólares que dio el propio CLI (a precios de API, también si pagas suscripción). */
  costUsd?: number
  /** Valoración del usuario del resultado de esta tarea (👍/👎 en el chat). */
  rating?: MessageRating
  /** Llamadas de tarea: dificultad que le puso el coordinador (para la calidad por agente; falta en registros antiguos). */
  difficulty?: Difficulty
  /** Llamadas de tarea: tipo (imagen, web, código, texto…), para saber qué agente rinde mejor en cada uno. */
  category?: import('./taskCategory').TaskCategory
  /**
   * Llamadas de verificar: veredicto del verificador (pass: cumple; fail: vio fallos; unverified: respondió sin un veredicto
   * reconocible ni al pedírselo otra vez). Falta si no pudo verificar (error, cancelado).
   */
  verdict?: 'pass' | 'fail' | 'unverified'
  /** La detuvo el usuario (no cuenta como fallo del agente). Falta en registros antiguos. */
  cancelled?: boolean
  /** Tokens que no tuvo que leer gracias a las salidas recortadas (v1.30.42; falta si no hubo recorte). */
  trimmedTokens?: number
  /** Avisos de bucle en esta llamada (v1.30.43; falta si no hubo). */
  loops?: number
  /**
   * Llamadas de planificar: si la respuesta traía el plan en el formato pedido (true) o era texto libre (false). Con
   * `repair`, es la segunda llamada, corta, que pasa ese texto al formato. Falta en registros antiguos. Sirve para
   * medir al coordinador: cuánto tarda en dar un plan que se puede repartir y cuántas veces no lo da.
   */
  planValid?: boolean
  repair?: boolean
  /** Respuesta al momento: un mensaje sencillo contestado con un encargo corto, sin plan. */
  quick?: boolean
  /** El agente dijo «BLOQUEADA» (le faltaba algo): no salió bien, pero tampoco cuenta como fallo del agente. */
  blocked?: boolean
}

export interface QuotaWindowSnapshot {
  name: string
  label: string
  usedPct: number
  resetsAt: number | null
}

/** Uso de cada suscripción con dato real en un momento: grupo de cuota → ventanas. */
export type QuotaSnapshot = Record<string, { label: string; at: number; windows: QuotaWindowSnapshot[] }>

/** Una petición del usuario: lo que costó (tokens, tiempo, cuota) y cómo acabó. */
/** Una canción encontrada para el reproductor de música (YouTube Music o YouTube). */
export interface MusicResult {
  videoId: string
  title: string
  artist: string
  album?: string
  durationSec?: number
  thumbnail?: string
  /** Suena otra subida de la misma canción (la original no se puede oír fuera de YouTube): su canal. */
  via?: string
}

/** Dónde buscar: canciones de YouTube Music, vídeos de YouTube o las radios de SomaFM. */
export type MusicSearchKind = 'songs' | 'videos' | 'radio'

/** Tipos de movimiento de los créditos kywai. */
/** El Agente kywai, el modelo propio de kywai: en kywai Cloud o con la cuenta kywai enlazada (src/main/agents/kywai.ts). */
/** Un nivel de «Con créditos kywai» (IAs con créditos, 1.212.0): el modelo y lo que cuesta cada 10 mensajes. */
export interface KywaiIaNivel {
  id: 'kywai/rapido' | 'kywai/equilibrado' | 'kywai/maximo'
  modelo: string
  /** Créditos kywai cada 10 mensajes: medido con el uso real de los últimos 30 días, o estimado si aún no hay datos. */
  creditosPor10: number
  fuente: 'medido' | 'estimado'
}

/** «Con créditos kywai»: usar un agente con Claude, GPT, DeepSeek… sin cuenta propia, pagando con créditos kywai. */
export interface KywaiIaInfo {
  /** Hay portal (kywai Cloud o cuenta enlazada) y la pasarela está encendida. */
  available: boolean
  /** Esta cuenta puede usarlo (mientras dure la prueba, solo la administración). */
  allowed: boolean
  /** Falta enlazar la cuenta kywai (app del equipo). */
  needsLink: boolean
  credits: number
  /** Tiene un plan de kywai Cloud activo (los créditos kywai para IAs son solo para cuentas con plan). */
  plan?: boolean
  niveles: KywaiIaNivel[]
}

export interface KywaiAgentInfo {
  /** Aquí se puede usar: kywai Cloud, o la app del equipo con la cuenta kywai enlazada, y el modelo encendido en el portal. */
  available: boolean
  /** Es un espacio de kywai Cloud (viene incluido); si no, es la app instalada en el equipo. */
  cloud: boolean
  /** En la app del equipo: falta enlazar la cuenta kywai (Ajustes → Conectores) o el enlace ya no vale. */
  needsLink: boolean
  /** El modelo responde ahora mismo. */
  online: boolean
  /** Respuestas por cada crédito kywai. */
  perCredit: number
  /** Tope de respuestas por minuto. */
  perMinute: number
  /** Créditos kywai que quedan en la cuenta. */
  credits: number
  /** Respuestas que quedan del crédito ya cobrado. */
  leftInBlock: number
}

export type KywaiCreditKind = 'imagen' | 'aspecto' | 'modelo3d' | 'voz' | 'voz_paquete' | 'apps' | 'modelo' | 'ajuste' | 'devolucion' | 'bienvenida' | 'plan' | 'recarga'

/** Créditos kywai para ⚙ → «Uso y coste». none: no hay cuenta kywai (ni nube ni instalación enlazada). */
export type KywaiCreditsState =
  | { status: 'none' }
  | { status: 'error'; reason: 'auth' | 'down' | 'old' }
  | {
      status: 'ok'
      /** Los que quedan: los del plan de este mes + los comprados (que no caducan). */
      total: number
      month: number
      bought: number
      /** Cuenta sin límite (administración): no se descuenta nada; «spent» es lo que habría costado. */
      unlimited: boolean
      /** Nombre del plan (kywai Cloud, Pro, Pro Max) o null sin plan en la nube. */
      plan: string | null
      planCredits: number
      /** Gastados y añadidos (plan, recargas, regalos) en el periodo pedido. */
      spent: number
      added: number
      byKind: { kind: KywaiCreditKind | 'otro'; credits: number; times: number }[]
      /** Solo kywai pocket en el periodo: créditos de voz y segundos hablados, contados desde `countedSince`. Falta con un portal antiguo. */
      pocket?: { credits: number; seconds: number; countedSince: number }
      moves: { at: number; kind: KywaiCreditKind | 'otro'; credits: number }[]
      topUpUrl: string
      /** Prueba gratis de kywai Cloud en curso (el plan de 10 $): cuándo termina, si ya se canceló y cuánto se cobrará. */
      trial?: { endsAt: number; canceled: boolean; price: number }
    }

export interface UsageRun {
  runId: string
  projectId: string
  projectName: string
  /** Primeras palabras de la petición. */
  request: string
  startedAt: number
  finishedAt?: number
  status: 'running' | 'ok' | 'failed' | 'cancelled'
  tasks: number
  tasksDone: number
  calls: UsageCall[]
  /** Tiempo que estuvo parada (la app cerrada) antes de reanudarla: no cuenta como duración. */
  pausedMs?: number
  quotaBefore?: QuotaSnapshot
  quotaAfter?: QuotaSnapshot
  /** Valoración del usuario del resultado de la petición entera (👍/👎 en la respuesta final o el plan). */
  rating?: MessageRating
  /** Vía del triaje: direct (respondió quien coordina), agent (un agente miró, sin plan ni revisión), full (plan completo). */
  lane?: 'direct' | 'agent' | 'full'
  /** Esfuerzo elegido en el chat, si no era «auto». «team» desde la 1.460.0: antes, «Equipo a fondo» quedaba como «high». */
  effort?: 'low' | 'high' | 'team'
}

// ---------- Actualizaciones desde GitHub ----------

export interface UpdateCommit {
  hash: string
  date: string
  subject: string
}

/** Lo que se sabe de la última versión en GitHub Releases para una app descargada de ahí. */
/** «Novedades»: las notas de parche de lo nuevo, la primera vez que kywai se abre después de actualizarse. */
export interface WhatsNew {
  /** Versión que había antes (o commit corto en las compiladas en el equipo); '' si no se sabe (salen los últimos cambios). */
  from: string
  /** Versión instalada ahora. */
  to: string
  /** Títulos de los cambios, del más nuevo al más viejo. */
  items: string[]
  /** Cambios que no caben en la lista. */
  more: number
  /** true si no se pudo leer la lista de cambios (sin internet, por ejemplo). */
  failed: boolean
  /** Página con más detalle (hoy siempre null: las notas ya traen su explicación). */
  url: string | null
  /** Versión instalada para enseñar (número, commit corto o '' en kywai cloud). */
  version?: string
  /** Notas de parche (src/shared/patchNotes.ts), de la más nueva a la más vieja: la ventana enseña las que no se vieron. */
  notes?: PatchNote[]
}

/**
 * Canal de actualizaciones de la app instalada en un equipo. stable: solo las versiones que pasaron las pruebas reales
 * (una a la semana) · beta: cada mejora en cuanto sale.
 */
export type UpdateChannel = 'stable' | 'beta'

/**
 * Sello «Verificado» del catálogo: qué agentes completaron anoche una consulta real en kywai cloud (true) y cuáles
 * la fallaron (false). Los que no salen no se probaron. Se gana cada noche; pasados dos días deja de enseñarse.
 */
export interface VerifiedSeal {
  /** Cuándo fue la prueba (ms). */
  when: number
  agents: Record<string, boolean>
}

export interface ReleaseUpdate {
  /** current: al día · available: hay una nueva (para descargar a mano) · downloading: bajando ·
   * downloaded: lista para instalar · error: no se pudo consultar. */
  state: 'current' | 'available' | 'downloading' | 'downloaded' | 'error'
  /** Versión instalada. */
  current: string
  /** Última versión publicada (si se sabe). */
  latest?: string
  message?: string
  /** Mientras baja: cuánto lleva (0–100), si se sabe. */
  progress?: number
  /** true si esta app puede instalar la nueva sola (Windows, AppImage y el Mac si la app está en una carpeta donde se
   * puede escribir); si no, se descarga a mano. */
  selfInstall: boolean
  /** Canal por el que este equipo recibe las versiones. */
  channel?: UpdateChannel
}

export interface UpdateStatus {
  cloud?: { version: string }
  /** Se puede actualizar desde aquí (hay un clon de git del código). */
  canUpdate: boolean
  /** Por qué no se puede (sin código, sin conexión con GitHub, cambios locales…). */
  reason?: string
  current?: UpdateCommit
  branch?: string
  /** Cambios nuevos en GitHub, del más reciente al más antiguo (los últimos, no siempre todos). */
  commits: UpdateCommit[]
  /** Cuántos cambios nuevos hay en total (la lista «commits» puede traer solo los últimos). */
  commitCount?: number
  /** Archivos del código cambiados en este equipo (p. ej. por los agentes) que no están en GitHub. */
  localChanges?: string[]
  /** Commits hechos en este equipo que no están en GitHub (se apartan en una rama para poder actualizar). */
  localCommits?: UpdateCommit[]
  /** El código ya descargado es más nuevo que la app instalada: «commits» es lo que falta por instalar. */
  pendingInstall?: boolean
  /** App descargada de GitHub Releases: se actualiza desde ahí (no por git) y esto dice qué encontró. */
  release?: ReleaseUpdate
  /** kywai 2.0 (Tauri): cómo va la descarga de la versión nueva que hace la ventana sola (para la barra). */
  descarga?: DescargaKywai2
}

/** kywai 2.0: la versión nueva y su descarga e instalación (src-tauri/src/actualizar.rs). */
export interface DescargaKywai2 {
  version: string
  /** available: hay una nueva, sin descargar (botón «Descargar actualización») · downloading: bajando ·
   * downloaded: lista (botón «Instalar y reiniciar») · installing: instalando, kywai se reabre sola ·
   * error: falló (se reintenta sola). */
  state: 'available' | 'downloading' | 'downloaded' | 'installing' | 'error'
  /** Bytes descargados. */
  received: number
  /** Tamaño total en bytes, si se sabe. */
  total?: number
  /** 0–100, si se sabe el total. */
  progress?: number
  error?: string
}

/** Hay una actualización de kywai esperando (el botón ⚙ brilla en amarillo). */
export interface PendingUpdate {
  pending: boolean
  /** Versión nueva (apps de GitHub Releases). */
  version?: string
  /** Cambios nuevos en GitHub sin instalar (apps compiladas desde su clon de git, como el Mac mini). */
  commits?: number
  /** kywai Cloud: el servidor tiene la versión nueva lista y espera a que este espacio esté libre (o a «Actualizar ahora»). */
  cloud?: boolean
  /** kywai Cloud (1.30.30): cuándo se pulsó «Actualizar ahora» (ms), para la barra de la actualización. */
  pedido?: number
  /** kywai Cloud (1.30.30): en qué paso va el servidor con este espacio y desde cuándo (ms). */
  paso?: 'copiando' | 'reiniciando'
  pasoDesde?: number
}

/** Un acceso de un cliente o navegador a los archivos de este servidor. */
export interface AccessLogEntry {
  t: number
  device: string
  deviceId?: string
  ip?: string
  action: 'list' | 'read' | 'zip' | 'folder' | 'write' | 'mkdir' | 'trash' | 'denied'
  path: string
  bytes?: number
  note?: string
}

/** Un agente que el usuario añade: uno del catálogo (presetId) o uno a medida (custom). */
export interface AddAgentInput {
  presetId?: string
  /** Nombre que se le da (por defecto, el del catálogo). */
  name?: string
  /** Agente a medida: cualquier programa de terminal. */
  custom?: Pick<CliAgentSpec, 'command' | 'promptVia' | 'args'> & Partial<CliAgentSpec>
  /** Otra cuenta de este programa (Claude, Codex o Gemini): un agente más con su propia sesión. */
  accountOf?: 'claude' | 'codex' | 'gemini'
}

export interface SetWebAccessInput {
  /** Restringe (o no) los archivos que ven los clientes a las carpetas de los proyectos. */
  restrictClients?: boolean
  enabled?: boolean
  regenerateToken?: boolean
  openAtLogin?: boolean
  /** Activa o quita el HTTPS de Tailscale Serve. */
  https?: boolean
}

// ---------- Asistente de configuración ----------

/** Programas que el asistente comprueba e instala. */
export type SetupToolId = 'node' | 'brew' | 'python' | 'uv' | 'claude' | 'codex' | 'gemini' | 'hermes' | 'muse' | 'lmstudio' | 'ollama' | 'colibri' | 'airllm' | 'strata' | 'blood' | 'obscura' | 'agentbrowser' | 'skillspector' | 'omniroute' | `cli:${string}` | `account:${string}`

export interface SetupTool {
  id: SetupToolId
  label: string
  installed: boolean
  version?: string
  /** Se puede instalar desde la app (si no, se abre su página de descarga). */
  canInstall: boolean
  /** Otro programa que hay que instalar antes (p. ej. Node.js para npm). */
  needs?: SetupToolId
  url: string
  /** Instalado pero anterior a esta versión mínima: el asistente ofrece «Actualizar» (hoy, Claude Code). */
  updateTo?: string
}

export interface SetupAuth {
  id: SetupToolId
  ok: boolean
  /** Cuenta, proveedor o motivo, en una línea. */
  detail: string
  /** Tiene un inicio de sesión que se abre en una terminal. */
  canLogin: boolean
}

export interface SetupInstallResult {
  ok: boolean
  message: string
}

// ---------- Eventos del motor ----------

interface EventBase {
  /** Único: la interfaz descarta duplicados por id. */
  id: string
  ts: number
  /** Eventos generados por el modo Demo. */
  demo?: boolean
}

export type CoworkEvent = EventBase &
  (
    | { kind: 'agent.runtime'; runtime: AgentRuntime }
    | { kind: 'agent.spawned'; agent: AgentConfig }
    | { kind: 'agent.removed'; agentId: AgentId }
    | { kind: 'agent.moved'; agentId: AgentId; to: 'station' | 'core'; reason?: string }
    | { kind: 'task.upsert'; task: Task }
    | { kind: 'task.completed'; taskId: string; agentId: AgentId }
    | { kind: 'transfer.started'; transfer: Transfer }
    | { kind: 'message.upsert'; message: ChatMessage; /** Conversación del mensaje (la abierta del proyecto). */ conversationId?: string }
    /** Mensaje de una conversación que no es la abierta (trabaja en segundo plano): lo ven el chat de al lado y otras ventanas. */
    | { kind: 'conversation.message'; projectId: string; conversationId: string; message: ChatMessage }
    | { kind: 'message.delta'; messageId: string; text: string }
    /** «Hablar con kywai» en modo local: lo que el motor contesta a una conversación (mismo formato que Gemini Live). */
    | { kind: 'artifact.created'; artifact: Artifact }
    | { kind: 'quota.update'; quotas: QuotaInfo[] }
    | { kind: 'run.started'; runId: string; projectId: string; conversationId?: string }
    | { kind: 'run.finished'; runId: string; projectId: string; conversationId?: string; ok: boolean }
    | { kind: 'chat.cleared'; projectId: string; conversationId?: string }
    | { kind: 'files.deleted'; projectId: string; artifactIds: string[]; attachmentIds: string[] }
    /**
     * Editar un mensaje tuyo o cambiar de versión (‹ ›): salen esos mensajes y tareas del chat abierto y, al cambiar de
     * versión, entran los de la otra al final, en su orden.
     */
    | { kind: 'messages.replaced'; projectId: string; conversationId?: string; messageIds: string[]; taskIds: string[]; messages?: ChatMessage[]; tasks?: Task[] }
    | { kind: 'conversations.updated'; projectId: string }
    | { kind: 'usage.run'; run: UsageRun }
    | { kind: 'task.trace'; taskId: string; projectId: string; entry: TraceEntry }
    | { kind: 'memory.updated'; projectId: string; memory: MemoryEntry[]; instructions: string; leanCode?: boolean; adhdMode?: boolean; restateMode?: boolean; privateNotes?: boolean }
    | { kind: 'routines.updated'; projectId: string; routines: Routine[] }
    | { kind: 'calendario.updated'; projectId: string; notas: NotaCalendario[] }
    /** Las cuentas de Google Calendar y sus eventos (de toda la app, no de un proyecto). */
    | { kind: 'googleCalendario.updated'; estado: EstadoGoogleCalendario }
    /** Cambió alguna grabación de kywai pocket (nueva, lista, renombrada o borrada): la sección vuelve a pedir la lista. */
    | { kind: 'grabaciones.updated' }
    | { kind: 'voces.updated' }
    | { kind: 'nia.updated' }
    /** Una guía de «Investigación» avanzó, terminó o se borró. */
    | { kind: 'aFondo.updated'; guia: string }
    /** «Revisar código»: avanzó o terminó la revisión de un agente, o la conexión con GitHub. */
    | { kind: 'prs.updated' }
    | { kind: 'board.updated'; board: Board }
    /** El navegador de kywai cambió de página, cargó o un agente empezó o dejó de usarlo. */
    | { kind: 'browser.state'; state: BrowserState }
    | { kind: 'templates.updated'; templates: TaskTemplate[] }
    | { kind: 'project.deleted'; projectId: string }
    /** Cambió la lista de proyectos sin que lo pidiera esta ventana (llegó la copia de un proyecto compartido). */
    | { kind: 'projects.updated' }
    | { kind: 'local.pull'; pull: LocalPullState }
    /** kywai cloud: ahora presta sus modelos otro equipo (el que estás usando) y los agentes locales se adaptaron a él. */
    | { kind: 'bridge.device'; change: BridgeDeviceChange }
    | { kind: 'setup.log'; toolId: SetupToolId; line: string }
    | { kind: 'update.log'; line: string }
    | { kind: 'update.pending'; update: PendingUpdate }
    | { kind: 'config.updated'; config: AppConfig }
    | { kind: 'inbox.updated'; items: InboxItem[] }
    /** «/extension»: kywai instaló el mod que hizo un agente; la app abre su panel en la pestaña «Mods». */
    | { kind: 'mod.created'; projectId: string; name: string; panel?: string }
  )

// ---------- Bandeja «Te necesita» ----------

/**
 * plan: un plan espera tu visto bueno · stalled: un agente lleva rato callado (suele ser un aviso de permisos en la
 * pantalla del servidor) · mac-permission: macOS pide un permiso de Privacidad · question: el equipo te pregunta algo ·
 * verify-failed: el verificador sigue viendo fallos · conflict: choques al integrar · failed: una tarea no se pudo
 * hacer · paused: tareas que quedaron en pausa (al reiniciar el servidor o al detenerlas) esperan Reanudar o Quitar ·
 * budget: el gasto por API del mes llega al 80 % o pasa del presupuesto · done: terminó una petición · blocked: un
 * agente dijo que le falta algo para terminar su tarea («BLOQUEADA») y espera que la des por buena, le contestes o se
 * la pases a otro agente · permission: un agente te pide permiso para algo que no tiene permitido (modo «Preguntarme
 * antes») y espera Denegar, Permitir una vez o Permitir siempre en esta sesión · watch: cambió lo que vigilas con
 * «/vigilar» (src/main/webWatch.ts); trae un botón para abrir la página · secret: un agente necesita una clave que el
 * proyecto no tiene y espera que la escribas en el cuadro del aviso (src/main/pedirSecreto.ts).
 *
 * «done» no espera nada de ti: no sale en «Te necesita» sino en Resultados, como «nuevo» (y el móvil avisa igual).
 */
export type InboxKind = 'plan' | 'stalled' | 'mac-permission' | 'question' | 'verify-failed' | 'conflict' | 'failed' | 'paused' | 'done' | 'budget' | 'blocked' | 'permission' | 'watch' | 'shared-request' | 'reminder' | 'secret' | 'message'

/** El aviso escrito en un idioma de la app (título, detalle y el nombre de cada botón). */
export interface InboxTexts {
  title: string
  detail?: string
  /** Por id del botón. */
  actions?: Record<string, string>
  /** El texto de ayuda del cuadro de respuesta de cada botón que se contesta escribiendo, por id del botón. */
  placeholders?: Record<string, string>
}

export interface InboxAction {
  /** approve, reject, undo, open, dismiss… */
  id: string
  label: string
  /** Enlace que abre el botón (Compartir pantalla): no cierra el aviso. */
  url?: string
  /**
   * El botón se contesta escribiendo (o eligiendo las opciones de `questions`) en el mismo aviso: la app enseña el
   * cuadro de respuesta y manda lo escrito con el botón (InboxReplyInput).
   */
  reply?: { placeholder?: string; secret?: boolean }
}

/** Lo que se manda con un botón que se contesta en el aviso: un texto o las respuestas a sus preguntas. */
export interface InboxReplyInput {
  text?: string
  answers?: AgentQuestionAnswer[]
}

/** Una rutina que se lanza hoy, para «Tu día». */
export interface DayBriefRoutine {
  projectId: string
  projectName: string
  name: string
  /** Cuándo se lanza (ms). */
  at: number
}

/** Una tarea que acabó mientras no estabas, para «Tu día». */
export interface DayBriefTask {
  projectId: string
  projectName: string
  title: string
  /** Terminó bien (si no, falló). */
  ok: boolean
  at: number
}

/** «Tu día»: lo que importa hoy en todos los proyectos (lo que espera tu sí sale de la bandeja «Te necesita»). */
export interface DayBrief {
  now: number
  /** Desde cuándo cuenta «mientras no estabas» (0 = no se sabe y no se enseña). */
  since: number
  routines: DayBriefRoutine[]
  routinesTotal: number
  done: DayBriefTask[]
  doneOk: number
  doneFailed: number
  /** El chat en el que te quedaste. */
  resume?: { projectId: string; projectName: string; chatTitle: string; at: number }
}

/** CPU (en %), memoria y disco (en bytes) del equipo donde corre el motor, o de tu espacio en kywai Cloud. */
export interface SystemStats {
  cpu: number
  memUsed: number
  memTotal: number
  cores: number
  /** Bytes libres y totales del disco de la carpeta de trabajo (faltan si no se pudo saber o el motor es antiguo). */
  diskFree?: number
  diskTotal?: number
  /** Es un espacio de kywai Cloud: los números son los de tu espacio (tu plan), no los del servidor entero. */
  space?: boolean
}

export interface InboxItem {
  id: string
  kind: InboxKind
  title: string
  detail?: string
  projectId?: string
  runId?: string
  taskId?: string
  messageId?: string
  agentId?: AgentId
  /** Para no repetir el mismo aviso mientras siga abierto. */
  key?: string
  /** Las preguntas de un aviso «question»: se contestan en el propio aviso (opciones y texto libre). */
  questions?: AgentQuestion[]
  actions: InboxAction[]
  createdAt: number
  resolvedAt?: number
  /** Cómo se cerró («Aprobar», «La tarea terminó»…). */
  resolution?: string
  /** Lo descartaste con la X: ya no sale (ni vuelve con la misma clave), pero la tarea sigue igual. */
  dismissedAt?: number
  /** Una tarea en pausa que ya no sale (lleva 7 días o hay otra más reciente de lo mismo): está en el historial y se recupera. */
  archivedAt?: number
  /** Cuándo lo recuperaste del historial: desde ahí vuelve a contar la caducidad. */
  restoredAt?: number
  /** La conversación de su petición: adónde lleva el aviso, y para que dos pausas de la misma salgan en uno solo. */
  conversationId?: string
  /**
   * El mismo aviso en cada idioma de la app («en», «pt»…): el motor del servidor lo escribe en el suyo, pero cada app
   * lo muestra en el de quien lo lee. Lo que escribió un agente con sus palabras va igual en todos.
   */
  texts?: Record<string, InboxTexts>
  /** De dónde viene un mensaje de una app conectada (vigilanteMensajes.ts), para saber si pasa al Pocket (quienPasa.ts). */
  origen?: InboxOrigen
}

export interface InboxOrigen {
  /** Quién lo manda. */
  de?: string
  urgente?: boolean
  /** Es publicidad o un boletín. */
  promo?: boolean
  /** Llegó por correo. */
  correo?: boolean
  /** La regla de «Quién pasa al Pocket» que vio el filtro; '' si ninguna. Sin ella, no lo miró. */
  regla?: string
}

/**
 * Eventos que de momento solo reenvía la API móvil. La interfaz (escritorio y web) aún no los trata y su reductor
 * se quedaría sin estado con un tipo desconocido, así que no van por emit(): cuando los trate, pasan a CoworkEvent.
 */
export type MobileOnlyEvent = EventBase & { kind: 'attachments.updated'; projectId: string; attachments: Attachment[] }

// ---------- API expuesta por el preload (window.cowork) ----------

/** Una voz que se puede elegir para los vídeos en el equipo donde se montan (src/main/videoStudio.ts). */
export interface VideoVoiceInfo {
  /** Lo que va en la marca «voz:…» («gemini-puck», «kokoro-ef_dora», «voicebox-<perfil>», «sistema»). */
  id: string
  engine: 'gemini' | 'kokoro' | 'voicebox' | 'voicestudio' | 'sistema' | 'edge' | 'mac' | 'eleven' | 'piper' | 'kitten'
  name: string
  /** Cómo suena (en español; la interfaz lo traduce). */
  line: string
  /** Idioma de la voz (Kokoro y Voicebox); las de Gemini hablan todos. */
  lang?: string
  gender?: 'f' | 'm'
}

/** Un archivo del proyecto por su id: un entregable (artifactId) o un adjunto tuyo (attachmentId). */
export type ProjectFileRef = { artifactId: string } | { attachmentId: string }

export interface SendMessageInput {
  projectId: string
  text: string
  clientMessageId?: string
  /** Rutas absolutas de archivos elegidos/arrastrados por el usuario. */
  filePaths: string[]
  /** Adjuntos que ya están en el proyecto (subidos antes desde el móvil): van con el mensaje sin copiarlos otra vez. */
  attachmentIds?: string[]
  /** Entregables del proyecto que eliges con «Adjuntar al mensaje» (clic derecho en Archivos o Resultados): van como adjuntos. */
  artifactIds?: string[]
  /**
   * Se lanza con esta plantilla de tareas (el texto ya llega con sus huecos rellenos): el chat la nombra y se aplican
   * sus opciones (agente directo, pedir visto bueno al plan).
   */
  templateId?: string
  /**
   * «Responder» bajo la respuesta de un agente (su id): el mensaje va directo a ese mismo agente, con su respuesta
   * citada, para que la revise o la continúe. Sin texto, le pide que la revise.
   */
  replyTo?: string
  /**
   * Editar un mensaje tuyo (su id) en el mismo chat: antes de enviar se quitan ese mensaje y todo lo que vino después
   * (sus tareas también; lo que entregaron se queda en Resultados) y se guardan como la versión anterior (‹1/2›).
   * Falla si esa petición sigue en marcha.
   */
  editOf?: string
  /** Chat de al lado o en otra ventana: la conversación donde se escribe (sin ella, la abierta del proyecto). */
  conversationId?: string
  /**
   * Tus respuestas a la tarjeta de preguntas de un mensaje (su id): el texto lo arma el motor con cada pregunta y lo
   * que contestaste, y va al agente que preguntó (o al coordinador). El `text` que llegue se ignora.
   */
  answers?: { messageId: string; answers: AgentQuestionAnswer[] }
  /** Selector de esfuerzo del chat (ver ChatEffort). Sin él, «auto». */
  effort?: ChatEffort
  /** «Investigación» del menú «+»: investigación a fondo en varias fuentes, con informe y fuentes citadas (modelos potentes). */
  research?: boolean
  /**
   * «Manos libres»: lo dijo en voz alta con ese botón. Va directo al Agente kywai, que lo hace en este ordenador
   * moviendo el ratón a la vista.
   */
  handsFree?: boolean
  /** Dicho en «Hablar con kywai»: el orquestador sabe que su respuesta se va a leer en voz alta (corta y sin listas). */
  spoken?: boolean
  /** Con `spoken`: sus palabras y los estilos que eligió para lo que pide hablando (notaDeVoz). */
  voiceNote?: string
  /**
   * kywai cloud: la app de escritorio desde la que se envió (id del dispositivo). Lo pone SOLO el servidor web a partir
   * de la llave del dispositivo que llama; lo que llegue de la interfaz se borra. Sirve para que «Tu ordenador» actúe en
   * ese equipo.
   */
  fromDevice?: string
}

/**
 * Esfuerzo que eliges en el chat. auto: kywai decide por la petición (triaje: al momento, un agente o el equipo
 * completo). low: rápido y barato, modelos ligeros y sin revisión. high: modelos más potentes y todo revisado.
 * team («Equipo a fondo»): como high y además reparte entre agentes de empresas distintas, que se pasan hallazgos y
 * objeciones por la pizarra antes de la respuesta final.
 */
export type ChatEffort = 'auto' | 'low' | 'high' | 'team'

/** Nota de voz que se envía sin esperar: el equipo la pasa a texto por detrás y la manda como un mensaje normal. */
export interface VoiceNoteInput {
  projectId: string
  /** El audio guardado con savePastedFile. */
  audioPath: string
  language?: string
  /** Lo que ya estaba escrito en el cuadro: va delante de lo dicho. */
  text?: string
  filePaths?: string[]
  /** Entregables elegidos con «Adjuntar al mensaje». */
  artifactIds?: string[]
  /** Adjuntos que ya están en el proyecto, elegidos con «Adjuntar al mensaje». */
  attachmentIds?: string[]
  /** Selector de esfuerzo del chat. */
  effort?: ChatEffort
  /** «Responder» bajo la respuesta de un agente (su id). */
  replyTo?: string
  /** Chat de al lado o en otra ventana: la conversación donde se escribe (sin ella, la abierta del proyecto). */
  conversationId?: string
}

/** Pasar a kywai Cloud: lo que se llevaría. */
export interface MoveCloudScan {
  bytes: number
  files: number
  workDirs: Array<{ projectId: string; name: string; dir: string; bytes: number; files: number; blocked?: string }>
}

export interface MoveCloudRow {
  what: 'projects' | 'chats' | 'messages' | 'attachments' | 'memory' | 'routines' | 'skills' | 'agents' | 'secrets' | 'files'
  before: number
  after: number
  ok: boolean
}

/** Pasar a kywai Cloud: en qué paso va. */
/**
 * «Usar kywai Cloud en esta app» (solo la app de escritorio): `origin` = el espacio que abre la ventana; mientras se
 * enlaza sin llevar nada, el código que hay que comprobar en Mi cuenta y su enlace.
 */
export interface NubeClienteEstado {
  origin?: string
  waiting?: boolean
  code?: string
  link?: string
  /** Tras enlazar: la dirección de Mi cuenta que mete la ventana en el espacio sin volver a iniciar sesión (un solo uso). */
  enter?: string
  /** La petición vuelve sola a esta app al iniciar sesión en el navegador: no hay código que comprobar. */
  vuelta?: boolean
  /** «Continuar con correo»: a qué correo se mandó el enlace con el código (la pantalla enseña «Revisa tu correo»). */
  correo?: string
  /**
   * Por qué no salió. Con correo y contraseña en la app, además: datos que no valen (credentials), cuenta sin espacio
   * listo (no_space), correo sin confirmar (unconfirmed) o términos nuevos sin aceptar (terms). Con el enlace por
   * correo: correo que no vale (email) o código que no vale o caducó (code).
   */
  problem?: 'offline' | 'busy' | 'failed' | 'denied' | 'expired' | 'credentials' | 'no_space' | 'unconfirmed' | 'terms' | 'email' | 'code'
}

export interface MoveCloudProgress {
  step: 'idle' | 'scan' | 'link' | 'upload' | 'check' | 'place' | 'done' | 'error'
  code?: string
  link?: string
  sent?: number
  total?: number
  /** La subida se cortó y espera a que vuelva la red o el espacio para seguir desde el último trozo (1.30.56). */
  waiting?: boolean
  /** Tu espacio se pone al día con esta versión de kywai antes de empezar a subir ('' si no se sabe cuál) (1.30.57). */
  updating?: string
  origin?: string
  report?: { rows: MoveCloudRow[]; at: number; backup: boolean }
  error?: string
  missing?: string[]
  need?: number
  free?: number
  /** Claves de este equipo que no se pudieron leer (no se llevaron). */
  lost?: number
  /** Archivos que se borraron, cambiaron o no se dejaron leer mientras se subían (1.30.61). */
  skipped?: number
}

/** Copia de seguridad local: en qué paso va guardar o cargar. */
export interface BackupProgress {
  step: 'idle' | 'save' | 'saved' | 'check' | 'restart' | 'error'
  done?: number
  total?: number
  file?: string
  error?: string
  missing?: string[]
  /** La contraseña no es la de la copia. */
  badPassword?: boolean
  /** El informe de la última copia cargada (después de reiniciar). */
  last?: { rows: MoveCloudRow[]; at: number; ok: boolean; error?: string }
  /** Antes de guardar: lo que se lleva mirado de lo que va en la copia (aún sin total). */
  preparing?: { files: number; bytes: number }
}

/** Una copia elegida para cargar. */
export interface BackupInfo {
  file: string
  created: number
  host: string
  bytes: number
  files: number
  /** Lleva claves y secretos (y pide contraseña). */
  secrets: boolean
  needsPassword: boolean
}

/** Si la app de escritorio se puede desinstalar desde Ajustes (src/main/uninstall.ts). */
export interface UninstallInfo {
  can: boolean
  platform: string
  /** Por qué no, en palabras de la persona. */
  reason?: string
}

/** Carpeta de Obsidian del proyecto (src/main/obsidian.ts). Sin carpeta elegida, `vault` es null. */
export interface ObsidianStatus {
  vault: string | null
  /** Tiene la carpeta .obsidian (es una bóveda de Obsidian de verdad). */
  isVault?: boolean
  /** Notas .md del usuario en la bóveda (sin las de kywai). */
  notes?: number
  /** Dónde escribe kywai, relativo a la bóveda (kywai/<proyecto>). */
  folder?: string
  syncedAt?: number
  error?: string
}

/** «Mapa del proyecto» (src/main/projectMap.ts). */
export interface ProjectMapStatus {
  /** ready: hecho · building: creándose · missing: hace falta y aún no está · small: poco código, no hace falta ·
   *  no-code: la carpeta no tiene código que mapear (solo documentos) · needs-uv: falta uv para instalar Graphify ·
   *  error: falló la última vez. */
  state: 'ready' | 'building' | 'missing' | 'small' | 'no-code' | 'needs-uv' | 'error'
  /** El ajuste «Mapa del proyecto» (crear y poner al día solo). */
  auto: boolean
  /** Archivos de código a partir de los que se crea solo. */
  minFiles: number
  codeFiles?: number
  nodes?: number
  edges?: number
  groups?: number
  builtAt?: number
  /** La vista del mapa (graph.html), relativa a la carpeta del proyecto. */
  view?: string
  error?: string
  /** Consultas de los agentes al mapa y tokens ahorrados (estimados) en este proyecto. */
  queries: number
  savedTokens: number
}

export interface ProjectMapSavings {
  queries: number
  tokens: number
}

export interface CoworkApi {
  getConfig(): Promise<AppConfig>
  listProjects(): Promise<ProjectSummary[]>
  /** Ficha de estado de cada proyecto, leída del disco (git y AGENTS.md/CLAUDE.md) sin escribir nada. */
  getProjectCards(): Promise<ProjectCard[]>
  /** `extra`: lo de la ventana «Nuevo proyecto» (de qué trata y archivos o carpetas de contexto). */
  createProject(name: string, extra?: NewProjectExtra): Promise<ProjectSummary>
  renameProject(projectId: string, name: string): Promise<ProjectSummary>
  /** Los repositorios de tu cuenta de GitHub, para elegir los de un proyecto. */
  reposDeCuenta?(): Promise<ReposDeCuenta>
  /** Añade un repositorio al proyecto (o reintenta el que falló). Vuelve enseguida; el avance llega con projects.updated. */
  proyectoRepoAnadir?(projectId: string, repo: string): Promise<ProjectSummary>
  proyectoRepoQuitar?(projectId: string, repo: string): Promise<ProjectSummary>
  /** De qué trata un proyecto y sus documentos de referencia, tras añadir rutas o quitar por id de adjunto. */
  proyectoContexto?(projectId: string, cambio?: { anadir?: string[]; quitar?: string[] }): Promise<ProjectContext>
  /**
   * Elimina el proyecto: su chat, tareas, adjuntos, resultados, historial y memoria van a la Papelera de este equipo
   * (si trabajaba en una carpeta tuya, solo su subcarpeta .ai-cowork). Devuelve la lista de proyectos que queda.
   */
  deleteProject(projectId: string): Promise<ProjectSummary[]>
  /**
   * Empieza una conversación nueva en el proyecto: vacía el chat y las tareas terminadas (los archivos y
   * resultados se quedan). Guarda antes una copia en historial/ dentro del proyecto y devuelve su ruta.
   */
  clearChat(projectId: string): Promise<string>
  /** Conversaciones de un proyecto (la abierta y las guardadas), de la más reciente a la más antigua. */
  listConversations(projectId: string): Promise<ConversationSummary[]>
  /** Las conversaciones más recientes de todos los proyectos (para «Recientes» en la barra lateral). */
  recentConversations(limit?: number): Promise<ConversationSummary[]>
  /** Conversación nueva: guarda la abierta (si tiene algo) y deja el chat vacío. Devuelve el estado del proyecto. */
  newConversation(projectId: string): Promise<ProjectState>
  /** Vuelve a una conversación guardada para seguir en ella (guarda antes la abierta). Devuelve el estado del proyecto. */
  openConversation(projectId: string, conversationId: string): Promise<ProjectState>
  /** Una conversación para verla y escribir en ella sin abrirla (chat de al lado o en otra ventana). */
  getConversation(projectId: string, conversationId: string): Promise<ProjectState>
  renameConversation(projectId: string, conversationId: string, title: string): Promise<ConversationSummary[]>
  /** Chats de antes que siguen con el comienzo del primer mensaje como título (ni puesto a mano ni por la IA). */
  untitledChatCount(): Promise<number>
  /** Les pone título con el modelo más barato disponible; dice cuántos cambió, de cuántos, y con qué agente. */
  retitleOldChats(): Promise<{ done: number; total: number; agent: string }>
  /** Borra una conversación guardada con sus hilos y todo lo que dejó: archivos (a la Papelera), adjuntos, memoria y avisos. */
  deleteConversation(projectId: string, conversationId: string): Promise<ConversationSummary[]>
  /** Fija o suelta una conversación en la barra lateral. */
  setConversationPinned(projectId: string, conversationId: string, pinned: boolean): Promise<ConversationSummary[]>
  /** Las conversaciones fijadas de todos los proyectos. */
  pinnedConversations(): Promise<ConversationSummary[]>
  /** Bifurca: copia aparte de la conversación (mensajes y tareas, sin las sesiones de los agentes). Devuelve el id de la copia. */
  /** Con `from`, la copia llega hasta ese mensaje (o justo antes, con `before`: «Editar y reenviar»). */
  forkConversation(projectId: string, conversationId: string, from?: { messageId: string; before?: boolean }): Promise<string>
  /** Flechas ‹ › de un mensaje tuyo editado: enseña su versión [to] (desde 0) en el mismo chat. */
  /** `conversationId`: en el chat de al lado o en otra ventana, la conversación donde está ese mensaje. */
  switchMessageVersion(projectId: string, messageId: string, to: number, conversationId?: string): Promise<void>
  /** Pasa la conversación a otro proyecto (los agentes empiezan sesión nueva allí). Devuelve el id que tiene en el destino. */
  moveConversation(projectId: string, conversationId: string, toProjectId: string): Promise<string>
  /** Fija o suelta un proyecto en la barra lateral. */
  setProjectPinned(projectId: string, pinned: boolean): Promise<ProjectSummary>
  /** Orden que dejó el usuario al arrastrar en la barra lateral (proyectos, Favoritos y chats de cada proyecto). */
  getSidebarOrder?(): Promise<SidebarOrder>
  /** Guarda parte de ese orden (solo lo que llega). Devuelve el orden entero. */
  setSidebarOrder?(patch: Partial<SidebarOrder>): Promise<SidebarOrder>
  /** Busca en conversaciones, tareas, resultados y memoria (de un proyecto o de todos). */
  search(query: string, projectId?: string): Promise<SearchHit[]>
  /** Buscador del historial: varias palabras, «frase exacta», fecha y autor, con el total para «Ver más». */
  searchHistory(query: string, options?: SearchOptions): Promise<SearchResult>
  /** Historial: todas las conversaciones con mensajes de todos los proyectos, de la más reciente a la más antigua. */
  allConversations(): Promise<ConversationSummary[]>
  /** Importar: lo que hay en este equipo (el servidor) de Claude Code y Codex, por carpeta. */
  scanImports(): Promise<ImportScan>
  /** Importa las sesiones elegidas de «En este equipo» (ids de scanImports). */
  importLocal(sessionIds: string[]): Promise<ImportResult>
  /** De estas sesiones (de un cliente: «hermes:<id>»…), las que ya están importadas en el servidor. */
  importedIds(ids: string[]): Promise<string[]>
  /** Habilidades y servidores MCP que ya hay en el servidor (para marcar lo ya traído de Hermes desde un cliente). */
  hermesSetupStatus(): Promise<{ skills: string[]; mcp: string[] }>
  /** La configuración de Hermes de este servidor (skills, memoria, MCP) y traer lo elegido. */
  scanHermesSetup(): Promise<HermesSetupScan>
  importHermesSetup(choice: HermesSetupChoice): Promise<HermesSetupResult>
  /** Aplica la configuración de Hermes que subió un PC cliente (ruta de /api/import-upload). */
  importHermesSetupFile(path: string): Promise<HermesSetupResult>
  /** Importa un archivo exportado de ChatGPT o Claude.ai (el zip o su conversations.json), ya en el servidor. */
  /** Uno o varios archivos de la exportación (Claude.ai la manda partida en varios zips). `choices`: conversación de
   *  Claude.ai → uuid de su proyecto ('' = suelta), lo revisado con previewArchive; sin él, se deduce. */
  importArchive(paths: string | string[], choices?: Record<string, string>): Promise<ImportResult>
  /** Lo que trae la exportación, sin importar nada: cada conversación con el proyecto donde irá, para revisarlo. */
  previewArchive(paths: string | string[]): Promise<ArchivePreview>
  loadProject(projectId: string): Promise<ProjectState>
  /** Estado actual de agentes y cuotas (para pintar al arrancar). */
  getRuntime(): Promise<{ runtimes: AgentRuntime[]; quotas: QuotaInfo[] }>
  sendMessage(input: SendMessageInput): Promise<{ runId: string }>
  cancelRun(runId: string): Promise<void>
  pickFiles(kind: 'any' | 'image'): Promise<string[]>
  /** Elige la exportación de ChatGPT o Claude.ai (zip o json) y devuelve su ruta en el servidor (por web, la sube entera). */
  pickImportFile(): Promise<string[] | null>
  /** Ruta absoluta de un archivo soltado en la ventana. */
  pathForFile(file: File): string
  /** Lee un archivo del proyecto: texto, o la dirección para verlo. Con `{ text: true }`, un HTML o un SVG llega como texto. */
  /** `text`: su texto (para ver el código). `pdf`: un PDF hecho con LibreOffice, para los .doc, .ppt… */
  readArtifact(projectId: string, relPath: string, opts?: { text?: boolean; pdf?: boolean }): Promise<{ text?: string; url?: string }>
  /** Guarda una copia de un archivo del proyecto en el dispositivo desde el que se usa la app. */
  downloadFile?(projectId: string, relPath: string): Promise<void>
  /** Guarda un entregable, o varios como zip, en el dispositivo desde el que se usa la app. */
  downloadArtifacts(projectId: string, artifactIds: string[]): Promise<void>
  /** Borra del disco un entregable o un adjunto del proyecto (clic derecho → Eliminar) y lo quita de Archivos y Resultados. */
  deleteProjectFile?(projectId: string, ref: ProjectFileRef): Promise<void>
  /** Editor de hojas de cálculo de la vista previa: guarda lo editado como copia junto al original (base64). */
  saveSheetCopy?(projectId: string, sourceRelPath: string, name: string, base64: string): Promise<Artifact>
  openPath(projectId: string, relPath?: string): Promise<void>
  setQuotaBudget(groupId: string, budget: QuotaBudget | null): Promise<void>
  refreshQuotas(): Promise<void>
  /** CPU y memoria del equipo donde corre el motor (barra de estado de abajo). */
  getSystemStats?(): Promise<SystemStats>
  /** Estrellas de GitHub de unos repositorios (dueño/nombre en minúsculas → estrellas), para la tienda. */
  repoStars?(repos: string[]): Promise<Record<string, number>>
  /** Estrellas, último cambio y temas de cada repositorio de GitHub (la tienda: categorías y «Más reciente»). */
  repoInfo?(repos: string[]): Promise<Record<string, { stars: number; pushedAt?: number; topics?: string[] }>>
  /** Los AGENTS.md / CLAUDE.md / GEMINI.md de la carpeta del proyecto, sin su texto («Qué sabe cada agente»). */
  repoInstructionFiles?(projectId: string): Promise<import('./agentKnowledge').RepoInstructionFile[]>
  /** Registro de consumo de las peticiones (últimos meses), de la más antigua a la más reciente. */
  getUsageRuns(): Promise<UsageRun[]>
  /** Créditos kywai de la cuenta (nube o instalación propia enlazada): los que quedan y lo gastado desde `sinceMs`. */
  getKywaiCredits(sinceMs: number): Promise<KywaiCreditsState>
  /** El Agente kywai (el modelo propio de kywai): si este espacio lo tiene, si responde y cuánto cuesta. */
  /** `fresh`: pregunta al portal ahora (tras enlazar la cuenta), sin usar lo guardado. */
  getKywaiAgent(fresh?: boolean): Promise<KywaiAgentInfo>
  /** «Con créditos kywai»: si se puede usar y lo que cuesta cada nivel cada 10 mensajes. */
  getKywaiIa?(): Promise<KywaiIaInfo>
  /** Memoria del proyecto (los cambios llegan por eventos memory.updated). */
  addMemory(projectId: string, input: MemoryInput): Promise<MemoryEntry | null>
  /** Cambia el texto o el tipo, o la confirma / la marca como sustituida (status). */
  updateMemory(projectId: string, id: string, patch: Partial<MemoryInput> & { status?: MemoryStatus }): Promise<void>
  /** «Responder» en un pendiente de la memoria: la respuesta va al chat como mensaje tuyo y el pendiente se da por resuelto. */
  answerMemory?(projectId: string, id: string, answer: string): Promise<{ runId: string }>
  /** Con `forever`, «No volver a recordarlo»: los agentes no podrán volver a anotarla. */
  deleteMemory(projectId: string, id: string, forever?: boolean): Promise<void>
  setInstructions(projectId: string, text: string): Promise<void>
  /** Enciende o apaga «Código escueto (Ponytail)» en el proyecto; al encenderlo descarga sus reglas si no están. */
  setLeanCode(projectId: string, on: boolean): Promise<void>
  /** Enciende o apaga «Respuestas para TDAH» en el proyecto (encendido de fábrica). */
  setAdhdMode(projectId: string, on: boolean): Promise<void>
  /** Enciende o apaga «Repetir lo que entendí» en el proyecto (encendido de fábrica). */
  setRestateMode(projectId: string, on: boolean): Promise<void>
  /** «Notas privadas hasta que las compartas» en este proyecto (falta en servidores antiguos). */
  setPrivateNotes?(projectId: string, on: boolean): Promise<void>
  /** Rutinas del proyecto (los cambios llegan por eventos routines.updated, sin el secreto del webhook). */
  /**
   * Navegador de kywai (pestaña «Navegador»). browserShow lo coloca en ese sitio de la ventana (null: deja de verse);
   * desde otro dispositivo se ve con browserFrame y se maneja con browserInput. Los cambios llegan con browser.state.
   */
  browserShow(rect: BrowserRect | null): Promise<BrowserState>
  browserState(): Promise<BrowserState>
  browserNavigate(address: string): Promise<BrowserState>
  browserCommand(cmd: 'back' | 'forward' | 'reload' | 'stop' | 'home'): Promise<BrowserState>
  /** «Parar»: el agente que lo usa ahora deja de poder usarlo en esa tarea. */
  browserStopAgent(): Promise<BrowserState>
  /** «Tomar el control» (true) o «Devolver el control» (false) del navegador de kywai. */
  browserHold(on: boolean): Promise<BrowserState>
  /** «Cerrar sesión en todo»: borra cookies, almacenamiento y caché del navegador. */
  browserClearSession(): Promise<BrowserState>
  /** «Cerrar sesión de este chat» (solo kywai Cloud): borra las cookies y datos de ese chat web, por su id. */
  browserClearChat(id: string): Promise<BrowserState>
  /** «Webs como API» (solo kywai Cloud): qué webs tiene encendidas esta cuenta y cuántas llamadas lleva hoy. */
  webApiStatus(): Promise<WebApiStatus>
  /** Guarda el aviso aceptado y las webs encendidas (las rojas y las desconocidas se descartan). */
  webApiSave(input: { aceptado: boolean; sitios: string[]; propiasOn?: string[] }): Promise<WebApiStatus>
  /** «Mis webs»: empieza a aprender una web (va en segundo plano; el avance sale en webApiStatus). */
  webApiLearn(input: WebApiLearnInput): Promise<WebApiStatus>
  webApiForget(site: string): Promise<WebApiStatus>
  /** «Probar» una web enseñada: una lectura con su ejemplo y lo que devolvió, legible (solo kywai Cloud). */
  webApiTry(site: string): Promise<WebApiTryResult>
  /** Qué campos se quedan de una web enseñada (lista vacía: todos). */
  webApiFields(site: string, campos: string[]): Promise<WebApiStatus>
  /** La imagen siguiente a «after» (espera a que cambie algo; sin «image» si no cambió). */
  browserFrame(req?: BrowserFrameRequest): Promise<BrowserFrame | null>
  /** Vista en vídeo: la oferta WebRTC de este dispositivo → la respuesta del servidor (null: seguir con imágenes). */
  browserRtc(offerSdp: string): Promise<string | null>
  /** Servidores de paso para el vídeo (TURN de Cloudflare): vacío si no hay y solo vale el camino directo. */
  browserIce(): Promise<Array<{ urls: string[]; username?: string; credential?: string }>>
  /** Ratón y teclado desde otro dispositivo: uno o varios, en orden. */
  browserInput(input: BrowserRemoteInput | BrowserRemoteInput[]): Promise<void>
  /** Tablero de tareas del proyecto (los cambios llegan por el evento board.updated). */
  getBoard(projectId: string): Promise<Board>
  /** Añadir, cambiar, ordenar, quitar o reintentar tarjetas del tablero, o ponerlo en pausa. */
  boardCommand(projectId: string, cmd: BoardCommand): Promise<Board>
  /** Rutinas por evento de apps: qué apps están conectadas, qué puede pasar en una y activar un disparador. */
  appTriggerApps?(): Promise<string[]>
  appTriggerOptions?(app: string): Promise<AppTriggerOption[]>
  createAppTrigger?(slug: string): Promise<{ id: string; app: string }>
  createRoutine(projectId: string, input: RoutineInput): Promise<Routine>
  /** Notas y recordatorios del calendario (los cambios llegan por eventos calendario.updated). `zona`: la del usuario. */
  crearNotaCalendario(projectId: string, input: NotaCalendarioInput, zona?: string): Promise<NotaCalendario>
  cambiarNotaCalendario(projectId: string, id: string, input: NotaCalendarioInput): Promise<NotaCalendario>
  borrarNotaCalendario(projectId: string, id: string): Promise<void>
  /** La zona horaria de quien usa el proyecto (IANA): con ella se leen las horas que dicen el chat y los agentes. */
  guardarZonaCalendario(projectId: string, zona: string): Promise<void>
  /** Grabaciones de kywai pocket (main/grabaciones.ts); los cambios llegan por grabaciones.updated. */
  grabaciones?(): Promise<Grabacion[]>
  grabacion?(id: string): Promise<GrabacionDetalle>
  renombrarGrabacion?(id: string, nombre: string): Promise<Grabacion>
  /** Dice quién es una de las voces de la grabación; con `recordar`, kywai la reconocerá en adelante. */
  nombrarVozGrabacion?(id: string, voz: number, nombre: string, recordar: boolean): Promise<GrabacionDetalle>
  /** La memoria de Nia (main/niaMemoria.ts): el perfil y sus archivos. `base` es lo que había al abrirlo. Los cambios llegan por nia.updated. */
  verMemoriaNia?(): Promise<MemoriaNia>
  guardarPerfilNia?(texto: string, base: string): Promise<MemoriaNia>
  /** Con el texto vacío vuelve a la de siempre. */
  guardarPersonalidadNia?(texto: string, base: string): Promise<MemoriaNia>
  guardarMemoriaNia?(ruta: string, texto: string, base: string): Promise<MemoriaNia>
  /** null: todo menos el perfil. */
  borrarMemoriaNia?(ruta: string | null): Promise<MemoriaNia>
  /** Las voces que Nia reconoce (main/quienHabla.ts); los cambios llegan por voces.updated. */
  vocesConocidas?(): Promise<VozConocida[]>
  cambiarVoz?(id: string, cambios: { nombre?: string; yo?: boolean }): Promise<VozConocida[]>
  borrarVoz?(id: string): Promise<VozConocida[]>
  /** Repite lo que falló: la transcripción o solo el resumen. */
  reintentarGrabacion?(id: string): Promise<Grabacion>
  borrarGrabacion?(id: string): Promise<void>
  /** La pantalla de kywai pocket: qué tarjetas rotan y si hay foto (`foto` cambia con cada una). Solo en kywai Cloud. */
  pocketMarco?(): Promise<PocketMarco & { foto: string | null }>
  pocketMarcoPon?(cambios: Partial<PocketMarco>): Promise<PocketMarco & { foto: string | null }>
  /** La foto elegida, como data URL. */
  pocketMarcoFoto?(): Promise<string | null>
  pocketMarcoFotoPon?(dataUrl: string | null): Promise<PocketMarco & { foto: string | null }>
  /** Lo que suena ahora en la app (null al parar). */
  pocketSuena?(que: PocketSuena | null): Promise<void>
  /** «Investigación» (main/aFondo): un código explicado por páginas; los cambios llegan por aFondo.updated. */
  aFondoLista?(): Promise<AFondoResumen[]>
  aFondoDetalle?(id: string): Promise<AFondoDetalle>
  aFondoMapa?(id: string): Promise<AFondoMapa>
  aFondoTrozo?(id: string, ruta: string): Promise<AFondoTrozo>
  /** `valor`: la dirección de una web, un repositorio o un documento, «dueño/repo» o la ruta completa de una carpeta o un archivo. `nombre`: el del documento subido. */
  aFondoCrear?(input: { projectId?: string; valor?: string; nombre?: string; agenteId?: string }): Promise<AFondoResumen>
  /** Sin página, la guía entera. */
  aFondoReescribir?(id: string, pagina?: string | null, agenteId?: string): Promise<AFondoResumen>
  aFondoSeguir?(id: string): Promise<AFondoResumen>
  aFondoCubrir?(id: string, carpeta: string): Promise<AFondoResumen>
  aFondoParar?(id: string): Promise<void>
  aFondoBorrar?(id: string): Promise<void>
  aFondoPreguntar?(id: string, input: { pregunta: string; paginaId?: string }): Promise<AFondoPregunta>
  aFondoOlvidarPregunta?(id: string, pregunta: string): Promise<void>
  /** Google Calendar con varias cuentas (main/googleCalendario.ts); los cambios llegan por googleCalendario.updated. */
  googleCalendario?(): Promise<EstadoGoogleCalendario>
  /** `todas`: traer todas ya («Sincronizar ahora»); `comprobar`: volver a preguntar qué cuentas hay (tras añadir una);
   *  `enlaces`: solo los enlaces iCal con más de una hora (al abrir el Calendario, sin gastar acciones). */
  googleCalendarioSincronizar?(opts?: { todas?: boolean; comprobar?: boolean; enlaces?: boolean }): Promise<EstadoGoogleCalendario>
  /** Enlace seguro para conectar otra cuenta de Google Calendar (lo abre la interfaz en el navegador). */
  googleCalendarioAnadirCuenta?(proveedor?: 'google' | 'microsoft'): Promise<ConnectorLink>
  /** Añade un calendario de cualquier sitio por su enlace iCal (.ics, solo se lee). */
  googleCalendarioAnadirIcal?(url: string, nombre?: string): Promise<EstadoGoogleCalendario>
  googleCalendarioQuitarCuenta?(cuenta: string): Promise<EstadoGoogleCalendario>
  googleCalendarioColor?(cuenta: string, calendario: string | null, color: string): Promise<EstadoGoogleCalendario>
  googleCalendarioVer?(cuenta: string, calendario: string, visible: boolean): Promise<EstadoGoogleCalendario>
  /** Vigilante de mensajes (vigilanteMensajes.ts): avisos de lo nuevo en Teams, Gmail, Outlook, Slack… */
  vigilanteMensajes?(): Promise<EstadoVigilanteMensajes>
  vigilanteMensajesEncender?(on: boolean): Promise<EstadoVigilanteMensajes>
  googleCalendarioCrear?(input: NuevoEventoGoogle, zona?: string): Promise<EventoGoogle>
  /** Cambia nombre, petición, disparador o la activa/desactiva. */
  updateRoutine(projectId: string, id: string, patch: Partial<RoutineInput>): Promise<Routine>
  deleteRoutine(projectId: string, id: string): Promise<void>
  /**
   * Secretos del proyecto (pestaña «Secretos»): los agentes los reciben como variables de entorno y no los ven. La
   * interfaz solo recibe nombre y nota; el valor entra (al guardarlo) y no vuelve a salir nunca.
   */
  listSecrets?(projectId: string): Promise<ProjectSecretInfo[]>
  setSecret?(projectId: string, input: ProjectSecretInput): Promise<ProjectSecretInfo[]>
  deleteSecret?(projectId: string, name: string): Promise<ProjectSecretInfo[]>
  /** Plantillas de tareas de todos los proyectos (los cambios llegan por el evento templates.updated). */
  listTemplates(): Promise<TaskTemplate[]>
  createTemplate(input: TaskTemplateInput): Promise<TaskTemplate>
  /** Cambia lo que se indique (projectId o agentId a null: general / por Hermes). */
  updateTemplate(id: string, patch: Partial<TaskTemplateInput>): Promise<TaskTemplate>
  deleteTemplate(id: string): Promise<void>
  /** Vuelve a poner las de serie que se hayan borrado. */
  restoreTemplates(): Promise<TaskTemplate[]>
  /** «Ejecutar ahora»: la lanza ya (si la anterior sigue en marcha, se apunta como saltada). */
  runRoutineNow(projectId: string, id: string): Promise<RoutineRun>
  /** Dirección del webhook con su secreto (regenerate: secreto nuevo; la dirección anterior deja de valer). */
  getRoutineWebhook(projectId: string, id: string, regenerate?: boolean): Promise<RoutineWebhookInfo>
  /** Retoma una petición interrumpida al cerrar la app: vuelve a lanzar sus tareas sin terminar. */
  resumeRun(projectId: string, runId: string): Promise<void>
  /** Rutina que propuso Hermes (mensaje con routineProposal): «create» la crea (activa), «dismiss» la descarta. */
  decideRoutineProposal(projectId: string, messageId: string, action: 'create' | 'dismiss'): Promise<ChatMessage>
  /** Plantilla que propuso kywai (mensaje con templateProposal): «create» la guarda, «dismiss» la descarta. */
  decideTemplateProposal?(projectId: string, messageId: string, action: 'create' | 'dismiss'): Promise<ChatMessage>
  /** ElevenLabs (voz v3 de pago para los vídeos): si hay clave y cuántos caracteres quedan este mes. */
  elevenStatus(): Promise<ElevenStatus>
  /** Guarda la clave de API de ElevenLabs (cifrada) tras comprobarla. */
  connectEleven(key: string): Promise<ElevenStatus>
  disconnectEleven(): Promise<ElevenStatus>
  /** «Hablar con kywai» (voz en directo con Gemini Live): si hay con qué conectar (clave propia, de Gemini CLI o de kywai Cloud). */
  liveVoiceStatus?(): Promise<LiveVoiceStatus>
  /** Lo que se envía con «Reportar un problema» (para enseñarlo antes de enviar), con la sesión de la conversación desde la que se abre. */
  problemDetails?(where?: ProblemWhere): Promise<ProblemDetails>
  /** Lo que se adjuntaría si se marca «Adjuntar esta conversación» (null si no hay conversación con mensajes). */
  problemConversation?(where?: ProblemWhere): Promise<ProblemConversation | null>
  /** Envía un problema al panel de administración de kywai (src/main/problemReport.ts). */
  sendProblemReport?(input: ProblemReportInput): Promise<{ id: number }>
  /** El robot de «Ayuda y guía»: contesta una duda de uso con la base de conocimiento de kywai (src/main/ayudaBot.ts). */
  askKywaiHelp?(input: AyudaPreguntaInput): Promise<AyudaRespuesta>
  /** «Probar paso a paso»: conexión y cada agente, diciendo en qué paso se atasca (src/main/diagnostics.ts). */
  diagnose?(where?: ProblemWhere): Promise<DiagnosisResult>
  /** Guarda la clave de Gemini para la voz (cifrada) tras comprobarla con Google. */
  connectLiveVoice?(key: string): Promise<LiveVoiceStatus>
  disconnectLiveVoice?(): Promise<LiveVoiceStatus>
  /** Un token de un solo uso para abrir una conversación por voz (la clave no sale del motor). */
  liveVoiceTicket?(): Promise<LiveVoiceTicket>
  /** Segundos hablados en una conversación (para el cupo de minutos de kywai Cloud). */
  liveVoiceUsage?(seconds: number): Promise<void>
  /** La zona horaria (IANA) de esta app, para que kywai pocket diga la hora de la persona aunque la placa no la sepa. */
  zonaUsuario?(tz: string): Promise<void>
  /** Escribe en el chat (o actualiza) un tramo de lo que se habla por voz, en directo, y lo deja guardado. */
  saveLiveTranscript?(input: LiveTranscriptInput): Promise<void>
  /** «Hablar con kywai»: abre entero un mensaje del chat o un archivo entregado para que la voz lo lea de verdad. */
  liveRead?(input: LiveReadInput): Promise<LiveReadResult>
  /** Lo que la voz hace ella misma: buscar en internet, leer una web, el tiempo (liveVoiceTools.ts). */
  liveVoiceTool?(input: { name: string; args: Record<string, unknown>; lang: string; offset?: number }): Promise<{ result: string }>
  /** Una muestra corta de una voz de Gemini en el idioma `lang` (PCM de 16 bits en base64 y su frecuencia). */
  liveVoiceSample?(voice: string, lang: string): Promise<LiveVoiceSample>
  /** Elige el motor de la voz en directo (hoy solo Gemini Live; queda por compatibilidad). */
  setLiveVoiceEngine?(engine: LiveVoiceEngine): Promise<LiveVoiceStatus>
  /** Habilidades que sugirió Hermes: «install» instala la número `index`, «dismiss» descarta la tarjeta. */
  decideSkillProposal(projectId: string, messageId: string, action: 'install' | 'dismiss', index?: number): Promise<ChatMessage>
  /** Da el visto bueno al plan que propone el coordinador (mensaje con proposal): sus tareas empiezan. */
  /** 👍/👎 en un resultado del chat (null lo quita): queda en el mensaje, en el registro de consumo y en la ficha del agente. */
  /** «Compartir con un enlace»: página de solo lectura con la respuesta, sus pasos y sus entregables. */
  shareMessage?(projectId: string, messageId: string): Promise<{ url: string; days: number; public: boolean }>
  rateMessage(projectId: string, messageId: string, rating: MessageRating | null): Promise<void>
  approvePlan(projectId: string, messageId: string): Promise<void>
  /** Descarta el plan propuesto sin hacer nada. */
  rejectPlan(projectId: string, messageId: string): Promise<void>
  /** Pedir (o no) tu visto bueno antes de ejecutar cada plan. */
  setPlanApproval(on: boolean): Promise<void>
  setPlanReview(on: boolean): Promise<void>
  setSinDormir(on: boolean): Promise<void>
  setVigilarPr(on: boolean): Promise<void>
  setAvisarIssues(on: boolean): Promise<void>
  setAgentesAlDia(on: boolean): Promise<void>
  setNoEstoy(on: boolean): Promise<void>
  /** Turno de noche del Tablero: null lo apaga. */
  setTurnoNoche(turno: TurnoNoche | null): Promise<void>
  /** «Resumen de mañana»: null lo apaga (falta en servidores antiguos). */
  setResumenManana?(ajustes: AjustesDeResumen | null): Promise<void>
  /** Deja ahora un resumen de prueba en «Te necesita». */
  resumenMananaAhora?(): Promise<void>
  /** Vista «Equipo» de un proyecto (falta en servidores antiguos). */
  equipoDelProyecto?(projectId: string): Promise<EquipoDeProyecto>
  setRestate(on: boolean): Promise<void>
  /** Permisos: solo lectura sin preguntar, revisor automático y aislar los comandos. */
  setPermissionOptions(opts: { lectura?: boolean; revisor?: boolean; aislar?: boolean }): Promise<void>
  /** Quita una regla fija («Permitir siempre en este proyecto»). */
  removeFixedPermission(key: string): Promise<void>
  /** Las últimas decisiones de permisos (quién y por qué), la más reciente primero. */
  permissionLog(projectId?: string): Promise<PermissionLogEntry[]>
  setFastRouter(on: boolean): Promise<void>
  setHilos(on: boolean): Promise<void>
  /** Abre un hilo a mano (sin botón en la interfaz desde 1.473.0): su título, el encargo y los mensajes del chat principal que lleva. Devuelve su conversación. */
  hiloCreate(input: HiloCreateInput): Promise<ConversationSummary>
  /** Da un hilo por resuelto (se esconde de la lista) o lo reabre. */
  hiloResolve(projectId: string, conversationId: string, resolved: boolean): Promise<ConversationSummary[]>
  /** «Iniciar» uno de «Hilos que propongo» (o todos, sin `index`): abre esos hilos y devuelve sus conversaciones. */
  hiloStartProposals(input: { projectId: string; conversationId: string; messageId: string; index?: number }): Promise<string[]>
  /**
   * «Hacerlo aquí» en el aviso «Esto va en otro hilo»: para el hilo nuevo, lo da por resuelto y repite tu mensaje en el
   * de origen, marcado para quedarse. Si el hilo nuevo ya cambió archivos, devuelve `confirm` y no hace nada hasta que
   * vuelvas a llamar con `confirmed`.
   */
  hiloDoHere(input: { projectId: string; conversationId: string; messageId: string; hilo: string; confirmed?: boolean }): Promise<{ ok: true } | { confirm: number }>
  /** Cómo va hoy el chat (antes de los hilos): mensajes por petición, tiempo a la primera señal y avisos por hora. */
  hiloBaseline(days?: number): Promise<HiloBaseline>
  /** Consejo al empezar las tareas difíciles y modo ahorro (advisor.ts). */
  setTaskAdvice(opts: { atStart?: boolean; saver?: boolean; context?: boolean; map?: boolean }): Promise<void>
  /** «Mapa del proyecto» (projectMap.ts): cómo está el mapa de la carpeta del proyecto. */
  projectMapStatus?(projectId: string): Promise<ProjectMapStatus>
  /** Crea o pone al día el mapa ahora (espera a que termine). */
  buildProjectMap?(projectId: string): Promise<ProjectMapStatus>
  /** Carpeta de Obsidian del proyecto (obsidian.ts): cómo está. */
  obsidianStatus?(projectId: string): Promise<ObsidianStatus>
  /** Elige (o quita, con null) la carpeta de Obsidian; al elegirla escribe ya las notas. */
  setObsidianVault?(projectId: string, dir: string | null): Promise<ObsidianStatus>
  /** Vuelve a escribir ahora la memoria en la carpeta de Obsidian. */
  syncObsidian?(projectId: string): Promise<ObsidianStatus>
  /** Consultas al mapa y tokens ahorrados (estimados) desde `from`, de un proyecto o de todos. */
  projectMapSavings?(from: number, projectId?: string): Promise<ProjectMapSavings>
  /** «Turbo local» del agente local con LM Studio (decodificación especulativa). */
  setLocalTurbo(on: boolean): Promise<void>
  /** Tareas a la vez: las de un agente (agentId, 1–4) o las de todo el equipo (agentId null, 1–8). */
  setParallel(agentId: AgentId | null, n: number): Promise<void>
  /** Cómo pagas cada agente, precios por modelo y presupuesto (panel «Uso y coste»). */
  setCostSettings(costs: CostSettings): Promise<void>
  /** Extensiones (Ajustes › Extensiones): servidores MCP del usuario, sin sus claves. */
  listMcpServers(): Promise<McpServerInfo[]>
  /** Añade o cambia un servidor (`replaces`: su nombre anterior, si se renombra). Devuelve la lista nueva. */
  saveMcpServer(input: McpServerInput, replaces?: string): Promise<McpServerInfo[]>
  removeMcpServer(id: string): Promise<McpServerInfo[]>
  /** «En tus agentes»: los servidores MCP que ya tienes en Claude Code, Codex o Gemini CLI y no están en kywai. */
  listAgentMcp?(): Promise<FoundAgentMcp[]>
  /** Trae uno de esos a kywai (con sus claves, cifradas), lo prueba y, si responde, lo enciende para esos agentes. */
  importAgentMcp?(id: string): Promise<McpServerInfo[]>
  /** Lo arranca y le pide sus herramientas; guarda el resultado (si falla, lo apaga para todos). */
  testMcpServer(id: string): Promise<McpServerInfo[]>
  /** Instala lo que le falta a un servidor para arrancar (uv o Node.js) en el equipo de los agentes y lo vuelve a probar. */
  installMcpRuntime(id: string): Promise<{ ok: boolean; message: string; servers: McpServerInfo[] }>
  /** A qué agentes llega. Al encenderlo para uno nuevo se prueba antes: si falla, se queda apagado. */
  setMcpServerAgents(id: string, agents: McpAgentKind[]): Promise<McpServerInfo[]>
  /** Apps conectadas por la cuenta kywai (self host): estado, enlazar este equipo, comprobar y desenlazar. */
  /** Hablar con kywai por Telegram (solo escritorio y servidor propio). */
  telegramStatus?(): Promise<TelegramStatus>
  telegramSetToken?(token: string | null): Promise<TelegramStatus>
  telegramSetProject?(projectId: string): Promise<TelegramStatus>
  telegramUnpair?(): Promise<TelegramStatus>
  slackStatus?(): Promise<SlackStatus>
  slackSetTokens?(tokens: { bot: string; app: string } | null): Promise<SlackStatus>
  slackSetProject?(projectId: string): Promise<SlackStatus>
  slackSetAllowAll?(on: boolean): Promise<SlackStatus>
  slackUnpair?(): Promise<SlackStatus>
  teamsStatus?(): Promise<TeamsStatus>
  teamsSignIn?(): Promise<TeamsStatus>
  teamsSignOut?(): Promise<TeamsStatus>
  teamsChats?(): Promise<Array<{ id: string; name: string }>>
  teamsSetChat?(chatId: string, chatName: string): Promise<TeamsStatus>
  teamsSetProject?(projectId: string): Promise<TeamsStatus>
  teamsSetAllowAll?(on: boolean): Promise<TeamsStatus>
  teamsSetClientId?(id: string | null): Promise<TeamsStatus>
  whatsappStatus?(): Promise<WhatsAppStatus>
  whatsappEnable?(): Promise<WhatsAppStatus>
  whatsappDisable?(): Promise<WhatsAppStatus>
  whatsappSetProject?(projectId: string): Promise<WhatsAppStatus>
  kywaiAppsStatus(): Promise<KywaiAppsStatus>
  kywaiAppsLink(): Promise<KywaiAppsStatus>
  kywaiAppsCancel(): Promise<KywaiAppsStatus>
  kywaiAppsRefresh(): Promise<KywaiAppsStatus>
  kywaiAppsUnlink(): Promise<KywaiAppsStatus>
  /** Ajustes → Conectores → Conexión directa: apps en las que se inicia sesión en el navegador, sin Composio. */
  appsDirectasEstado?(): Promise<EstadoDirectas>
  /** La página donde iniciar sesión; con `datos`, una app propia o una clave. */
  appsDirectasConectar?(slug: string, datos?: DatosDirecta): Promise<ConectarDirecta>
  /** La dirección a la que volvió el navegador, pegada a mano si no volvió sola. */
  appsDirectasVuelta?(direccion: string): Promise<boolean>
  appsDirectasCancelar?(): Promise<EstadoDirectas>
  appsDirectasDesconectar?(slug: string): Promise<EstadoDirectas>
  /** Que los agentes también puedan crear y enviar con esa app (borrar sigue bloqueado). */
  appsDirectasPermitir?(slug: string, act: boolean): Promise<EstadoDirectas>
  /** Ajustes → Conectores → Fuentes de internet: los 14 canales de Agent Reach. Las acciones vuelven enseguida y siguen por detrás. */
  reachEstado?(): Promise<EstadoReach>
  reachAccion?(canal: string, accion: AccionReach): Promise<EstadoReach>
  reachClave?(clave: string): Promise<EstadoReach>
  /** Ajustes → Conectores: las apps de Composio con su estado; `query` busca entre todas; `check` vuelve a preguntar. */
  connectorsList?(query: string, check?: boolean): Promise<ConnectorsState>
  /** El enlace seguro de Composio para conectar esa app (se abre en el navegador). */
  connectorsConnect?(slug: string): Promise<ConnectorLink>
  /** El botón «Conectar» del chat: la página donde iniciar sesión, o null si no hay que abrir nada (pedirApp.ts). */
  conectarAppPedida?(inboxId: string, act: boolean): Promise<string | null>
  connectorsDisconnect?(slug: string): Promise<ConnectorsState>
  /** Que los agentes también puedan crear y enviar con esa app (borrar sigue bloqueado). */
  connectorsPermission?(slug: string, act: boolean): Promise<ConnectorsState>
  /** Catálogo de servidores: sin búsqueda, los destacados; con ella, el registro oficial de MCP (por páginas). */
  mcpCatalog(query: string, cursor?: string): Promise<{ items: McpCatalogItem[]; next?: string }>
  /** Catálogo de habilidades: sin búsqueda, las destacadas; con ella, skills.sh. */
  skillCatalog(query: string): Promise<SkillCatalogItem[]>
  /** Habilidades instaladas (carpeta «habilidades»). */
  listSkills(): Promise<SkillInfo[]>
  /** Las habilidades que aprendieron los agentes de un proyecto (pestaña Memoria). */
  learnedSkills(projectId: string): Promise<LearnedSkill[]>
  /** Confirma una habilidad aprendida: la ven todos los proyectos. */
  confirmLearnedSkill(name: string): Promise<void>
  removeLearnedSkill(name: string): Promise<void>
  /** Instala una del catálogo (skillId vacío: todas las de su repositorio). */
  installSkill(source: string, skillId: string): Promise<{ installed: string[]; skills: SkillInfo[]; warnings?: string[] }>
  /** Instala las de un enlace de GitHub (una carpeta con SKILL.md o todo un repositorio). */
  installSkillLink(url: string): Promise<{ installed: string[]; skills: SkillInfo[]; warnings?: string[] }>
  /** ¿Está SkillSpector (revisión de seguridad de habilidades y plugins) en el equipo donde trabajan los agentes? */
  skillScanStatus(): Promise<{ installed: boolean; version?: string }>
  /** FreeLLMAPI (planes gratis de muchos proveedores tras una sola dirección): ¿está abierto en este equipo? */
  freeLlmApiStatus(): Promise<{ running: boolean; url: string }>
  /** Conecta FreeLLMAPI a Hermes como un proveedor más (sin cambiar su modelo). La clave no se guarda en kywai. */
  connectFreeLlmApi(key: string): Promise<{ connected: string[]; failed: { name: string; why: string }[]; error?: 'down' | 'bad-key' | 'no-agents' }>
  /** Instala SkillSpector con uv (o dice qué falta). */
  installSkillScanner(): Promise<{ ok: boolean; message: string; status: { installed: boolean; version?: string } }>
  removeSkill(name: string): Promise<SkillInfo[]>
  /** El paquete «kywai default skills»: qué trae, qué falta por descargar y qué quitaste. */
  skillPackStatus(): Promise<SkillPackStatus>
  /** Quita una habilidad del paquete (no vuelve). */
  removePackSkill(source: string, name: string): Promise<SkillPackStatus>
  /** Quita el paquete entero (no vuelve hasta «Volver a ponerlo»). */
  removeSkillPack(): Promise<SkillPackStatus>
  /** Vuelve a poner el paquete o lo pone al día (con `all`, también las que quitaste una a una). */
  restoreSkillPack(all?: boolean): Promise<SkillPackStatus>
  /** Plugins instalados y lo que trajo cada uno. */
  listPlugins(): Promise<PluginInfo[]>
  /** Plugins de todos los catálogos (sin búsqueda: todos, los verificados primero). */
  pluginCatalog(query: string): Promise<{ items: PluginCatalogItem[]; errors: string[]; marketplaces: string[] }>
  /** Descarga e instala un plugin de un catálogo: sus habilidades, órdenes, subagentes y servidores MCP (apagados). */
  installPlugin(marketplace: string, name: string): Promise<PluginInfo[]>
  /** Un enlace de GitHub: si es un catálogo se añade; si es un plugin, se instala. */
  addPluginLink(url: string): Promise<{ kind: 'marketplace' | 'plugin'; name: string; plugins: PluginInfo[] }>
  /** Quita un plugin y todo lo que trajo. */
  removePlugin(name: string): Promise<PluginInfo[]>
  /** Quita un catálogo añadido con un enlace. */
  removeMarketplace(repo: string): Promise<string[]>
  /** Voces para leer las respuestas del chat: las de los vídeos y, además, las que funcionan en el equipo sin internet. */
  listReadVoices?(): Promise<{ voices: VideoVoiceInfo[]; missing: VideoVoiceInfo['engine'][] }>
  /**
   * Un trozo de texto leído en voz alta con una voz de las de los vídeos (sin voz, la del idioma de la app): data: URL de
   * audio. Con `strict`, si esa voz no sale da el error en vez de leer con la de reserva (la muestra ▶ de Ajustes).
   */
  readAloud?(text: string, voice?: string | null, opts?: { strict?: boolean; reserve?: boolean; sample?: boolean }): Promise<string>
  /** Mods instalados: sus órdenes «/…», hooks y paneles. */
  listMods(): Promise<ModInfo[]>
  /** Instala un mod desde un enlace de GitHub a su carpeta (con kywai-mod.json). */
  installModLink(url: string): Promise<ModInfo[]>
  /** Instala un mod desde una carpeta de este equipo (la del servidor). */
  installModFolder(folder: string): Promise<ModInfo[]>
  removeMod(name: string): Promise<ModInfo[]>
  setModEnabled(name: string, enabled: boolean): Promise<ModInfo[]>
  /** Permiso para sus hooks tal como están ahora (si cambian, hay que volver a darlo). */
  allowModHooks(name: string, allow: boolean): Promise<ModInfo[]>
  /** El HTML de un panel, preparado para una caja aislada. */
  modPanel(name: string, panelId: string): Promise<{ html: string; title: string; chat: boolean }>
  /** Lo que guardó el panel de un mod (texto JSON) o null: los paneles no tienen localStorage. */
  modData(name: string): Promise<string | null>
  /** El audio de un sonido de un mod (data: URL) o null si ese sonido es una frase o ya no está. */
  modSound(name: string, on: string): Promise<string | null>
  /** La hoja de estilo de un mod encendido, ya limpia, o null. */
  modStyle(name: string): Promise<string | null>
  /** Permiso para el código de un mod tal como está ahora (si cambia, hay que volver a darlo). */
  allowModScript(name: string, allow: boolean): Promise<ModInfo[]>
  /** Guarda lo que pide el panel de un mod (texto JSON, hasta 2 MB; vacío lo borra). */
  setModData(name: string, data: string): Promise<void>
  /** Idioma de los avisos del motor y de las respuestas de Hermes y los agentes (lo cambia el selector de Ajustes). */
  setLanguage(lang: Lang): Promise<void>
  /** Tema elegido en este equipo: el servidor lo guarda para que Órbita se vea igual. */
  setUiTheme?(id: string): Promise<void>
  /** Nombre del ordenador que se ve en la barra lateral («» vuelve al nombre del equipo en la red). */
  setServerName?(name: string): Promise<void>
  /** «Otra cara»: cambia el texto del que sale tu cara en el chat («» vuelve a la de siempre). */
  setFace?(seed: string): Promise<void>
  /** «/model»: modelo con el que coordina Hermes y los que puede usar (según sus proveedores con sesión). */
  getHermesModels(): Promise<HermesModelsInfo>
  /** Cambia el modelo de Hermes en kywai (null: volver al de su configuración). */
  setHermesModel(choice: { provider: string; model: string } | null): Promise<HermesModelsInfo>
  /** Busca canciones para el reproductor de música (YouTube Music y, si no, YouTube). */
  searchMusic(query: string, kind?: MusicSearchKind): Promise<MusicResult[]>
  /** Música: maneja ytm-rs (si está instalada en el equipo donde corre kywai) y dice qué suena. */
  ytmrs?(action: YtmrsAction): Promise<YtmrsStatus>
  /** Música: la letra de la canción que suena (LRCLib). */
  lyrics?(query: LyricsQuery): Promise<Lyrics>
  /** Música: hay sesión de YouTube en esta app (solo escritorio; en la web, cada navegador usa la suya). */
  youtubeAccount?(): Promise<boolean>
  /** Cierra la sesión de YouTube (y Google) en esta app. */
  youtubeSignOut?(): Promise<void>
  /** Lo que ha hecho el agente en una tarea, paso a paso (lo nuevo llega por eventos task.trace). */
  getTaskTrace(taskId: string): Promise<TraceEntry[]>
  /** La conversación donde se hizo una petición (el chat o uno de sus hilos); null si no queda rastro. */
  conversationOfRun(projectId: string, runId: string): Promise<string | null>
  /** Qué cambió una tarea en la carpeta del proyecto (archivos con +/− y el parche). */
  getTaskChanges(projectId: string, taskId: string): Promise<TaskChangeSet>
  /**
   * Deshace lo que hizo una tarea aunque después se cambiaran otros archivos (fusión a tres bandas). Si alguna línea
   * que tocó la cambió después otra cosa, no deshace nada y lo explica. Devuelve el texto para el usuario.
   */
  undoTask(projectId: string, taskId: string): Promise<string>
  /** «Crear PR»: sube a una rama nueva los archivos de la tarea (sin tocar tu rama) y da la página de GitHub del PR. */
  taskPullRequest?(projectId: string, taskId: string): Promise<{ text: string; url?: string }>
  /** «Abrir en el terminal»: retoma en una ventana de terminal la sesión del agente de esa tarea (Claude Code o Codex). */
  openAgentTerminal?(projectId: string, taskId: string): Promise<{ text: string }>
  /** Abre el ajuste de privacidad del micrófono (o la cámara) de este equipo. false si el sistema no tiene uno. Solo la app de escritorio. */
  openPrivacySettings?(pane: 'microphone' | 'camera'): Promise<boolean>
  /** «GitHub y Linear» del Tablero: PRs con su CI y comentarios, e incidencias abiertas (solo lee). */
  repoTareas?(projectId: string): Promise<RepoTareas>
  /** «Revisar código» (main/revisarPr.ts): los pull requests de tu cuenta de GitHub; los cambios llegan por prs.updated. */
  prLista?(): Promise<PrLista>
  prDetalle?(ref: PrRef): Promise<PrDetalle>
  /** El encargo de arreglarlo, para mandarlo al chat, y el proyecto de ese repositorio si lo hay. */
  prEncargo?(ref: PrRef): Promise<{ text: string; projectId?: string }>
  prRevisar?(ref: PrRef, agentId?: string): Promise<PrRevision>
  /** Escribe en GitHub: solo cuando lo pulsas. `sha`: el commit que estabas viendo. */
  prAccion?(ref: PrRef, accion: 'listo' | 'aprobar' | 'repetir' | 'actualizar' | 'fusionar', sha: string): Promise<void>
  /** «Piloto automático»: cómo va, encenderlo o apagarlo, y si lleva o no un pull request concreto. */
  prPiloto?(): Promise<PrPiloto>
  setPrPiloto?(on: boolean): Promise<PrPiloto>
  setPrPilotoEn?(ref: PrRef, modo: 'si' | 'no'): Promise<PrPiloto>
  prConectar?(): Promise<PrConexion>
  prConexion?(): Promise<PrConexion>
  /** Guarda (cifrada) o quita la clave personal de API de Linear. */
  setLinearKey?(key: string | null): Promise<{ connected: boolean }>
  /** «Modo diseño»: espera a que pulses un elemento de la página del navegador de kywai (null si sales con Esc). */
  browserPickElement?(): Promise<DesignPick | null>
  /** Bandeja «Te necesita»: avisos abiertos y los últimos cerrados, del más reciente al más antiguo. */
  listInbox(): Promise<InboxItem[]>
  /** «Tu día»: rutinas de hoy, lo que acabó desde `since` y el chat en el que te quedaste, de todos los proyectos. */
  getDayBrief?(since: number): Promise<DayBrief>
  /** Pulsa un botón de un aviso (aprobar, deshacer, entendido…). Devuelve el texto para el usuario, si lo hay. */
  actInbox(id: string, actionId: string, input?: InboxReplyInput): Promise<{ item: InboxItem; message?: string }>
  /** «Reiniciar agente» tras un fallo: olvida su bloqueo, comprueba que responde y lo deja disponible. */
  resetAgent(agentId: string): Promise<AgentRuntime>
  /** Enciende o apaga el razonamiento («think») del modelo local de LM Studio. */
  setAgentThinking(agentId: AgentId, enabled: boolean): Promise<void>
  /** «Crea tu agente»: Meshy dibuja el aspecto elegido y sus 8 expresiones (vuelve enseguida; se sigue con agentLookStatus). */
  agentLookStart(agentId: AgentId, choices: LookChoices): Promise<LookJob>
  /** Cómo va el aspecto del agente y si hay clave de Meshy. */
  agentLookStatus(agentId: AgentId): Promise<LookStatus>
  /** Hace el modelo 3D del aspecto (unos minutos). */
  agentLook3d(agentId: AgentId): Promise<LookJob>
  /** Vuelve al aspecto de siempre. */
  agentLookClear(agentId: AgentId): Promise<void>
  /** Vuelve a un diseño anterior del agente (no gasta nada). */
  agentLookRestore(agentId: AgentId, version: number): Promise<void>
  /** Guarda la «Forma animada» del agente (null la quita y vuelve a la de su nombre). */
  setAgentFigure(agentId: AgentId, figure: AgentFigure | null): Promise<void>
  /** La galería de diseños de la comunidad (los aprobados). */
  agentLookCommunity(): Promise<CommunityGallery>
  /** Pone al agente un diseño de la comunidad (no gasta Meshy). */
  agentLookCommunityUse(agentId: AgentId, id: number): Promise<void>
  /** Comparte el diseño del agente con la comunidad (queda pendiente de revisión). Devuelve su número. */
  agentLookShare(agentId: AgentId, name: string): Promise<number>
  /** Guarda la clave de Meshy de este equipo (vacía la quita). */
  setMeshyKey(key: string): Promise<void>
  /** Soporte (administradores de kywai Cloud): tickets de «Reportar un problema». admin=false: sin pestaña. */
  supportState(estado?: SupportStatus): Promise<SupportInbox>
  /** Un ticket con su chat con quien avisó (al abrirlo queda leído). */
  supportThread(id: number): Promise<SupportThread>
  /** Escribe a quien avisó por el chat, como «Soporte kywai». */
  supportReply(id: number, text: string): Promise<SupportResult>
  /** Marca el ticket como nuevo, visto o resuelto. */
  supportSetState(id: number, estado: SupportStatus): Promise<SupportResult>
  /** Amigos de kywai Cloud: tu ID, tus amigos, solicitudes y no leídos (available=false fuera de la nube). */
  friendsState(): Promise<FriendsState>
  /** Envía una solicitud al ID de alguien (o acepta la suya si ya te la había enviado). */
  friendsAdd(code: string): Promise<FriendsResult>
  /** Acepta, rechaza, cancela o quita (`code` es el ID de la otra persona). */
  friendsAct(code: string, action: FriendAction): Promise<FriendsResult>
  /** El nombre que ven tus amigos (vacío: ven tu ID). */
  friendsName(name: string): Promise<FriendsResult>
  /** Avisos por correo de solicitudes nuevas. */
  friendsEmails(on: boolean): Promise<FriendsResult>
  /** Los mensajes con un amigo a partir del id `since` (quedan leídos). */
  friendsMessages(code: string, since: number): Promise<FriendMessage[]>
  /** Envía un mensaje a un amigo. */
  friendsSend(code: string, text: string): Promise<FriendMessage>
  /** Crea un chat grupal con amigos tuyos (`codes` son sus IDs); tú lo administras. */
  friendsGroupCreate(name: string, codes: string[]): Promise<GroupResult>
  /** Los mensajes de un chat grupal a partir del id `since` (quedan leídos). */
  friendsGroupMessages(id: string, since: number): Promise<GroupMessage[]>
  /** Envía un mensaje de texto al grupo. */
  friendsGroupSend(id: string, text: string): Promise<GroupMessage>
  /** Añadir o quitar a alguien (`value` es su ID), cambiar el nombre (`value` es el nombre nuevo) o salir del grupo. */
  friendsGroupAct(id: string, action: GroupAction, value?: string): Promise<FriendsResult>
  /** Llama a un amigo (kywai Cloud): empieza a sonarle. */
  friendsCallStart(code: string): Promise<FriendCall>
  /** La llamada de este momento (o la que acaba de terminar) y las señales nuevas de la otra persona. */
  friendsCallPoll(since: number): Promise<CallPoll>
  /** Contesta, rechaza o cuelga. */
  friendsCallAct(id: string, action: CallAction): Promise<FriendCall>
  /** Manda a la otra persona un mensaje de señal de WebRTC. */
  friendsCallSignal(id: string, type: CallSignalType, data: Record<string, unknown>): Promise<void>
  /** Direcciones STUN/TURN para la voz (vacío si no hay servidor de paso). */
  friendsCallIce(): Promise<CallIceServer[]>
  /** Pizarras colaborativas (kywai Cloud): las tuyas, las de tus amigos, invitaciones, topes y la url en vivo. */
  pizarrasState(): Promise<PizarrasState>
  /** Los datos para abrir el lienzo de una pizarra (url en vivo y si puedes escribir). */
  pizarrasDetail(id: string): Promise<PizarraDetalle>
  /** Crea una pizarra (también en el servidor en vivo); devuelve su id si salió. */
  pizarrasCreate(nombre: string, plantilla?: string): Promise<PizarraResult & { id?: string }>
  /** Invita a un amigo a una pizarra tuya (`codigo` es su ID, `permiso` colaborar o ver). */
  pizarrasInvite(id: string, codigo: string, permiso: PizarraPermiso): Promise<PizarraResult>
  /** Cambia el nombre de una pizarra tuya. */
  pizarrasRename(id: string, nombre: string): Promise<PizarraResult>
  /** Cambia el permiso de un miembro de una pizarra tuya. */
  pizarrasSetPermiso(id: string, codigo: string, permiso: PizarraPermiso): Promise<PizarraResult>
  /** Saca a un amigo de una pizarra tuya. */
  pizarrasRemove(id: string, codigo: string): Promise<PizarraResult>
  /** Aceptar, rechazar, salir o cerrar una pizarra. */
  pizarrasAct(id: string, accion: PizarraAccion): Promise<PizarraResult>
  /** El token de colab-server de un agente tuyo en una pizarra, con tu permiso (D22: los agentes no se invitan). */
  pizarrasAgentAccess(id: string, como: string): Promise<PizarraAcceso>
  /** Proyectos compartidos con amigos (kywai Cloud): los tuyos, los de tus amigos y las invitaciones. */
  sharedState(): Promise<SharedState>
  /** Comparte un proyecto de aquí con amigos (o invita a más): `codes` son sus IDs. */
  sharedShare(projectId: string, codes: string[], permission: SharedPermission, mode: SharedMode): Promise<SharedResult>
  /** Acepta una invitación: crea la copia en tu espacio. */
  sharedAccept(sharedId: string): Promise<{ result: SharedResult; projectId?: string }>
  sharedDecline(sharedId: string): Promise<SharedResult>
  /** Deja de compartir (dueño) o sale del proyecto (invitado); la copia se queda. */
  sharedLeave(projectId: string): Promise<SharedResult>
  /** Quién lanza tareas: «aprobacion» o «todos» (solo el dueño). */
  sharedMode(projectId: string, mode: SharedMode): Promise<SharedResult>
  sharedPermission(projectId: string, code: string, permission: SharedPermission): Promise<SharedResult>
  sharedRemove(projectId: string, code: string): Promise<SharedResult>
  /** El dueño lanza (approved) o no (rejected) lo que pidió un amigo en modo «Con mi aprobación». Devuelve el aviso. */
  sharedDecide(projectId: string, messageId: string, decision: 'approved' | 'rejected'): Promise<string>
  /** «Colaboradores en vivo»: lo último que se sabe de los agentes de cada persona en un proyecto compartido. */
  teamLiveGet(projectId: string): Promise<TeamLive>
  /** El dueño apaga o enciende la actividad en vivo para todo el proyecto (viene encendida). */
  teamLiveSetActive(projectId: string, on: boolean): Promise<SharedResult>
  /** Modo discreto de esta persona: solo «trabajando», sin acción, archivo ni tarea. */
  teamLiveSetDiscreet(projectId: string, on: boolean): Promise<TeamLive>
  /** «Programar en equipo»: el tablero de tareas de un proyecto compartido (pide el último al portal). */
  teamBoardGet(projectId: string): Promise<TeamBoard>
  /** Una acción del tablero: crear, tomar (reserva 10 min), renovar, soltar, pasar a revisión, hecho o borrar. */
  teamBoardAct(projectId: string, req: { accion: TeamTaskAction; id?: string; titulo?: string; detalle?: string }): Promise<{ ok: boolean; aviso: string; id?: string; board: TeamBoard }>
  /** «Programar en equipo»: el contexto compartido (decisiones, resúmenes y archivos de contexto que fijó el dueño). */
  teamContextGet(projectId: string): Promise<TeamContext>
  /** Crear (el dueño fija; un colaborador propone), aprobar, rechazar, borrar o confirmar una nota caducada. */
  teamContextAct(
    projectId: string,
    req: { accion: Exclude<TeamNoteAction, 'caducar'>; id?: string; tipo?: TeamNoteKind; titulo?: string; texto?: string; ruta?: string }
  ): Promise<{ ok: boolean; aviso: string; id?: string; context: TeamContext }>
  /** Si mis agentes pueden leer el contexto del equipo en este proyecto. */
  teamContextSetAgents(projectId: string, on: boolean): Promise<TeamContext>
  /**
   * Quita de ~/.claude/settings.json lo que desvía Claude Code a otro servidor (con copia antes), para que use
   * directamente tu cuenta de Claude y pueda dar la cuota. Devuelve un mensaje con lo hecho y lo que falta.
   */
  fixClaudeDirect(): Promise<string>
  /** Estado de LM Studio, Ollama y Colibri con sus modelos instalados. */
  listLocalEngines(): Promise<LocalEngineStatus[]>
  /** Memoria, tarjeta gráfica y disco del equipo donde corre el modelo (en kywai cloud, el que presta sus modelos; null si no hay). */
  localHardware(): Promise<{ hardware: HardwareInfo; device?: string; freeRamGB?: number; speeds?: Record<string, ModelSpeed> } | null>
  /** En kywai Cloud: instala o enciende Ollama o LM Studio en el ordenador que presta sus modelos. */
  prepareLocalDevice?(engine: LocalEngine): Promise<void>
  /** Mide de verdad a cuántos tokens por segundo lee y escribe un modelo de Ollama en el equipo donde corre. */
  measureLocalModel?(engine: LocalEngine, model: string): Promise<ModelSpeed>
  /** Busca modelos GGUF en Hugging Face para bajarlos con Ollama. */
  searchLocalModels?(query: string): Promise<FoundModel[]>
  startLocalServer(engine: LocalEngine): Promise<void>
  /** Cambia la dirección del servidor de Colibri (u otro compatible con OpenAI). Vacía: la de su instalación. */
  setColibriUrl(url: string): Promise<void>
  /** Descarga un modelo de Ollama (progreso por eventos local.pull). Si se indica agentId, al terminar se le asigna. */
  pullLocalModel(model: string, agentId?: AgentId): Promise<void>
  cancelLocalPull(): Promise<void>
  /** Cambia motor, modelo y nombre de un agente local. */
  setLocalAgent(input: SetLocalAgentInput): Promise<void>
  setQuotaUnlimited(groupId: string, unlimited: boolean): Promise<void>
  setAgentAccess(access: AgentAccess): Promise<void>
  /** Permisos de los agentes solo en ese proyecto; null vuelve al ajuste general (lo mismo que «/permisos»). */
  setProjectAccess(projectId: string, access: AgentAccess | null): Promise<ProjectSummary>
  /** Reglas de comandos: null vuelve a las de fábrica. */
  setCommandRules(rules: CommandRule[] | null): Promise<void>
  /** Las reglas de fábrica (las que trae el motor). Vacío si el motor no está en este equipo. */
  commandRulesDefaults(): Promise<CommandRule[]>
  /** Qué haría el motor con este comando, con las reglas guardadas. null si el motor no está en este equipo. */
  checkCommand(command: string, shell: 'bash' | 'powershell'): Promise<CommandRuleCheck | null>
  setupDetect(): Promise<SetupTool[]>
  setupInstall(id: SetupToolId): Promise<SetupInstallResult>
  setupLogin(id: SetupToolId): Promise<void>
  setupAuth(id: SetupToolId): Promise<SetupAuth>
  /** La clave de Gemini; con agentId, la de una «otra cuenta» de Gemini. */
  setupGeminiKey(key: string, agentId?: AgentId): Promise<SetupAuth>
  /** Guarda la clave de API de un agente de catálogo (solo en el equipo servidor; nunca viaja por el acceso web). */
  setAgentKey(agentId: AgentId, key: string): Promise<SetupAuth>
  /** «Otra dirección» compatible con OpenAI (OpenRouter, OmniRoute, Ollama o una propia): sus modelos (GET /models). */
  agentEndpointModels?(agentId: AgentId, base: string, key: string): Promise<EndpointModels>
  /** Ids de los agentes con una clave guardada en este equipo (nunca la clave). Solo su app de escritorio. */
  savedAgentKeys?(): Promise<AgentId[]>
  /** Comprueba una clave pidiendo los modelos a su proveedor (keyProviders.ts); no la guarda. Solo su app de escritorio. */
  tryProviderKey?(provider: string, key: string, base?: string): Promise<EndpointModels>
  /** Conecta Aider, Qwen Code, Goose o gptme a esa dirección con ese modelo (la clave va cifrada y nunca vuelve). */
  setAgentEndpoint?(agentId: AgentId, base: string, key: string, model: string): Promise<void>
  /** «Uso y modelos» → «Proveedores»: añadir, usar, ordenar o quitar los proveedores guardados de un agente. */
  changeAgentProvider?(agentId: AgentId, change: AgentProviderChange): Promise<void>
  setAgentsEnabled(agentIds: AgentId[]): Promise<void>
  /** Añade un agente del catálogo (o uno a medida) y le asigna estación y aspecto. */
  addAgent(input: AddAgentInput): Promise<AppConfig>
  /** Quita un agente (el de fábrica no vuelve a aparecer hasta que se añada otra vez). */
  removeAgent(agentId: AgentId): Promise<AppConfig>
  /** Elige qué agente coordina: planifica y reparte; si no está disponible, planifica el siguiente. */
  setCoordinator(agentId: AgentId): Promise<AppConfig>
  setupFinish(): Promise<void>
  openExternal(url: string): Promise<void>
  getWebAccess(): Promise<WebAccessInfo>
  /** Nombre y sistema del equipo donde corre el motor (también por web: es el del servidor). */
  getHostInfo(): Promise<HostInfo>
  /** Código de 6 cifras para emparejar la app del móvil (10 minutos, un solo uso; null si el acceso está apagado). */
  mobilePairingPin(): Promise<{ pin: string; expiresAt: number } | null>
  /** Qué hicieron los clientes con los archivos de este servidor (solo en el equipo servidor), lo más reciente primero. */
  getAccessLog(limit?: number): Promise<AccessLogEntry[]>
  /** Móviles y clientes emparejados (solo en el equipo servidor). */
  listDevices(): Promise<PairedDevice[]>
  /** Revoca un dispositivo: corta sus conexiones y deja de aceptar su token. */
  revokeDevice(id: string): Promise<void>
  /** Quita un dispositivo de la lista (si no estaba revocado, lo revoca antes). */
  forgetDevice(id: string): Promise<void>
  /** Enlace de acceso por HTTPS (con el código), si está activo: desde el navegador, para pasar a la versión con micrófono. */
  getHttpsLink(host?: string): Promise<HttpsLink | null>
  checkForUpdates(): Promise<UpdateStatus>
  /** Si hay una actualización esperando, sin consultar GitHub en ese momento (se mira al abrir y cada pocas horas). */
  updatePending(): Promise<PendingUpdate>
  /** kywai Cloud: la interfaz avisa de que alguien la usa (y de si la voz en directo está abierta) para no actualizar a medias. */
  cloudActivity?(input: { voice?: boolean; tz?: string }): Promise<void>
  /**
   * Canal de actualizaciones del equipo donde corre el motor (null si no se actualiza desde las versiones publicadas:
   * compilado desde su código, o un espacio de kywai Cloud). setUpdateChannel lo cambia y busca versión al momento.
   */
  getUpdateChannel(): Promise<UpdateChannel | null>
  setUpdateChannel(channel: UpdateChannel): Promise<UpdateChannel | null>
  /** El sello «Verificado» de anoche (null si no hay una prueba reciente: entonces el catálogo no enseña etiquetas). */
  getVerifiedAgents(): Promise<VerifiedSeal | null>
  /**
   * La interfaz cuenta cómo abrió una vista del equipo (el espacio en 3D o en 2D) o la ventana (`app`), para el registro
   * de salud. Solo datos: `why` es la clase de fallo, nunca nada que escribiera la persona.
   */
  reportView(view: '3d' | '2d' | 'app', ok: boolean, why?: string): Promise<void>
  /** Cierra y vuelve a abrir kywai (también desde el navegador del móvil). */
  restartApp(): Promise<void>
  /** Solo en la app de escritorio del servidor (nunca por el acceso web): reinicia y vuelve a preguntar el modo. */
  chooseModeAgain?(): Promise<void>
  /** Pasar esta self host a kywai Cloud (solo la app de escritorio del servidor): qué se llevaría y cuánto ocupa. */
  moveCloudScan?(): Promise<MoveCloudScan>
  /**
   * Empieza el paso; `skip` = proyectos cuya carpeta de trabajo no se lleva. `mode` (1.30.64): fusionar (lo de siempre,
   * se queda lo que ya hay en la nube) o reemplazar (lo de la nube se aparta a la copia previa y queda solo lo que
   * llega). El avance se pregunta con moveCloudStatus.
   */
  moveCloudStart?(skip: string[], mode?: 'fusionar' | 'reemplazar'): Promise<void>
  moveCloudStatus?(): Promise<MoveCloudProgress>
  moveCloudCancel?(): Promise<void>
  /** Vuelve a abrir Mi cuenta (mientras se confirma) o el espacio (al terminar). */
  moveCloudOpen?(): Promise<void>
  /** Copia de seguridad local (solo en la app de escritorio). Lo que iría en la copia. */
  backupScan?(): Promise<MoveCloudScan>
  /** Pide dónde guardarla y la guarda; `skip` = proyectos cuya carpeta de trabajo no va. false si se canceló. */
  backupSave?(opts: { skip: string[]; password?: string }): Promise<boolean>
  /** Elige una copia para cargar (null si se canceló). */
  backupPick?(): Promise<BackupInfo | null>
  /** Comprueba y carga la copia; kywai se reinicia para colocarla. */
  backupLoad?(opts: { file: string; password?: string }): Promise<void>
  backupStatus?(): Promise<BackupProgress>
  backupCancel?(): Promise<void>
  backupShow?(): Promise<void>
  /** Ajustes → Avanzado → «Desinstalar kywai» (solo la app de escritorio): si se puede desde aquí. */
  uninstallInfo?(): Promise<UninstallInfo>
  /** Desinstala; con `wipe` borra también los datos de kywai de este equipo. Devuelve un error o kywai se cierra. */
  uninstall?(opts: { wipe: boolean }): Promise<string | void>
  /** Nota de voz (guardada con savePastedFile) → texto, con Whisper en el propio equipo. */
  transcribeAudio(path: string, language?: string): Promise<string>
  /** Cambia el texto del cuadro del chat como se pidió por voz («acórtalo») y lo devuelve entero (main/corregirTexto.ts). */
  corregirTexto?(input: { text: string; order: string }): Promise<string>
  /** «Interpretar lo que digo»: devuelve lo hablado, reescrito claro, antes de mandarlo (main/interpretarVoz.ts). */
  interpretarVoz?(input: { text: string; palabras: string; estilos: string[]; propia: string }): Promise<string>
  /**
   * Envía la nota de voz al momento: sale en el chat ya y el equipo la pasa a texto por detrás; en cuanto la tiene,
   * va a los agentes como un mensaje normal. Devuelve el id del mensaje del chat.
   */
  sendVoiceNote(input: VoiceNoteInput): Promise<{ messageId: string }>
  /** Pide permiso para el micrófono (macOS); true si se puede grabar. */
  requestMicrophone(): Promise<boolean>
  /** Dictado con atajo global (solo en la app del propio equipo): el atajo pide empezar o terminar de grabar. */
  onDictation?(cb: (action: 'start' | 'stop') => void): () => void
  /** Lo dictado (o por qué no salió): el equipo lo pega en la aplicación de delante. */
  dictationResult?(r: { text?: string; error?: string }): Promise<void>
  /**
   * «Pulsar para hablar» con kywai en segundo plano (solo la app de escritorio): el motor mira esa tecla fuera de kywai
   * durante la llamada y avisa con onPushToTalk. null deja de mirarla.
   */
  pushToTalkWatch?(input: { accel: string } | null): Promise<PttWatchStatus>
  /** La tecla de hablar se ha pulsado o soltado con kywai en segundo plano. */
  onPushToTalk?(cb: (state: 'down' | 'up') => void): () => void
  /**
   * Descarga, compila y reinicia. Devuelve un mensaje solo si falla (si va bien, la app se reinicia).
   * Con setAside, los cambios locales del código se apartan antes (git stash: se guardan, no se borran).
   */
  applyUpdate(setAside?: boolean): Promise<string>
  /** Las novedades que hay que enseñar si kywai se actualizó desde la última vez que se abrió (null si no). */
  getWhatsNew(): Promise<WhatsNew | null>
  /** Se cerró la ventana de novedades: no vuelve a salir hasta la próxima actualización. */
  markWhatsNewSeen(): Promise<void>
  /** Las novedades de la versión del servidor, para los dispositivos conectados (cada uno apunta cuál vio). */
  latestWhatsNew(): Promise<WhatsNew | null>
  setWebAccess(input: SetWebAccessInput): Promise<WebAccessInfo>
  /** Modelos disponibles para un agente (según su CLI y tu cuenta). */
  listModelOptions(agentId: AgentId): Promise<ModelOption[]>
  /** «Probar»: un mensaje corto al agente tal y como está; su respuesta o el motivo del fallo en palabras sencillas. */
  /** `lang`: el idioma de la ventana, para que los pasos y el error salgan en él aunque el motor tenga otro. */
  checkAgent(agentId: AgentId, lang?: string): Promise<AgentCheckResult>
  /**
   * Hermes con OpenRouter, OmniRoute (en tu equipo) u otra dirección compatible con OpenAI: comprueba la dirección y la
   * clave, lo deja configurado y elige su modelo. En el equipo servidor, solo desde su app de escritorio; en kywai cloud,
   * también desde la app conectada al espacio.
   */
  connectHermesEndpoint?(agentId: AgentId, kind: HermesEndpointKind, url: string, key: string): Promise<HermesEndpointResult>
  /** OmniRoute en este equipo (solo la app de escritorio del servidor): cómo está, e instalarlo, ponerle contraseña y encenderlo. */
  omniRouteState?(): Promise<OmniRouteState>
  prepareOmniRoute?(): Promise<OmniRoutePrepared>
  /** Solo en kywai cloud: cómo se conecta este agente del equipo desde la app (cuenta, clave o nada). */
  cloudAgentSetup?(agentId: AgentId): Promise<CloudAgentSetup>
  /** Solo en kywai cloud: guarda la clave del agente y la prueba de fondo (el avance, con cloudAgentState). */
  cloudAgentKey?(agentId: AgentId, key: string, user?: string): Promise<CloudAgentJob>
  cloudAgentState?(agentId: AgentId): Promise<{ key: CloudAgentJob | null; login: CloudAgentLogin }>
  /** Solo en kywai cloud: inicio de sesión con la cuenta propia (enlace de su web y, si hace falta, el código). */
  cloudAgentLogin?(agentId: AgentId, action: 'start' | 'code' | 'cancel', code?: string): Promise<CloudAgentLogin>
  /** Solo en kywai cloud: quita la clave y la sesión del agente; sigue en el equipo (desactivado si hay otros). */
  cloudAgentForget?(agentId: AgentId): Promise<{ disabled: boolean }>
  /** Modelos de un agente para tareas fáciles, normales y difíciles. */
  setAgentModels(input: SetAgentModelsInput): Promise<void>
  /** Elige (con un diálogo) la carpeta en la que los agentes trabajarán para este proyecto. */
  pickProjectFolder(projectId: string): Promise<ProjectSummary | null>
  /** Pone la carpeta de trabajo del proyecto en una ruta de este servidor (para clientes y navegadores). */
  setProjectFolder(projectId: string, dir: string): Promise<ProjectSummary>
  /** Retira el acceso a la carpeta de trabajo. */
  clearProjectFolder(projectId: string): Promise<ProjectSummary>
  /** Guarda un archivo pegado (Ctrl+V) y devuelve su ruta para adjuntarlo. */
  savePastedFile(name: string, data: Uint8Array): Promise<string>
  /** Lo que pesa cada archivo (bytes; null si no está o no es un archivo). Para las gotas de los adjuntos. */
  fileSizes?(paths: string[]): Promise<(number | null)[]>
  onEvent(cb: (e: CoworkEvent) => void): () => void
}

/** «Reportar un problema»: lo que escribe la persona. `device` es el equipo desde el que escribe (puede ser otro que el servidor). */
/** Una duda para el robot de «Ayuda y guía», con lo hablado hasta ahora. */
export interface AyudaPreguntaInput {
  question: string
  history?: AyudaTurno[]
  lang: Lang
}

/** Lo que contesta el robot: de un agente (con la base de conocimiento) o directamente de la base si no hay agente. */
export interface AyudaRespuesta {
  text: string
  source: 'agente' | 'base'
  /** Quién lo ha contestado (si fue un agente). */
  agent?: string
}

export interface ProblemReportInput {
  text: string
  email?: string
  includeDetails?: boolean
  device?: string
  /** El informe de «Probar paso a paso», si se hizo (se vuelve a limpiar de claves al enviarlo). */
  diagnosis?: string
  /** La conversación desde la que se escribe (solo para poner su ID de sesión; sin ella va «sin sesión»). */
  projectId?: string
  conversationId?: string
  /** La casilla «Adjuntar esta conversación» (apagada por defecto): manda además una copia recortada y sin claves. */
  attachConversation?: boolean
}

/** La copia de la conversación que se adjunta a un aviso (la ve la persona antes de enviar y el soporte después). */
export interface ProblemConversation {
  session: string
  mensajes: Array<{ de: string; hora: string; texto: string }>
  /** Mensajes anteriores que se quedaron fuera por el recorte. */
  omitidos: number
}

/** La conversación desde la que se abre «Reportar un problema» (ninguna si se abre fuera de un chat). */
export interface ProblemWhere {
  projectId?: string
  conversationId?: string
}

/** Lo que acompaña al problema: nunca claves ni el texto de los chats. */
export interface ProblemDetails {
  version: string
  system: string
  where: string
  language: string
  agents: string[]
  /** ID de sesión de la conversación desde la que se escribe, o «sin sesión». */
  session: string
}

/** Vigilante de mensajes: qué apps conectadas avisan de lo nuevo (Ajustes → Conectores). */
export interface EstadoVigilanteMensajes {
  encendido: boolean
  apps: Array<{ app: string; nombre: string; vigilando: boolean; motivo?: string }>
  ultimo?: number
  avisados: number
}
