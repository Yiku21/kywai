/// <reference types="node" />
// Cada agente del catálogo dice cómo se conecta (la cuenta primero) y tiene su icono oficial en la app.
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AGENT_CATALOG } from './agentCatalog'
import { AGENT_WAYS, LOGO_OF } from './agentWays'

const logos = new Set(readdirSync(join(__dirname, '..', 'renderer', 'src', 'assets', 'agentes')).map((f) => f.replace(/\.\w+$/, '')))

describe('formas de conectar', () => {
  it('todo el catálogo tiene al menos una forma de conectarse', () => {
    const missing = AGENT_CATALOG.filter((e) => {
      const w = AGENT_WAYS[e.id]
      return !w || !(w.account || w.key || w.none || w.onDevice || w.included)
    }).map((e) => e.id)
    expect(missing).toEqual([])
  })

  it('todo el catálogo tiene su icono oficial', () => {
    expect(AGENT_CATALOG.map((e) => e.id).filter((id) => !logos.has(LOGO_OF[id] ?? id))).toEqual([])
  })
})
