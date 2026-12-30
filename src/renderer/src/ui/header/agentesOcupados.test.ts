import { describe, expect, it } from 'vitest'
import type { AgentRuntime } from '@shared/types'
import { agentesOcupados } from './UpdateDialog'

const rt = (activity: AgentRuntime['activity']): AgentRuntime => ({ agentId: 'a', activity }) as AgentRuntime

describe('agentesOcupados', () => {
  it('cuenta solo los que piensan o trabajan', () => {
    expect(agentesOcupados({ runtimes: { a: rt('working'), b: rt('thinking'), c: rt('idle'), d: rt('waiting'), e: rt('offline') } })).toBe(2)
    expect(agentesOcupados({ runtimes: {} })).toBe(0)
  })
})
