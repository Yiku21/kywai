// @vitest-environment node
// «¿Se puede aquí?»: de la voz que hay y del equipo, los hechos de la tabla. Sin lanzar nada.
import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getAppPath: () => '', getPath: () => '' } }))

import { capFactsFrom } from './capabilityFacts'

const here = { cloud: false, computer: true }

describe('capFactsFrom', () => {
  it('copia lo comprobado: voz y si es la nube', () => {
    const f = capFactsFrom('gemini', { access: 'full', local: 'on' }, here)
    expect(f).toEqual({ cloud: false, access: 'full', voice: 'gemini', computer: true, local: 'on' })
  })

  it('los permisos «solo el proyecto» cuentan como sin instalar ni internet', () => {
    expect(capFactsFrom('kokoro', { access: 'project', local: 'none' }, here).access).toBe('limited')
    expect(capFactsFrom('kokoro', { access: 'ask', local: 'none' }, here).access).toBe('ask')
  })

  it('en kywai cloud lleva los equipos con ratón y teclado', () => {
    const f = capFactsFrom(null, { access: 'full', local: 'none' }, { cloud: true, computer: true, pcs: { list: ['PC de casa'], here: 'PC de casa' } })
    expect(f.computerPcs).toEqual(['PC de casa'])
    expect(f.computerHere).toBe('PC de casa')
  })
})
