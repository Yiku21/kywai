import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))

import type { PermissionAnswer } from '@shared/types'
import { getConfig, loadConfig } from './config'
import { KYWAI_TOOL_NAMES, kywaiTool, setKywaiHost, settingValue, type KywaiCaller, type KywaiHost } from './kywaiControl'

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-kywai-'))
  loadConfig()
})

function caller(answer: PermissionAnswer = 'once'): KywaiCaller & { asked: string[]; notes: string[] } {
  const asked: string[] = []
  const notes: string[] = []
  return { agentName: 'Codex', asked, notes, ask: async (_a, detail) => (asked.push(detail), answer), note: (t) => void notes.push(t) }
}

function fakeHost(): KywaiHost & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    removeAgent: async (id) => void calls.push(`quitar ${id}`),
    setAgentEnabled: async (id, on) => void calls.push(`${on ? 'encender' : 'apagar'} ${id}`),
    setCoordinator: async (id) => void calls.push(`coordinar ${id}`),
    setSetting: async (k, v) => void calls.push(`${k}=${String(v)}`)
  }
}

describe('los agentes manejan kywai (Mis agentes y Ajustes)', () => {
  it('tiene las tres herramientas', () => {
    expect(KYWAI_TOOL_NAMES).toEqual(['kywai_agentes', 'kywai_agente', 'kywai_ajustes'])
  })

  it('lista los agentes con su id y si están encendidos', async () => {
    const out = await kywaiTool(caller(), 'kywai_agentes', {})
    const first = getConfig().agents.find((a) => !a.isSubagent)!
    expect(out).toContain(first.id)
    expect(out).toMatch(/encendido|apagado/)
  })

  it('quitar un agente siempre lo confirma el usuario; si lo deniega, no se quita', async () => {
    getConfig().agentAccess = 'full'
    const host = fakeHost()
    setKywaiHost(host)
    const id = getConfig().agents.find((a) => !a.isSubagent)!.id
    const ok = caller('once')
    await expect(kywaiTool(ok, 'kywai_agente', { id, accion: 'quitar', motivo: 'dio error' })).resolves.toMatch(/Hecho/)
    expect(ok.asked).toHaveLength(1)
    expect(ok.asked[0]).toContain('dio error')
    expect(host.calls).toEqual([`quitar ${id}`])
    await expect(kywaiTool(caller('deny'), 'kywai_agente', { id, accion: 'quitar', motivo: 'x' })).rejects.toThrow(/denegado/)
    expect(host.calls).toHaveLength(1)
    await expect(kywaiTool(ok, 'kywai_agente', { id: 'no-existe', accion: 'quitar', motivo: 'x' })).rejects.toThrow(/kywai_agentes/)
  })

  it('un agente no puede subir a acceso completo sin que el usuario lea qué implica', async () => {
    const host = fakeHost()
    setKywaiHost(host)
    const c = caller('deny')
    await expect(kywaiTool(c, 'kywai_ajustes', { cambiar: 'permisos_agentes', valor: 'full', motivo: 'voy más rápido' })).rejects.toThrow(/denegado/)
    expect(c.asked[0]).toContain('usar el ratón y el teclado')
    expect(host.calls).toHaveLength(0)
  })

  it('encender o apagar: con acceso completo al momento, con «Preguntarme antes» pide permiso', async () => {
    const host = fakeHost()
    setKywaiHost(host)
    const a = getConfig().agents.find((x) => !x.isSubagent && x.enabled)!
    getConfig().agentAccess = 'full'
    const c = caller()
    await kywaiTool(c, 'kywai_agente', { id: a.id, accion: 'apagar', motivo: 'no lo uso' })
    expect(c.asked).toHaveLength(0)
    getConfig().agentAccess = 'ask'
    const c2 = caller()
    await kywaiTool(c2, 'kywai_agente', { id: a.id, accion: 'apagar', motivo: 'no lo uso' })
    expect(c2.asked).toHaveLength(1)
    expect(host.calls).toEqual([`apagar ${a.id}`, `apagar ${a.id}`])
    getConfig().agentAccess = 'full'
  })

  it('ajustes: lee sin cambiar, valida y los de seguridad siempre con confirmación', async () => {
    const host = fakeHost()
    setKywaiHost(host)
    expect(await kywaiTool(caller(), 'kywai_ajustes', {})).toMatch(/permisos_agentes: full/)
    const c = caller()
    await kywaiTool(c, 'kywai_ajustes', { cambiar: 'idioma', valor: 'en' })
    expect(c.asked).toHaveLength(0)
    await kywaiTool(c, 'kywai_ajustes', { cambiar: 'permisos_agentes', valor: 'ask', motivo: 'quiere aprobar' })
    expect(c.asked).toHaveLength(1)
    expect(host.calls).toEqual(['idioma=en', 'permisos_agentes=ask'])
    expect(() => settingValue('idioma', 'klingon')).toThrow(/Idioma/)
    expect(() => settingValue('agentes_a_la_vez', 40)).toThrow(/1 a 10/)
    expect(settingValue('agentes_a_la_vez', '3')).toBe(3)
    expect(settingValue('visto_bueno_planes', 'false')).toBe(false)
  })
})
