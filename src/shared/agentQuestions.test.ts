import { describe, expect, it } from 'vitest'
import { askedSoFar, pendingQuestionsText, questionsReadable, cleanAnswers, droppedQuestions, extractQuestions, formatAnswers, hideQuestionsBlock, normalizeQuestions, typedChoices } from './agentQuestions'

const answer = [
  'He revisado la tarea. Te dejo 2 preguntas para decidir.',
  '',
  '```preguntas',
  '[{"pregunta": "¿Qué proveedores puede elegir el Contact Agent?", "opciones": [{"titulo": "Cualquiera", "detalle": "Todos los proveedores y sedes"}, {"titulo": "Solo telemedicina", "detalle": "Solo agendas de telemedicina", "recomendada": true}]},',
  ' {"pregunta": "¿Puede cancelar la cita que agendó?", "opciones": ["Sí", "No"]}]',
  '```'
].join('\n')

describe('preguntas del agente', () => {
  it('saca el bloque del texto y entiende las opciones', () => {
    const r = extractQuestions(answer)!
    expect(r.text).toBe('He revisado la tarea. Te dejo 2 preguntas para decidir.')
    expect(r.questions).toHaveLength(2)
    expect(r.questions[0].options[1]).toEqual({ label: 'Solo telemedicina', detail: 'Solo agendas de telemedicina', recommended: true })
    expect(r.questions[1].options.map((o) => o.label)).toEqual(['Sí', 'No'])
  })

  it('acepta el formato en inglés y deja una sola recomendada', () => {
    const q = normalizeQuestions({ questions: [{ question: '¿Para quién es?', options: [{ label: 'A', recommended: true }, { label: 'B', recommended: true }] }] })
    expect(q[0].options.filter((o) => o.recommended)).toHaveLength(1)
  })

  it('una sola pregunta sin lista alrededor vale igual', () => {
    const una = { question: '¿Qué color prefieres?', options: [{ label: 'Azul' }, { label: 'Rojo' }] }
    expect(normalizeQuestions(una)).toEqual([{ question: '¿Qué color prefieres?', options: [{ label: 'Azul' }, { label: 'Rojo' }] }])
    expect(normalizeQuestions({ questions: [una] })).toHaveLength(1)
    expect(normalizeQuestions({ otra: 'cosa' })).toEqual([])
  })

  it('dice qué preguntas se caen aunque iban en serio: con su texto pero sin dos opciones', () => {
    const buena = { question: '¿Qué color prefieres?', options: ['Azul', 'Rojo'] }
    expect(droppedQuestions([buena])).toEqual([])
    expect(droppedQuestions([buena, { question: '¿Sigo con el plan?', options: ['Sí'] }, { pregunta: '¿Para cuándo lo quieres?' }])).toEqual(['¿Sigo con el plan?', '¿Para cuándo lo quieres?'])
    // Una frase suelta, sola o en la lista, también es una pregunta que no saldría.
    expect(droppedQuestions('¿Qué prefieres?')).toEqual(['¿Qué prefieres?'])
    expect(droppedQuestions(['¿Qué prefieres?'])).toEqual(['¿Qué prefieres?'])
    expect(droppedQuestions({ question: '¿Sigo?', options: [] })).toEqual(['¿Sigo?'])
    // Los huecos de plantilla y lo que no es una pregunta no cuentan.
    expect(droppedQuestions([{ question: '¿…?', options: [{ label: '…' }] }, { question: '', options: [] }, {}, null, 7])).toEqual([])
    expect(droppedQuestions(undefined)).toEqual([])
    expect(droppedQuestions([])).toEqual([])
  })

  it('sin bloque o con JSON roto deja el texto como está', () => {
    expect(extractQuestions('Hola')).toBeNull()
    expect(extractQuestions('Texto\n```preguntas\n[{"pregunta": \n```')).toBeNull()
    // Una pregunta con una sola opción no es una pregunta con opciones.
    expect(extractQuestions('x\n```preguntas\n[{"pregunta": "¿Seguro?", "opciones": ["Sí"]}]\n```')).toBeNull()
  })

  it('mientras se escribe, el bloque a medias no se ve', () => {
    expect(hideQuestionsBlock('Te pregunto:\n```preguntas\n[{"preg')).toBe('Te pregunto:')
    expect(hideQuestionsBlock(answer)).toBe('He revisado la tarea. Te dejo 2 preguntas para decidir.')
  })

  it('arma la respuesta con cada pregunta, lo elegido, lo escrito y lo omitido', () => {
    const { questions } = extractQuestions(answer)!
    const answers = cleanAnswers(questions, [{ choice: 1 }, { text: 'Solo si avisa al paciente' }])
    expect(answers).toEqual([{ choice: 1 }, { text: 'Solo si avisa al paciente' }])
    const text = formatAnswers(questions, answers, 'Sin respuesta', 'Mis respuestas:')
    expect(text).toContain('1. ¿Qué proveedores puede elegir el Contact Agent?\n   → Solo telemedicina (Solo agendas de telemedicina)')
    expect(text).toContain('2. ¿Puede cancelar la cita que agendó?\n   → Solo si avisa al paciente')
    expect(formatAnswers(questions, cleanAnswers(questions, [{ choice: 9 }]), 'Sin respuesta', 'R:')).toContain('Sin respuesta')
  })

  it('preguntas de varias: casillas, varias recomendadas y lo escrito se suma a lo marcado', () => {
    const [q] = normalizeQuestions([{ pregunta: '¿En qué plataformas?', varias: true, opciones: [{ titulo: 'Web', recomendada: true }, { titulo: 'Android', recomendada: true }, { titulo: 'iOS' }] }])
    expect(q.multiple).toBe(true)
    expect(q.options.filter((o) => o.recommended)).toHaveLength(2)
    const [a] = cleanAnswers([q], [{ choices: [2, 0, 0, 9], text: 'y Linux' }])
    expect(a).toEqual({ choices: [0, 2], text: 'y Linux' })
    expect(formatAnswers([q], [a], 'Sin respuesta', 'R:')).toContain('→ Web; iOS; y Linux')
    expect(cleanAnswers([q], [{ choices: [] }])).toEqual([{ skipped: true }])
    // En una de una sola, no hay varias.
    expect(normalizeQuestions([{ pregunta: '¿Cuál?', opciones: ['A', 'B'] }])[0].multiple).toBeUndefined()
  })
})

describe('askedSoFar', () => {
  const q = normalizeQuestions([{ pregunta: '¿Usuarios con contraseña?', opciones: ['No', 'Sí'] }])
  it('dice quién preguntó, qué contestó el usuario, lo que dejó sin contestar y lo que sigue abierto', () => {
    expect(askedSoFar([{ by: 'Claude', items: q, answers: [{ choice: 1 }] }])).toEqual(['- Claude: «¿Usuarios con contraseña?» → Sí'])
    expect(askedSoFar([{ by: 'Claude', items: q, answers: [{ skipped: true }] }])[0]).toContain('no contestó')
    expect(askedSoFar([{ by: 'Hermes', items: q }])[0]).toContain('aún sin contestar')
    expect(askedSoFar([])).toEqual([])
  })
})

describe('preguntas abiertas escritas en el texto (sesión real, 19 dic 2026)', () => {
  const q = normalizeQuestions([
    { pregunta: '¿Dónde guardamos las fotos de los productos?', opciones: [{ titulo: 'En la nube', recomendada: true }, { titulo: 'En un disco propio' }] },
    { pregunta: '¿Avisamos por WhatsApp?', opciones: ['No por ahora', 'Sí'] }
  ])
  it('pone enteras las que siguen abiertas, con sus opciones y la recomendada', () => {
    const t = pendingQuestionsText([{ by: 'Claude', items: q }])
    expect(t).toContain('1. ¿Dónde guardamos las fotos de los productos? (Claude)')
    expect(t).toContain('- En la nube (recomendada)')
    expect(t).toContain('2. ¿Avisamos por WhatsApp?')
  })
  it('lo ya contestado no sale', () => {
    expect(pendingQuestionsText([{ by: 'Claude', items: q, answers: [{ choice: 0 }, { choice: 0 }] }])).toBe('')
  })
  it('la voz lee la tarjeta con lo contestado', () => {
    const r = questionsReadable(q, [{ choice: 1 }, { skipped: true }])
    expect(r).toContain('Contestada: En un disco propio')
    expect(r).toContain('la dejó sin contestar')
    expect(questionsReadable(q)).toContain('Aún sin contestar')
  })
})

describe('typedChoices: los números de la tarjeta escritos en el chat', () => {
  const q = { question: '¿Qué redes?', options: [{ label: 'Instagram y Facebook' }, { label: 'Solo Instagram' }, { label: 'LinkedIn' }, { label: 'TikTok y YouTube' }] }
  it('entiende uno o varios números', () => {
    expect(typedChoices([q], '1 y 4')).toEqual([{ text: 'Instagram y Facebook; TikTok y YouTube' }])
    expect(typedChoices([{ ...q, multiple: true }], 'opciones 1, 4.')).toEqual([{ choices: [0, 3] }])
    expect(typedChoices([q], 'la 2')).toEqual([{ choice: 1 }])
  })
  it('no adivina: otra cosa, un número que no está o varias preguntas', () => {
    for (const t of ['1 y 9', '0', 'son 4 redes', 'sí', '2026', '']) expect(typedChoices([q], t)).toBeNull()
    expect(typedChoices([q, q], '1 y 4')).toBeNull()
  })
})
