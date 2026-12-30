import { describe, expect, it } from 'vitest'
import { fitsKywaiContext, kywaiFirstTask, type KywaiFirstTask } from './kywaiFirst'

const task = (title: string, o: Partial<KywaiFirstTask> = {}): KywaiFirstTask => ({ title, description: '', difficulty: 'easy', deliverable: 'text', ...o })

describe('lo corto de texto, primero al Agente kywai', () => {
  it('resumir, clasificar, reescribir, traducir y sacar datos van a él', () => {
    expect(kywaiFirstTask(task('Resumir las notas de la reunión'))).toBe(true)
    expect(kywaiFirstTask(task('Clasificar las reseñas por tema'))).toBe(true)
    expect(kywaiFirstTask(task('Reescribir el correo en tono formal'))).toBe(true)
    expect(kywaiFirstTask(task('Traducir el texto al inglés'))).toBe(true)
    expect(kywaiFirstTask(task('Datos', { description: 'Extraer los nombres y las fechas del texto' }))).toBe(true)
  })

  it('también en inglés, portugués y francés', () => {
    expect(kywaiFirstTask(task('Summarize the meeting notes'))).toBe(true)
    expect(kywaiFirstTask(task('Traduzir o texto para inglês'))).toBe(true)
    expect(kywaiFirstTask(task('Réécrire le message'))).toBe(true)
  })

  it('lo que no es fácil, deja archivos o continúa una sesión no se mueve', () => {
    expect(kywaiFirstTask(task('Resumir el informe', { difficulty: 'medium' }))).toBe(false)
    expect(kywaiFirstTask(task('Resumir el informe', { difficulty: 'hard' }))).toBe(false)
    expect(kywaiFirstTask(task('Resumir el informe', { deliverable: 'file' }))).toBe(false)
    expect(kywaiFirstTask(task('Resumir el informe', { continues: true }))).toBe(false)
  })

  it('lo que pide ver, ejecutar, navegar o programar se queda con quien eligió el coordinador', () => {
    expect(kywaiFirstTask(task('Resumir lo que sale en la captura'))).toBe(false)
    expect(kywaiFirstTask(task('Resumir el vídeo de YouTube'))).toBe(false)
    expect(kywaiFirstTask(task('Resumir esta web', { description: 'https://example.com' }))).toBe(false)
    expect(kywaiFirstTask(task('Traducir los comentarios del código'))).toBe(false)
    expect(kywaiFirstTask(task('Resumir el PDF adjunto'))).toBe(false)
    expect(kywaiFirstTask(task('Ordenar los commits de git'))).toBe(false)
  })

  it('lo simple de contestar o escribir también va a él (1.300.0): preguntas cortas, correos, mensajes, listas e ideas', () => {
    expect(kywaiFirstTask(task('Responder la consulta'))).toBe(true)
    expect(kywaiFirstTask(task('Escribir un correo de agradecimiento al cliente'))).toBe(true)
    expect(kywaiFirstTask(task('Ideas de nombres para la tienda'))).toBe(true)
    expect(kywaiFirstTask(task('Answer the question about opening hours'))).toBe(true)
    expect(kywaiFirstTask(task('Explicar qué es un eslogan'))).toBe(true)
  })

  it('ante la duda, no se mueve', () => {
    expect(kywaiFirstTask(task('Explicar la función de pagos'))).toBe(false)
    expect(kywaiFirstTask(task('Responder sobre la estructura del repositorio'))).toBe(false)
    expect(kywaiFirstTask(task('Explicar cómo funciona el proyecto'))).toBe(false)
    expect(kywaiFirstTask(task('Preparar el plan de lanzamiento'))).toBe(false)
  })

  it('la respuesta rápida solo va a él si el encargo cabe en su contexto', () => {
    expect(fitsKywaiContext(20_000, 16_384)).toBe(true)
    expect(fitsKywaiContext(32_768, 16_384)).toBe(true)
    expect(fitsKywaiContext(32_769, 16_384)).toBe(false)
    expect(fitsKywaiContext(60_000, 16_384)).toBe(false)
  })
})
