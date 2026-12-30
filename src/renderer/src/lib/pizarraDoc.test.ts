// El documento de la pizarra: lo que se escribe se lee, y lo que hace una copia lo ve la otra
// (así funciona la sync a través del servidor).
import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { PIZARRA_AJUSTES_BASE } from '@shared/pizarraItems'
import {
  agregarComentario,
  agregarItem,
  agregarMarco,
  agregarReaccion,
  agregarVoto,
  borrarComentario,
  crearDoc,
  dibujarPlantilla,
  eliminarItem,
  eliminarMarco,
  existeItem,
  leerAjustes,
  leerComentarios,
  leerItems,
  leerMarcos,
  leerReacciones,
  leerVotos,
  parcheItem,
  parcheMarco,
  ponerAjustes,
  quitarReaccion,
  quitarVoto,
  leerReunion,
  ponerReunion,
  leerVotacion,
  ponerVotacion,
  tipoVotoSesion,
  resolverComentario,
  responderComentario,
  suscribirCambios
} from './pizarraDoc'

const nota = (parciales: Record<string, unknown> = {}) => ({
  kind: 'stickyNote' as const,
  x: 0,
  y: 0,
  w: 220,
  h: 220,
  rotation: 0,
  z: 1,
  locked: false,
  data: { texto: 'hola', color: '#fff3bf' },
  creadoPor: 'ana',
  creado: 1000,
  ...parciales
})

describe('pizarraDoc', () => {
  it('un objeto se escribe, se lee y se borra', () => {
    const doc = crearDoc()
    const id = agregarItem(doc, nota())
    expect(existeItem(doc, id)).toBe(true)
    expect(leerItems(doc).length).toBe(1)
    const leido = leerItems(doc)[0]
    expect(leido.data.texto).toBe('hola')
    expect(leido.creadoPor).toBe('ana')
    eliminarItem(doc, id)
    expect(existeItem(doc, id)).toBe(false)
    expect(leerItems(doc).length).toBe(0)
  })

  it('el parche cambia solo lo que pide', () => {
    const doc = crearDoc()
    const id = agregarItem(doc, nota())
    parcheItem(doc, id, { x: 55, data: { texto: 'adiós', color: '#d3f9d8' } })
    const leido = leerItems(doc)[0]
    expect(leido.x).toBe(55)
    expect(leido.y).toBe(0) // lo no tocado se queda
    expect(leido.data).toEqual({ texto: 'adiós', color: '#d3f9d8' })
    // Parchear un inexistente no rompe nada.
    parcheItem(doc, 'inexistente', { x: 1 })
    expect(leerItems(doc).length).toBe(1)
  })

  it('los datos anidados (arrays y objetos) sobreviven', () => {
    const doc = crearDoc()
    const id = agregarItem(
      doc,
      nota({ kind: 'freehand', data: { puntos: [[1, 2], [3, 4.5]], color: '#207efe', meta: { a: { b: [true, null, 'c'] } } } })
    )
    const leido = leerItems(doc)[0]
    expect(leido.data).toEqual({ puntos: [[1, 2], [3, 4.5]], color: '#207efe', meta: { a: { b: [true, null, 'c'] } } })
    parcheItem(doc, id, { data: { puntos: [[9, 9]] } })
    expect(leerItems(doc)[0].data).toEqual({ puntos: [[9, 9]] })
  })

  it('los comentarios tienen hilo y se resuelven', () => {
    const doc = crearDoc()
    const id = agregarComentario(doc, { objeto: '', x: 10, y: 20, autor: 'ana', texto: '¿esto va?', creado: 1, resuelto: false })
    expect(responderComentario(doc, id, { autor: 'luis', texto: 'va', creado: 2 })).toBe(true)
    expect(resolverComentario(doc, id, true)).toBe(true)
    const [c] = leerComentarios(doc)
    expect(c.texto).toBe('¿esto va?')
    expect(c.respuestas).toEqual([{ autor: 'luis', texto: 'va', creado: 2 }])
    expect(c.resuelto).toBe(true)
    expect(responderComentario(doc, 'no-existe', { autor: 'x', texto: 'y', creado: 3 })).toBe(false)
    borrarComentario(doc, id)
    expect(leerComentarios(doc).length).toBe(0)
  })

  it('votos y reacciones se añaden y se quitan por persona', () => {
    const doc = crearDoc()
    const id = agregarItem(doc, nota())
    agregarVoto(doc, { objeto: id, uid: 'ana', tipo: 'point' })
    agregarVoto(doc, { objeto: id, uid: 'luis', tipo: 'point' })
    agregarReaccion(doc, { objeto: id, uid: 'ana', emoji: '🎉' })
    expect(leerVotos(doc).length).toBe(2)
    quitarVoto(doc, id, 'ana')
    expect(leerVotos(doc).map((v) => v.uid)).toEqual(['luis'])
    quitarReaccion(doc, id, 'ana', '🎉')
    expect(leerReacciones(doc).length).toBe(0)
  })

  it('como en Miro: «Traer a todos» guarda quién guía y qué mira, y se quita', () => {
    const doc = crearDoc()
    expect(leerReunion(doc)).toBeNull()
    ponerReunion(doc, { lider: 'ana', nombre: 'Ana', cx: 100, cy: 50, zoom: 9 })
    expect(leerReunion(doc)).toEqual({ lider: 'ana', nombre: 'Ana', cx: 100, cy: 50, zoom: 4 })
    ponerReunion(doc, null)
    expect(leerReunion(doc)).toBeNull()
  })

  it('como en Miro: la sesión de votación tiene sus votos aparte y al quitarla se borran solo esos', () => {
    const doc = crearDoc()
    const id = agregarItem(doc, nota())
    agregarVoto(doc, { objeto: id, uid: 'ana', tipo: 'point' })
    ponerVotacion(doc, { id: 'v1', creador: 'ana', porPersona: 3, fin: null, terminada: false })
    const tipo = tipoVotoSesion('v1')
    agregarVoto(doc, { objeto: id, uid: 'ana', tipo })
    agregarVoto(doc, { objeto: id, uid: 'ana', tipo })
    quitarVoto(doc, id, 'ana', tipo)
    expect(leerVotos(doc).filter((v) => v.tipo === tipo).length).toBe(1)
    expect(leerVotos(doc).filter((v) => v.tipo === 'point').length).toBe(1)
    expect(leerVotacion(doc)?.porPersona).toBe(3)
    ponerVotacion(doc, null)
    expect(leerVotacion(doc)).toBeNull()
    expect(leerVotos(doc).map((v) => v.tipo)).toEqual(['point'])
  })

  it('los ajustes se guardan y se leen', () => {
    const doc = crearDoc()
    ponerAjustes(doc, { fondo: '#f5f7fa', reticulas: true })
    expect(leerAjustes(doc)).toEqual({ ...PIZARRA_AJUSTES_BASE, fondo: '#f5f7fa', reticulas: true })
    ponerAjustes(doc, { reticulas: false })
    expect(leerAjustes(doc)).toEqual({ ...PIZARRA_AJUSTES_BASE, fondo: '#f5f7fa', reticulas: false })
  })

  it('el estilo y el tamaño de la retícula y el imán se guardan, y lo absurdo se ignora', () => {
    const doc = crearDoc()
    ponerAjustes(doc, { reticulas: true, reticulaEstilo: 'lineas', reticulaTam: 80, imantar: true })
    expect(leerAjustes(doc)).toMatchObject({ reticulas: true, reticulaEstilo: 'lineas', reticulaTam: 80, imantar: true })
    ponerAjustes(doc, { reticulaTam: 5000, reticulaEstilo: 'raro' as never })
    expect(leerAjustes(doc)).toMatchObject({ reticulaEstilo: 'lineas', reticulaTam: 80 })
  })

  it('una copia ve los cambios de la otra (así funciona la sync)', () => {
    const a = crearDoc()
    const b = crearDoc()
    // El servidor manda el estado completo a quien llega tarde.
    const id = agregarItem(a, nota())
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a), 'remoto')
    expect(leerItems(b).length).toBe(1)
    // Y los cambios posteriores, como updates.
    parcheItem(a, id, { x: 42 })
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a, Y.encodeStateVector(b)), 'remoto')
    expect(leerItems(b)[0].x).toBe(42)
    // Y al revés.
    agregarVoto(b, { objeto: id, uid: 'luis', tipo: 'point' })
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b, Y.encodeStateVector(a)), 'remoto')
    expect(leerVotos(a).length).toBe(1)
  })

  it('la suscripción avisa de los cambios locales y remotos', () => {
    const a = crearDoc()
    const b = crearDoc()
    let avisos = 0
    const quitar = suscribirCambios(a, () => avisos++)
    agregarItem(a, nota())
    expect(avisos).toBe(1)
    // Un cambio remoto (aplicado con origen) también avisa: el lienzo se redibuja.
    const id2 = agregarItem(b, nota())
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b, Y.encodeStateVector(a)), 'remoto')
    expect(avisos).toBe(2)
    quitar()
    parcheItem(b, id2, { y: 9 })
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b, Y.encodeStateVector(a)), 'remoto')
    expect(avisos).toBe(2) // ya no se avisa
  })

  it('las plantillas dibujan lo prometido', () => {
    const doc = crearDoc()
    dibujarPlantilla(doc, 'lluvia', 'ana')
    const items = leerItems(doc)
    expect(items.some((i) => i.kind === 'text' && i.data.texto === 'Lluvia de ideas')).toBe(true)
    expect(items.filter((i) => i.kind === 'stickyNote').length).toBe(6)
    const kanban = crearDoc()
    dibujarPlantilla(kanban, 'kanban', 'ana')
    expect(leerItems(kanban).filter((i) => i.kind === 'stickyNote').length).toBe(6)
    const vacia = crearDoc()
    dibujarPlantilla(vacia, '', 'ana')
    expect(leerItems(vacia).length).toBe(0)
  })

  it('un marco se crea, se cambia y se borra', () => {
    const doc = crearDoc()
    const id = agregarMarco(doc, { nombre: 'Uno', x: 0, y: 0, w: 400, h: 300, orden: 1 })
    parcheMarco(doc, id, { nombre: 'Portada', x: 50, w: 500 })
    expect(leerMarcos(doc)).toEqual([{ id, nombre: 'Portada', x: 50, y: 0, w: 500, h: 300, orden: 1 }])
    eliminarMarco(doc, id)
    expect(leerMarcos(doc)).toEqual([])
  })
})
