import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { planRepairSchema } from '../plan'
import { claudeArgs, claudeInput, PLAN_MODE_NOTE, PLAN_TOOLS } from './claude'
import { codexArgs } from './codex'
import { keepInFile, MIN_FIXED_CHARS, splitFixed } from './encargoFijo'
import { quoteArg } from './spawn'

const fixed = 'Reglas que no cambian.\n'.repeat(300)

describe('la parte fija del encargo va aparte para que el modelo la reutilice', () => {
  it('lo fijo va a un archivo y el resto al mensaje, sin perder una letra', () => {
    const s = splitFixed(`${fixed}Mensaje de hoy`, fixed.length)!
    expect(readFileSync(s.file, 'utf8')).toBe(fixed)
    expect(s.rest).toBe('Mensaje de hoy')
  })

  it('el mismo texto usa el mismo archivo; otro texto, otro', () => {
    const a = splitFixed(`${fixed}uno`, fixed.length)!
    expect(splitFixed(`${fixed}dos`, fixed.length)!.file).toBe(a.file)
    expect(splitFixed(`X${fixed}dos`, fixed.length + 1)!.file).not.toBe(a.file)
  })

  it('sin parte fija, o si es pequeña, el encargo va entero', () => {
    expect(splitFixed('hola', undefined)).toBeNull()
    expect(splitFixed(fixed, MIN_FIXED_CHARS - 1)).toBeNull()
    expect(splitFixed(fixed, fixed.length)).toBeNull()
  })
})

describe('Claude Code al planificar', () => {
  it('lleva el archivo y solo las herramientas de mirar; al trabajar, todas', () => {
    const plan = claudeArgs('', 'plan', 'project', undefined, undefined, undefined, undefined, false, '/tmp/kywai-fijo-a/b.md', true)
    expect(plan[plan.indexOf('--append-system-prompt-file') + 1]).toBe('/tmp/kywai-fijo-a/b.md')
    expect(plan[plan.indexOf('--tools') + 1]).toBe(PLAN_TOOLS)
    expect(PLAN_TOOLS).not.toMatch(/Edit|Write|Task/)
    expect(() => plan.forEach((a) => quoteArg(a))).not.toThrow()
    expect(claudeArgs('', 'work', 'project', undefined, undefined, undefined, undefined, false, undefined, true)).not.toContain('--tools')
  })
})

describe('un plan que llegó mal se arregla con forma obligada en Codex', () => {
  it('el esquema va en un archivo y cumple lo que pide OpenAI: todo obligatorio y nada más', () => {
    const schema = planRepairSchema(['claude', 'codex'])
    const file = keepInFile(JSON.stringify(schema), 'json')!
    const args = codexArgs('', 'plan', [], 'project', undefined, undefined, undefined, false, 0, file)
    expect(args[args.indexOf('--output-schema') + 1]).toBe(file)
    expect(args.at(-1)).toBe('-')
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(schema)
    const check = (o: Record<string, unknown>): void => {
      if (o.type === 'object') {
        expect(o.additionalProperties).toBe(false)
        expect(o.required).toEqual(Object.keys(o.properties as object))
        Object.values(o.properties as Record<string, Record<string, unknown>>).forEach(check)
      }
      if (o.items) check(o.items as Record<string, unknown>)
    }
    check(schema)
    expect(codexArgs('', 'plan')).not.toContain('--output-schema')
  })
})

describe('claudeInput', () => {
  it('en «modo plan», la nota va la última; trabajando, el encargo llega tal cual', () => {
    expect(claudeInput('arregla el carrito\n', 'plan')).toBe(`arregla el carrito\n\n${PLAN_MODE_NOTE}`)
    expect(claudeInput('arregla el carrito\n', 'work')).toBe('arregla el carrito\n')
  })
})
