import { describe, expect, it } from 'vitest'
import { agentNamedIn } from './namedAgent'

describe('agentNamedIn', () => {
  it('reconoce el nombre con espacios, junto y con @', () => {
    expect(agentNamedIn('Agente kywai', 'quiero que lo hiciera el Agente kywai para probarlo')).toBe(true)
    expect(agentNamedIn('Agente kywai', 'Estará tarea quisiera que la hiciera @Agentekywai para su prueba')).toBe(true)
    expect(agentNamedIn('Agente kywai', 'hazlo con @AGENTEKYWAI.')).toBe(true)
  })
  it('reconoce agentes de una palabra y no distingue mayúsculas ni tildes', () => {
    expect(agentNamedIn('Codex', 'que lo haga codex')).toBe(true)
    expect(agentNamedIn('Hermes', '@Hermes se debe de hacer un arreglo')).toBe(true)
  })
  it('no confunde nombres que solo se parecen', () => {
    expect(agentNamedIn('Codex', 'revisa el codexample de la carpeta')).toBe(false)
    expect(agentNamedIn('Agente kywai', 'el agente de kywai cloud')).toBe(false)
    expect(agentNamedIn('Qwen', 'usa Qwen3 para esto')).toBe(false)
  })
  it('un nombre demasiado corto no cuenta', () => {
    expect(agentNamedIn('Yo', 'yo quiero esto')).toBe(false)
  })
})
