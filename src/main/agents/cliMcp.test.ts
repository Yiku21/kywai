import { execFileSync } from 'node:child_process'
import { mkdtempSync, existsSync, readFileSync, realpathSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { CliAgentSpec } from '@shared/types'
import { catalogEntry } from '@shared/agentCatalog'
import { acpServers, cliMcpSpec, gooseExtension, prepareCliMcp, putFileMcp, recoverCliMcp } from './cliMcp'

const servers = { 'kywai-navegador': { command: 'node', args: ['mcp.js'], env: { AICW_MCP_TOKEN: 't' } } }
const cli = (presetId: string, extra: Partial<CliAgentSpec> = {}): CliAgentSpec => ({ presetId, command: 'x', versionArgs: [], promptVia: 'arg', args: [], ...extra })
const tmp = (): string => mkdtempSync(join(tmpdir(), 'kywai-mcp-'))

describe('herramientas de kywai para los agentes de catálogo', () => {
  it('se sacan del catálogo, también para agentes añadidos antes (sin mcp guardado)', () => {
    expect(cliMcpSpec({ provider: 'cli', cli: cli('antigravity') })?.file).toBe('.agents/mcp_config.json')
    expect(cliMcpSpec({ provider: 'cli', cli: cli('aider') })).toBeNull()
    expect(cliMcpSpec({ provider: 'cli', cli: cli('', { mcp: { file: '../fuera.json' } }) })).toBeNull()
    expect(cliMcpSpec({ provider: 'claude', cli: cli('antigravity') })).toBeNull()
  })

  it('las reciben los agentes de catálogo que aceptan servidores MCP', () => {
    for (const id of ['antigravity', 'claude-glm', 'cursor', 'copilot', 'goose', 'kimi', 'mistral-vibe', 'cline', 'droid', 'auggie', 'junie', 'crush', 'forge', 'kiro', 'qwen-code', 'qoder']) {
      expect(catalogEntry(id)?.cli?.mcp, id).toBeTruthy()
    }
  })

  it('crea el archivo durante la tarea y lo borra (con su carpeta) al terminar', () => {
    const cwd = tmp()
    const undo = putFileMcp(cwd, '.agents/mcp_config.json', servers)!
    const file = join(cwd, '.agents', 'mcp_config.json')
    expect(JSON.parse(readFileSync(file, 'utf8')).mcpServers['kywai-navegador'].command).toBe('node')
    undo()
    expect(existsSync(file)).toBe(false)
    expect(existsSync(join(cwd, '.agents'))).toBe(false)
  })

  it('respeta lo que ya tenía el usuario en el archivo', () => {
    const cwd = tmp()
    mkdirSync(join(cwd, '.qwen'))
    const file = join(cwd, '.qwen', 'settings.json')
    writeFileSync(file, JSON.stringify({ theme: 'x', mcpServers: { suyo: { command: 'a' } } }))
    const undo = putFileMcp(cwd, '.qwen/settings.json', servers)!
    expect(Object.keys(JSON.parse(readFileSync(file, 'utf8')).mcpServers).sort()).toEqual(['kywai-navegador', 'suyo'])
    undo()
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ theme: 'x', mcpServers: { suyo: { command: 'a' } } })
  })

  it('no toca un archivo que no se entiende', () => {
    const cwd = tmp()
    mkdirSync(join(cwd, '.agents'))
    writeFileSync(join(cwd, '.agents', 'mcp_config.json'), '{ roto')
    expect(putFileMcp(cwd, '.agents/mcp_config.json', servers)).toBeNull()
  })

  it('Copilot y Crush con su forma', () => {
    const cwd = tmp()
    putFileMcp(cwd, '.mcp.json', servers, 'copilot')
    expect(JSON.parse(readFileSync(join(cwd, '.mcp.json'), 'utf8')).mcpServers['kywai-navegador']).toMatchObject({ type: 'local', tools: ['*'] })
    putFileMcp(cwd, '.crush.json', servers, 'crush')
    expect(JSON.parse(readFileSync(join(cwd, '.crush.json'), 'utf8')).mcp['kywai-navegador'].type).toBe('stdio')
  })

  it('Mistral Vibe: añade su bloque TOML y lo quita sin tocar lo demás', () => {
    const cwd = tmp()
    mkdirSync(join(cwd, '.vibe'))
    const file = join(cwd, '.vibe', 'config.toml')
    writeFileSync(file, 'model = "devstral"\n')
    const undo = putFileMcp(cwd, '.vibe/config.toml', servers, 'vibe')!
    const text = readFileSync(file, 'utf8')
    expect(text).toContain('model = "devstral"')
    expect(text).toContain('[[mcp_servers]]')
    expect(text).toContain('name = "kywai-navegador"')
    undo()
    expect(readFileSync(file, 'utf8')).toBe('model = "devstral"\n')
  })

  it('con {mcpFile}: un archivo solo de la tarea, relativo a la carpeta, que se borra al terminar', () => {
    const cwd = tmp()
    const run = prepareCliMcp({ args: ['--mcp-config', '{mcpFile}'] }, cwd, servers)!
    expect(run.args[0]).toBe('--mcp-config')
    expect(run.args[1]).toMatch(/^\.ai-cowork\/mcp\/[\w-]+\.json$/)
    expect(JSON.parse(readFileSync(join(cwd, run.args[1]), 'utf8')).mcpServers['kywai-navegador'].args).toEqual(['mcp.js'])
    expect(run.env.AICW_MCP_TOKEN).toBe('t')
    run.undo()
    expect(existsSync(join(cwd, run.args[1]))).toBe(false)
  })

  it('Goose: el servidor en una línea con sus variables', () => {
    expect(gooseExtension({ command: 'C:\\kywai\\kywai.exe', args: ['C:\\x\\mcp.js'], env: { A: '1' } })).toBe('A=1 C:/kywai/kywai.exe C:/x/mcp.js')
    const cwd = tmp()
    expect(prepareCliMcp({ args: ['--with-extension', '{gooseExt}'] }, cwd, servers)?.args[1]).toBe('AICW_MCP_TOKEN=t node mcp.js')
  })

  it('si un argumento no pasa por la consola, la tarea va sin herramientas (no se rompe)', () => {
    const cwd = tmp()
    const odd = { s: { command: 'C:/Program Files (x86)/k.exe', args: [], env: {} } }
    expect(prepareCliMcp({ args: ['--with-extension', '{gooseExt}'] }, cwd, odd)).toBeNull()
  })

  it('ACP: los servidores con env como lista', () => {
    expect(acpServers(servers)).toEqual([{ name: 'kywai-navegador', command: 'node', args: ['mcp.js'], env: [{ name: 'AICW_MCP_TOKEN', value: 't' }] }])
  })
})

describe('no ensucia el repositorio del usuario', () => {
  const git = (cwd: string, ...args: string[]): string => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@localhost', ...args], { cwd, encoding: 'utf8' }).trim()
  const repo = (): string => {
    const cwd = realpathSync(tmp())
    git(cwd, 'init', '-q')
    git(cwd, 'commit', '-q', '--allow-empty', '-m', 'uno')
    return cwd
  }
  const FILE = '.agents/mcp_config.json'
  const otra = { 'kywai-navegador': { command: 'node', args: ['mcp.js'], env: { AICW_MCP_TOKEN: 'otro' } } }
  const exclude = (cwd: string): string => readFileSync(join(cwd, '.git', 'info', 'exclude'), 'utf8')

  it('git no ve los archivos de la tarea, ni en una subcarpeta, y la exclusión se quita al terminar', () => {
    const cwd = repo()
    const before = exclude(cwd)
    const sub = join(cwd, 'web [1]')
    mkdirSync(sub)
    const undo = putFileMcp(sub, FILE, servers)!
    const run = prepareCliMcp({ args: ['--mcp-config', '{mcpFile}'] }, cwd, servers)!
    git(cwd, 'add', '-A')
    expect(git(cwd, 'status', '--porcelain')).toBe('')
    undo()
    run.undo()
    expect(exclude(cwd)).toBe(before)
  })

  it('en una copia de trabajo (git worktree) también, y una tarea que acaba no destapa a la de otra copia', () => {
    const cwd = repo()
    const copia = join(realpathSync(tmp()), 'copia')
    git(cwd, 'worktree', 'add', '-q', copia)
    const a = putFileMcp(cwd, FILE, servers)!
    const b = putFileMcp(copia, FILE, otra)!
    a()
    expect(git(copia, 'status', '--porcelain')).toBe('')
    b()
    expect(exclude(cwd)).not.toContain('mcp_config')
  })

  it('no quita una exclusión que ya era del usuario', () => {
    const cwd = repo()
    writeFileSync(join(cwd, '.git', 'info', 'exclude'), `/${FILE}`)
    putFileMcp(cwd, FILE, servers)!()
    expect(exclude(cwd)).toBe(`/${FILE}`)
  })

  it('un archivo del usuario vuelve idéntico, con su formato', () => {
    const cwd = tmp()
    const text = '{\n    "theme": "x",   "mcpServers": {}\n}\n'
    writeFileSync(join(cwd, '.mcp.json'), text)
    putFileMcp(cwd, '.mcp.json', servers)!()
    expect(readFileSync(join(cwd, '.mcp.json'), 'utf8')).toBe(text)
  })

  it('dos tareas en la misma carpeta: la primera que acaba no le quita las herramientas a la otra', () => {
    const cwd = tmp()
    const token = (): string => JSON.parse(readFileSync(join(cwd, FILE), 'utf8')).mcpServers['kywai-navegador'].env.AICW_MCP_TOKEN
    const a = putFileMcp(cwd, FILE, servers)!
    const b = putFileMcp(cwd, FILE, otra)!
    a()
    a()
    expect(token()).toBe('otro')
    const c = putFileMcp(cwd, FILE, servers)!
    c()
    expect(token()).toBe('otro')
    b()
    expect(existsSync(join(cwd, '.agents'))).toBe(false)
  })

  it('respeta lo que el agente añadió al archivo mientras trabajaba', () => {
    const cwd = tmp()
    const undo = putFileMcp(cwd, '.mcp.json', servers)!
    const file = join(cwd, '.mcp.json')
    const now = JSON.parse(readFileSync(file, 'utf8'))
    writeFileSync(file, JSON.stringify({ ...now, nuevo: 1 }))
    undo()
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ nuevo: 1 })
  })

  it('si kywai se cierra a mitad, al arrancar lo deja todo como estaba', () => {
    const datos = tmp()
    const cwd = repo()
    const before = exclude(cwd)
    writeFileSync(join(cwd, '.mcp.json'), '{ "suyo": true }')
    recoverCliMcp(datos)
    putFileMcp(cwd, '.mcp.json', servers)
    putFileMcp(cwd, FILE, servers)
    const run = prepareCliMcp({ args: ['--mcp-config', '{mcpFile}'] }, cwd, servers)!
    expect(readFileSync(join(datos, 'mcp-en-carpetas.json'), 'utf8')).not.toContain('AICW_MCP_TOKEN')
    recoverCliMcp(datos)
    expect(readFileSync(join(cwd, '.mcp.json'), 'utf8')).toBe('{ "suyo": true }')
    expect(existsSync(join(cwd, '.agents'))).toBe(false)
    expect(existsSync(join(cwd, run.args[1]))).toBe(false)
    expect(exclude(cwd)).toBe(before)
    expect(existsSync(join(datos, 'mcp-en-carpetas.json'))).toBe(false)
  })
})
