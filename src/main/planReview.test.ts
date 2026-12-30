import { describe, expect, it } from 'vitest'
import { mergeFindings, NO_GAPS, parseReview, planForReview, planReviewPrompt, worthReviewing } from './planReview'

const task = (over: Partial<Parameters<typeof planForReview>[0][number]> = {}): Parameters<typeof planForReview>[0][number] => ({
  key: 'web',
  title: 'Hacer la web',
  description: 'Crea la página de inicio',
  agentName: 'Claude',
  difficulty: 'medium',
  dependsOn: [],
  acceptance: 'Se abre en el navegador',
  files: ['web/index.html'],
  ...over
})

describe('revisión del plan con ojos nuevos', () => {
  it('un hallazgo largo se corta por una frase entera, nunca a media palabra (22 dic 2026)', () => {
    const long = `Falta el servidor de n8n y su coste en el escenario con Claude. ${'Esto es justo lo que la empresa cliente necesita para decidir. '.repeat(20)}`
    const [f] = parseReview(`- [aviso] ${long}`)!
    expect(f.text.length).toBeLessThanOrEqual(701)
    expect(f.text.endsWith('para decidir.')).toBe(true)
    expect(parseReview(`- [grave] ${'a'.repeat(30)} ${'palabra '.repeat(200)}`)![0].text.endsWith(' palabra…')).toBe(true)
  })

  it('solo se revisan los planes con dos tareas de trabajo o una difícil', () => {
    expect(worthReviewing([{ difficulty: 'easy' }])).toBe(false)
    expect(worthReviewing([{ difficulty: 'easy', quick: true }, { difficulty: 'medium', quick: true }])).toBe(false)
    expect(worthReviewing([{ difficulty: 'easy' }, { difficulty: 'medium' }])).toBe(true)
    expect(worthReviewing([{ difficulty: 'hard' }])).toBe(true)
    // Aclaraciones y correcciones no se vuelven a revisar; el selector de esfuerzo manda.
    expect(worthReviewing([{ difficulty: 'hard', continues: true }])).toBe(false)
    expect(worthReviewing([{ difficulty: 'hard', continues: true }, { difficulty: 'easy', continues: true }])).toBe(false)
    expect(worthReviewing([{ difficulty: 'hard', continues: true }, { difficulty: 'hard' }])).toBe(true)
    expect(worthReviewing([{ difficulty: 'hard' }, { difficulty: 'medium' }], { revision: true })).toBe(false)
    expect(worthReviewing([{ difficulty: 'hard' }], { effort: 'low' })).toBe(false)
    expect(worthReviewing([{ difficulty: 'easy', continues: true }], { effort: 'high' })).toBe(true)
  })

  it('el revisor recibe la petición y el plan, con su lente, y nada de la conversación', () => {
    const plan = planForReview([task(), task({ key: 'test', title: 'Probarla', dependsOn: ['web'], files: [] })], 'Los colores van en web/tema.css')
    expect(plan).toContain('1. [web] Hacer la web (Claude, medium)')
    expect(plan).toContain('Depende de: web')
    expect(plan).toContain('Hecho cuando: Se abre en el navegador')
    expect(plan).toContain('Acuerdo entre las tareas:')
    const p = planReviewPrompt({ reviewer: 'Gemini', lens: 'gaps', request: 'Una web para mi tienda', plan, language: 'Responde en español.' })
    expect(p).toContain('No has visto la conversación')
    expect(p).toContain('HUECOS Y SUPUESTOS')
    expect(p).toContain('Una web para mi tienda')
    expect(p).toContain(NO_GAPS)
    expect(planReviewPrompt({ reviewer: 'Codex', lens: 'fit', request: 'x', plan, language: '' })).toContain('ENCAJE CON EL PROYECTO')
  })

  it('lee los hallazgos, «sin huecos» y lo que no se entiende', () => {
    expect(parseReview('Algo de charla\n- [grave] Falta probar el pago\n* [Aviso] La tarea 2 es muy grande\n[aviso] ')).toEqual([
      { level: 'grave', text: 'Falta probar el pago' },
      { level: 'aviso', text: 'La tarea 2 es muy grande' }
    ])
    expect(parseReview('SIN HUECOS')).toEqual([])
    expect(parseReview('Me parece bien')).toBeNull()
    expect(parseReview(Array.from({ length: 9 }, (_, i) => `- [aviso] cosa ${i}`).join('\n'))).toHaveLength(5)
  })

  it('junta los de los dos revisores: graves primero y sin repetir', () => {
    expect(
      mergeFindings([
        [{ level: 'aviso', text: 'Falta un README' }, { level: 'grave', text: 'No se prueba el pago.' }],
        [{ level: 'grave', text: 'no se prueba el pago' }, { level: 'aviso', text: 'Orden raro' }]
      ])
    ).toEqual([
      { level: 'grave', text: 'No se prueba el pago.' },
      { level: 'aviso', text: 'Falta un README' },
      { level: 'aviso', text: 'Orden raro' }
    ])
  })
})
