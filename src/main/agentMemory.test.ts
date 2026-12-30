import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { addAgentMemory, agentMemoryPath, agentMemorySections, agentMemoryText, forgetAgentMemory, MAX_AGENT_MEMORY, readAgentMemory } from './agentMemory'

describe('memoria propia de cada agente', () => {
  const codex = { id: 'codex', name: 'Codex' }

  it('se guarda en un archivo de texto que se puede leer y corregir a mano, y llega al encargo', () => {
    const root = mkdtempSync(join(tmpdir(), 'mem-agente-'))
    expect(agentMemoryText(readAgentMemory(root, 'codex'))).toMatch(/vacía/)
    expect(agentMemorySections([], 'Codex')).toEqual([])
    expect(addAgentMemory(root, codex, 'Al usuario le gustan los commits pequeños, uno por mejora', Date.UTC(2026, 11, 18))).toMatch(/a1/)
    expect(addAgentMemory(root, codex, 'al usuario le gustan los commits pequeños, uno por mejora')).toMatch(/Ya lo tenías/)
    const file = readFileSync(agentMemoryPath(root, 'codex'), 'utf8')
    expect(file).toContain('# Memoria de Codex')
    expect(file).toContain('- [a1] 2026-12-18 · Al usuario le gustan los commits pequeños, uno por mejora')
    // Lo que escribe el usuario a mano también cuenta, y lo demás del archivo se ignora.
    writeFileSync(agentMemoryPath(root, 'codex'), `${file}Una nota suelta\n- [a7] 2026-12-19 · Prueba siempre en el móvil\n`)
    const lines = agentMemorySections(readAgentMemory(root, 'codex'), 'Codex')
    expect(lines.join('\n')).toMatch(/Tu memoria propia \(Codex/)
    expect(lines.join('\n')).toMatch(/qué recuerdas/)
    expect(lines.slice(-2)).toEqual(['- [a1] Al usuario le gustan los commits pequeños, uno por mejora', '- [a7] Prueba siempre en el móvil'])
    expect(addAgentMemory(root, codex, 'Usa pnpm en sus proyectos')).toMatch(/a8/)
    expect(forgetAgentMemory(root, codex, 'A1')).toBe('Olvidada a1.')
    expect(forgetAgentMemory(root, codex, 'a1')).toMatch(/No tienes/)
    expect(readAgentMemory(root, 'codex').map((e) => e.id)).toEqual(['a7', 'a8'])
  })

  it('tapa lo secreto, no guarda datos de contacto y no crece sin fin', () => {
    const root = mkdtempSync(join(tmpdir(), 'mem-agente-'))
    expect(addAgentMemory(root, codex, 'Su correo es ana@ejemplo.com')).toMatch(/No se guarda/)
    expect(() => addAgentMemory(root, codex, 'ok')).toThrow()
    for (let i = 0; i < MAX_AGENT_MEMORY + 5; i++) addAgentMemory(root, codex, `Lección número ${i} aprendida`)
    const all = readAgentMemory(root, 'codex')
    expect(all).toHaveLength(MAX_AGENT_MEMORY)
    expect(all[0].text).toBe('Lección número 5 aprendida')
    // El encargo lleva solo lo más reciente que cabe.
    expect(agentMemorySections(all, 'Codex').length).toBeLessThanOrEqual(MAX_AGENT_MEMORY + 3)
  })

  it('con mucho apuntado, va lo reciente y también lo viejo que tiene que ver con la tarea, y dice cuánto falta', () => {
    const all = Array.from({ length: 120 }, (_, i) => ({
      id: `a${i + 1}`,
      date: '2026-12-18',
      text: i === 2 ? 'Las facturas en PDF llevan el logotipo arriba a la derecha' : `Apunte ${i} sobre otra cosa cualquiera del trabajo diario`
    }))
    const about = agentMemorySections(all, 'Codex', 'Genera las facturas de diciembre en PDF').join('\n')
    expect(about).toContain('[a3] Las facturas')
    expect(about).toContain('[a120]')
    expect(about).toMatch(/No caben \d+ más/)
    expect(about.length).toBeLessThan(3800)
    expect(agentMemorySections(all, 'Codex', 'Arregla el menú').join('\n')).not.toContain('[a3]')
  })

  it('el id nunca sale de la carpeta', () => {
    expect(agentMemoryPath('/datos', '../../etc')).toBe(join('/datos', 'agentes', '_etc', 'MEMORIA.md'))
  })
})
