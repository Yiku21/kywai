import { describe, expect, it } from 'vitest'
import { forgetKey, guardMemoryText, hasContactData, HIDDEN, isForgotten, maskSecrets } from './memoryGuard'

describe('memoryGuard', () => {
  it('tapa claves, tokens y contraseñas', () => {
    expect(maskSecrets('La clave de OpenAI es \u0073k-proj-abcdefghijklmnopqrstuvwx123').text).not.toContain('sk-proj')
    expect(maskSecrets('token ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123').text).toContain(HIDDEN)
    expect(maskSecrets('contraseña: Patata123!').text).toBe(`contraseña: ${HIDDEN}`)
    expect(maskSecrets('password = hunter22').text).toBe(`password = ${HIDDEN}`)
    expect(maskSecrets('bot 123456789\u003aAAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw').masked).toContain('secret')
    expect(maskSecrets('Authorization: Bearer abcdefghijklmnopqrstuvwxyz012345').text).toContain(HIDDEN)
  })

  it('tapa tarjetas válidas y cuentas, pero no cualquier número', () => {
    expect(maskSecrets('pago con 4111 1111 1111 1111').text).toBe('pago con [tarjeta oculta]')
    expect(maskSecrets('IBAN ES91 2100 0418 4502 0005 1332').text).toContain('[cuenta oculta]')
    expect(maskSecrets('el pedido 1234567890123 llegó').masked).toEqual([])
    expect(maskSecrets('versión 1.19.2 del 2026-11-24').masked).toEqual([])
  })

  it('reconoce teléfonos, direcciones y correos', () => {
    expect(hasContactData('Llamar al +34 612 345 678')).toBe(true)
    expect(hasContactData('Vive en Calle Mayor 12')).toBe(true)
    expect(hasContactData('escribe a ana@ejemplo.com')).toBe(true)
    expect(hasContactData('La web usa React 18 y Vite 5')).toBe(false)
    expect(hasContactData('Reunión el 2026-11-24 a las 10:30')).toBe(false)
  })

  it('un agente no guarda datos de contacto; el usuario sí', () => {
    expect(guardMemoryText('El cliente vive en Calle Mayor 12', { byUser: false })).toMatchObject({ text: null, refused: 'contact' })
    expect(guardMemoryText('Mi teléfono es 612 345 678', { byUser: true }).text).toBe('Mi teléfono es 612 345 678')
  })

  it('no guarda una nota que solo era una clave', () => {
    expect(guardMemoryText('\u0073k-ant-abcdefghijklmnopqrstuvwxyz0123', { byUser: true })).toMatchObject({ text: null, refused: 'only-secret' })
    expect(guardMemoryText('Usar la cuenta de pruebas, contraseña: Patata123!', { byUser: false }).text).toBe(`Usar la cuenta de pruebas, contraseña: ${HIDDEN}`)
  })

  it('respeta «no volver a recordarlo»', () => {
    const forgotten = [forgetKey('El usuario prefiere el modo oscuro')]
    expect(isForgotten('el usuario prefiere el MODO OSCURO.', forgotten)).toBe(true)
    expect(isForgotten('Al usuario le gusta el café', forgotten)).toBe(false)
    expect(guardMemoryText('El usuario prefiere el modo oscuro', { byUser: false, forgotten })).toMatchObject({ text: null, refused: 'forgotten' })
    expect(guardMemoryText('El usuario prefiere el modo oscuro', { byUser: true, forgotten }).text).not.toBeNull()
  })
})
