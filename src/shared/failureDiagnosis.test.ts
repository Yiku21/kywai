import { describe, expect, it } from 'vitest'
import { failureDiagnosis } from './failureDiagnosis'

describe('por qué falló y cómo arreglarlo', () => {
  it('por el tipo de error del agente', () => {
    expect(failureDiagnosis('quota', 'x').why).toMatch(/sin cuota/)
    expect(failureDiagnosis('auth', 'x').fix).toMatch(/Conectar/)
    expect(failureDiagnosis('missing', 'x').why).toMatch(/no está instalado/)
    expect(failureDiagnosis('offline', 'x').why).toMatch(/conexión/)
  })

  it('la caja de arena del agente (bwrap) no es un permiso del usuario ni se arregla conectando un equipo', () => {
    const d = failureDiagnosis('failed', 'bwrap: No permissions to create a new namespace')
    expect(d.why).toMatch(/caja de arena/)
    expect(d.fix).not.toMatch(/Conectar|Permisos de los agentes/)
  })

  it('por lo que dijo el agente', () => {
    expect(failureDiagnosis('failed', 'El CLI dejó de responder (sin salida durante 20 min)').why).toMatch(/atascado/)
    expect(failureDiagnosis('failed', 'tardaba demasiado: llevaba 8 min sin dar señales').why).toMatch(/atascado/)
    expect(failureDiagnosis('failed', 'Error: prompt is too long for this model').why).toMatch(/demasiado largo/)
    expect(failureDiagnosis('failed', 'EACCES: permission denied, open /etc/x').fix).toMatch(/Permisos de los agentes/)
    expect(failureDiagnosis('failed', 'API error 503 overloaded').fix).toMatch(/No hay que hacer nada/)
    expect(failureDiagnosis('failed', 'You have hit your usage limit').why).toMatch(/sin cuota/)
    expect(failureDiagnosis('failed', 'fetch failed').why).toMatch(/conexión/)
  })

  it('sin pistas, lo general', () => {
    expect(failureDiagnosis('failed', 'algo raro').why).toBe('El agente dio un error al hacerla.')
    expect(failureDiagnosis(undefined, undefined).fix).toMatch(/pasos de la tarea/)
  })
})
