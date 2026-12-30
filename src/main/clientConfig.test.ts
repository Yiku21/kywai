import { describe, expect, it } from 'vitest'
import { setCurrentLang } from '@shared/i18n'
import { cloudProblem, cloudSpaceOrigin } from './clientConfig'

describe('kywai Cloud', () => {
  it('solo acepta espacios HTTPS en un subdominio de nube.kywai.app', () => {
    const uid = '11111111-1111-4111-8111-111111111111'
    expect(cloudSpaceOrigin(`https://${uid}.nube.kywai.app`)).toBe(`https://${uid}.nube.kywai.app`)
    expect(cloudSpaceOrigin(`https://${uid}.nube.kywai.app/`)).toBe(`https://${uid}.nube.kywai.app`)
    for (const bad of [
      `http://${uid}.nube.kywai.app`,
      `https://${uid}.nube.kywai.app:8443`,
      `https://${uid}.nube.kywai.app/robar`,
      `https://${uid}.nube.kywai.app.evil.test`,
      'https://nube.kywai.app',
      'https://a.b.nube.kywai.app',
      'https://user:pw@x.nube.kywai.app',
      'https://evil.test',
      42
    ]) expect(cloudSpaceOrigin(bad)).toBeNull()
    expect(cloudSpaceOrigin('https://abc.nube.example.test', 'nube.example.test')).toBe('https://abc.nube.example.test')
  })

  it('explica cada problema al conectar', () => {
    expect(cloudProblem(200, 'denied')).toContain('rechazó')
    expect(cloudProblem(410)).toContain('caducó')
    expect(cloudProblem(401, 'INVALID_PAIRING_PASS')).toContain('caducó')
    expect(cloudProblem(429)).toContain('Espera')
    expect(cloudProblem(500)).toContain('500')
  })

  it('da los avisos en el idioma de la app, con el número de error', () => {
    setCurrentLang('en')
    try {
      expect(cloudProblem(502)).toBe('kywai Cloud answered with an error (502). Try again in a moment.')
      expect(cloudProblem(429)).not.toContain('Demasiados')
    } finally {
      setCurrentLang('es')
    }
  })
})
