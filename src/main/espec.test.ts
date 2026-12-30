import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseSpec, readSpec, specPlannerLines, specTaskLines, specVerifyLines, SPEC_FILE, writeSpec } from './espec'
import { parsePlan } from './plan'

const FICHA = '# Hora local\n\n## Objetivo\nUna CLI que dice la hora local de una ciudad.\n\n## Requisitos\n- RF-1: debe aceptar ciudad o código postal.'

describe('ficha del proyecto (ESPEC.md)', () => {
  it('ignora lo que no es una ficha', () => {
    expect(parseSpec(undefined)).toBe('')
    expect(parseSpec(42)).toBe('')
    expect(parseSpec('ok')).toBe('')
    expect(parseSpec(`  ${FICHA}\r\n`)).toBe(FICHA)
  })

  it('el plan trae la ficha en "spec" (o "espec")', () => {
    expect(parsePlan(JSON.stringify({ reply: 'ok', tasks: [], spec: FICHA })).spec).toBe(FICHA)
    expect(parsePlan(JSON.stringify({ reply: 'ok', tasks: [], espec: FICHA })).spec).toBe(FICHA)
    expect(parsePlan('{"reply":"ok","tasks":[]}').spec).toBe('')
    expect(parsePlan('sin json').spec).toBe('')
  })

  it('la guarda en la carpeta del proyecto y no la reescribe si es igual', () => {
    const root = mkdtempSync(join(tmpdir(), 'espec-'))
    expect(readSpec(root)).toBe('')
    expect(writeSpec(root, FICHA)).toBe(true)
    expect(readFileSync(join(root, SPEC_FILE), 'utf8')).toBe(`${FICHA}\n`)
    expect(writeSpec(root, FICHA)).toBe(false)
    expect(writeSpec(root, 'corta')).toBe(false)
    expect(readSpec(root)).toBe(FICHA)
  })

  it('la corrección del usuario llega a quien planifica, a cada agente y a quien verifica', () => {
    const root = mkdtempSync(join(tmpdir(), 'espec-'))
    expect(specPlannerLines(root)).toEqual([])
    expect(specTaskLines(root)).toEqual([])
    expect(specVerifyLines(root)).toEqual([])
    writeFileSync(join(root, SPEC_FILE), `${FICHA}\n- RF-2: debe funcionar sin conexión.\n`)
    for (const lines of [specPlannerLines(root), specTaskLines(root), specVerifyLines(root)]) {
      const text = lines.join('\n')
      expect(text).toContain('## Ficha del proyecto (ESPEC.md)')
      expect(text).toContain('RF-2: debe funcionar sin conexión.')
    }
  })

  it('una ficha muy larga se corta en el encargo y dice dónde seguir', () => {
    const root = mkdtempSync(join(tmpdir(), 'espec-'))
    writeFileSync(join(root, SPEC_FILE), `${FICHA}\n${'x'.repeat(12_000)}`)
    const text = specTaskLines(root).join('\n')
    expect(text.length).toBeLessThan(9_000)
    expect(text).toContain('sigue en ESPEC.md')
  })
})
