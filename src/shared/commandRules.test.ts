import { describe, expect, it } from 'vitest'
import { cleanCommandRules, parseRuleNotices, ruleNoticesText, rulesAsk } from './commandRules'

describe('cleanCommandRules', () => {
  it('se queda con las reglas válidas y recorta', () => {
    const r = cleanCommandRules([
      { programa: ' rm ', contiene: ['-r', '', 3, ' / '], accion: 'bloquear', nota: ' Borrar todo ', activa: true },
      { programa: '', accion: 'bloquear' },
      { programa: 'git', accion: 'romper' },
      null,
      { programa: 'sh', trasTubo: true, accion: 'preguntar', activa: false }
    ])
    expect(r).toEqual([
      { programa: 'rm', contiene: ['-r', '/'], accion: 'bloquear', nota: 'Borrar todo' },
      { programa: 'sh', trasTubo: true, accion: 'preguntar', activa: false }
    ])
    expect(cleanCommandRules('no')).toEqual([])
  })
})

describe('rulesAsk', () => {
  it('sin reglas guardadas valen las de fábrica, que preguntan', () => {
    expect(rulesAsk(undefined)).toBe(true)
    expect(rulesAsk([])).toBe(false)
    expect(rulesAsk([{ programa: 'sudo', accion: 'preguntar', activa: false }])).toBe(false)
    expect(rulesAsk([{ programa: 'sudo', accion: 'preguntar' }])).toBe(true)
  })
})

describe('avisos', () => {
  it('lee las líneas del motor y lo cuenta con lo más fuerte primero', () => {
    const text = [
      JSON.stringify({ accion: 'avisar', comando: 'git push', nota: 'Subir cambios', cuando: 1 }),
      'roto',
      JSON.stringify({ accion: 'bloquear', comando: 'rm -rf /', nota: 'Borrar todo el disco' }),
      JSON.stringify({ accion: 'otra', comando: 'x' })
    ].join('\n')
    const list = parseRuleNotices(text)
    expect(list).toHaveLength(2)
    const out = ruleNoticesText(list)
    expect(out.split('\n')[1]).toContain('rm -rf /')
    expect(out).toContain('Subir cambios')
    expect(ruleNoticesText([])).toBe('')
  })
})
