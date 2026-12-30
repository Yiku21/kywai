import { beforeEach, describe, expect, it } from 'vitest'
import { resetTemplateBarPref, setTemplateBarShown, templateBarShown } from './templateBarPref'

describe('fila de plantillas sobre el chat', () => {
  beforeEach(() => {
    localStorage.clear()
    resetTemplateBarPref()
  })

  it('viene oculta de fábrica', () => {
    expect(templateBarShown()).toBe(false)
  })

  it('al activarla se recuerda en este dispositivo y al apagarla vuelve a quedar oculta', () => {
    setTemplateBarShown(true)
    expect(templateBarShown()).toBe(true)
    resetTemplateBarPref()
    expect(templateBarShown()).toBe(true)
    setTemplateBarShown(false)
    resetTemplateBarPref()
    expect(templateBarShown()).toBe(false)
  })
})
