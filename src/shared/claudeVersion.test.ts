import { describe, expect, it } from 'vitest'
import { CLAUDE_MIN_VERSION, olderThan, parseClaudeVersion } from './claudeVersion'

describe('versión mínima de Claude Code', () => {
  it('lee la versión de «claude --version»', () => {
    expect(parseClaudeVersion('2.1.331 (Claude Code)')).toBe('2.1.331')
    expect(parseClaudeVersion('nada')).toBeNull()
  })

  it('las anteriores a la 2.1.331 son antiguas; la misma y las nuevas, no', () => {
    expect(CLAUDE_MIN_VERSION).toBe('2.1.331')
    expect(olderThan('2.1.330')).toBe(true)
    expect(olderThan('2.0.999 (Claude Code)')).toBe(true)
    expect(olderThan('2.1.331')).toBe(false)
    expect(olderThan('2.1.400')).toBe(false)
    expect(olderThan('3.0.0')).toBe(false)
    expect(olderThan(undefined)).toBe(false)
    expect(olderThan('2.1')).toBe(false)
  })
})
