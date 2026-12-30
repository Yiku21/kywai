import { beforeEach, describe, expect, it, vi } from 'vitest'

const cfg: { permisosFijos?: string[] } = {}
const added: { id: string; actions: { id: string }[] }[] = []

vi.mock('./config', () => ({
  getConfig: () => cfg,
  allowComputerAlways: () => {},
  addFixedPermission: (key: string) => {
    cfg.permisosFijos = [...new Set([...(cfg.permisosFijos ?? []), key])]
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
vi.mock('./autoPermisos', () => ({ logPermission: () => {} }))
vi.mock('./taskTrace', () => ({ traceNote: () => {} }))

import { __clearPermissionsForChecks, answerPermission, askPermission } from './permissions'
import { confirmAnswerText, confirmKind, confirmRequest } from './confirmarConUsuario'

const base = { projectId: 'p', runId: 'r', taskId: 't', taskTitle: 'Publicar la web', agentId: 'codex', agentName: 'Codex' }

describe('confirmar_con_usuario', () => {
  beforeEach(() => {
    delete cfg.permisosFijos
    added.length = 0
    __clearPermissionsForChecks()
  })

  it('publicar: «Permitir siempre en este proyecto» queda y ya no se pregunta en ese proyecto', async () => {
    const first = askPermission(confirmRequest(base, 'publicar', 'Subir la web a producción'))
    expect(added[0].actions.map((a) => a.id)).toEqual(['perm-deny', 'perm-once', 'perm-session', 'perm-always'])
    answerPermission(added[0].id, 'always')
    expect(await first).toBe('always')
    expect(cfg.permisosFijos).toEqual(['p|alma:publicar'])
    expect(await askPermission(confirmRequest({ ...base, agentId: 'claude' }, 'publicar', 'Otro cambio'))).toBe('always')
    expect(added).toHaveLength(1)
    // Otro proyecto: se pregunta.
    void askPermission(confirmRequest({ ...base, projectId: 'otro' }, 'publicar', 'x'))
    expect(added).toHaveLength(2)
  })

  it('pagar, enviar o borrar se preguntan cada vez: solo Denegar o Permitir una vez', async () => {
    for (const k of ['pagar', 'enviar', 'borrar', 'cobra_solo', 'cuenta', 'datos', 'compromiso'] as const) {
      const p = askPermission(confirmRequest(base, k, 'x'))
      const item = added[added.length - 1]
      expect(item.actions.map((a) => a.id)).toEqual(['perm-deny', 'perm-once'])
      answerPermission(item.id, 'always')
      expect(await p).toBe('once')
    }
    expect(cfg.permisosFijos).toBeUndefined()
  })

  it('solo vale un tipo conocido y el agente lee si puede o no', () => {
    expect(confirmKind('publicar')).toBe('publicar')
    expect(confirmKind('borrar todo')).toBeNull()
    expect(confirmAnswerText('deny')).toMatch(/^NO/)
    expect(confirmAnswerText('once')).toMatch(/^SÍ/)
    expect(confirmAnswerText('always')).toContain('siempre en este proyecto')
  })
})
