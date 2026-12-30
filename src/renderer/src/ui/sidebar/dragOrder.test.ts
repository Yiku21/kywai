import { describe, expect, it } from 'vitest'
import { applyOrder, chatKey, completeOrder, dropPlace, placeKey, projectKey } from './dragOrder'

describe('orden de la barra lateral al arrastrar', () => {
  it('lo nuevo va arriba por fecha y lo ordenado después, como lo dejó el usuario', () => {
    const items = ['nuevo', 'b', 'a', 'c']
    expect(applyOrder(items, (x) => x, ['a', 'b', 'c'])).toEqual(['nuevo', 'a', 'b', 'c'])
    expect(applyOrder(items, (x) => x, [])).toEqual(items)
    expect(applyOrder(items, (x) => x, ['borrado', 'c'])).toEqual(['nuevo', 'b', 'a', 'c'])
  })

  it('fija el sitio de lo que no lo tiene: con actividad, un proyecto ya no sube solo', () => {
    const id = (x: string): string => x
    // Primera vez sin orden guardado: se guarda tal y como se ve.
    expect(completeOrder(['videos', 'noa', 'lirio'], id, [])).toEqual(['videos', 'noa', 'lirio'])
    // Todos tienen sitio: no hay nada que guardar y el que tuvo actividad (llega primero por fecha) no se mueve.
    expect(completeOrder(['lirio', 'videos', 'noa'], id, ['videos', 'noa', 'lirio'])).toBeNull()
    expect(applyOrder(['lirio', 'videos', 'noa'], id, ['videos', 'noa', 'lirio'])).toEqual(['videos', 'noa', 'lirio'])
    // Uno nuevo entra arriba y lo que estaba guardado pero no se ve se conserva detrás.
    expect(completeOrder(['nuevo', 'noa', 'videos'], id, ['videos', 'oculto', 'noa'])).toEqual(['nuevo', 'videos', 'noa', 'oculto'])
  })

  it('coloca antes, después o al final', () => {
    expect(placeKey(['a', 'b', 'c'], 'c', 'a', false)).toEqual(['c', 'a', 'b'])
    expect(placeKey(['a', 'b', 'c'], 'a', 'c', true)).toEqual(['b', 'c', 'a'])
    expect(placeKey(['a', 'b'], 'x', 'a', true)).toEqual(['a', 'x', 'b'])
    expect(placeKey(['a', 'b'], 'x', null, false)).toEqual(['a', 'b', 'x'])
    expect(placeKey(['a', 'b'], 'a', 'a', true)).toEqual(['a', 'b'])
  })

  it('en un proyecto, el centro de la fila es «dentro»', () => {
    expect(dropPlace(2, 40, true)).toBe('before')
    expect(dropPlace(20, 40, true)).toBe('into')
    expect(dropPlace(38, 40, true)).toBe('after')
    expect(dropPlace(19, 40, false)).toBe('before')
    expect(dropPlace(21, 40, false)).toBe('after')
  })

  it('claves de favoritos', () => {
    expect(projectKey('videos')).toBe('p:videos')
    expect(chatKey('huerto', 'abc')).toBe('c:huerto:abc')
  })
})
