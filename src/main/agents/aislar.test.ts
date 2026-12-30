import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildCommandLine } from './spawn'
import { codexArgs } from './codex'
import { claudeSandboxSettings, isolateCommands, setIsolateCommands } from './aislar'
import { claudeSqueezeSettingsFile, installSqueeze } from '../outputSqueeze'

describe('aislar los comandos', () => {
  afterEach(() => setIsolateCommands(false))

  it('viene apagado de fábrica (24 dic 2026) y, encendido, no vale en kywai Cloud', () => {
    expect(isolateCommands()).toBe(false)
    setIsolateCommands(true)
    expect(isolateCommands()).toBe(true)
    const prev = process.env.KYWAI_CLOUD
    process.env.KYWAI_CLOUD = '1'
    try {
      expect(isolateCommands()).toBe(false)
    } finally {
      if (prev === undefined) delete process.env.KYWAI_CLOUD
      else process.env.KYWAI_CLOUD = prev
    }
  })

  it('Codex con acceso completo escribe solo en el proyecto, con internet', () => {
    const plain = codexArgs('', 'work', [], 'full', undefined, undefined, undefined, false)
    expect(plain[plain.indexOf('--sandbox') + 1]).toBe('danger-full-access')
    const iso = codexArgs('', 'work', [], 'full', undefined, undefined, undefined, true)
    expect(iso[iso.indexOf('--sandbox') + 1]).toBe('workspace-write')
    expect(iso).toContain('sandbox_workspace_write.network_access=true')
    expect(() => buildCommandLine('codex', iso)).not.toThrow()
    // Planificar sigue siendo solo leer, y «Solo el proyecto» no cambia.
    const plan = codexArgs('', 'plan', [], 'full', undefined, undefined, undefined, true)
    expect(plan[plan.indexOf('--sandbox') + 1]).toBe('read-only')
    expect(codexArgs('', 'work', [], 'project', undefined, undefined, undefined, true)).not.toContain('sandbox_workspace_write.network_access=true')
  })

  it('Claude recibe sus ajustes con la caja de arena encendida', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aislar-'))
    installSqueeze(dir, { execPath: process.execPath, node: process.execPath })
    const normal = claudeSqueezeSettingsFile(null, false)
    const iso = claudeSqueezeSettingsFile(null, true)
    expect(normal).not.toBe(iso)
    const j = JSON.parse(readFileSync(iso, 'utf8')) as { sandbox?: { enabled?: boolean }; hooks?: unknown }
    expect(j.sandbox?.enabled).toBe(true)
    expect(j.hooks).toBeTruthy()
    expect(JSON.parse(readFileSync(normal, 'utf8')).sandbox).toBeUndefined()
    expect(JSON.stringify(claudeSandboxSettings())).toContain('~/.ssh')
  })
})
