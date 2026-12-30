// El panel de vista previa se pinta en la celda del espacio 3D, encima de él. Lo que flota dentro del espacio (Amigos,
// el reproductor de música, las etiquetas) lleva su propio z-index y compite en la misma capa raíz: si alguno queda por
// encima del panel, al abrir un archivo con Amigos abierto se ve todo mezclado (28 nov 2026). Esta prueba falla si
// algo del espacio sube por encima de la vista previa.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..') // src/renderer/src/ui

/** z-index de la primera regla `.clase { … }` de un archivo CSS. */
function zIndex(archivo: string, clase: string): number {
  const css = readFileSync(join(RAIZ, archivo), 'utf8')
  const regla = new RegExp(`^\\.${clase}\\s*\\{([^}]*)\\}`, 'm').exec(css)
  expect(regla, `${archivo}: no hay una regla .${clase}`).not.toBeNull()
  const z = /z-index:\s*(\d+)/.exec(regla![1])
  expect(z, `${archivo}: .${clase} no tiene z-index`).not.toBeNull()
  return Number(z![1])
}

describe('capas del panel de vista previa', () => {
  const vistaPrevia = zIndex('preview/FilePreview.module.css', 'panel')

  it.each([
    ['sidebar/FriendsPanel.module.css', 'panel'],
    ['space/MusicPanel.module.css', 'panel'],
    ['space/SelectionPanel.module.css', 'panel'],
    ['space/BottomBar.module.css', 'controls'],
    ['space/ViewGuard.module.css', 'notice']
  ])('queda por encima de %s .%s', (archivo, clase) => {
    expect(vistaPrevia).toBeGreaterThan(zIndex(archivo, clase))
  })

  it('Amigos, el panel que lo provocó, está comprobado de verdad', () => {
    expect(zIndex('sidebar/FriendsPanel.module.css', 'panel')).toBe(30)
    expect(vistaPrevia).toBeGreaterThan(30)
  })
})
