// Herramientas para que los agentes manejen kywai mismo (Mis agentes y Ajustes) en vez de decir «hazlo tú».
// Las da el servidor MCP de kywai (coworkMcp.ts) a Claude, Codex y Gemini en las tareas normales.
//
// Quitar un agente siempre lo confirma el usuario (no tiene vuelta atrás). Los ajustes que tocan la seguridad
// (permisos de los agentes, visto bueno a los planes) también. El resto se hace al momento, salvo con
// «Preguntarme antes», que pide permiso como cualquier otra acción.
import type { AgentAccess, PermissionAnswer } from '@shared/types'
import { isLang, LANGS, tl, tr, type Msg } from '@shared/i18n'
import { FULL_ACCESS_POINTS } from '@shared/accesoCompleto'
import { getConfig, UI_THEME_RE } from './config'
import { getRuntime, hasRuntime } from './events'

interface ToolDef {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

/** Lo que kywai hace al cambiar algo (lo pone index.ts: avisa a la interfaz, a la nube y a las cuotas). */
export interface KywaiHost {
  removeAgent(id: string): Promise<void>
  setAgentEnabled(id: string, enabled: boolean): Promise<void>
  setCoordinator(id: string): Promise<void>
  setSetting(key: SettingKey, value: string | number | boolean): Promise<void>
}

let host: KywaiHost | null = null
export function setKywaiHost(h: KywaiHost | null): void {
  host = h
}

/** Quién pide el cambio (la tarea) y cómo preguntar al usuario. */
export interface KywaiCaller {
  agentName: string
  ask(action: Msg, detail: string, key: string): Promise<PermissionAnswer>
  note(text: string): void
}

export type SettingKey = 'idioma' | 'tema' | 'permisos_agentes' | 'visto_bueno_planes' | 'agentes_a_la_vez'

/** Los ajustes que cambian lo que pueden hacer los agentes: siempre con el visto bueno del usuario. */
const SAFETY_SETTINGS: SettingKey[] = ['permisos_agentes', 'visto_bueno_planes']

export const KYWAI_TOOLS: ToolDef[] = [
  {
    name: 'kywai_agentes',
    description:
      'Lista los agentes de kywai del usuario («Mis agentes»): id, nombre, tipo, modelo, si está encendido, quién coordina y su estado (por ejemplo el último error). Úsalo antes de quitar, encender o apagar uno.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  },
  {
    name: 'kywai_agente',
    description:
      'Cambia un agente de «Mis agentes» de kywai: «quitar» (lo borra de la lista; kywai pide la confirmación al usuario), «encender», «apagar» o «coordinar» (pasa a ser quien coordina). Si el usuario te pide algo así, hazlo con esta herramienta en vez de decirle que lo haga él.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'El id del agente (de kywai_agentes).' },
        accion: { type: 'string', enum: ['quitar', 'encender', 'apagar', 'coordinar'] },
        motivo: { type: 'string', description: 'Por qué, en una frase (lo ve el usuario).' }
      },
      required: ['id', 'accion', 'motivo'],
      additionalProperties: false
    }
  },
  {
    name: 'kywai_ajustes',
    description:
      'Lee o cambia los ajustes de kywai. Sin «cambiar», dice los valores actuales. Con «cambiar» y «valor»: idioma (es, en, pt, fr, zh, hi), tema (id del tema), agentes_a_la_vez (1 a 10), permisos_agentes (full = acceso completo, ask = preguntarme antes, project = solo la carpeta del proyecto) y visto_bueno_planes (true o false). Los dos últimos los confirma el usuario.',
    inputSchema: {
      type: 'object',
      properties: {
        cambiar: { type: 'string', enum: ['idioma', 'tema', 'agentes_a_la_vez', 'permisos_agentes', 'visto_bueno_planes'] },
        valor: { type: ['string', 'number', 'boolean'] },
        motivo: { type: 'string' }
      },
      additionalProperties: false
    }
  }
]

export const KYWAI_TOOL_NAMES = KYWAI_TOOLS.map((t) => t.name)

const ACCESS_LABEL: Record<AgentAccess, string> = { full: 'acceso completo', ask: 'preguntarme antes', project: 'solo la carpeta del proyecto' }

function agentLines(): string {
  const cfg = getConfig()
  const coordinator = cfg.plannerOrder.find((id) => cfg.agents.some((a) => a.id === id && a.enabled))
  return cfg.agents
    .filter((a) => !a.isSubagent)
    .map((a) => {
      const rt = hasRuntime(a.id) ? getRuntime(a.id) : null
      const state = rt && (rt.activity === 'error' || rt.activity === 'offline') ? ` · ${rt.activity === 'error' ? 'con error' : 'sin conexión'}${rt.reason ? `: ${rt.reason.slice(0, 160)}` : ''}` : rt?.activity === 'working' ? ' · trabajando' : ''
      return `- ${a.id} · «${a.name}» · ${a.provider}${a.model ? ` · ${a.model}` : ''} · ${a.enabled ? 'encendido' : 'apagado'}${a.id === coordinator ? ' · coordina' : ''}${a.plannerOnly ? ' · solo coordina' : ''}${state}`
    })
    .join('\n')
}

function settingsText(): string {
  const cfg = getConfig()
  return [
    `idioma: ${cfg.language ?? 'es'} (opciones: ${LANGS.map((l) => l.id).join(', ')})`,
    `tema: ${cfg.uiTheme ?? 'clásico'}`,
    `agentes_a_la_vez: ${cfg.maxParallel}`,
    `permisos_agentes: ${cfg.agentAccess} (${ACCESS_LABEL[cfg.agentAccess]})`,
    `visto_bueno_planes: ${cfg.planApproval}`
  ].join('\n')
}

/** Valida y normaliza el valor de un ajuste (error claro si no sirve). */
export function settingValue(key: SettingKey, value: unknown): string | number | boolean {
  switch (key) {
    case 'idioma':
      if (!isLang(value)) throw new Error(`Idioma no válido: usa ${LANGS.map((l) => l.id).join(', ')}`)
      return value
    case 'tema':
      if (typeof value !== 'string' || !UI_THEME_RE.test(value)) throw new Error('Tema no válido: usa el id del tema (minúsculas y guiones)')
      return value
    case 'agentes_a_la_vez': {
      const n = typeof value === 'string' ? Number(value) : value
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 10) throw new Error('agentes_a_la_vez va de 1 a 10')
      return n
    }
    case 'permisos_agentes':
      if (value !== 'full' && value !== 'ask' && value !== 'project') throw new Error('permisos_agentes es full, ask o project')
      return value
    case 'visto_bueno_planes':
      if (value === true || value === 'true') return true
      if (value === false || value === 'false') return false
      throw new Error('visto_bueno_planes es true o false')
  }
}

/** Ejecuta una herramienta «kywai_…». */
export async function kywaiTool(caller: KywaiCaller, name: string, args: Record<string, unknown>): Promise<string> {
  const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
  const askMode = getConfig().agentAccess === 'ask'
  const confirm = async (action: Msg, detail: string, key: string): Promise<void> => {
    const answer = await caller.ask(action, detail, key)
    if (answer === 'deny') throw new Error('El usuario lo ha denegado. No lo intentes de otra forma y dilo en tu respuesta.')
  }
  switch (name) {
    case 'kywai_agentes':
      return agentLines() || 'No hay agentes.'
    case 'kywai_agente': {
      if (!host) throw new Error('Ahora kywai no puede cambiar sus agentes desde aquí')
      const id = str(args.id, 80)
      const action = str(args.accion, 20)
      const why = str(args.motivo, 300)
      const agent = getConfig().agents.find((a) => a.id === id)
      if (!agent) throw new Error(`No hay ningún agente «${id}». Mira la lista con kywai_agentes.`)
      const detail = [`Agente: «${agent.name}» (${agent.id})`, why ? `Motivo: ${why}` : ''].filter(Boolean).join('\n')
      if (action === 'quitar') {
        await confirm(tl('quitar un agente de «Mis agentes»'), detail, `kywai:quitar:${agent.id}`)
        await host.removeAgent(agent.id)
        caller.note(tr('{name} quitó el agente «{agent}» de Mis agentes', { name: caller.agentName, agent: agent.name }))
        return `Hecho: «${agent.name}» ya no está en Mis agentes.`
      }
      if (action === 'encender' || action === 'apagar') {
        const on = action === 'encender'
        if (agent.enabled === on) return `«${agent.name}» ya estaba ${on ? 'encendido' : 'apagado'}.`
        if (askMode) await confirm(on ? tl('encender un agente') : tl('apagar un agente'), detail, 'kywai:agentes')
        await host.setAgentEnabled(agent.id, on)
        caller.note(on ? tr('{name} encendió el agente «{agent}»', { name: caller.agentName, agent: agent.name }) : tr('{name} apagó el agente «{agent}»', { name: caller.agentName, agent: agent.name }))
        return `Hecho: «${agent.name}» está ${on ? 'encendido' : 'apagado'}.`
      }
      if (action === 'coordinar') {
        if (!agent.enabled) throw new Error(`«${agent.name}» está apagado: enciéndelo antes`)
        if (askMode) await confirm(tl('cambiar quién coordina'), detail, 'kywai:agentes')
        await host.setCoordinator(agent.id)
        caller.note(tr('{name} puso a «{agent}» a coordinar', { name: caller.agentName, agent: agent.name }))
        return `Hecho: ahora coordina «${agent.name}».`
      }
      throw new Error('accion debe ser quitar, encender, apagar o coordinar')
    }
    case 'kywai_ajustes': {
      const key = str(args.cambiar, 40) as SettingKey
      if (!key) return settingsText()
      if (!host) throw new Error('Ahora kywai no puede cambiar sus ajustes desde aquí')
      const value = settingValue(key, args.valor)
      const why = str(args.motivo, 300)
      const implies = key === 'permisos_agentes' && value === 'full' ? FULL_ACCESS_POINTS.map((p) => `- ${tr(p)}`) : []
      const detail = [`${key}: ${String(value)}`, ...implies, why ? `Motivo: ${why}` : ''].filter(Boolean).join('\n')
      if (SAFETY_SETTINGS.includes(key)) await confirm(tl('cambiar un ajuste de seguridad de kywai'), detail, `kywai:ajuste:${key}:${String(value)}`)
      else if (askMode) await confirm(tl('cambiar un ajuste de kywai'), detail, 'kywai:ajustes')
      await host.setSetting(key, value)
      caller.note(tr('{name} cambió el ajuste {key} a {value}', { name: caller.agentName, key, value: String(value) }))
      return `Hecho: ${key} = ${String(value)}.`
    }
    default:
      throw new Error(`Herramienta desconocida: ${name}`)
  }
}
