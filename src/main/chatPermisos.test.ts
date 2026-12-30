import { describe, expect, it } from 'vitest'
import type { InboxItem } from '@shared/types'
import { PermissionRelay, parsePermissionReply, permissionPromptText } from './chatPermisos'

const item = (id: string, runId: string, actions = ['perm-deny', 'perm-once', 'perm-session']): InboxItem => ({
  id,
  kind: 'permission',
  title: `Claude pide permiso (${id})`,
  detail: 'npm install',
  runId,
  actions: actions.map((a) => ({ id: a, label: a })),
  createdAt: 1
})

describe('permisos desde un chat', () => {
  it('entiende sí, no y siempre, con o sin número', () => {
    expect(parsePermissionReply('sí 3')).toEqual({ action: 'perm-once', n: 3 })
    expect(parsePermissionReply('No')).toEqual({ action: 'perm-deny' })
    expect(parsePermissionReply('siempre #2')).toEqual({ action: 'perm-always', n: 2 })
    expect(parsePermissionReply('sí, haz también el logo')).toBeNull()
  })

  it('el texto ofrece «siempre» solo si se puede', () => {
    expect(permissionPromptText(item('a', 'r'), 4)).toMatch(/siempre 4/)
    expect(permissionPromptText(item('a', 'r', ['perm-deny', 'perm-once']), 4)).not.toMatch(/siempre/)
  })

  it('anuncia una vez los de sus peticiones y contesta el que toca', async () => {
    const sent: Array<[string, string]> = []
    const answers: Array<[string, string]> = []
    const relay = new PermissionRelay<string>(
      (w, t) => void sent.push([w, t]),
      async (id, a) => {
        answers.push([id, a])
        return 'ok'
      }
    )
    const where = (runId: string): string | undefined => (runId === 'mio' ? 'chat' : undefined)
    relay.onInbox([item('a', 'mio'), item('b', 'otro')], where)
    relay.onInbox([item('a', 'mio')], where)
    expect(sent).toHaveLength(1)
    expect(await relay.tryAnswer('hola', () => true)).toBeNull()
    expect(await relay.tryAnswer('sí', (w) => w === 'otro-sitio')).toBeNull()
    expect(await relay.tryAnswer('sí', (w) => w === 'chat')).toBe('ok')
    expect(answers).toEqual([['a', 'perm-once']])
  })

  it('«siempre» en un límite fijo pide un sí o un no', async () => {
    const relay = new PermissionRelay<string>(
      () => undefined,
      async (_id, a) => {
        if (a !== 'perm-once' && a !== 'perm-deny') throw new Error('Esa acción no está en el aviso')
        return 'ok'
      }
    )
    relay.onInbox([item('a', 'r', ['perm-deny', 'perm-once'])], () => 'chat')
    expect(await relay.tryAnswer('siempre', () => true)).toMatch(/una vez/)
    expect(await relay.tryAnswer('no 1', () => true)).toBe('ok')
  })
})
