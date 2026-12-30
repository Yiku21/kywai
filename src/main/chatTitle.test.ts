// @vitest-environment node
// Título automático de cada chat: el coordinador dice de qué trata en su primera respuesta (sin otra llamada a la
// IA), y ese título sale en la barra lateral, Órbita y la web. Nunca pisa un nombre puesto a mano.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { getConfig, loadConfig } from './config'
import { listConversations, newConversation, renameConversation } from './conversations'
import { __setBackendsForChecks, activeRunsFor, retitleOldChats, sendMessage, untitledChatCount } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const prompts: string[] = []
let answer = ''
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-chat-title-'))
  const cfg = loadConfig()
  // Con «El orquestador lee cada mensaje» encendido: el saludo también lo lee quien coordina.
  cfg.orquestadorLee = true
  cfg.agents = cfg.agents.filter((a) => a.id === 'hermes').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['hermes']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      if (o.mode === 'plan') prompts.push(o.prompt)
      if (o.prompt.startsWith('Pon título a cada una')) {
        // Responde como la IA: título para el chat de los precios, "" para el saludo.
        const titles = Object.fromEntries([...o.prompt.matchAll(/## (c\d+)\n(.*)/g)].map(([, k, x]) => [k, x.includes('precios') ? 'Precios de verano para la web' : '']))
        return { ok: true, text: JSON.stringify({ titles }), usage: { input: 1, output: 1 } }
      }
      // Quien coordina lee primero cada mensaje (triaje): el saludo lo contesta él; lo demás lo planifica.
      if (o.prompt.includes('Responde solo «PLAN»')) {
        const said = o.prompt.split('## Mensaje del usuario').pop()?.trim() ?? ''
        return { ok: true, text: said === 'hola' ? '¡Hola! ¿En qué te ayudo?' : 'PLAN', usage: { input: 1, output: 1 } }
      }
      return { ok: true, text: answer, usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 200 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

const title = (): string => listConversations(projectId).find((c) => c.current)!.title

describe('título automático de los chats', () => {
  it('con el ajuste apagado (de fábrica), «hola» lo contesta la app al instante, sin llamar a ningún modelo', async () => {
    getConfig().orquestadorLee = false
    try {
      const before = prompts.length
      await sendMessage({ projectId, text: 'hola', filePaths: [] })
      await settle()
      expect(prompts.length).toBe(before)
      expect(title()).toBe('hola')
    } finally {
      getConfig().orquestadorLee = true
    }
  })

  it('un saludo no da título; el primer mensaje con contenido, sí, y luego ya no se pide', async () => {
    // «hola» lo lee y contesta quien coordina, en su llamada corta (el orquestador lee cada mensaje): no pide título.
    const before = prompts.length
    await sendMessage({ projectId, text: 'hola', filePaths: [] })
    await settle()
    expect(prompts.length).toBe(before + 1)
    expect(prompts.at(-1)).not.toContain('"chatTitle"')
    expect(title()).toBe('hola')

    answer = '{"reply":"Lo miro.","tasks":[],"chatTitle":"Arreglar exportación en Safari"}'
    await sendMessage({ projectId, text: 'oye el botón de exportar no hace nada en safari, ¿lo miras?', filePaths: [] })
    await settle()
    expect(title()).toBe('Arreglar exportación en Safari')

    answer = '{"reply":"Vale.","tasks":[],"chatTitle":"Otra cosa"}'
    await sendMessage({ projectId, text: 'y de paso mira el login', filePaths: [] })
    await settle()
    expect(prompts.at(-1)).not.toContain('"chatTitle"')
    expect(title()).toBe('Arreglar exportación en Safari')
  })

  it('con un nombre puesto a mano no se pide ni se cambia', async () => {
    newConversation(projectId)
    renameConversation(projectId, listConversations(projectId).find((c) => c.current)!.id, 'Lo de la tienda')
    answer = '{"reply":"Hecho.","tasks":[],"chatTitle":"Precios de la tienda online"}'
    await sendMessage({ projectId, text: 'sube los precios un 5 %', filePaths: [] })
    await settle()
    expect(prompts.at(-1)).not.toContain('"chatTitle"')
    expect(title()).toBe('Lo de la tienda')
  })

  it('«Poner título con IA» en los chats de antes: solo los que siguen con el comienzo del primer mensaje', async () => {
    const st = store.getProject(projectId)
    newConversation(projectId)
    // Un chat de antes de esta mejora: sin titleBy y con el título sacado del primer mensaje.
    st.messages.push({ id: 'v1', projectId, author: { type: 'user' }, text: 'ponme los precios de verano en la web, un 10 % menos', createdAt: Date.now() })
    st.messages.push({ id: 'v2', projectId, author: { type: 'agent', agentId: 'hermes' }, text: 'Hecho.', createdAt: Date.now() + 1 })
    newConversation(projectId)
    st.messages.push({ id: 'v3', projectId, author: { type: 'user' }, text: 'hola', createdAt: Date.now() + 2 })
    newConversation(projectId)
    expect(untitledChatCount()).toBe(2)
    const r = await retitleOldChats()
    expect(r.agent).toBe('Hermes')
    expect(r.done).toBe(1)
    const titles = listConversations(projectId).map((c) => c.title)
    expect(titles).toContain('Precios de verano para la web')
    expect(titles).toContain('hola')
    // Los que ya tenían título (de la IA o a mano) no se tocan.
    expect(titles).toContain('Arreglar exportación en Safari')
    expect(titles).toContain('Lo de la tienda')
  })
})
