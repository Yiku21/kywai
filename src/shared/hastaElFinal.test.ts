import { describe, expect, it } from 'vitest'
import { blockJudgeResult, onlyUserCan, unfinishedReason } from './hastaElFinal'

describe('onlyUserCan', () => {
  it.each(['me falta la clave de la API', 'me falta el nombre de la tienda', 'Falta que inicies sesión con tu cuenta', 'El usuario ha denegado el acceso', 'hay que pagar la suscripción', 'Necesito una decisión: ¿A o B?', 'pide la contraseña de administrador', 'Permission denied'])('se le pide a él: %s', (t) => expect(onlyUserCan(t)).toBe(true))
  it.each(['no hay paquete para esta versión de Linux', 'aws: command not found', 'la descarga dio un error 404', 'la librería no compila con Node 24', 'no encontré documentación de esa API'])('lo busca el equipo: %s', (t) => expect(onlyUserCan(t)).toBe(false))
})

describe('unfinishedReason', () => {
  it('solo con la marca al principio', () => {
    expect(unfinishedReason('FALTA: abrir la página\ny probarla')).toBe('abrir la página y probarla.')
    expect(unfinishedReason('**FALTA:** instalarlo.')).toBe('instalarlo.')
    expect(unfinishedReason('Ya está. Falta: nada')).toBeNull()
    expect(unfinishedReason('Falta: es una frase normal')).toBeNull()
    expect(unfinishedReason('FALTA:')).toBeNull()
  })
})

describe('blockJudgeResult', () => {
  it('lee USUARIO / EQUIPO y nada más', () => {
    expect(blockJudgeResult('USUARIO')).toBe(true)
    expect(blockJudgeResult('**EQUIPO**')).toBe(false)
    expect(blockJudgeResult('no sé')).toBeNull()
  })
})
