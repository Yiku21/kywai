import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { agentMcpInput, codexServers, findAgentMcp, jsonServers, publicFound } from './agentMcpImport'

const CODEX = `
model = "gpt-5"

[mcp_servers.playwright]
command = "npx"
args = ["-y", "@playwright/mcp@latest"]

[mcp_servers.github]
command = "npx"
args = ["-y", "@modelcontextprotocol/server-github"]
env = { "GITHUB_TOKEN" = "secreto", OTRA = 'x' }

[mcp_servers.docs]
url = "https://ejemplo.dev/mcp"

[mcp_servers.docs.http_headers]
Authorization = "Bearer abc"

[otra_cosa]
command = "no"
`

describe('codexServers', () => {
  it('lee los [mcp_servers.*] de Codex con sus args, env y cabeceras', () => {
    const list = codexServers(CODEX)
    expect(list.map((s) => s.id)).toEqual(['playwright', 'github', 'docs'])
    expect(list[0]).toMatchObject({ transport: 'stdio', command: 'npx', args: ['-y', '@playwright/mcp@latest'] })
    expect(list[1].env).toEqual({ GITHUB_TOKEN: 'secreto', OTRA: 'x' })
    expect(list[2]).toMatchObject({ transport: 'http', url: 'https://ejemplo.dev/mcp', headers: { Authorization: 'Bearer abc' } })
  })

  it('no falla con un archivo vacío o raro', () => {
    expect(codexServers(null)).toEqual([])
    expect(codexServers('[mcp_servers.x]\nargs = [roto')).toEqual([])
  })
})

describe('jsonServers', () => {
  it('lee los mcpServers de Claude Code y Gemini CLI', () => {
    const text = JSON.stringify({ numStartups: 3, mcpServers: { Context7: { command: 'npx', args: ['-y', '@upstash/context7-mcp'] }, web: { type: 'http', url: 'https://x.dev/mcp' } } })
    const list = jsonServers(text)
    expect(list.map((s) => s.id)).toEqual(['context7', 'web'])
    expect(jsonServers('no es json')).toEqual([])
  })
})

describe('findAgentMcp', () => {
  function home(): string {
    const h = mkdtempSync(join(tmpdir(), 'kywai-mcp-'))
    mkdirSync(join(h, '.codex'))
    mkdirSync(join(h, '.gemini'))
    writeFileSync(join(h, '.codex', 'config.toml'), CODEX)
    writeFileSync(join(h, '.claude.json'), JSON.stringify({ mcpServers: { playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] }, kywai: { command: 'x' } } }))
    writeFileSync(join(h, '.gemini', 'settings.json'), JSON.stringify({ mcpServers: { pw: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] } } }))
    return h
  }

  it('junta el mismo servidor de varios agentes, salta los reservados y los que ya están en kywai', () => {
    const h = home()
    const found = findAgentMcp([{ id: 'docs', transport: 'http', url: 'https://otra.dev/mcp' }], h)
    const pw = found.find((f) => f.input.id === 'playwright')!
    expect(pw.from.sort()).toEqual(['claude', 'codex', 'gemini'])
    expect(found.some((f) => f.input.id === 'kywai')).toBe(false)
    expect(found.some((f) => f.input.id === 'docs')).toBe(false)
    expect(found.some((f) => f.input.id === 'github')).toBe(true)
  })

  it('a la interfaz no le llegan los valores de las claves', () => {
    const h = home()
    const pub = publicFound(findAgentMcp([], h))
    const gh = pub.find((p) => p.id === 'github')!
    expect(gh.envNames).toEqual(['GITHUB_TOKEN', 'OTRA'])
    expect(JSON.stringify(pub)).not.toContain('secreto')
    expect(JSON.stringify(pub)).not.toContain('Bearer abc')
    expect(agentMcpInput('github', [], h)?.input.env?.GITHUB_TOKEN).toBe('secreto')
    expect(agentMcpInput('no-existe', [], h)).toBeNull()
  })
})
