// Agentes locales que siguen al equipo que estás usando (kywai cloud). La misma cuenta puede prestar sus modelos desde
// varios equipos (el PC Windows con LM Studio y ComfyUI, el MacBook con Ollama…), y cada uno tiene sus programas y sus
// modelos. Aquí se guarda lo que elegiste en cada equipo (AgentConfig.onDevices) y, cuando el equipo que presta cambia
// (deviceBridge.device()), cada agente local pasa a lo de ese equipo: lo que elegiste allí, lo que ya usaba si también
// está, o lo mejor que haya encendido. Lo del otro equipo no se borra: al volver se recupera.
import type { AgentConfig, BridgeDeviceChange, LocalDeviceChoice, LocalEngine } from '@shared/types'
import { LOCAL_ENGINES, LOCAL_ENGINE_LABEL, isLocalEngine } from '@shared/localEngines'
import { localAgentName, modelLabelOf, suggestInstalled } from '@shared/modelAdvisor'
import { avatarFor, localLogoFor } from '@shared/defaults'
import type { BridgeDeviceInfo } from './deviceBridge'

/** Nombres de fábrica del agente local: mientras tenga uno, su nombre sigue al del modelo. */
const FACTORY_LOCAL_NAMES: readonly string[] = ['Qwen', 'Modelo local']

/** ¿El nombre del agente local lo pone el modelo? Sí, salvo que la persona lo renombrara. */
export function followsModelName(agent: Pick<AgentConfig, 'name' | 'nameAuto'>): boolean {
  return agent.nameAuto === undefined ? FACTORY_LOCAL_NAMES.includes(agent.name) : agent.nameAuto
}

/**
 * Deja el nombre y el logo del robot de un agente local según su modelo (título de «Configura …», ficha, etiqueta 3D).
 * Respeta el nombre que la persona puso a mano y el logo que no sea el de Qwen o el local. Devuelve si cambió algo.
 */
export function syncLocalIdentity(agent: AgentConfig): boolean {
  if (!isLocalEngine(agent.provider) || agent.isSubagent || !agent.model) return false
  let changed = false
  if (followsModelName(agent)) {
    const name = localAgentName(agent.model)
    if (agent.name !== name) {
      agent.name = name
      changed = true
    }
    if (agent.nameAuto !== true) {
      agent.nameAuto = true
      changed = true
    }
  }
  const avatar = avatarFor(agent)
  const logo = localLogoFor(agent.model)
  if (avatar.logo !== logo && (avatar.logo === 'qwen' || avatar.logo === 'local')) {
    agent.avatar = { ...avatar, logo }
    changed = true
  }
  return changed
}

/** Equipos que se recuerdan por agente (los más antiguos se olvidan). */
export const MAX_DEVICES = 8

function sameModel(engine: LocalEngine, have: string, want: string): boolean {
  if (have === want) return true
  if (engine === 'ollama') return have === `${want}:latest` || want === `${have}:latest`
  return have.split('@')[0] === want.split('@')[0]
}

/** ¿Ese programa está encendido en el equipo y tiene ese modelo? (Colibri sirve uno solo: vale cualquiera.) */
export function deviceHas(device: Pick<BridgeDeviceInfo, 'engines'>, engine: LocalEngine, model: string): boolean {
  const e = device.engines.find((x) => x.engine === engine)
  if (!e?.running || !e.models.length) return false
  if (engine === 'colibri') return true
  return !!model && e.models.some((m) => sameModel(engine, m.id, model))
}

/** Apunta lo que usa ahora el agente como su elección en ese equipo. */
export function rememberOnDevice(agent: AgentConfig, device: { id: string; name?: string }, now = Date.now()): void {
  if (!isLocalEngine(agent.provider) || !agent.model) return
  const all: Record<string, LocalDeviceChoice> = { ...(agent.onDevices ?? {}) }
  all[device.id] = { engine: agent.provider, model: agent.model, modelLabel: agent.modelLabel || agent.model, ...(device.name ? { device: device.name.slice(0, 80) } : {}), at: now }
  const ids = Object.keys(all).sort((a, b) => all[b].at - all[a].at)
  for (const id of ids.slice(MAX_DEVICES)) delete all[id]
  agent.onDevices = all
}

export interface DevicePlan {
  engine: LocalEngine
  model: string
  modelLabel: string
  how: BridgeDeviceChange['agents'][number]['how']
}

/** Lo mejor que hay encendido en el equipo: el programa con modelos (en el orden de siempre) y el modelo que le cabe. */
function bestOnDevice(device: Pick<BridgeDeviceInfo, 'engines' | 'hardware'>): { engine: LocalEngine; model: string } | null {
  for (const engine of LOCAL_ENGINES) {
    const e = device.engines.find((x) => x.engine === engine && x.running && x.models.length > 0)
    if (!e) continue
    const ids = e.models.map((m) => m.id)
    const model = (device.hardware && suggestInstalled(ids, device.hardware)) || ids[0]
    return { engine, model }
  }
  return null
}

/**
 * Qué debe usar el agente en el equipo `device`. Primero lo que elegiste en ese equipo (si sigue estando); si no, lo
 * que ya usaba, si también está aquí; si no, lo mejor que haya encendido. Sin nada listo, se queda como está (su
 * tarjeta dirá qué falta) y el aviso ofrece prepararlo.
 */
export function planForDevice(agent: AgentConfig, device: Pick<BridgeDeviceInfo, 'id' | 'engines' | 'hardware'>): DevicePlan {
  const current = isLocalEngine(agent.provider) ? agent.provider : 'ollama'
  const saved = agent.onDevices?.[device.id]
  if (saved && isLocalEngine(saved.engine) && deviceHas(device, saved.engine, saved.model)) {
    return { engine: saved.engine, model: saved.model, modelLabel: saved.modelLabel || saved.model, how: 'saved' }
  }
  if (deviceHas(device, current, agent.model)) return { engine: current, model: agent.model, modelLabel: agent.modelLabel || agent.model, how: 'kept' }
  const best = bestOnDevice(device)
  if (best) {
    const label = modelLabelOf(best.model)
    const shown = device.engines.find((e) => e.engine === best.engine)?.models.find((m) => m.id === best.model)?.label
    return { engine: best.engine, model: best.model, modelLabel: (label !== best.model ? label : shown || best.model).slice(0, 40), how: 'auto' }
  }
  // Lo que elegiste aquí la otra vez, aunque ahora no esté encendido: al abrir el programa, funciona solo.
  if (saved && isLocalEngine(saved.engine)) return { engine: saved.engine, model: saved.model, modelLabel: saved.modelLabel || saved.model, how: 'none' }
  return { engine: current, model: agent.model, modelLabel: agent.modelLabel || agent.model, how: 'none' }
}

/**
 * El equipo que presta cambió de `previous` a `device`: guarda lo de antes para `previous` (si no lo tenía), pasa cada
 * agente local a lo de `device` y devuelve el resumen para el aviso. Cambia los agentes en el sitio; quien llama guarda.
 */
export function switchLocalAgents(agents: AgentConfig[], device: BridgeDeviceInfo, previous: { id: string; name: string } | null, now = Date.now()): BridgeDeviceChange {
  const out: BridgeDeviceChange['agents'] = []
  for (const a of agents) {
    if (!isLocalEngine(a.provider) || a.isSubagent) continue
    if (previous && previous.id !== device.id && !a.onDevices?.[previous.id]) rememberOnDevice(a, previous, now)
    const plan = planForDevice(a, device)
    a.provider = plan.engine
    a.model = plan.model
    a.modelLabel = plan.modelLabel
    syncLocalIdentity(a)
    // Lo que funciona aquí queda como lo de este equipo (lo que elijas después lo sustituye).
    if (plan.how !== 'none') rememberOnDevice(a, device, now)
    out.push({ agentId: a.id, name: a.name, engine: plan.engine, model: plan.model, modelLabel: plan.modelLabel, how: plan.how })
  }
  return {
    device: { id: device.id, name: device.name },
    ...(previous && previous.id !== device.id ? { previous } : {}),
    agents: out
  }
}

/** Para los registros: «LM Studio · gemma-3-12b». */
export function choiceText(c: { engine: LocalEngine; modelLabel: string }): string {
  return `${LOCAL_ENGINE_LABEL[c.engine]} · ${c.modelLabel}`
}
