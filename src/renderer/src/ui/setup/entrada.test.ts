import { describe, expect, it } from 'vitest'
import { correoValido, esInstalacionNueva, guardarEleccion, leerEleccion } from './entrada'

function memoria(): Storage {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) } as Storage
}

describe('pantalla «Inicia sesión» de la primera vez', () => {
  it('solo sale en una instalación recién hecha', () => {
    expect(esInstalacionNueva([])).toBe(true)
    expect(esInstalacionNueva([{ messages: 0, tasks: 0 }])).toBe(true)
    expect(esInstalacionNueva([{ messages: 3, tasks: 0 }])).toBe(false)
    expect(esInstalacionNueva([{ messages: 0, tasks: 1 }])).toBe(false)
    expect(esInstalacionNueva([{ messages: 0, tasks: 0 }, { messages: 0, tasks: 0 }])).toBe(false)
  })

  it('recuerda lo elegido y no vuelve a preguntar', () => {
    const s = memoria()
    expect(leerEleccion(s)).toBeNull()
    guardarEleccion(s, 'este-equipo')
    expect(leerEleccion(s)).toBe('este-equipo')
    s.setItem('kywai.entrada', 'otra-cosa')
    expect(leerEleccion(s)).toBeNull()
    expect(leerEleccion(null)).toBeNull()
  })

  it('el correo que se pasa a Mi cuenta tiene que ser un correo', () => {
    expect(correoValido('ana+1@ejemplo.com')).toBe(true)
    expect(correoValido(' ana@ejemplo.com ')).toBe(true)
    for (const malo of ['', 'ana', 'ana@', 'ana@ejemplo', 'a@b.c&x=1']) expect(correoValido(malo)).toBe(false)
  })
})
