// «Salud» (Ajustes → Conexión, 31 dic 2026): agentes, lo que se sincroniza, conexiones y dispositivos, en una sola lista.
// Junta lo que cada parte ya sabe, sin preguntar a ningún modelo ni mandar nada fuera. Sin React.
import { avisoCalendarios, vaAtrasada, type CuentaGoogle } from './googleCalendario'
import type { SyncPairStatus } from './sync'
import type { McpServerInfo } from './extensions'
import type { AgentConfig, AgentRuntime, PairedDevice } from './types'

export type EstadoDeSalud = 'ok' | 'warn' | 'error' | 'off'
export type GrupoDeSalud = 'agents' | 'sync' | 'connections' | 'devices'
export interface FilaDeSalud {
  id: string
  grupo: GrupoDeSalud
  nombre: string
  estado: EstadoDeSalud
  /** Última vez que se sincronizó o se vio. */
  at?: number
  /** Lleva más de una hora sin sincronizar. */
  atrasada?: boolean
  detalle?: string
}

/** Una conexión de mensajes (Telegram, Slack, Teams, WhatsApp) que está configurada. */
export interface ConexionDeSalud {
  id: string
  nombre: string
  running: boolean
  error?: string
}

export interface DatosDeSalud {
  agents: { agent: AgentConfig; runtime?: AgentRuntime }[]
  cuentas: CuentaGoogle[]
  carpetas: SyncPairStatus[]
  conexiones: ConexionDeSalud[]
  mcp: McpServerInfo[]
  dispositivos: PairedDevice[]
}

export function filasDeSalud(d: DatosDeSalud, now: number): FilaDeSalud[] {
  const out: FilaDeSalud[] = []
  for (const { agent, runtime } of d.agents) {
    const mal = runtime?.activity === 'offline' || runtime?.activity === 'error'
    out.push({ id: `agente:${agent.id}`, grupo: 'agents', nombre: agent.name, estado: !runtime ? 'off' : mal ? 'error' : 'ok', ...(mal && runtime.reason ? { detalle: runtime.reason } : {}) })
  }
  for (const c of d.cuentas) {
    const atrasada = !!avisoCalendarios([{ ...c, error: null }], now)
    out.push({ id: `calendario:${c.id}`, grupo: 'sync', nombre: c.nombre, estado: c.error ? 'error' : atrasada ? 'warn' : 'ok', ...(c.sincronizada != null ? { at: c.sincronizada } : {}), ...(atrasada ? { atrasada } : {}), ...(c.error ? { detalle: c.error } : {}) })
  }
  for (const p of d.carpetas) {
    const parada = !p.enabled || p.phase === 'disabled' || p.phase === 'paused'
    const atrasada = !parada && p.lastSyncAt != null && vaAtrasada(p.lastSyncAt, now)
    out.push({ id: `carpeta:${p.id}`, grupo: 'sync', nombre: p.name, estado: p.phase === 'error' ? 'error' : parada ? 'off' : atrasada ? 'warn' : 'ok', ...(p.lastSyncAt ? { at: p.lastSyncAt } : {}), ...(atrasada ? { atrasada } : {}), ...(p.problem ? { detalle: p.problem } : {}) })
  }
  for (const c of d.conexiones) out.push({ id: `conexion:${c.id}`, grupo: 'connections', nombre: c.nombre, estado: c.error ? 'error' : c.running ? 'ok' : 'off', ...(c.error ? { detalle: c.error } : {}) })
  for (const m of d.mcp) out.push({ id: `mcp:${m.id}`, grupo: 'connections', nombre: m.title || m.id, estado: !m.test ? 'off' : m.test.ok ? 'ok' : 'error' })
  // De un móvil u otro equipo solo se dice cuándo se vio: estar apagado no es un fallo, así que no avisa.
  for (const x of d.dispositivos) if (!x.revokedAt) out.push({ id: `dispositivo:${x.id}`, grupo: 'devices', nombre: x.name, estado: vaAtrasada(x.lastSeenAt, now) ? 'off' : 'ok', at: x.lastSeenAt })
  return out
}
