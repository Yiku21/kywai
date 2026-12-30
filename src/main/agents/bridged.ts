// Agentes locales en kywai cloud: el modelo corre en el equipo de la persona (Ollama, LM Studio o Colibri) y llega
// por el puente (deviceBridge.ts). Las herramientas (leer, buscar y escribir archivos del proyecto) siguen corriendo
// aquí, en el espacio, como con un motor local normal; al equipo solo viajan las peticiones al modelo.
import type { LocalEngine } from '@shared/types'
import { LOCAL_ENGINE_LABEL } from '@shared/localEngines'
import { tr } from '@shared/i18n'
import { deviceBridge, type DeviceBridge } from '../deviceBridge'
import type { BridgeFetch } from './localAlterZero'
import { modelMatches, runOllamaAgent, type OllamaFetch } from './ollama'
import { runLocalEngine, type OpenAiLocalBackend, type PostResult } from './lmstudio'
import type { RunAgentOptions, RunAgentResult } from './types'

/** Cómo encender el puente (lo que se le dice a la persona cuando no hay ningún equipo conectado). */
export const BRIDGE_OFF = 'Tu equipo no está conectado: abre kywai en tu PC y enciende «Usar los modelos de este ordenador» en Modelos → Modelos locales'

/** ¿Puede trabajar ya? null si sí; si no, el motivo para enseñarlo en su tarjeta. */
export function checkBridged(engine: LocalEngine, model: string, bridge: DeviceBridge = deviceBridge): string | null {
  const st = bridge.engine(engine)
  const name = LOCAL_ENGINE_LABEL[engine]
  if (!st) return tr(BRIDGE_OFF)
  if (!st.running) return tr('{engine} está apagado en {device}', { engine: name, device: st.device })
  if (!model) return tr('No hay un modelo local configurado')
  // Colibri sirve un solo modelo: vale el que tenga cargado.
  if (engine === 'colibri') return st.models.length ? null : tr('Colibri no tiene ningún modelo cargado')
  const base = model.split('@')[0]
  const has = st.models.some((m) => (engine === 'ollama' ? modelMatches(m.id, model) : m.id === model || m.id.split('@')[0] === base))
  return has ? null : tr('Modelo no descargado en {device}: {model}', { device: st.device, model })
}

/** POST por el puente, leído entero (como postJson con un servidor local). */
async function bridgePost(bridge: DeviceBridge, engine: LocalEngine, path: string, body: string, signal: AbortSignal): Promise<PostResult> {
  const res = await bridge.fetch(engine, path, { method: 'POST', body, signal })
  return { ok: res.ok, status: res.status, statusText: res.statusText, text: await res.text() }
}

function backendFor(engine: 'lmstudio' | 'colibri', bridge: DeviceBridge): OpenAiLocalBackend {
  const name = LOCAL_ENGINE_LABEL[engine]
  return {
    name,
    url: () => '',
    // Aquí no se puede encender nada: el motor se enciende en el equipo.
    ensureServer: async () => !!bridge.engine(engine)?.running,
    offline: () => {
      const st = bridge.engine(engine)
      return st ? tr('{engine} está apagado en {device}', { engine: name, device: st.device }) : tr(BRIDGE_OFF)
    },
    ...(engine === 'colibri'
      ? {
          resolveModel: async (model: string) => {
            const served = bridge.engine('colibri')?.models ?? []
            return !served.length || served.some((m) => m.id === model) ? model : served[0].id
          }
        }
      : {}),
    // LM Studio carga con poco contexto de fábrica y desde aquí no se puede recargar (eso lo hace su CLI en el equipo).
    contextCapacity: () => (engine === 'colibri' ? 65_536 : 32_768),
    post: (path, body, signal) => bridgePost(bridge, engine, path, body, signal)
  }
}

/** Trabaja con el motor del equipo que presta sus modelos. */
export function runBridged(opts: RunAgentOptions, engine: LocalEngine, bridge: DeviceBridge = deviceBridge): Promise<RunAgentResult> {
  const relay: BridgeFetch = (path, init) => bridge.fetch(engine, path, init)
  if (engine === 'ollama') {
    const doFetch: OllamaFetch = (path, init) => bridge.fetch('ollama', path, { method: 'POST', body: init.body, signal: init.signal })
    return runOllamaAgent(opts, doFetch, relay)
  }
  return runLocalEngine(engine, opts, backendFor(engine, bridge), relay)
}
