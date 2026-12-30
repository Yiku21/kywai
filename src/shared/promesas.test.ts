import { describe, expect, it } from 'vitest'
import { emptyPromise, workPromise } from './promesas'

describe('promete trabajo', () => {
  it.each([
    'Ok, voy a lanzar un agente.',
    'Vale, voy a hacer esto. Te cuento luego.',
    'Perfecto, me pongo con ello.',
    'Lanzo un agente para que lo revise.',
    'Ahora mismo lo preparo.',
    'De acuerdo. Se lo paso a Claude.',
    'Dame un momento.',
    "Sure, I'll launch an agent.",
    "I'm going to check the build.",
    'Vou lançar um agente.',
    'Je vais lancer un agent.',
    '**Voy a revisar** el menú y los precios.'
  ])('se pone: %s', (t) => expect(workPromise(t)).toBe('start'))

  it.each(['Ya he lanzado un agente para eso.', 'Estoy en ello.', 'Claude ya está trabajando en la portada.', 'Te aviso cuando termine.'])('dice que hay algo en marcha: %s', (t) => {
    expect(workPromise(t)).toBe('running')
    expect(emptyPromise(t, true)).toBe(false)
    expect(emptyPromise(t, false)).toBe(true)
  })

  it.each([
    '',
    'La capital de Francia es París.',
    'Te voy a explicar cómo funciona: primero se compila.',
    'Voy a ser sincero: no me convence.',
    'Voy a explicártelo en dos frases.',
    'Si quieres, lanzo un agente para revisarlo.',
    'Cuando me digas el nombre, voy a crearlo.',
    'Voy a lanzar un agente. ¿Te parece bien?',
    'Necesito que me pases la clave.',
    'Vale, mándamelo cuando quieras.',
    'El agente dijo «voy a lanzarlo» y terminó bien.',
    'Codex sigue con la portada.',
    'Vamos por la fase 2 de 4.',
    "Let me know if you need anything else.",
    "I'll be here if you need me."
  ])('no promete: %s', (t) => expect(workPromise(t)).toBeNull())
})
