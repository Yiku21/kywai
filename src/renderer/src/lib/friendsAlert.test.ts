import { describe, expect, it } from 'vitest'
import type { FriendGroup, FriendPerson, FriendsState } from '@shared/friends'
import { friendsArrivals, friendsNoticeTitle, friendsSnapshot } from './friendsAlert'

const person = (clave: string, over: Partial<FriendPerson> = {}): FriendPerson => ({ codigo: `${clave.slice(0, 4)}-${clave.slice(4)}`, clave, nombre: '', ...over })
const state = (amigos: FriendPerson[], recibidas: FriendPerson[] = []): FriendsState => ({ available: true, amigos, recibidas, enviadas: [], pendientes: 0 })

describe('aviso de Amigos', () => {
  it('la primera mirada (al abrir kywai) no suena por lo que ya esperaba', () => {
    const snap = friendsSnapshot(state([person('AAAAAAAA', { sin_leer: 3 })], [person('BBBBBBBB')]))
    expect(friendsArrivals(null, snap, null)).toEqual({ from: [], requests: [] })
  })

  it('suena cuando sube lo sin leer de un amigo o llega una solicitud nueva', () => {
    const before = friendsSnapshot(state([person('AAAAAAAA', { sin_leer: 1 }), person('CCCCCCCC')]))
    const after = friendsSnapshot(state([person('AAAAAAAA', { sin_leer: 2 }), person('CCCCCCCC', { sin_leer: 1 })], [person('BBBBBBBB')]))
    expect(friendsArrivals(before, after, null)).toEqual({ from: ['AAAAAAAA', 'CCCCCCCC'], requests: ['BBBBBBBB'] })
  })

  it('no suena si no ha cambiado nada o si ya leíste', () => {
    const before = friendsSnapshot(state([person('AAAAAAAA', { sin_leer: 2 })], [person('BBBBBBBB')]))
    expect(friendsArrivals(before, before, null)).toEqual({ from: [], requests: [] })
    const read = friendsSnapshot(state([person('AAAAAAAA')], [person('BBBBBBBB')]))
    expect(friendsArrivals(before, read, null)).toEqual({ from: [], requests: [] })
  })

  it('la conversación que tienes abierta delante no suena', () => {
    const before = friendsSnapshot(state([person('AAAAAAAA')]))
    const after = friendsSnapshot(state([person('AAAAAAAA', { sin_leer: 1 })]))
    expect(friendsArrivals(before, after, 'AAAAAAAA').from).toEqual([])
    expect(friendsArrivals(before, after, 'CCCCCCCC').from).toEqual(['AAAAAAAA'])
  })

  it('el aviso del sistema dice quién, nunca el texto', () => {
    expect(friendsNoticeTitle([person('AAAAAAAA', { nombre: 'Leo' })], [])).toBe('Leo te ha escrito')
    expect(friendsNoticeTitle([person('AAAAAAAA')], [])).toBe('AAAA-AAAA te ha escrito')
    expect(friendsNoticeTitle([person('AAAAAAAA'), person('CCCCCCCC')], [])).toBe('2 colaboradores te han escrito')
    expect(friendsNoticeTitle([], [person('BBBBBBBB', { nombre: 'Leo' })])).toBe('Leo quiere colaborar contigo')
  })

  it('los chats grupales también cuentan: suben su número sin leer y el aviso dice el grupo', () => {
    const group = (id: string, sin_leer: number): FriendGroup => ({ id, nombre: 'Equipo', admin: false, miembros: [], creado: 1, sin_leer })
    const before = friendsSnapshot({ ...state([person('AAAAAAAA')]), grupos: [group('ab12cd34', 0)] })
    const after = friendsSnapshot({ ...state([person('AAAAAAAA')]), grupos: [group('ab12cd34', 2)] })
    expect(after.unread).toEqual({ 'g:ab12cd34': 2 })
    expect(friendsArrivals(before, after, null).from).toEqual(['g:ab12cd34'])
    // Con ese grupo abierto delante no suena.
    expect(friendsArrivals(before, after, 'g:ab12cd34').from).toEqual([])
    expect(friendsNoticeTitle([], [], [group('ab12cd34', 2)])).toBe('Mensajes nuevos en Equipo')
    expect(friendsNoticeTitle([person('AAAAAAAA')], [], [group('ab12cd34', 2)])).toBe('2 chats con mensajes nuevos')
  })
})
