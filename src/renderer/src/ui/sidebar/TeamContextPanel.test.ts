import { describe, expect, it } from 'vitest'
import type { TeamNote } from '@shared/teamContext'
import { noteActions } from './TeamContextPanel'

const note = (over: Partial<TeamNote>): TeamNote => ({
  id: 'abcdefghij', tipo: 'decision', titulo: 'T', texto: 'x', ruta: '', huella: '', estado: 'fijada', caducada: false,
  autor: { codigo: '', clave: '', nombre: 'Ana' }, mia: false, actualizado: 0, ...over
})

describe('noteActions', () => {
  it('el dueño aprueba o rechaza las propuestas; quien la propuso puede retirarla', () => {
    expect(noteActions(note({ estado: 'propuesta' }), true, true)).toEqual(['aprobar', 'rechazar'])
    expect(noteActions(note({ estado: 'propuesta', mia: true }), true, false)).toEqual(['borrar'])
    expect(noteActions(note({ estado: 'propuesta' }), true, false)).toEqual([])
  })
  it('una nota caducada la confirma el dueño o su autor; con «solo ver» no se toca nada', () => {
    expect(noteActions(note({ caducada: true, mia: true }), true, false)).toEqual(['confirmar', 'borrar'])
    expect(noteActions(note({ caducada: true }), true, false)).toEqual([])
    expect(noteActions(note({}), true, true)).toEqual(['borrar'])
    expect(noteActions(note({ caducada: true }), false, true)).toEqual([])
  })
})
