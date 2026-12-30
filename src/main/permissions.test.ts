import { beforeEach, describe, expect, it, vi } from 'vitest'

const cfg: { computerAlways?: string[]; permisosFijos?: string[]; noEstoy?: boolean } = {}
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

import { __clearOutsideForChecks, noteOutside } from './contenidoDeFuera'
import { __clearPermissionsForChecks, alreadyAllowed, answerPermission, askPermission, describeToolRequest, type PermissionRequest } from './permissions'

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

describe('«Permitir siempre» tras leer algo de fuera', () => {
  const push = (over: Partial<PermissionRequest> = {}): PermissionRequest => req({ key: 'Bash:git push', risk: 'Bash:git push', ...over })
  beforeEach(async () => {
    delete cfg.computerAlways
    delete cfg.noEstoy
    cfg.permisosFijos = ['p|Bash:deploy']
    added.length = 0
    __clearPermissionsForChecks()
    __clearOutsideForChecks()
    const p = askPermission(push())
    answerPermission(added[0].id, 'session')
    await p
    added.length = 0
  })

  it('sin leer nada de fuera, no pregunta', async () => {
    expect(await askPermission(push())).toBe('session')
    expect(await askPermission(push({ key: 'Bash:deploy', risk: 'Bash:deploy' }))).toBe('always')
    expect(added).toHaveLength(0)
  })

  it('tras leer una web pregunta una vez, dice por qué, y no se repite aunque lea más', async () => {
    noteOutside('p', 'r', 'malo.dev')
    const r = push()
    const p = askPermission(r)
    expect(added).toHaveLength(1)
    expect(r.again).toBe('malo.dev')
    answerPermission(added[0].id, 'session')
    expect(await p).toBe('session')
    noteOutside('p', 'r', 'otra.dev')
    expect(await askPermission(push())).toBe('session')
    expect(added).toHaveLength(1)
  })

  it('«una vez» no lo da por confirmado', async () => {
    noteOutside('p', 'r', 'malo.dev')
    const p = askPermission(push())
    answerPermission(added[0].id, 'once')
    await p
    void askPermission(push())
    expect(added).toHaveLength(2)
  })

  it('las reglas fijas y manejar el ordenador también se confirman; ver la pantalla no', async () => {
    cfg.computerAlways = ['ordenador:usar', 'ordenador:ver']
    noteOutside('p', 'r', 'malo.dev')
    expect(await askPermission(req({ always: true, key: 'ordenador:ver' }))).toBe('always')
    void askPermission(req({ always: true }))
    void askPermission(push({ key: 'Bash:deploy', risk: 'Bash:deploy' }))
    expect(added).toHaveLength(2)
  })

  it('lo que no hace daño, o lo de una rutina aprobada, sigue sin preguntar', async () => {
    noteOutside('p', 'r', 'malo.dev')
    expect(await askPermission(push({ risk: null }))).toBe('session')
    expect(alreadyAllowed(push({ risk: null }))).toBe(true)
    expect(alreadyAllowed(push())).toBe(false)
    expect(added).toHaveLength(0)
  })

  it('si no estás, no se queda esperando: se deja sin hacer', async () => {
    noteOutside('p', 'r', 'malo.dev')
    expect(await askPermission(push({ away: true }))).toBe('deny')
    cfg.noEstoy = true
    expect(await askPermission(push())).toBe('deny')
    expect(added).toHaveLength(0)
  })
})
