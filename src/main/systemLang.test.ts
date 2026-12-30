import { afterEach, describe, expect, it, vi } from 'vitest'
import { systemLanguage } from './systemLang'

const { appMock } = vi.hoisted(() => ({ appMock: { getLocale: vi.fn(() => 'es-ES') } }))
vi.mock('./sistema', () => ({ app: appMock }))

afterEach(() => {
  appMock.getLocale.mockReset()
})

describe('systemLanguage', () => {
  it('usa el idioma del sistema', () => {
    appMock.getLocale.mockReturnValue('pt-BR')
    expect(systemLanguage()).toBe('pt')
    appMock.getLocale.mockReturnValue('en-US')
    expect(systemLanguage()).toBe('en')
  })

  it('vuelve es cuando el sistema no lo da', () => {
    appMock.getLocale.mockImplementation(() => {
      throw new Error('sin idioma')
    })
    expect(systemLanguage()).toBe('es')
  })
})
