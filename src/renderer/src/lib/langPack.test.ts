import { describe, expect, it } from 'vitest'
import { packsFor } from './langPack'

describe('solo el diccionario de tu idioma', () => {
  it('español no carga ninguno, inglés el suyo y los demás el suyo y el inglés de reserva', () => {
    expect(packsFor('es')).toEqual([])
    expect(packsFor('en')).toEqual(['en'])
    expect(packsFor('pt')).toEqual(['pt', 'en'])
    expect(packsFor('hi')).toEqual(['hi', 'en'])
  })
})
