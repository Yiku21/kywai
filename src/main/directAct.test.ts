import { describe, expect, it } from 'vitest'
import { directActFix, directActStep, directActStuck } from './directAct'
import { actNeed } from './orchestrator'

describe('«ACTUAR:» en un mensaje directo', () => {
  it('el segundo intento lleva el encargo, lo hablado y la salida honrada', () => {
    const fix = directActFix('Revisar la estabilidad de Yiku21/kywai', ['Tú: sí, procede', 'Claude: ACTUAR: Revisar…'])
    expect(fix).toContain('Lo que hay que hacer: Revisar la estabilidad de Yiku21/kywai')
    expect(fix).toContain('Tú: sí, procede')
    expect(fix).toContain('ya te ha dado permiso')
    expect(fix).toContain('NO contestes «ACTUAR:»')
    expect(fix).toContain('di en una frase qué te lo impide')
  })

  it('sin encargo concreto no deja el hueco vacío y sin historial no pone la sección', () => {
    const fix = directActFix('   ')
    expect(fix).toContain('lo que te pidió el usuario en su último mensaje')
    expect(fix).not.toContain('Lo hablado hasta ahora')
  })

  it('recorta un encargo larguísimo y lo deja en una línea', () => {
    const fix = directActFix(`${'a '.repeat(600)}\n\nfin`)
    const line = fix.split('\n').find((l) => l.startsWith('Lo que hay que hacer:'))!
    expect(line.length).toBeLessThan(540)
  })

  it('el aviso nombra al agente y el encargo repetido, sin pedir otra confirmación', () => {
    const text = directActStuck('Claude', 'Revisar la estabilidad\nde kywai')
    expect(text).toContain('Claude no ha llegado a hacerlo')
    expect(text).toContain('«Revisar la estabilidad de kywai»')
    expect(text).toContain('No repito la pregunta')
    expect(text).not.toMatch(/\{(name|what)\}/)
  })

  it('reconoce el «ACTUAR:» de la captura (con formato) y no confunde una respuesta normal', () => {
    expect(actNeed('ACTUAR: Revisar la estabilidad de `Yiku21/kywai`.')).toContain('Revisar la estabilidad')
    expect(actNeed('Ya lo he hecho. ACTUAR: no')).toBeNull()
    expect(actNeed('Listo: el PR está abierto.')).toBeNull()
  })

  it('primer «ACTUAR:» se reintenta una vez; el segundo para el bucle; lo demás no se toca', () => {
    expect(directActStep(actNeed('ACTUAR: Revisar la estabilidad'), false)).toBe('retry')
    expect(directActStep(actNeed('ACTUAR: Revisar la estabilidad'), true)).toBe('stop')
    expect(directActStep(actNeed('Hecho: PR abierto'), false)).toBe('none')
    expect(directActStep(actNeed('Hecho: PR abierto'), true)).toBe('none')
    // «ACTUAR:» sin texto detrás también cuenta (devuelve '' y no null): es la misma orden sin concretar.
    expect(directActStep(actNeed('ACTUAR:'), false)).toBe('retry')
  })
})
