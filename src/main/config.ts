import { plataforma } from './plataforma'
import { isHeadless } from './headless'
import { systemLanguage } from './systemLang'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { totalmem } from 'node:os'
import { isAbsolute, join } from 'node:path'
import type { AddAgentInput, AgentAccess, AgentConfig, CommandRule, AgentId, AppConfig, CliAgentSpec, CostSettings, QuotaBudget, QuotaGroupConfig, SetAgentModelsInput, SetLocalAgentInput, StationConfig } from '@shared/types'
import { buildAgent, catalogEntry } from '@shared/agentCatalog'
import { AIDER_AVOID, AIDER_OLD_AVOID, NVIDIA_AVOID, NVIDIA_OLD_AVOID, NVIDIA_OLD_STRENGTHS, NVIDIA_STRENGTHS, OPENCLAW_OLD_STRENGTHS, OPENCLAW_STRENGTHS } from '@shared/agentCatalogData'
import { AGENT_KEYS } from '@shared/agentKeys'
import { ENDPOINT_ENV } from '@shared/agentEndpoint'
import { cleanProviders } from '@shared/agentProviders'
import { cleanCostSettings } from '@shared/costs'
import { turnoValido, type TurnoNoche } from '@shared/turnoNoche'
import { resumenValido, type AjustesDeResumen } from '@shared/resumenManana'
import { isLang, setCurrentLang, type Lang } from '@shared/i18n'
import { cleanLocalUrl, isLocalEngine } from '@shared/localEngines'
import { MAX_TEAM_PARALLEL, cleanInstances } from '@shared/instances'
import { cleanAccountId, isAccountProvider } from '@shared/accounts'
import { cleanCommandRules } from '@shared/commandRules'
import type { AgentLookSaved } from '@shared/agentLook'
import type { AgentFigure } from '@shared/agentFigure'
import { rememberOnDevice, syncLocalIdentity } from './localByDevice'
import { CONFIG_VERSION, DEFAULT_CONFIG, KYWAI_AGENT, RETIRED_AGENT_IDS, RETIRED_STATION_IDS, upgradeAgentModels, upgradeAgentProfile, upgradeAgentRole } from '@shared/defaults'

let config: AppConfig | null = null
let configRoot = ''

/** Where config.json lives (and the default project storage). */
export function defaultWorkspaceRoot(): string {
  // Con --headless (la app instalada y kywai Cloud), con los datos: la carpeta de la app se pierde al actualizar. En las
  // pruebas, <repo>/workspace.
  return isHeadless() ? join(plataforma().rutaDe('userData'), 'workspace') : join(plataforma().rutaApp(), 'workspace')
}

function configPath(): string {
  return join(configRoot, 'config.json')
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function mergeById<T extends { id: string }>(defaults: T[], user: unknown): T[] {
  if (!Array.isArray(user)) return clone(defaults)
  const byId = new Map<string, Record<string, unknown>>()
  for (const u of user) if (isObj(u) && typeof u.id === 'string') byId.set(u.id, u)
  const out: T[] = defaults.map((d) => {
    const u = byId.get(d.id)
    byId.delete(d.id)
    return u ? ({ ...clone(d), ...u } as T) : clone(d)
  })
  for (const u of byId.values()) out.push(u as unknown as T)
  return out
}

/** La ficha de un agente de catálogo: programa seguro y argumentos que son texto. */
function validCliSpec(c: unknown): boolean {
  if (!isObj(c)) return false
  const strings = (v: unknown): boolean => v === undefined || (Array.isArray(v) && v.every((x) => typeof x === 'string'))
  return (
    typeof c.command === 'string' &&
    /^[\w.-]+$/.test(c.command) &&
    (c.promptVia === 'stdin' || c.promptVia === 'file' || c.promptVia === 'arg') &&
    strings(c.args) &&
    Array.isArray(c.args) &&
    strings(c.versionArgs) &&
    (c.authCheck === undefined || typeof c.authCheck === 'string') &&
    (c.apiKey === undefined ||
      (isObj(c.apiKey) && typeof c.apiKey.env === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/.test(c.apiKey.env) && typeof c.apiKey.label === 'string' && typeof c.apiKey.url === 'string')) &&
    (c.login === undefined || typeof c.login === 'string') &&
    strings(c.fullAccessArgs) &&
    strings(c.workArgs) &&
    strings(c.planArgs) &&
    strings(c.modelArgs) &&
    strings(c.effortArgs)
  )
}

/**
 * Un agente de catálogo guarda una copia de cómo se lanza el día que se añadió. Al cargar, esa copia toma lo del
 * catálogo actual (argumentos, esfuerzo, inicio de sesión, instalación): así un arreglo del catálogo llega también a
 * quien ya lo tenía. Los agentes a medida («Otro programa…») y los que cambiaron de programa se quedan como están.
 */
export function freshCliSpec(spec: CliAgentSpec | undefined): CliAgentSpec | undefined {
  const now = spec?.presetId ? catalogEntry(spec.presetId)?.cli : undefined
  if (!spec || !now) return spec
  // Un programa que cambió de nombre en el catálogo (Cursor: «agent» → «cursor-agent») también se pone al día.
  const renamed = (RENAMED_COMMANDS[spec.presetId!] ?? []).includes(spec.command)
  if (now.command !== spec.command && !renamed) return spec
  const { command, args, workArgs, fullAccessArgs, planArgs, modelArgs, effortArgs, effortValues, warm, promptVia, login, authCheck, install, output, live, authPattern, quotaPattern } = now
  return {
    ...spec, command, args: [...args], workArgs, fullAccessArgs, planArgs, modelArgs, effortArgs, effortValues, warm, env: freshEnv(spec, now.env), promptVia, login, authCheck, install, output, live, authPattern, quotaPattern
  }
}

function withCleanProviders(spec: CliAgentSpec | undefined): CliAgentSpec | undefined {
  return spec && 'providers' in spec ? { ...spec, providers: cleanProviders(spec.providers) } : spec
}

/** Con 16 GB o más (el sistema enseña algo menos) caben cinco agentes a la vez. */
const ROOMY_RAM = 15 * 1024 ** 3
const ROOMY_PARALLEL = 5

/** Programas del catálogo que cambiaron de nombre: su nombre de antes (el que puede tener guardado quien ya lo tenía). */
const RENAMED_COMMANDS: Record<string, string[]> = {
  // El instalador de Grok Build también crea un «agent» en ~/.local/bin y pisaba el de Cursor (23 nov 2026).
  cursor: ['agent']
}

/**
 * El entorno del catálogo y, encima, lo que puso la forma de conectarlo y no está en el catálogo: la clave de la tabla
 * común (Goose: GOOSE_PROVIDER; Qwen Code: la dirección y el modelo de OpenRouter) o la «Otra dirección». Antes se
 * perdía al volver a abrir la app o el espacio, y el agente que respondía en «Guardar y probar» dejaba de hacerlo.
 */
function freshEnv(spec: CliAgentSpec, catalog: Record<string, string> | undefined): Record<string, string> | undefined {
  const saved = spec.env ?? {}
  const keep = new Set<string>()
  const table = spec.presetId ? AGENT_KEYS[spec.presetId] : undefined
  if (table && spec.apiKey?.env === table.env) for (const name of Object.keys(table.extra ?? {})) keep.add(name)
  if (spec.endpoint) for (const name of [...ENDPOINT_ENV, 'OPENAI_API_KEY']) keep.add(name)
  const kept = Object.fromEntries(Object.entries(saved).filter(([name, value]) => keep.has(name) && typeof value === 'string'))
  return catalog || Object.keys(kept).length ? { ...(catalog ?? {}), ...kept } : undefined
}

/**
 * Fortalezas del agente. Si es OpenClaw o NVIDIA y sigue con las de fábrica de antes, toma las nuevas (sin pisar si
 * el usuario las cambió a mano).
 */
export function freshStrengths(a: AgentConfig): string[] {
  const own = Array.isArray(a.strengths) ? a.strengths.filter((s) => typeof s === 'string') : []
  const same = (old: string[]): boolean => own.length === old.length && own.every((s, i) => s === old[i])
  if (a.provider === 'cli' && a.cli?.presetId === 'openclaw' && same(OPENCLAW_OLD_STRENGTHS)) return [...OPENCLAW_STRENGTHS]
  if (a.provider === 'cli' && a.cli?.presetId === 'nvidia' && same(NVIDIA_OLD_STRENGTHS)) return [...NVIDIA_STRENGTHS]
  return own
}

/** Lo mismo para «evitar» de agentes de catálogo cuya ficha de fábrica tenía comparaciones con otros agentes. */
export function freshAvoid(a: AgentConfig): string[] | undefined {
  if (!Array.isArray(a.avoid)) return undefined
  const own = a.avoid.filter((s) => typeof s === 'string')
  const same = (old: string[]): boolean => own.length === old.length && own.every((s, i) => s === old[i])
  if (a.provider === 'cli' && a.cli?.presetId === 'nvidia' && same(NVIDIA_OLD_AVOID)) return [...NVIDIA_AVOID]
  if (a.provider === 'cli' && a.cli?.presetId === 'aider' && same(AIDER_OLD_AVOID)) return [...AIDER_AVOID]
  return own
}

/**
 * El nombre de un agente no lleva si es gratis o de pago (24 nov): «NVIDIA», no «NVIDIA (gratis)». Limpia los
 * nombres ya guardados con ese añadido; las etiquetas de gratis o de pago del catálogo van aparte del nombre.
 */
export function cleanAgentName(name: string): string {
  const clean = name
    .replace(/\s*[(（]\s*(?:gratis|gratuito|gratuita|gratuit|grátis|free|de pago|pago|paga|paid|payant|免费|付费)\s*[)）]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  return clean || name
}

function validAgent(a: AgentConfig): boolean {
  return (
    typeof a.id === 'string' &&
    /^[\w\-]+$/.test(a.id) &&
    typeof a.name === 'string' &&
    ['claude', 'codex', 'gemini', 'qwen', 'ollama', 'lmstudio', 'colibri', 'kywai', 'hermes', 'muse', 'cli'].includes(a.provider) &&
    typeof a.stationId === 'string' &&
    (a.provider !== 'cli' || validCliSpec(a.cli))
  )
}

function mergeWebAccess(v: unknown): AppConfig['webAccess'] {
  const w = isObj(v) ? v : {}
  const port = typeof w.port === 'number' && Number.isInteger(w.port) && w.port >= 1024 && w.port <= 65535 ? w.port : 8787
  const token = typeof w.token === 'string' && /^[\w-]{16,}$/.test(w.token) ? w.token : ''
  return { enabled: w.enabled === true && !!token, port, token, ...(w.restrictClients === true ? { restrictClients: true } : {}) }
}

/**
 * `emptyTeam`: una instalación nueva de la app de escritorio (sin config.json) empieza sin equipo, como kywai cloud.
 * El asistente «Tu primer agente» añade solo el que elija la persona; los de fábrica quedan como quitados para que
 * no vuelvan a aparecer solos al abrir otra vez la app.
 */
export function mergeConfig(user: unknown, workspaceRoot: string, opts: { emptyTeam?: boolean } = {}): AppConfig {
  const d = clone(DEFAULT_CONFIG)
  const cloud = isHeadless() && process.env.KYWAI_CLOUD === '1'
  // Cloud empieza sin los agentes de fábrica (solo trae el Agente kywai, más abajo). Los agentes guardados por el
  // usuario se conservan, pero los de fábrica no se añaden al crear el espacio ni al volver a abrirlo.
  if (cloud) {
    d.agents = []
    d.stations = []
    d.quotaGroups = []
    d.plannerOrder = []
  }
  const u = isObj(user) ? user : {}
  // Cuenta nueva: empieza con los permisos de fábrica. Quien ya tenía config.json conserva lo suyo, también si no lo
  // guardaba (antes de fábrica era acceso completo y sin visto bueno).
  const isNew = !isObj(user)
  const version = typeof u.configVersion === 'number' ? u.configVersion : 1
  // Una instalación que nunca terminó el asistente y sigue con los agentes de fábrica tal cual (la de antes de «Tu
  // primer agente», que salía con los 6 marcados) también pasa a empezar sin equipo.
  const factoryIds = new Set(d.agents.map((a) => a.id))
  const untouched =
    opts.emptyTeam === true &&
    isObj(user) &&
    u.setupDone !== true &&
    version >= 6 &&
    (!Array.isArray(u.agents) || u.agents.every((a) => isObj(a) && typeof a.id === 'string' && factoryIds.has(a.id) && !a.accountId && a.provider !== 'cli'))
  const fresh = opts.emptyTeam === true && (!isObj(user) || untouched)
  const removed = fresh
    ? d.agents.map((a) => a.id)
    : Array.isArray(u.removedAgents) ? u.removedAgents.filter((x): x is string => typeof x === 'string') : []
  // Los de fábrica que el usuario quitó no vuelven a aparecer al actualizar.
  const agents: AgentConfig[] = mergeById<AgentConfig>(
    d.agents.filter((a) => !removed.includes(a.id)),
    fresh ? [] : u.agents
  )
    .filter(validAgent)
    // Retirado el 29 nov 2026: el Agente sin censura (por su id, o por su modelo si lo habían renombrado) se quita solo.
    .filter((a) => !RETIRED_AGENT_IDS.includes(a.id) && !(a.provider === 'kywai' && a.model === 'sincensura'))
    .map((a) => ({
      ...a,
      name: cleanAgentName(a.name),
      model: typeof a.model === 'string' ? a.model : '',
      modelLabel: typeof a.modelLabel === 'string' ? a.modelLabel : a.model || 'Auto',
      strengths: freshStrengths(a),
      avoid: freshAvoid(a),
      role: typeof a.role === 'string' ? a.role : '',
      enabled: a.enabled !== false,
      modelProvider: typeof a.modelProvider === 'string' && /^[\w.\-:]+$/.test(a.modelProvider) ? a.modelProvider : undefined,
      thinking: a.provider === 'lmstudio' && a.thinking === true ? true : undefined,
      maxInstances: cleanInstances(a.maxInstances),
      accountId: isAccountProvider(a.provider) ? cleanAccountId(a.accountId) : undefined,
      specialty: cleanSpecialty(a.specialty),
      isSubagent: undefined,
      parentId: undefined,
      twin: undefined,
      cli: a.provider === 'cli' ? withCleanProviders(freshCliSpec(a.cli)) : a.cli
    }))
  // Versión 2: modelos por dificultad. Se completan los que falten sin pisar lo que eligió el usuario.
  if (version < 2) {
    for (const a of agents) {
      const def = d.agents.find((x) => x.id === a.id)
      if (!def) continue
      if (def.strongModel && !a.strongModel) {
        a.strongModel = def.strongModel
        a.strongModelLabel = def.strongModelLabel
      }
      // Codex: el habitual pasaba a ser Astra; ahora Astra es el de lo difícil.
      if (a.provider === 'codex' && a.model === 'gpt-6-astra' && /luna/.test(a.lightModel ?? '')) {
        a.model = def.model
        a.modelLabel = def.modelLabel
        a.lightModel = def.lightModel
        a.lightModelLabel = def.lightModelLabel
      }
    }
  }
  // Versiones 7 y 8: fichas con datos verificados y modelos según lo medido (sin pisar lo que eligió el usuario).
  if (version < 8) {
    for (const a of agents) {
      upgradeAgentProfile(a)
      upgradeAgentModels(a)
    }
  }
  // Versión 9: Muse solo para vídeo y de refuerzo (su cuota es muy pequeña), si seguía con su primera ficha.
  if (version < 9) for (const a of agents) upgradeAgentProfile(a)
  // Versión 10: el rol de Codex dice que es el único que genera imágenes (se ve en su panel).
  if (version < 10) for (const a of agents) upgradeAgentRole(a)
  // Versión 11: fichas sin comparaciones pro-Claude (1.107.1 añadió los textos a LEGACY_STRENGTHS, pero las
  // instalaciones que ya estaban en versión 10 se saltaban el bloque de versión 9 y conservaban las fichas viejas).
  if (version < 11) for (const a of agents) upgradeAgentProfile(a)
  // Versión 12 (8 dic 2026): Claude ya no se presenta como el mejor en todo y el Agente kywai va primero en lo
  // simple. Solo si seguían con la ficha y el rol de antes.
  if (version < 12)
    for (const a of agents) {
      upgradeAgentProfile(a)
      upgradeAgentRole(a)
    }
  // Versiones 16 y 17 (29 dic 2026): la ficha del Agente kywai ya no dice que no tiene terminal ni que no ve capturas.
  if (version < 17) for (const a of agents) if (a.provider === 'kywai') upgradeAgentProfile(a)
  // 1.73.0: el rol del Agente kywai deja de decir «incluido en kywai Cloud» (ya va también en la app del equipo). No
  // lleva versión: solo toca al Agente kywai que seguía con su rol de antes, y mirarlo no cuesta nada.
  for (const a of agents) if (a.provider === 'kywai') upgradeAgentRole(a)
  // Versión 5: Hermes estrena su diseño definitivo (sustituye a los provisionales).
  if (version < 5) {
    const def = d.agents.find((x) => x.id === 'hermes')
    const h = agents.find((a) => a.id === 'hermes')
    if (def && h && ['#e64fb4', '#f2e6cb'].includes(h.color)) {
      h.avatar = def.avatar
      h.color = def.color
    }
  }
  // La estación de un agente de fábrica quitado tampoco vuelve (no se queda una plataforma vacía).
  const removedStations = new Set(d.agents.filter((a) => removed.includes(a.id)).map((a) => a.stationId))
  let stations = mergeById<StationConfig>(
    d.stations.filter((s) => !removedStations.has(s.id)),
    u.stations
  ).filter((s) => typeof s.id === 'string' && Array.isArray(s.position) && s.position.length === 2 && !removedStations.has(s.id) && !RETIRED_STATION_IDS.includes(s.id))
  // Versión 3: Hermes coordina desde la estación delantera, que antes era la segunda de apoyo.
  if (version < 3) stations = stations.filter((s) => s.id !== 'st-sub-2')
  // kywai Cloud (1.68.0): el Agente kywai viene ya en el equipo de cada espacio, nuevo o de antes, sin añadirlo desde
  // el catálogo. Quien lo quita no lo vuelve a ver solo (queda en `removedAgents`, como los de fábrica).
  const includeKywai = cloud && !removed.includes(KYWAI_AGENT.id) && !agents.some((a) => a.id === KYWAI_AGENT.id || a.provider === 'kywai')
  if (includeKywai) {
    const built = buildAgent({ presetId: KYWAI_AGENT.id }, agents, stations)
    agents.push(built.agent)
    if (built.station) stations.push(built.station)
  }
  const quotaGroups = mergeById<QuotaGroupConfig>(d.quotaGroups, u.quotaGroups).map((g) => {
    const out = { ...g }
    if (out.budget && !validBudget(out.budget)) delete out.budget
    return out
  })
  // El agente local se llama como su modelo (también en las configuraciones guardadas antes de que lo hiciera).
  for (const a of agents) syncLocalIdentity(a)
  ensureAgentQuotaGroups(agents, quotaGroups)
  const thresholds = { ...d.thresholds, ...(isObj(u.thresholds) ? u.thresholds : {}) }
  const plannerOrder = Array.isArray(u.plannerOrder) ? u.plannerOrder.filter((x): x is string => typeof x === 'string') : d.plannerOrder
  if (version < 3 && !plannerOrder.includes('hermes')) plannerOrder.unshift('hermes')
  // Coordina si no hay nadie más (un espacio recién creado) o si los demás no pueden.
  if (includeKywai && !plannerOrder.includes(KYWAI_AGENT.id)) plannerOrder.push(KYWAI_AGENT.id)
  const maxParallel = typeof u.maxParallel === 'number' && u.maxParallel >= 1 ? Math.min(MAX_TEAM_PARALLEL, Math.floor(u.maxParallel)) : d.maxParallel
  // Desde la 1.437.0 trabajan 5 a la vez en vez de 3, si el equipo tiene memoria para ello (en la nube manda el
  // plan). El 3 de antes era el de fábrica.
  const parallel = version < 14 && !cloud && maxParallel === d.maxParallel && totalmem() >= ROOMY_RAM ? ROOMY_PARALLEL : maxParallel
  const root = typeof u.workspaceRoot === 'string' && u.workspaceRoot && isAbsolute(u.workspaceRoot) ? u.workspaceRoot : workspaceRoot
  return {
    configVersion: CONFIG_VERSION,
    workspaceRoot: root,
    agents,
    stations,
    quotaGroups,
    thresholds: {
      warn: typeof thresholds.warn === 'number' ? thresholds.warn : d.thresholds.warn,
      alert: typeof thresholds.alert === 'number' ? thresholds.alert : d.thresholds.alert
    },
    plannerOrder: (() => {
      const known = plannerOrder.filter((id) => agents.some((a) => a.id === id))
      if (known.length) return known
      const byDefault = d.plannerOrder.filter((id) => agents.some((a) => a.id === id))
      if (byDefault.length) return byDefault
      // Sin lista (un agente dado de alta desde el catálogo de la nube no entraba en ella): coordinan los del equipo
      // en su orden, para que siempre haya coordinador y se vea como «kywai / <agente>» con la cotorra.
      return agents.filter((a) => a.enabled !== false && !a.isSubagent).map((a) => a.id)
    })(),
    ...(removed.length ? { removedAgents: removed } : {}),
    agentAccess: isNew ? d.agentAccess : u.agentAccess === 'project' || u.agentAccess === 'ask' ? u.agentAccess : 'full',
    ...(Array.isArray(u.commandRules) ? { commandRules: cleanCommandRules(u.commandRules) } : {}),
    ...(Array.isArray(u.computerAlways) ? { computerAlways: u.computerAlways.filter((k): k is string => typeof k === 'string' && /^ordenador:(ver|usar)$/.test(k)) } : {}),
    // Hasta la 14, la regla fija de un comando valía para todo lo que empezara por ese programa; ahora, para ese comando
    // (permissions.ts). Las de antes se quitan: se vuelve a preguntar.
    ...(Array.isArray(u.permisosFijos) ? { permisosFijos: cleanFixedPermissions(version < 15 ? u.permisosFijos.filter((k) => !/^[^|]*\|(Bash|PowerShell):/.test(String(k))) : u.permisosFijos) } : {}),
    ...(u.permisosLectura === false ? { permisosLectura: false } : {}),
    ...(u.revisorPermisos === true ? { revisorPermisos: true } : {}),
    // Versión 13 (24 dic 2026: «Sí, las dos cosas»): kywai empieza sin esperar tu visto bueno y los agentes pueden
    // instalar en el equipo. Hasta la 12 los dos venían encendidos sin que nadie los eligiera: se apagan una vez, y desde
    // ahí manda lo que se ponga en Ajustes.
    ...(version >= 13 && u.aislarComandos === true ? { aislarComandos: true } : {}),
    planApproval: isNew ? d.planApproval : version >= 13 && u.planApproval === true,
    ...(u.planReview === false ? { planReview: false } : {}),
    ...(u.restate === false ? { restate: false } : {}),
    ...(u.fastRouter === false ? { fastRouter: false } : {}),
    ...(u.sinDormir === false ? { sinDormir: false } : {}),
    ...(u.vigilarPr === true ? { vigilarPr: true } : {}),
    ...(u.avisarIssues === false ? { avisarIssues: false } : {}),
    ...(u.agentesAlDia === false ? { agentesAlDia: false } : {}),
    ...(u.noEstoy === true ? { noEstoy: true } : {}),
    ...(u.turnoNoche && turnoValido(u.turnoNoche) ? { turnoNoche: turnoValido(u.turnoNoche)! } : {}),
    ...(u.resumenManana && resumenValido(u.resumenManana) ? { resumenManana: resumenValido(u.resumenManana)! } : {}),
    ...(u.soloEncargo === false ? { soloEncargo: false } : {}),
    hilos: u.hilos !== false,
    ...(u.adviceAtStart === false ? { adviceAtStart: false } : {}),
    ...(u.adviceSaver === true ? { adviceSaver: true } : {}),
    ...(u.contextMode === false ? { contextMode: false } : {}),
    ...(u.projectMap === false ? { projectMap: false } : {}),
    ...(u.localTurbo === false ? { localTurbo: false } : {}),
    ...(u.autoSkills === false ? { autoSkills: false } : {}),
    ...(u.learnStyle === false ? { learnStyle: false } : {}),
    ...(u.mejoraContinua === false ? { mejoraContinua: false } : {}),
    ...(typeof u.repasoAuto === 'number' && Number.isFinite(u.repasoAuto) ? { repasoAuto: u.repasoAuto } : {}),
    ...(u.suggestNext === false ? { suggestNext: false } : {}),
    ...(isLang(u.language) ? { language: u.language } : {}),
    // El tema y el nombre del ordenador también se conservan al volver a abrir la app.
    ...(typeof u.uiTheme === 'string' && UI_THEME_RE.test(u.uiTheme) ? { uiTheme: u.uiTheme } : {}),
    ...(typeof u.serverName === 'string' && cleanServerName(u.serverName) ? { serverName: cleanServerName(u.serverName) } : {}),
    ...(() => {
      const face = cleanFace(typeof u.face === 'string' ? u.face : (process.env.KYWAI_CARA ?? ''))
      return face ? { face } : {}
    })(),
    ...(typeof u.colibriUrl === 'string' && cleanLocalUrl(u.colibriUrl) ? { colibriUrl: cleanLocalUrl(u.colibriUrl)! } : {}),
    // Versión 6: el asistente de configuración. Quien ya usaba la app no lo necesita.
    setupDone: u.setupDone === true || (isObj(user) && version < 6),
    webAccess: mergeWebAccess(u.webAccess),
    ...(() => {
      const costs = cleanCostSettings(u.costs)
      return costs ? { costs } : {}
    })(),
    maxParallel: parallel
  }
}

export function validBudget(b: unknown): b is QuotaBudget {
  if (!isObj(b)) return false
  return (
    typeof b.limit === 'number' &&
    Number.isFinite(b.limit) &&
    b.limit > 0 &&
    (b.unit === 'tokens' || b.unit === 'solicitudes') &&
    (b.period === 'diario' || b.period === '5h' || b.period === 'semanal')
  )
}

export function loadConfig(): AppConfig {
  configRoot = defaultWorkspaceRoot()
  mkdirSync(configRoot, { recursive: true })
  const file = configPath()
  let user: unknown = null
  if (existsSync(file)) {
    try {
      user = JSON.parse(readFileSync(file, 'utf8'))
    } catch (e) {
      console.error('[cowork] config.json inválido, se usan los valores por defecto', e)
      try {
        renameSync(file, `${file}.bad-${Date.now()}`)
      } catch {
        /* ignore */
      }
    }
  }
  config = mergeConfig(user, configRoot)
  // Idioma de los avisos del motor y de lo que escriben los agentes para el usuario.
  // Sin idioma elegido aún, el del sistema (la interfaz lo guarda en cuanto arranca).
  setCurrentLang(config.language ?? systemLanguage())
  mkdirSync(config.workspaceRoot, { recursive: true })
  // También se guarda cuando el espacio acaba de recibir el Agente kywai, para que conserve su sitio.
  const saved = isObj(user) && Array.isArray(user.agents) ? user.agents : []
  const gotKywai = config.agents.some((a) => a.id === KYWAI_AGENT.id) && !saved.some((a) => isObj(a) && a.id === KYWAI_AGENT.id)
  if (!user || (user as { configVersion?: number }).configVersion !== CONFIG_VERSION || gotKywai) saveConfig()
  return config
}

export function getConfig(): AppConfig {
  return config ?? loadConfig()
}

/** Conserva los grupos compartidos y da un grupo propio a los agentes sin cuota configurada. */
function ensureAgentQuotaGroups(agents: AgentConfig[], groups: QuotaGroupConfig[]): void {
  for (const agent of agents) {
    if (!agent.quotaGroupId) agent.quotaGroupId = `agent-${agent.id}`
    if (groups.some((group) => group.id === agent.quotaGroupId)) continue
    groups.push({ id: agent.quotaGroupId, label: agent.name, provider: agent.provider })
  }
}

export function saveConfig(): void {
  if (!config) return
  ensureAgentQuotaGroups(config.agents, config.quotaGroups)
  const file = configPath()
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8')
  renameSync(tmp, file)
}

export function setQuotaBudget(groupId: string, budget: QuotaBudget | null): void {
  const cfg = getConfig()
  const g = cfg.quotaGroups.find((q) => q.id === groupId)
  if (!g) throw new Error(`Grupo de cuota desconocido: ${groupId}`)
  if (budget === null) delete g.budget
  else if (validBudget(budget)) g.budget = { limit: budget.limit, unit: budget.unit, period: budget.period }
  else throw new Error('Presupuesto no válido')
  saveConfig()
}

const MODEL_RE = /^[\w.:\-/@]+$/

/** Cambia el motor, el modelo y (opcionalmente) el nombre de un agente local. */
export function setLocalAgent(input: SetLocalAgentInput, device?: { id: string; name: string } | null): void {
  const cfg = getConfig()
  const a = cfg.agents.find((x) => x.id === input.agentId)
  if (!a) throw new Error('Agente desconocido')
  if (!isLocalEngine(a.provider)) throw new Error('Este agente no es local')
  if (!isLocalEngine(input.engine)) throw new Error('Motor no válido')
  if (typeof input.model !== 'string' || !MODEL_RE.test(input.model)) throw new Error('Nombre de modelo no válido')
  a.provider = input.engine
  a.model = input.model
  a.modelLabel = (typeof input.modelLabel === 'string' && input.modelLabel.trim().slice(0, 40)) || input.model
  // Un nombre distinto del actual es un renombrado a mano y se respeta; si no, el nombre sigue al del modelo.
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 24) : ''
  if (name && name !== a.name) {
    a.name = name
    a.nameAuto = false
  }
  // El nombre y el logo del robot (Qwen solo si el modelo es de esa familia) siguen al modelo.
  syncLocalIdentity(a)
  // kywai cloud: lo elegido vale para el equipo que presta ahora sus modelos; en otro equipo se recuerda lo suyo.
  if (device) rememberOnDevice(a, device)
  saveConfig()
}

/** Activa los agentes elegidos en el asistente (y desactiva el resto de los principales). */
/**
 * Quién queda encendido al conectar un agente: los que ya lo estaban, el nuevo y (en la bienvenida) los que vienen con
 * la cuenta. Nunca apaga a nadie (4 dic 2026: «conecté todos estos pero no se quedaron activos»).
 */
export function enabledAfterConnect(agents: AgentConfig[], connected: AgentId, included: AgentId[] = []): AgentId[] {
  return [...new Set([...agents.filter((a) => a.enabled && !a.isSubagent).map((a) => a.id), connected, ...included])]
}

export function setAgentsEnabled(ids: AgentId[]): void {
  const cfg = getConfig()
  if (!cfg.agents.some((a) => ids.includes(a.id) && !a.plannerOnly)) throw new Error('Elige al menos un agente que trabaje (no solo el coordinador)')
  for (const a of cfg.agents) if (!a.isSubagent) a.enabled = ids.includes(a.id)
  saveConfig()
}

/** Activa o desactiva el acceso web; al activarlo por primera vez (o al pedirlo) se genera un código nuevo. */
export function setWebAccessConfig(enabled: boolean | undefined, regenerate: boolean, newToken: () => string): AppConfig['webAccess'] {
  const w = getConfig().webAccess
  if (regenerate || (enabled && !w.token)) w.token = newToken()
  if (enabled !== undefined) w.enabled = enabled
  saveConfig()
  return { ...w }
}

/** Restringe (o no) los archivos que ven los clientes de escritorio a las carpetas de los proyectos. */
export function setRestrictClients(value: boolean): void {
  const w = getConfig().webAccess
  if (value) w.restrictClients = true
  else delete w.restrictClients
  saveConfig()
}

/** Añade un agente (del catálogo o a medida): le da identificador, aspecto y estación, y lo deja activo. */
export function addAgent(input: AddAgentInput): AppConfig {
  const cfg = getConfig()
  const { agent, station } = buildAgent(input, cfg.agents, cfg.stations)
  // El primero del equipo (Hermes en «Tu primer agente») también trabaja: no hay nadie más a quien repartir.
  // El Agente kywai que viene con el espacio no cuenta: es para tareas cortas, no para llevarse todo el trabajo.
  if (agent.plannerOnly && !cfg.agents.some((a) => a.enabled && !a.plannerOnly && !a.isSubagent && a.provider !== 'kywai')) agent.plannerOnly = false
  if (station && !cfg.stations.some((s) => s.id === station.id)) cfg.stations.push(station)
  cfg.agents.push(agent)
  if (cfg.removedAgents?.includes(agent.id)) {
    cfg.removedAgents = cfg.removedAgents.filter((id) => id !== agent.id)
    if (!cfg.removedAgents.length) delete cfg.removedAgents
  }
  // Puede coordinar si los anteriores no están disponibles (el primero de la lista sigue siendo el de siempre).
  joinPlanners(cfg, agent)
  saveConfig()
  return getConfig()
}

/**
 * Un especialista creado en la bienvenida de antes (ya quitada el 15 dic 2026): se conserva su motor, que es con el que
 * trabaja (sus claves y su reserva van con el id del motor, agents/index.ts → asEngine).
 */
function cleanSpecialty(v: unknown): AgentConfig['specialty'] {
  if (!isObj(v) || typeof v.id !== 'string' || typeof v.engine !== 'string') return undefined
  return { id: v.id, engine: v.engine }
}

/**
 * Apunta a un agente nuevo entre los que pueden coordinar: al final, salvo que hasta ahora solo coordinara el Agente
 * kywai que viene con el espacio (un modelo para tareas cortas); entonces el nuevo pasa delante y coordina él.
 */
export function joinPlanners(cfg: AppConfig, agent: AgentConfig): void {
  if (cfg.plannerOrder.includes(agent.id)) return
  const included = (id: AgentId): boolean => cfg.agents.find((a) => a.id === id)?.provider === 'kywai'
  if (agent.provider !== 'kywai' && cfg.plannerOrder.length > 0 && cfg.plannerOrder.every(included)) cfg.plannerOrder.unshift(agent.id)
  else cfg.plannerOrder.push(agent.id)
}

/** Los agentes incluidos con el espacio (el Agente kywai) que están activos: siguen en el equipo al elegir otro en la bienvenida. */
export function includedAgentIds(cfg: AppConfig = getConfig()): AgentId[] {
  return cfg.agents.filter((a) => a.provider === 'kywai' && a.enabled && !a.isSubagent).map((a) => a.id)
}

/** Quita un agente. Al menos uno tiene que seguir trabajando; si era el coordinador, pasa al siguiente. */
export function removeAgent(id: AgentId): AppConfig {
  const cfg = getConfig()
  const agent = cfg.agents.find((a) => a.id === id)
  if (!agent) throw new Error('Ese agente no existe')
  if (!cfg.agents.some((a) => a.id !== id && a.enabled && !a.plannerOnly)) throw new Error('Tiene que quedar al menos un agente que trabaje')
  cfg.agents = cfg.agents.filter((a) => a.id !== id)
  cfg.plannerOrder = cfg.plannerOrder.filter((x) => x !== id)
  const factory = DEFAULT_CONFIG.agents.find((a) => a.id === id)
  // El Agente kywai viene solo con cada espacio de kywai Cloud: quitado, no vuelve a aparecer al reabrirlo.
  if (factory || id === KYWAI_AGENT.id) cfg.removedAgents = [...new Set([...(cfg.removedAgents ?? []), id])]
  if (factory) {
    cfg.stations = cfg.stations.filter((s) => s.id !== factory.stationId)
  } else if (!cfg.agents.some((a) => a.stationId === agent.stationId)) {
    // Su estación propia se va con él (las de apoyo de los becarios no son de nadie).
    cfg.stations = cfg.stations.filter((s) => s.id !== agent.stationId || s.forSubagents)
  }
  saveConfig()
  return getConfig()
}

/** Elige quién coordina: pasa al primer puesto de la lista de quienes planifican. */
export function setCoordinator(id: AgentId): AppConfig {
  const cfg = getConfig()
  const agent = cfg.agents.find((a) => a.id === id)
  if (!agent || !agent.enabled) throw new Error('Ese agente no está disponible')
  cfg.plannerOrder = [id, ...cfg.plannerOrder.filter((x) => x !== id)]
  saveConfig()
  return getConfig()
}

export function finishSetup(): void {
  getConfig().setupDone = true
  saveConfig()
}

/** Permisos de los agentes al trabajar (afecta a las tareas que empiecen a partir de ahora). */
export function setAgentAccess(access: AgentAccess): void {
  const cfg = getConfig()
  cfg.agentAccess = access === 'project' || access === 'full' ? access : 'ask'
  // Cambiar (o volver a elegir) los permisos olvida lo de «Permitir siempre» en tu ordenador.
  delete cfg.computerAlways
  saveConfig()
}

/** Reglas de comandos de Ajustes; null vuelve a las de fábrica (las del motor en Rust). */
export function setCommandRules(rules: unknown[] | null): void {
  const cfg = getConfig()
  if (rules === null) delete cfg.commandRules
  else cfg.commandRules = cleanCommandRules(rules) satisfies CommandRule[]
  saveConfig()
}

/** Tope de reglas fijas guardadas (las más antiguas se van si se pasa). */
const MAX_FIXED_PERMISSIONS = 200

/** Reglas fijas válidas: «proyecto|clave», sin repetir. */
export function cleanFixedPermissions(list: unknown[]): string[] {
  const out = new Set<string>()
  for (const k of list) if (typeof k === 'string' && /^[^|\n]{1,120}\|[^\n]{1,700}$/.test(k)) out.add(k)
  return [...out].slice(-MAX_FIXED_PERMISSIONS)
}

/** «Permitir siempre en este proyecto»: una regla fija que se recuerda tras reiniciar (permissions.ts). */
export function addFixedPermission(key: string): void {
  const cfg = getConfig()
  const list = cfg.permisosFijos ?? []
  if (list.includes(key)) return
  cfg.permisosFijos = cleanFixedPermissions([...list, key])
  saveConfig()
}

/** Quita una regla fija (Ajustes → Agentes). */
export function removeFixedPermission(key: string): void {
  const cfg = getConfig()
  const list = (cfg.permisosFijos ?? []).filter((k) => k !== key)
  if (list.length) cfg.permisosFijos = list
  else delete cfg.permisosFijos
  saveConfig()
}

/** Ajustes → Agentes → Permisos: solo lectura sin preguntar, revisor automático y aislar los comandos. */
export function setPermissionOptions(opts: { lectura?: boolean; revisor?: boolean; aislar?: boolean }): void {
  const cfg = getConfig()
  if (typeof opts.lectura === 'boolean') cfg.permisosLectura = opts.lectura ? undefined : false
  if (typeof opts.revisor === 'boolean') cfg.revisorPermisos = opts.revisor || undefined
  if (typeof opts.aislar === 'boolean') cfg.aislarComandos = opts.aislar || undefined
  saveConfig()
}

/** «Permitir siempre» en tu ordenador: se recuerda para siempre (hasta cambiar los permisos de los agentes). */
export function allowComputerAlways(key: string): void {
  if (!/^ordenador:(ver|usar)$/.test(key)) return
  const cfg = getConfig()
  const keys = new Set(cfg.computerAlways ?? [])
  if (keys.has(key)) return
  keys.add(key)
  cfg.computerAlways = [...keys].sort()
  saveConfig()
}

/**
 * Modelo de Hermes elegido con «/model» (null: el de su propia configuración). Se le pasa en cada encargo con -m y
 * --provider; su config.yaml no se toca.
 */
export function setHermesModel(choice: { provider: string; model: string } | null, label: (model: string) => string): void {
  const hermes = getConfig().agents.find((a) => a.provider === 'hermes')
  if (!hermes) throw new Error('Hermes no está en el equipo')
  if (choice) {
    if (!MODEL_ID_RE.test(choice.model) || !choice.model) throw new Error('Modelo no válido')
    if (!/^[\w.\-:]+$/.test(choice.provider)) throw new Error('Proveedor no válido')
    hermes.model = choice.model
    hermes.modelLabel = label(choice.model)
    hermes.modelProvider = choice.provider
  } else {
    hermes.model = ''
    hermes.modelLabel = 'Hermes Agent'
    delete hermes.modelProvider
  }
  saveConfig()
}

/** Idioma de los avisos del motor y de las respuestas de los agentes (afecta a lo que venga). */
export function setLanguage(id: Lang): void {
  if (!isLang(id)) return
  getConfig().language = id
  setCurrentLang(id)
  saveConfig()
}

/** Ids de tema válidos (los de lib/theme.ts del escritorio: «grafito», «mundo-bosque»…). */
export const UI_THEME_RE = /^[a-z][a-z0-9-]{0,39}$/

/** Tema de la interfaz: lo guarda el escritorio y lo lee Órbita para verse igual. */
export function setUiTheme(id: string): void {
  if (!UI_THEME_RE.test(id)) return
  const cfg = getConfig()
  if (cfg.uiTheme === id) return
  cfg.uiTheme = id
  saveConfig()
}

/** Largo máximo del nombre del ordenador. */
export const SERVER_NAME_MAX = 40

/** Limpia el nombre que el usuario le pone al ordenador: una línea, sin espacios de sobra y como mucho 40 caracteres. */
export function cleanServerName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, SERVER_NAME_MAX).trim()
}

/** Nombre que se ve del ordenador (barra lateral del escritorio, la web y Órbita). Vacío: vuelve al de la red. */
export function setServerName(name: string): void {
  const clean = cleanServerName(name)
  const cfg = getConfig()
  if ((cfg.serverName ?? '') === clean) return
  if (clean) cfg.serverName = clean
  else delete cfg.serverName
  saveConfig()
}

/** Limpia el texto del que sale tu cara: una línea y como mucho 120 caracteres (un correo cabe). */
export function cleanFace(seed: string): string {
  return seed.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120)
}

/** Tu cara en el chat («Otra cara»). Vacío: vuelve a la de siempre (la del nombre del ordenador). */
export function setFace(seed: string): void {
  const clean = cleanFace(seed)
  const cfg = getConfig()
  if ((cfg.face ?? '') === clean) return
  if (clean) cfg.face = clean
  else delete cfg.face
  saveConfig()
}

/**
 * Dirección del servidor de Colibri (u otro compatible con la API de OpenAI). Vacía: la que guardó su instalación.
 * Lanza un error si no es una dirección http(s)://equipo:puerto.
 */
export function setColibriUrl(url: string): void {
  const cfg = getConfig()
  const clean = url.trim() ? cleanLocalUrl(url) : ''
  if (clean === null) throw new Error('Dirección no válida: escribe algo como http://127.0.0.1:8000')
  if ((cfg.colibriUrl ?? '') === clean) return
  if (clean) cfg.colibriUrl = clean
  else delete cfg.colibriUrl
  saveConfig()
}

/** Cómo pagas cada agente, precios por modelo y presupuesto. El aviso ya dado del presupuesto se conserva. */
export function setCostSettings(input: unknown): CostSettings {
  const clean = cleanCostSettings(input)
  if (!clean) throw new Error('Ajustes de coste no válidos')
  const cfg = getConfig()
  if (cfg.costs?.budgetAlerted && !clean.budgetAlerted) clean.budgetAlerted = cfg.costs.budgetAlerted
  // Lo que se lleva el motor (avisos dados y lo que diste de más este mes) no se pierde al guardar desde la pantalla.
  if (cfg.costs?.agentBudgetAlerted && !clean.agentBudgetAlerted) clean.agentBudgetAlerted = cfg.costs.agentBudgetAlerted
  if (cfg.costs?.agentBudgetExtra && !clean.agentBudgetExtra) clean.agentBudgetExtra = cfg.costs.agentBudgetExtra
  cfg.costs = clean
  saveConfig()
  return clean
}

/** Apunta el último aviso del tope al mes de un agente («2026-11:80»). */
export function markAgentBudgetAlerted(agentId: string, mark: string): void {
  const cfg = getConfig()
  if (!cfg.costs) return
  cfg.costs.agentBudgetAlerted = { ...(cfg.costs.agentBudgetAlerted ?? {}), [agentId]: mark }
  saveConfig()
}

/** «Darle … más este mes» a un agente que llegó a su tope: se suma a lo que ya le diste este mes. */
export function addAgentBudgetExtra(agentId: string, month: string, usd: number): void {
  const cfg = getConfig()
  if (!cfg.costs || !(usd > 0)) return
  const cur = cfg.costs.agentBudgetExtra?.[agentId]
  const prev = cur && cur.month === month ? cur.usd : 0
  cfg.costs.agentBudgetExtra = { ...(cfg.costs.agentBudgetExtra ?? {}), [agentId]: { month, usd: prev + usd } }
  saveConfig()
}

/** Apunta el último aviso de presupuesto dado («2026-11:80»). */
export function markBudgetAlerted(mark: string): void {
  const cfg = getConfig()
  if (!cfg.costs) return
  cfg.costs.budgetAlerted = mark
  saveConfig()
}

/** Tareas a la vez: de un agente (agentId) o de todo el equipo (agentId null). Vale para las que empiecen. */
export function setParallel(agentId: string | null, n: number): void {
  const cfg = getConfig()
  // 0 en un agente: «Automático» (instances.ts).
  if (typeof n !== 'number' || !Number.isFinite(n) || n < (agentId === null ? 1 : 0)) throw new Error('Valor no válido')
  if (agentId === null) {
    cfg.maxParallel = Math.min(MAX_TEAM_PARALLEL, Math.floor(n))
  } else {
    const a = cfg.agents.find((x) => x.id === agentId)
    if (!a) throw new Error('Agente desconocido')
    if (isLocalEngine(a.provider)) throw new Error('Un agente local hace una tarea a la vez')
    a.maxInstances = cleanInstances(n)
  }
  saveConfig()
}

/** Pedir (o no) el visto bueno del usuario antes de ejecutar cada plan (afecta a los planes que vengan). */
export function setPlanApproval(on: boolean): void {
  getConfig().planApproval = !!on
  saveConfig()
}

/** Revisar (o no) el plan con agentes que no han visto la conversación antes de pedir tu visto bueno. */
export function setPlanReview(on: boolean): void {
  getConfig().planReview = !!on
  saveConfig()
}

/** «Repetir lo que entendí» en todo kywai (Ajustes → Agentes). Encendido de fábrica: solo un `false` guardado lo apaga. */
export function setRestate(on: boolean): void {
  getConfig().restate = on ? undefined : false
  saveConfig()
}

/** Ruta rápida: un mensaje corto de trabajo para un solo agente se salta el plan completo (fastRoute.ts). */
export function setFastRouter(on: boolean): void {
  getConfig().fastRouter = on ? undefined : false
  saveConfig()
}

/** No suspender el equipo mientras los agentes trabajan. Encendido de fábrica: solo un `false` guardado lo apaga. */
export function setSinDormir(on: boolean): void {
  getConfig().sinDormir = on ? undefined : false
  saveConfig()
}

/** Arreglar solo los PR que abre kywai cuando falla una comprobación. Apagado de fábrica: gasta cuota. */
export function setVigilarPr(on: boolean): void {
  getConfig().vigilarPr = on ? true : undefined
  saveConfig()
}

/** Avisar de los issues nuevos de GitHub. Encendido de fábrica. */
export function setAvisarIssues(on: boolean): void {
  getConfig().avisarIssues = on ? undefined : false
  saveConfig()
}

export function setAgentesAlDia(on: boolean): void {
  getConfig().agentesAlDia = on ? undefined : false
  saveConfig()
}

/** Turno de noche del Tablero: null lo apaga. */
export function setTurnoNoche(turno: TurnoNoche | null): void {
  getConfig().turnoNoche = turno ?? undefined
  saveConfig()
}

/** «Resumen de mañana»: null lo apaga. */
export function setResumenManana(ajustes: AjustesDeResumen | null): void {
  getConfig().resumenManana = ajustes ?? undefined
  saveConfig()
}

/** «No estoy»: el equipo sigue sin preguntarte nada. */
export function setNoEstoy(on: boolean): void {
  getConfig().noEstoy = on || undefined
  saveConfig()
}

/**
 * El orquestador lee él cada mensaje y decide, sin filtro de palabras de kywai delante. Es una regla del programa (el equipo,
 * 24 dic 2026): siempre encendido y no se cambia en Ajustes ni en el archivo de configuración. `orquestadorLee: false`
 * solo lo ponen las pruebas de los filtros antiguos.
 */
export function coordinatorReads(): boolean {
  return getConfig().orquestadorLee !== false
}

/** Hilos: el coordinador abre conversaciones propias para lo grande y manda tus mensajes al hilo al que van (hilos.ts). */
export function setHilos(on: boolean): void {
  getConfig().hilos = !!on
  saveConfig()
}

/** «Turbo local» del agente local con LM Studio (decodificación especulativa). */
export function setLocalTurbo(on: boolean): void {
  getConfig().localTurbo = !!on
  saveConfig()
}

/** Consejo al empezar las tareas difíciles y modo ahorro (advisor.ts). Lo que no se pasa se queda como está. */
export function setTaskAdvice(opts: { atStart?: boolean; saver?: boolean; context?: boolean; map?: boolean }): void {
  const cfg = getConfig()
  if (typeof opts.atStart === 'boolean') cfg.adviceAtStart = opts.atStart
  if (typeof opts.saver === 'boolean') cfg.adviceSaver = opts.saver
  if (typeof opts.context === 'boolean') cfg.contextMode = opts.context
  if (typeof opts.map === 'boolean') cfg.projectMap = opts.map
  saveConfig()
}

export function setQuotaUnlimited(groupId: string, unlimited: boolean): void {
  const cfg = getConfig()
  const g = cfg.quotaGroups.find((q) => q.id === groupId)
  if (!g) throw new Error(`Grupo de cuota desconocido: ${groupId}`)
  if (g.provider !== 'local') throw new Error('Solo la ejecución local puede ser ilimitada')
  g.unlimited = !!unlimited
  saveConfig()
}

const MODEL_ID_RE = /^[\w.:\-/@]*$/

/** Cambia los modelos de un agente para tareas fáciles, normales y difíciles. */
/** Razonamiento («think») del modelo local de LM Studio: apagado por defecto para que responda antes. */
export function setAgentThinking(agentId: unknown, enabled: unknown): void {
  const a = getConfig().agents.find((x) => x.id === agentId)
  if (!a) throw new Error('Agente desconocido')
  if (a.provider !== 'lmstudio') throw new Error('El razonamiento solo se cambia en el agente de LM Studio')
  if (typeof enabled !== 'boolean') throw new Error('Datos no válidos')
  if (enabled) a.thinking = true
  else delete a.thinking
  saveConfig()
}

/** Guarda (o quita, con null) el aspecto hecho con «Crea tu agente». */
export function setAgentLook(agentId: string, look: AgentLookSaved | null): void {
  const a = getConfig().agents.find((x) => x.id === agentId)
  if (!a) throw new Error('Agente desconocido')
  if (look) a.look = look
  else delete a.look
  saveConfig()
}

/** Guarda (o quita, con null) la «Forma animada» del agente. */
export function setAgentFigure(agentId: string, figure: AgentFigure | null): void {
  const a = getConfig().agents.find((x) => x.id === agentId)
  if (!a) throw new Error('Agente desconocido')
  if (figure) a.figure = figure
  else delete a.figure
  saveConfig()
}

export function setAgentModels(input: SetAgentModelsInput): void {
  const a = getConfig().agents.find((x) => x.id === input.agentId)
  if (!a) throw new Error('Agente desconocido')
  if (isLocalEngine(a.provider)) throw new Error('El agente local se configura desde el indicador Local')
  const ok = (m: { model: string; label: string } | null): boolean =>
    m === null || (typeof m.model === 'string' && MODEL_ID_RE.test(m.model) && typeof m.label === 'string')
  if (!input.standard || !ok(input.standard) || !ok(input.light) || !ok(input.strong)) throw new Error('Modelo no válido')
  const label = (m: { model: string; label: string }): string => m.label.trim().slice(0, 32) || m.model || 'Auto'
  a.model = input.standard.model
  a.modelLabel = label(input.standard)
  if (input.light && input.light.model) {
    a.lightModel = input.light.model
    a.lightModelLabel = label(input.light)
  } else {
    delete a.lightModel
    delete a.lightModelLabel
  }
  if (input.strong && input.strong.model && input.strong.model !== a.model) {
    a.strongModel = input.strong.model
    a.strongModelLabel = label(input.strong)
  } else {
    delete a.strongModel
    delete a.strongModelLabel
  }
  saveConfig()
}
