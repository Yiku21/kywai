// @vitest-environment node
// «/paquete»: instalar un equipo escrito en Markdown en un proyecto, con vista previa antes de crear nada.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'
import { initTemplates, listTemplates } from './templates'
import { __clearPackDrafts, packPreview, rawPackUrl } from './teamPack'
import { parseTeamPack } from '@shared/teamPack'

let projectId = ''
let file = ''
const calls: string[] = []

const PACK = `---
nombre: Equipo de prueba
---
## Rol: Redactor
orden: redactor-prueba
agente: claude
plan: sí
Escribe sobre {tema}.

## Rutina: Resumen del lunes
cuando: lunes a las 9:00
Resume la semana.
`

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-paquete-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  projectId = store.listProjects()[0].id
  initTemplates(join(env.root, 'plantillas'), { isProject: (id) => store.listProjects().some((p) => p.id === id) })
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push(o.prompt)
      return { ok: true, text: JSON.stringify({ reply: 'Listo.', tasks: [] }), usage: { input: 1, output: 1 } }
    }
  })
  file = join(env.root, 'equipo.md')
  writeFileSync(file, PACK)
})

const last = (): string => store.snapshotProject(projectId).messages.filter((m) => m.author.type === 'system').at(-1)?.text ?? ''

describe('«/paquete» en el chat', () => {
  it('lee el archivo, enseña lo que crearía y no crea nada hasta confirmar', async () => {
    __clearPackDrafts()
    await sendMessage({ projectId, text: `/paquete ${file}`, filePaths: [] })
    expect(last()).toContain('Equipo de prueba')
    expect(last()).toContain('todavía no he creado nada')
    expect(last()).toContain('`/redactor-prueba`')
    expect(last()).toContain('siempre con Claude')
    expect(last()).toContain('se crea APAGADA')
    expect(listTemplates().filter((t) => t.command === 'redactor-prueba')).toHaveLength(0)
    expect(store.getProject(projectId).routines ?? []).toHaveLength(0)
    // El coordinador no gasta ninguna llamada.
    expect(calls).toHaveLength(0)
  })

  it('al confirmar crea la plantilla del proyecto y la rutina apagada con visto bueno', async () => {
    await sendMessage({ projectId, text: '/paquete confirmar', filePaths: [] })
    expect(last()).toContain('Creado desde «Equipo de prueba»')
    const t = listTemplates().find((x) => x.command === 'redactor-prueba')!
    expect(t).toMatchObject({ name: 'Redactor', projectId, agentId: 'claude', askPlan: true, prompt: 'Escribe sobre {tema}.' })
    const [r] = store.getProject(projectId).routines ?? []
    expect(r).toMatchObject({ name: 'Resumen del lunes', enabled: false, askApproval: true, request: 'Resume la semana.' })
    expect(last()).toContain('Las rutinas están apagadas')
    // Ya no queda nada esperando.
    await sendMessage({ projectId, text: '/paquete confirmar', filePaths: [] })
    expect(last()).toContain('No hay ningún paquete esperando')
  })

  it('una segunda vez avisa de lo que ya existe en vez de duplicarlo', async () => {
    await sendMessage({ projectId, text: `/paquete ${file}`, filePaths: [] })
    await sendMessage({ projectId, text: '/paquete confirmar', filePaths: [] })
    expect(last()).toContain('Ya hay una plantilla con la orden «/redactor-prueba»')
    expect(listTemplates().filter((t) => t.command === 'redactor-prueba')).toHaveLength(1)
  })

  it('«cancelar» descarta; un archivo con claves o que no existe se explica sin crear nada', async () => {
    await sendMessage({ projectId, text: `/paquete ${file}`, filePaths: [] })
    await sendMessage({ projectId, text: '/paquete cancelar', filePaths: [] })
    expect(last()).toContain('Descartado')
    await sendMessage({ projectId, text: '/paquete confirmar', filePaths: [] })
    expect(last()).toContain('No hay ningún paquete esperando')
    const bad = join(env.root, 'malo.md')
    writeFileSync(bad, '## Rol: Malo\nUsa la clave \u0073k-ant-abcdefghijklmnopqrstuvwx')
    await sendMessage({ projectId, text: `/paquete ${bad}`, filePaths: [] })
    expect(last()).toContain('No puedo usar ese paquete')
    expect(last()).toContain('clave de API')
    await sendMessage({ projectId, text: `/paquete ${join(env.root, 'no-existe.md')}`, filePaths: [] })
    expect(last()).toContain('No encuentro ese archivo')
    await sendMessage({ projectId, text: '/paquete relativo.md', filePaths: [] })
    expect(last()).toContain('ruta completa')
    await sendMessage({ projectId, text: '/paquete https://ejemplo.com/equipo.md', filePaths: [] })
    expect(last()).toContain('Solo se leen enlaces de GitHub')
  })
})

describe('enlaces', () => {
  it('solo GitHub y sin trucos', () => {
    expect(rawPackUrl('https://github.com/a/b/blob/main/equipos/x.md')).toBe('https://raw.githubusercontent.com/a/b/main/equipos/x.md')
    expect(rawPackUrl('https://raw.githubusercontent.com/a/b/main/x.md')).toBe('https://raw.githubusercontent.com/a/b/main/x.md')
    for (const bad of ['http://github.com/a/b/blob/main/x.md', 'https://github.com.evil.com/a/b/blob/main/x.md', 'https://user:pw@github.com/a/b/blob/main/x.md', 'https://github.com:8443/a/b/blob/main/x.md', 'https://github.com/a/b', 'https://127.0.0.1/x.md']) expect(rawPackUrl(bad)).toBeNull()
  })

  it('la vista previa avisa si el agente pedido no está en el equipo', () => {
    const r = parseTeamPack('## Rol: Dibujante\nagente: midjourney\nDibuja {algo}', Date.now())
    if (!('pack' in r)) throw new Error('debía valer')
    expect(packPreview(r.pack, [{ id: 'claude', name: 'Claude' }])).toContain('«midjourney» no está en tu equipo')
  })
})
