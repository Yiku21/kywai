import { describe, expect, it } from 'vitest'
import { agentKnowledge } from './agentKnowledge'

const agents = [
  { id: 'c', name: 'Claude', color: '#fe7c13', provider: 'claude' as const },
  { id: 'q', name: 'Qwen', color: '#207efe', provider: 'qwen' as const }
]

describe('agentKnowledge', () => {
  it('un proyecto completo saca 100 y cada agente recibe lo suyo', () => {
    const r = agentKnowledge({
      instructionsChars: 400,
      repoFiles: [
        { name: 'AGENTS.md', chars: 2000, pointer: false },
        { name: 'CLAUDE.md', chars: 12, pointer: true }
      ],
      memory: { confirmed: 3, provisional: 1 },
      skills: 4,
      mcp: [{ id: 'web', title: 'Web', agents: ['claude'], test: { ok: true, at: 1, message: 'ok' } }],
      agents
    })
    expect(r.score).toBe(100)
    expect(r.grade).toBe('A')
    expect(r.sources.find((s) => s.id === 'repo')).toEqual({ id: 'repo', tokens: 500, count: 1 })
    const [claude, qwen] = r.agents
    expect(claude.gets).toContain('mcp')
    expect(claude.nativeFile).toBe('CLAUDE.md')
    expect(qwen.noMcp).toBe(true)
    expect(qwen.gets).not.toContain('mcp')
  })

  it('sin AGENTS.md, sin memoria y con dos archivos distintos baja la nota y dice por qué', () => {
    const empty = agentKnowledge({ instructionsChars: 0, repoFiles: [], memory: { confirmed: 0, provisional: 0 }, skills: 0, mcp: [], agents })
    expect(empty.score).toBe(60)
    expect(empty.grade).toBe('C')
    expect(empty.deductions[0].points).toBe(20)

    const two = agentKnowledge({
      instructionsChars: 10,
      repoFiles: [
        { name: 'AGENTS.md', chars: 30_000, pointer: false },
        { name: 'CLAUDE.md', chars: 100, pointer: false }
      ],
      memory: { confirmed: 1, provisional: 0 },
      skills: 0,
      mcp: [{ id: 'x', title: 'X', agents: ['codex'], test: { ok: false, at: 1, message: 'no' } }],
      agents
    })
    expect(two.score).toBe(75)
    expect(two.deductions.map((d) => d.points)).toEqual([10, 10, 5])
  })
})
