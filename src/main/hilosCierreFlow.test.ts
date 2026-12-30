// @vitest-environment node
// Los hilos se cierran solos (27 dic 2026), con la lógica de Claude: al terminar, quien coordina lee el hilo y
// decide si el trabajo acabó. Lo que te espera, o lo que querrás revisar, se queda abierto; si le escribes, se reabre.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
const pr = vi.hoisted(() => ({ state: null as 'OPEN' | 'MERGED' | 'CLOSED' | null }))
vi.mock('./hiloRama', async (orig) => ({ ...(await orig<typeof import('./hiloRama')>()), hiloPrState: async () => pr.state }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { hiloInfoOf, inConversation, newConversation, patchHilo } from './conversations'
import { watchHiloMerge } from './hiloEntrega'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { hilosForCoordinator, hilosPlanLines, openHilo, sendToHilo } from './hilos'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const verdicts: string[] = []
let answer = 'CERRAR'
let ask = false
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-cierre-'))
  const cfg = loadConfig()
  cfg.orquestadorLee = false
  cfg.hilos = true
  cfg.planApproval = false
  cfg.planReview = false
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => ['codex', 'claude'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  store.initProjects(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const ok = (text: string) => ({ ok: true as const, text, usage: { input: 1, output: 1 } })
      if (o.prompt.includes('tú decides cuándo un hilo está terminado')) {
        verdicts.push(o.prompt)
        return ok(answer)
      }
      if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
      if (o.prompt.includes('Ahora SOLO tienes que planificar')) {
        if (ask) return ok(JSON.stringify({ reply: 'Una duda antes.', tasks: [], questions: [{ question: '¿En euros o en dólares?', options: [{ label: 'Euros', recommended: true }, { label: 'Dólares' }] }] }))
        return ok(JSON.stringify({ reply: 'Lo miro.', tasks: [{ key: 'c1', title: 'Calcular el total', description: 'Calcular el total', agent: 'codex', difficulty: 'normal', deliverable: 'text' }] }))
      }
      if (o.prompt.includes('compruebas el resultado con ojos nuevos')) return ok('CUMPLE')
      if (o.prompt.includes('## Tu tarea:')) return ok('El total es 120 euros.')
      return ok('Listo.')
    }
  })
  projectId = store.createProject('Cuentas').id
})

const until = (f: () => boolean) => vi.waitFor(() => { if (!f()) throw new Error('aún no') }, { timeout: 15000, interval: 20 })

async function hilo(title: string): Promise<string> {
  const parentId = newConversation(projectId)
  const { conversationId } = await openHilo({ projectId, title, brief: 'Calcula el total de las facturas de diciembre.', parentId, by: 'usuario' }, (input) => sendMessage(input))
  return conversationId
}

describe('los hilos se cierran solos', () => {
  it('terminado: quien coordina lo lee y lo cierra', async () => {
    answer = 'CERRAR'
    const before = verdicts.length
    const cid = await hilo('Sumar facturas')
    await until(() => !!hiloInfoOf(projectId, cid)?.resolved)
    expect(verdicts.length).toBe(before + 1)
    // Ve el encargo y lo que se habló, entre marcas.
    expect(verdicts.at(-1)).toContain('Calcula el total de las facturas de diciembre.')
    expect(verdicts.at(-1)).toContain('El total es 120 euros.')
    expect(verdicts.at(-1)).toMatch(/KYWAI-[0-9a-f]{8}/)
  })

  it('si dice que sigue abierto (o duda), no se cierra', async () => {
    answer = 'ABIERTO'
    const before = verdicts.length
    const cid = await hilo('Sumar abonos')
    await until(() => verdicts.length > before)
    await until(() => activeRunsFor(projectId).length === 0)
    await new Promise((r) => setTimeout(r, 200))
    expect(hiloInfoOf(projectId, cid)?.resolved).toBeFalsy()
  })

  it('lo que espera algo de ti nunca se cierra, ni se pregunta', async () => {
    answer = 'CERRAR'
    ask = true
    const before = verdicts.length
    const cid = await hilo('Sumar gastos')
    await until(() => activeRunsFor(projectId).length === 0)
    await new Promise((r) => setTimeout(r, 300))
    ask = false
    expect(verdicts.length).toBe(before)
    expect(hiloInfoOf(projectId, cid)?.resolved).toBeFalsy()
  })

  it('cerrado: si le escribes se reabre, y quien coordina lo sigue viendo para mandarle un fallo', async () => {
    answer = 'CERRAR'
    const cid = await hilo('Sumar ingresos')
    await until(() => !!hiloInfoOf(projectId, cid)?.resolved)
    const parentId = hiloInfoOf(projectId, cid)!.parentId!
    expect(hilosForCoordinator(projectId, parentId).some((c) => c.id === cid)).toBe(false)
    expect(hilosForCoordinator(projectId, parentId, { resolved: true }).some((c) => c.id === cid)).toBe(true)
    expect(hilosPlanLines({ projectId, conversationId: parentId, recent: [] }).block.join('\n')).toContain('Sumar ingresos')
    answer = 'ABIERTO'
    await sendToHilo(projectId, cid, { text: 'el total está mal, faltan las del día 31', filePaths: [] }, (input) => sendMessage(input))
    expect(hiloInfoOf(projectId, cid)?.resolved).toBeFalsy()
    await until(() => activeRunsFor(projectId).length === 0)
  })
  it('escribir en el cuadro del hilo cerrado también lo reabre', async () => {
    answer = 'CERRAR'
    const cid = await hilo('Sumar pagos')
    await until(() => !!hiloInfoOf(projectId, cid)?.resolved)
    answer = 'ABIERTO'
    await inConversation(projectId, cid, () => sendMessage({ projectId, text: 'falta el pago del lunes', filePaths: [] }))
    expect(hiloInfoOf(projectId, cid)?.resolved).toBeFalsy()
    await until(() => activeRunsFor(projectId).length === 0)
  })
  it('con su PR abierto, o si GitHub no contesta, no se pregunta ni se cierra; fusionado, decide quien coordina sabiéndolo', async () => {
    answer = 'CERRAR'
    const cid = await hilo('Sumar devoluciones')
    await until(() => !!hiloInfoOf(projectId, cid)?.resolved)
    patchHilo(projectId, cid, (h) => ({ ...h, prUrl: 'https://github.com/acme/cuentas/pull/9' }))
    for (const state of ['OPEN', null] as const) {
      pr.state = state
      const before = verdicts.length
      await inConversation(projectId, cid, () => sendMessage({ projectId, text: 'revisa el total otra vez', filePaths: [] }))
      await until(() => activeRunsFor(projectId).length === 0)
      await new Promise((r) => setTimeout(r, 300))
      expect(verdicts.length).toBe(before)
      expect(hiloInfoOf(projectId, cid)?.resolved).toBeFalsy()
    }
    pr.state = 'MERGED'
    await inConversation(projectId, cid, () => sendMessage({ projectId, text: 'revísalo una última vez', filePaths: [] }))
    await until(() => !!hiloInfoOf(projectId, cid)?.resolved)
    expect(verdicts.at(-1)).toContain('ya está fusionado')
    // Ese PR ya no cerrará el hilo si se reabre.
    expect(hiloInfoOf(projectId, cid)?.mergedPr).toBe('https://github.com/acme/cuentas/pull/9')
    pr.state = null
  })

  it('el vigilante cierra al fusionarse, pero espera si el hilo está ocupado, y no vuelve a usar el mismo PR', async () => {
    answer = 'ABIERTO'
    const cid = await hilo('Sumar recibos')
    await until(() => activeRunsFor(projectId).length === 0)
    const url = 'https://github.com/acme/cuentas/pull/10'
    patchHilo(projectId, cid, (h) => ({ ...h, prUrl: url }))
    pr.state = 'MERGED'
    let ocupado = true
    const closed: string[] = []
    const close = (u: string) => {
      closed.push(u)
      patchHilo(projectId, cid, (h) => ({ ...h, mergedPr: u, resolved: true }))
    }
    watchHiloMerge(projectId, cid, { push: () => {} }, () => ocupado, close, 50, 20)
    await new Promise((r) => setTimeout(r, 120))
    expect(closed).toEqual([])
    ocupado = false
    await until(() => closed.length === 1)
    expect(closed[0]).toBe(url)
    // Reabierto con el mismo PR: no se vigila otra vez.
    patchHilo(projectId, cid, (h) => ({ ...h, resolved: false }))
    watchHiloMerge(projectId, cid, { push: () => {} }, () => false, close, 5, 10)
    await new Promise((r) => setTimeout(r, 100))
    expect(closed).toHaveLength(1)
    pr.state = null
  })
})
