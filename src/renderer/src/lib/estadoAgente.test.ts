import { describe, expect, it } from 'vitest'
import type { AgentPresence } from '@shared/livePresence'
import type { InboxItem } from '@shared/types'
import { estaBuscando, estadoDePresencia, estadoDeTarea, PUNTOS, tareasQueEsperan } from './estadoAgente'

const p = (x: Partial<AgentPresence>): AgentPresence => ({ agentId: 'codex', name: 'Codex', color: '#fff', state: 'working', kind: 'other', action: null, file: null, since: null, ...x })

describe('estado de un agente en puntos', () => {
  it('cada estado tiene su movimiento', () => {
    expect(new Set(Object.values(PUNTOS)).size).toBe(Object.keys(PUNTOS).length)
  })

  it('buscar es leer, mirar en la web o buscar, en el idioma del motor', () => {
    for (const s of ['Buscando…', 'Buscando en la web', 'Leyendo brief.pdf', 'Searching the web', 'Reading a.ts', 'Recherche de fichiers']) expect(estaBuscando(s), s).toBe(true)
    for (const s of ['Editando a.ts', 'Ejecutando: npm test', 'Razonando', '', undefined]) expect(estaBuscando(s), String(s)).toBe(false)
  })

  it('lo que espera de ti manda sobre lo último que contó', () => {
    expect(estadoDeTarea({ lastActivity: 'Buscando…' }, true)).toBe('decide')
    expect(estadoDeTarea({ lastActivity: 'Buscando…' }, false)).toBe('busca')
    expect(estadoDeTarea(undefined, false)).toBe('trabaja')
    expect(estadoDePresencia(p({ state: 'waiting', kind: 'wait' }), true)).toBe('decide')
  })

  it('esperar a otro agente no es esperarte a ti', () => {
    expect(estadoDePresencia(p({ state: 'waiting', kind: 'wait' }), false)).toBe('turno')
    expect(estadoDePresencia(p({ kind: 'web' }), false)).toBe('busca')
    expect(estadoDePresencia(p({ kind: 'command' }), false)).toBe('trabaja')
  })

  it('solo cuentan los avisos abiertos que esperan respuesta', () => {
    const i = (x: Partial<InboxItem>): InboxItem => ({ id: 'i', kind: 'permission', title: '', actions: [], createdAt: 1, ...x })
    const s = tareasQueEsperan([i({ taskId: 'a' }), i({ taskId: 'b', resolvedAt: 2 }), i({ taskId: 'c', dismissedAt: 2 }), i({ taskId: 'd', kind: 'done' }), i({})])
    expect([...s]).toEqual(['a'])
  })
})
