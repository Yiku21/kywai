import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getAppPath: () => tmpdir(), getPath: () => tmpdir() } }))
import { mcpRuntimeFor } from '@shared/extensions'
import { hermesHomeEntry, hermesHomeToolsets, hermesMcpIds, syncHermesHome, withHermesMcp, type HermesHomeEntry } from './hermesHomeMcp'
import { OBSCURA_VERSION, obscuraInstallCommand } from './setup'
import { hermesArgs } from './agents/hermes'
import type { ResolvedMcpServer } from './extensions'

const LP: HermesHomeEntry = { id: 'obscura', command: '/Users/yo/.local/bin/obscura', args: ['mcp'], env: { RUST_LOG: 'warn' } }
const CONFIG = 'model:\n  provider: omnirouter\n  default: claude/opus\n'

const server = (over: Partial<ResolvedMcpServer> = {}): ResolvedMcpServer => ({
  id: 'obscura',
  title: 'Obscura',
  transport: 'stdio',
  command: 'obscura',
  args: ['mcp'],
  url: '',
  env: { RUST_LOG: 'warn' },
  headers: {},
  agents: ['hermes'],
  test: { ok: true, message: 'ok', at: 0 },
  ...over
})

describe('Obscura en la configuración de Hermes', () => {
  it('añade la sección mcp_servers al final si no la hay, sin tocar lo demás', () => {
    const out = withHermesMcp(CONFIG, 'obscura', LP)
    expect(out.startsWith(CONFIG.trimEnd())).toBe(true)
    expect(out).toContain('mcp_servers:\n  # kywai:obscura')
    expect(out).toContain('    command: "/Users/yo/.local/bin/obscura"')
    expect(out).toContain('    args: ["mcp"]')
    expect(out).toContain('    env: {"RUST_LOG":"warn"}')
    expect(hermesMcpIds(out)).toEqual(['obscura'])
  })

  it('entra en la sección que ya hay con su sangría y sin quitar los servidores del usuario', () => {
    const yaml = 'mcp_servers:\n    github:\n        command: "npx"\nmodel:\n  default: x\n'
    const out = withHermesMcp(yaml, 'obscura', LP)
    expect(out).toContain('mcp_servers:\n    # kywai:obscura')
    expect(out).toContain('        command: "/Users/yo/.local/bin/obscura"')
    expect(out).toContain('    github:\n        command: "npx"')
    // Quitarlo deja el archivo como estaba.
    expect(withHermesMcp(out, 'obscura', null)).toBe(yaml)
  })

  it('poner dos veces no lo duplica y quitarlo deja una sección vacía válida', () => {
    const once = withHermesMcp(CONFIG, 'obscura', LP)
    expect(withHermesMcp(once, 'obscura', LP)).toBe(once)
    const gone = withHermesMcp(once, 'obscura', null)
    expect(gone).toContain('mcp_servers: {}')
    expect(hermesMcpIds(gone)).toEqual([])
    expect(withHermesMcp('mcp_servers: {}\n', 'obscura', LP)).toContain('mcp_servers:\n  # kywai:obscura')
  })

  it('no toca un servidor propio con el mismo nombre ni una sección escrita en una línea', () => {
    const own = 'mcp_servers:\n  obscura:\n    command: "/opt/lp"\n'
    expect(withHermesMcp(own, 'obscura', LP)).toBe(own)
    const inline = 'mcp_servers: {github: {command: npx}}\n'
    expect(withHermesMcp(inline, 'obscura', LP)).toBe(inline)
  })

  it('respeta los finales de línea de Windows', () => {
    const out = withHermesMcp('model:\r\n  default: x\r\n', 'obscura', LP)
    expect(out).toContain('\r\nmcp_servers:\r\n')
    expect(out.replace(/\r\n/g, '')).not.toContain('\n')
  })

  it('solo van los de Obscura, con la ruta entera del programa', () => {
    expect(hermesHomeEntry(server(), () => '/home/yo/.local/bin/obscura')?.command).toBe('/home/yo/.local/bin/obscura')
    expect(hermesHomeEntry(server(), () => null)).toBeNull()
    expect(hermesHomeEntry(server({ id: 'fetch', command: 'uvx', args: ['mcp-server-fetch'] }), () => '/x/uvx')).toBeNull()
    expect(hermesHomeEntry(server({ transport: 'http', command: '' }), () => '/x')).toBeNull()
  })

  it('browse (el Chrome de verdad del usuario) también va, pero no cualquier paquete de npx', () => {
    const browse = server({ id: 'browse', command: 'npx', args: ['-y', '@opencode/browse@0.1.5', 'mcp'], env: {} })
    expect(hermesHomeEntry(browse, () => '/usr/local/bin/npx')).toEqual({ id: 'browse', command: '/usr/local/bin/npx', args: ['-y', '@opencode/browse@0.1.5', 'mcp'], env: {} })
    expect(hermesHomeEntry(server({ id: 'github', command: 'npx', args: ['-y', '@modelcontextprotocol/server-github'] }), () => '/x/npx')).toBeNull()
    expect(hermesHomeEntry(server({ id: 'falso', command: 'npx', args: ['-y', '@opencode/browse-falso', 'mcp'] }), () => '/x/npx')).toBeNull()
  })

  it('agentmemory (la memoria que comparten los agentes) también va, con su versión fija', () => {
    const mem = server({ id: 'agentmemory', command: 'npx', args: ['-y', '@agentmemory/mcp@0.9.33'], env: {} })
    expect(hermesHomeEntry(mem, () => '/usr/local/bin/npx')).toEqual({ id: 'agentmemory', command: '/usr/local/bin/npx', args: ['-y', '@agentmemory/mcp@0.9.33'], env: {} })
    expect(hermesHomeEntry(server({ id: 'falso', command: 'npx', args: ['-y', '@agentmemory/mcp-falso'] }), () => '/x/npx')).toBeNull()
  })

  it('syncHermesHome no crea la configuración si Hermes no tiene, y la deja al día si la tiene', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kywai-hermes-'))
    const file = join(dir, 'config.yaml')
    syncHermesHome([server({ command: '/opt/lp/obscura' })], file)
    expect(hermesHomeToolsets(file)).toEqual([])
    writeFileSync(file, CONFIG)
    syncHermesHome([server({ command: '/opt/lp/obscura' })], file)
    expect(hermesHomeToolsets(file)).toEqual(['obscura'])
    expect(readFileSync(file, 'utf8')).toContain('command: "/opt/lp/obscura"')
    // Apagado para Hermes (ya no llega en la lista): se quita.
    syncHermesHome([], file)
    expect(hermesHomeToolsets(file)).toEqual([])
    expect(readFileSync(file, 'utf8').startsWith(CONFIG.trimEnd())).toBe(true)
  })

  it('Hermes lo pide con -t también al coordinar', () => {
    const toolsets = (a: string[]) => a[a.indexOf('-t') + 1].split(',')
    expect(toolsets(hermesArgs('/tmp/q.txt', '', 'plan', undefined, [], false, ['obscura']))).toContain('obscura')
    expect(toolsets(hermesArgs('/tmp/q.txt', '', 'work', undefined, ['obscura'], false, ['obscura'])).filter((x) => x === 'obscura')).toHaveLength(1)
  })
})

describe('instalar Obscura', () => {
  it('reconoce su orden para ofrecer el botón «Instalar Obscura»', () => {
    expect(mcpRuntimeFor('obscura')).toBe('obscura')
    expect(mcpRuntimeFor('/Users/yo/.local/bin/obscura')).toBe('obscura')
  })

  it('baja el programa de su sistema y versión, también en Windows', () => {
    expect(obscuraInstallCommand('darwin', 'arm64')).toContain(`/v${OBSCURA_VERSION}/obscura-aarch64-macos.tar.gz`)
    expect(obscuraInstallCommand('darwin', 'x64')).toContain('/obscura-x86_64-macos.tar.gz')
    expect(obscuraInstallCommand('linux', 'x64')).toContain('/obscura-x86_64-linux.tar.gz')
    expect(obscuraInstallCommand('linux', 'arm64')).toContain('/obscura-aarch64-linux.tar.gz')
    expect(obscuraInstallCommand('linux', 'x64')).toContain('"$HOME/.local/bin/obscura" --version')
    expect(obscuraInstallCommand('linux', 'x64')).toContain('"$HOME/.local/bin/obscura-worker"')
    expect(obscuraInstallCommand('win32', 'x64')).toContain('/obscura-x86_64-windows.zip')
    expect(obscuraInstallCommand('win32', 'arm64')).toBeNull()
  })
})
