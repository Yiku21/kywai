// @vitest-environment node
// Estados honestos en el chat: el mensaje de quien coordina frente a lo que pasa de verdad.
import { describe, expect, it } from 'vitest'
import { claimsFinished, emptyLine, honestReply, pendingLine, replyClaims, replyFixRequest } from './honestReply'

describe('replyClaims: solo la promesa directa', () => {
  it('«aquí tienes la imagen» cuenta', () => {
    expect(replyClaims('Aquí tienes otra versión de la imagen.')).toEqual([expect.objectContaining({ kind: 'image' })])
    expect(replyClaims("Here's the video.")[0]).toMatchObject({ kind: 'video' })
    expect(replyClaims('El informe está en `artifacts/informe.pdf`.')).toEqual([expect.objectContaining({ path: 'artifacts/informe.pdf' })])
  })

  it('hablar de un vídeo al repartir el trabajo no es entregarlo', () => {
    expect(replyClaims('Te dejo el plan en tres pasos para que el equipo grabe y monte el vídeo.')).toEqual([])
    expect(replyClaims('He repartido el trabajo: Codex prepara el guion y luego Claude monta el vídeo final.')).toEqual([])
    expect(replyClaims('El equipo se pone con ello y te aviso cuando esté.')).toEqual([])
  })
})

describe('honestReply: la marca «⏳» cuando da por hecho lo que sigue en marcha', () => {
  it('dice «aquí tienes» y la tarea acaba de empezar', () => {
    const out = honestReply('¡Listo! Aquí tienes el vídeo del logo.', { tasks: 1 })
    expect(out).toContain('¡Listo! Aquí tienes el vídeo del logo.')
    expect(out).toContain('⏳ Aún en marcha: el equipo acaba de empezar (1 tarea)')
    expect(honestReply('Ya está hecho.', { tasks: 3 })).toContain('(3 tareas)')
  })

  it('la orden de kywai que quien coordina acaba de lanzar (portadas, una demo, un radar)', () => {
    expect(honestReply('Listo, aquí tienes las portadas.', { tasks: 0, commands: 1 })).toContain('⏳ Aún en marcha: acabo de lanzarlo y el resultado sale aquí cuando esté.')
    // Si dice lo que va a pasar, sale tal cual.
    expect(honestReply('Te preparo las portadas y te aviso.', { tasks: 0, commands: 1 })).toBe('Te preparo las portadas y te aviso.')
  })

  it('un plan que espera el visto bueno no ha empezado', () => {
    expect(honestReply('Vale, me pongo con ello.', { tasks: 1, waiting: true })).toContain('⏳ Aún sin empezar')
    expect(honestReply('Vale, me pongo con ello.', { tasks: 1 })).toBe('Vale, me pongo con ello.')
    expect(honestReply('Ya está hecho el cambio.', { tasks: 2, waiting: true })).toContain('⏳ Aún sin empezar: el equipo espera tu visto bueno al plan.')
  })

  it('otro encargo del proyecto sigue trabajando y la respuesta lo da por terminado', () => {
    const out = honestReply('Sí, ya está lista.', { tasks: 0, others: ['«Vídeo de la demo» (Codex)'] })
    expect(out).toContain('⏳ Aún en marcha: «Vídeo de la demo» (Codex)')
  })

  it('si no da nada por hecho, el mensaje no se toca', () => {
    const said = 'Me pongo con ello: Codex prepara el vídeo y te aviso cuando esté.'
    expect(honestReply(said, { tasks: 1 })).toBe(said)
    expect(honestReply('Son las tres y cuarto.', { tasks: 0, others: ['«Informe» (Claude)'] })).toBe('Son las tres y cuarto.')
  })

  it('sin nada en marcha, un «ya está» es verdad y no lleva marca', () => {
    expect(honestReply('Ya está anotado en la memoria.', { tasks: 0 })).toBe('Ya está anotado en la memoria.')
    expect(honestReply('Aquí la tienes.', { tasks: 0, others: [] })).toBe('Aquí la tienes.')
  })

  it('no repite la marca si el mensaje ya la lleva', () => {
    const said = 'Aquí tienes el vídeo.\n\n⏳ Aún en marcha: falta el montaje.'
    expect(honestReply(said, { tasks: 1 })).toBe(said)
  })
})

describe('lo que se dice y lo que se pide', () => {
  it('pendingLine no depende del mensaje y es vacía si no hay nada en marcha', () => {
    expect(pendingLine({ tasks: 0 })).toBe('')
    expect(pendingLine({ tasks: 0, additions: 1 })).toContain('quien ya estaba con ello')
  })

  it('claimsFinished: terminado o entregado', () => {
    expect(claimsFinished('Ya está listo.')).toBe(true)
    expect(claimsFinished('Aquí tienes la imagen.')).toBe(true)
    expect(claimsFinished('Lo preparo y te aviso.')).toBe(false)
  })

  it('el aviso final dice qué se esperaba, sin repetirlo', () => {
    const line = emptyLine([
      { kind: 'image', fault: 'missing' },
      { kind: 'image', fault: 'missing' },
      { kind: 'document', fault: 'missing', path: 'informe.pdf' }
    ])
    expect(line).toContain('⚠')
    expect(line).toContain('una imagen, «informe.pdf»')
  })

  it('la corrección le da a quien coordina tres salidas de verdad', () => {
    const fix = replyFixRequest('Aquí tienes otra versión de la imagen.', [{ kind: 'image', fault: 'missing', quote: 'Aquí tienes otra versión de la imagen.' }])
    expect(fix).toContain('Aquí tienes otra versión de la imagen.')
    expect(fix).toContain('"files"')
    expect(fix).toContain('dilo claro')
  })
})
