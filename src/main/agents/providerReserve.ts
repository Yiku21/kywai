// Si el proveedor de un agente falla (sin saldo, clave rechazada, caído o saturado), el mismo agente sigue con el
// siguiente de su lista antes de que la tarea pase a otro (main/agentProviders.ts). El elegido no cambia: cuando se
// recupera, las tareas siguientes vuelven a él.
import type { AgentConfig } from '@shared/types'
import { providerName } from '@shared/agentProviders'
import { isTransientError } from '@shared/transientError'
import { tr } from '@shared/i18n'
import type { RunAgentOptions, RunAgentResult } from './types'

export interface ReserveProvider {
  base: string
  agent: AgentConfig
  secrets: Record<string, string>
}

let reserveFor: (agentId: string) => ReserveProvider[] = () => []

/** La app la conecta al arrancar (con la configuración y las claves del momento). */
export function setReserveResolver(fn: typeof reserveFor): void {
  reserveFor = fn
}

/** Un proveedor que acaba de fallar no se prueba primero durante un rato: cada tarea empezaría perdiendo tiempo con él. */
const PAUSE_MS = { account: 30 * 60_000, passing: 2 * 60_000 }
const paused = new Map<string, number>()
const pauseKey = (agentId: string, base: string): string => `${agentId}|${base}`

/** Se cambió la clave, el modelo o el orden: se vuelve a probar todo desde el principio. */
export function clearProviderPauses(agentId: string): void {
  for (const k of [...paused.keys()]) if (k.startsWith(agentId + '|')) paused.delete(k)
}

/** Cuánto apartar al proveedor tras ese resultado; 0 si el fallo no es suyo sino de la tarea. */
export function providerFailure(res: RunAgentResult): number {
  if (res.ok || res.errorKind === 'cancelled' || res.errorKind === 'missing') return 0
  if (res.errorKind === 'quota' || res.errorKind === 'auth') return res.blockForMs ?? PAUSE_MS.account
  return res.errorKind === 'offline' || isTransientError(res.errorMessage ?? '') ? PAUSE_MS.passing : 0
}

/** Lanza el encargo con el proveedor en uso y, si es él quien falla, con los de su reserva. */
export async function runWithReserve(opts: RunAgentOptions, run: (o: RunAgentOptions, secrets?: Record<string, string>) => Promise<RunAgentResult>): Promise<RunAgentResult> {
  const base = opts.agent.cli?.endpoint
  const id = opts.agent.parentId ?? opts.agent.id
  if (!base) return run(opts)
  // Una prueba de conexión dice cómo está ese proveedor: no la contesta otro.
  if (opts.onlyProvider) {
    const res = await run(opts)
    if (res.ok) paused.delete(pauseKey(id, base))
    return res
  }
  const reserve = reserveFor(id).filter((r) => r.base !== base)
  if (!reserve.length) return run(opts)
  const now = Date.now()
  const all: (ReserveProvider | null)[] = [null, ...reserve]
  const baseOf = (r: ReserveProvider | null): string => r?.base ?? base
  const resting = (r: ReserveProvider | null): boolean => (paused.get(pauseKey(id, baseOf(r))) ?? 0) > now
  const order = [...all.filter((r) => !resting(r)), ...all.filter(resting)]
  let first: RunAgentResult | null = null
  let started = false
  let last = base
  for (const r of order) {
    if (r) {
      const text = tr('{provider} no está respondiendo bien: {name} sigue con {next}', { provider: providerName(last), name: opts.agent.name, next: providerName(r.base) })
      // En los pasos de la tarea y en lo que está haciendo ahora mismo.
      opts.onTrace?.({ type: 'note', text })
      opts.onActivity?.(text, 'tool')
    }
    last = baseOf(r)
    const res = await run(r ? inReserve(opts, r, started) : opts, r?.secrets)
    const pause = providerFailure(res)
    if (!pause || opts.signal.aborted) {
      if (res.ok) paused.delete(pauseKey(id, baseOf(r)))
      return res
    }
    paused.set(pauseKey(id, baseOf(r)), Date.now() + pause)
    first ??= res
    started = true
  }
  return first!
}

function inReserve(opts: RunAgentOptions, r: ReserveProvider, started: boolean): RunAgentOptions {
  const { cli, model, lightModel, strongModel } = r.agent
  // El modelo de este encargo (fácil, normal o difícil) pasa al del mismo nivel en el otro proveedor.
  const same = opts.model && opts.model === opts.agent.lightModel ? lightModel : opts.model && opts.model === opts.agent.strongModel ? strongModel : undefined
  return {
    ...opts,
    agent: { ...opts.agent, cli, model, modelLabel: r.agent.modelLabel, lightModel, strongModel },
    model: same ?? model,
    prompt: started && opts.mode === 'work' ? `${opts.prompt}\n\n${tr('Nota de kywai: este encargo ya se empezó y se cortó. Mira primero lo que haya en la carpeta y sigue desde ahí, sin repetir lo que ya esté hecho.')}` : opts.prompt
  }
}
