import { describe, expect, it } from 'vitest'
import { programsFor } from './setupTool'
import type { SetupTool, SetupToolId } from './types'

const tool = (id: string, installed: boolean, needs?: string): SetupTool => ({ id: id as SetupToolId, label: id, installed, canInstall: true, url: '', ...(needs ? { needs: needs as SetupToolId } : {}) })

describe('programas de varios agentes a la vez', () => {
  it('Node.js va primero y una sola vez', () => {
    const tools = [tool('codex', false), tool('gemini', false, 'node'), tool('cli:cline', false, 'node'), tool('node', false), tool('ollama', false)]
    expect(programsFor(tools, ['codex', 'gemini', 'cli:cline'] as SetupToolId[]).map((x) => x.id)).toEqual(['node', 'codex', 'gemini', 'cli:cline'])
  })
  it('un programa ya instalado no pide lo de antes', () => {
    expect(programsFor([tool('gemini', true, 'node'), tool('node', false)], ['gemini'] as SetupToolId[]).map((x) => x.id)).toEqual(['gemini'])
  })
})
