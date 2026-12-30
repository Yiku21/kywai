import { beforeEach, describe, expect, it, vi } from 'vitest'

const cfg: { computerAlways?: string[] } = {}
const added: { id: string; actions: { id: string }[] }[] = []

vi.mock('./config', () => ({
  getConfig: () => cfg,
  allowComputerAlways: (key: string) => {
    cfg.computerAlways = [...new Set([...(cfg.computerAlways ?? []), key])]
  }
}))
vi.mock('./inbox', () => ({
  addInbox: (input: { actions: { id: string }[] }) => {
    const item = { id: `i${added.length + 1}`, actions: input.actions }
    added.push(item)
    return item
  },
  onInboxAction: () => {},
  resolveInboxWhere: () => 0
}))

import { __clearPermissionsForChecks, answerPermission, askPermission, describeToolRequest, type PermissionRequest } from './permissions'

const req = (over: Partial<PermissionRequest> = {}): PermissionRequest => ({
  projectId: 'p',
  runId: 'r',
  taskId: 't',
  taskTitle: 'Tarea',
  agentId: 'claude',
  agentName: 'Claude',
  action: 'usar el ratón',
  detail: 'Clic',
  key: 'ordenador:usar',
  ...over
})

describe('«Permitir siempre» en tu ordenador', () => {
  beforeEach(() => {
    delete cfg.computerAlways
    added.length = 0
    __clearPermissionsForChecks()
  })

  it('solo se ofrece cuando se pide', () => {
    void askPermission(req())
    void askPermission(req({ always: true }))
    expect(added[0].actions.map((a) => a.id)).toEqual(['perm-deny', 'perm-once', 'perm-session'])
    expect(added[1].actions.map((a) => a.id)).toEqual(['perm-deny', 'perm-once', 'perm-session', 'perm-always'])
  })

  it('se recuerda y ya no pregunta', async () => {
    const first = askPermission(req({ always: true }))
    answerPermission(added[0].id, 'always')
    expect(await first).toBe('always')
    expect(cfg.computerAlways).toEqual(['ordenador:usar'])
    // Otro agente, otro proyecto: no vuelve a preguntar.
    expect(await askPermission(req({ always: true, agentId: 'codex', projectId: 'otro' }))).toBe('always')
    expect(added).toHaveLength(1)
  })

  it('sin la oferta, «siempre» vale solo para esta sesión', async () => {
    const p = askPermission(req())
    answerPermission(added[0].id, 'always')
    expect(await p).toBe('session')
    expect(cfg.computerAlways).toBeUndefined()
  })
})

describe('lo que recuerda «Permitir siempre» de un comando', () => {
  const key = (command: string): string => describeToolRequest('Bash', { command }).key

  it('es ese comando, no su programa', () => {
    expect(key(' npm test ')).toBe('Bash:npm test')
    for (const otro of ['npm -v', 'npm test && calc', 'npm test\ncalc', 'npm test -- a']) expect(key(otro), otro).not.toBe(key('npm test'))
  })

  it('los largos o de varias líneas, por su huella: cambiar el final cambia la clave', () => {
    const largo = `echo ${'a'.repeat(5000)}`
    expect(key(largo)).toBe(key(largo))
    expect(key(largo)).not.toBe(key(`${largo}b`))
    // Cabe como regla fija (config.ts: una línea, hasta 700 caracteres).
    for (const c of [largo, 'ls\nnpm test']) expect(key(c)).toMatch(/^[^\n]{1,700}$/)
  })
})
