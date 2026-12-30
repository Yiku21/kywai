import { describe, expect, it } from 'vitest'
import { adhdPromptLines, isLongRequest, restatePromptLines, withoutRestate } from './estiloRespuesta'
import { PACK_SOURCES } from './skillPack'

describe('Respuestas para TDAH y Repetir lo que entendí', () => {
  it('apagados no añaden nada', () => {
    expect(adhdPromptLines(false)).toEqual([])
    expect(restatePromptLines(false)).toEqual([])
  })

  it('las respuestas para TDAH empiezan por la acción, con pasos numerados y salida para «stop adhd mode»', () => {
    const text = adhdPromptLines(true).join('\n')
    expect(text).toContain('## Respuestas para TDAH')
    expect(text).toContain('primera línea es lo que puede hacer ya')
    expect(text).toContain('lista numerada')
    expect(text).toContain('stop adhd mode')
    // Los formatos que kywai exige mandan sobre estas reglas.
    expect(text).toContain('BLOQUEADA:')
  })

  it('«Entendí» son una o dos frases, solo si la petición es larga o ambigua, una vez por petición y sin duplicar el plan', () => {
    const text = restatePromptLines(true).join('\n')
    expect(text).toContain('«Entendí: …»')
    expect(text).toContain('UNA o DOS frases')
    expect(text).toContain('larga')
    expect(text).toContain('ambigua')
    expect(text).toContain('consultas rápidas')
    expect(text).toContain('Una sola vez por petición')
    expect(text).toContain('el plan ya cuenta lo que has entendido')
  })

  it('el paquete de habilidades trae In your own words, solo esa habilidad', () => {
    const src = PACK_SOURCES.find((p) => p.source === 'backnotprop/pstack')
    expect(src).toMatchObject({ label: 'In your own words', folder: 'skills', only: ['in-your-own-words'] })
    expect(src?.what).toContain('/in-your-own-words')
  })

  it('el «Entendí:» solo en peticiones largas (20 dic 2026: salía en cada respuesta)', () => {
    expect(isLongRequest('dame las opciones y yo decido')).toBe(false)
    expect(isLongRequest('uno\ndos\ntres\ncuatro\ncinco\nseis')).toBe(true)
    expect(isLongRequest('x'.repeat(401))).toBe(true)
    expect(withoutRestate('**Entendí:** quieres ver las opciones.\n\nAquí van tres nichos.')).toBe('Aquí van tres nichos.')
    expect(withoutRestate('Entendí: es una idea temprana. Te doy lo que necesitas para empezar.')).toBe('Te doy lo que necesitas para empezar.')
    expect(withoutRestate('Aquí van tres nichos.')).toBe('Aquí van tres nichos.')
    // Si solo dice eso, se deja tal cual (mejor algo que nada).
    expect(withoutRestate('Entendí: vale.')).toBe('Entendí: vale.')
  })
})
