import { describe, expect, it } from 'vitest'
import { isPlanApproval, parsePlan, streamlinePlan, twoHandsPlan, wantsNoReview, wantsOneHand, wantsReview, wantsSolo, wantsTeam, wantsTwoHands, WINNER_RE, type HandAgent, type HandTask, type PlanItem, routeMessage, triageParts, triagePrompt, triageResult, instantReply, isTinyMessage, isPlainQuestion, withChatEffort, parseAdditions, planDraft, planThought, wantsWide, isWidePlan, planTaskLimit, MAX_WIDE_TASKS, MAX_PLAN_TASKS } from './plan'

const task = (key: string, title: string, agentId: string, dependsOn: string[] = [], difficulty: PlanItem['difficulty'] = 'hard'): PlanItem => ({
  key,
  title,
  description: `Instrucciones de ${title}`,
  agentId,
  difficulty,
  dependsOn
})

// El plan real de la prueba de la app de gastos en el Mac (49 min frente a 25 de Codex solo).
const MAC_PLAN = [
  task('t1', 'Diseñar arquitectura y contratos', 'claude'),
  task('t2', 'Implementar aplicación completa', 'codex', ['t1']),
  task('t3', 'Auditar lógica y API', 'gemini', ['t2']),
  task('t4', 'Revisar interfaz y accesibilidad', 'claude', ['t2']),
  task('t5', 'Validar requisitos de extremo a extremo', 'claude', ['t3', 't4']),
  task('t6', 'Corregir y cerrar entrega', 'codex', ['t5'])
]
const PETICION = 'Crea en una carpeta nueva llamada gastos-compartidos/ una aplicación completa… Validación con mensajes de error claros… Pruebas con node:test… "npm test" tiene que pasar entero.'

describe('plan más ágil', () => {
  it('detecta cuándo el usuario pide revisión (y no lo confunde con pruebas o validación de datos)', () => {
    expect(wantsReview(PETICION)).toBe(false)
    expect(wantsReview('Hazme la web con revisión')).toBe(true)
    expect(wantsReview('crea el script y que otro agente lo revise')).toBe(true)
    expect(wantsReview('quiero una segunda opinión sobre el diseño')).toBe(true)
    expect(wantsReview('revisa este contrato')).toBe(false)
  })

  it('detecta cuándo el usuario no quiere que se verifique el resultado', () => {
    expect(wantsNoReview(PETICION)).toBe(false)
    expect(wantsNoReview('Hazlo rápido, sin revisión')).toBe(true)
    expect(wantsNoReview('cámbialo y no lo verifiques')).toBe(true)
    expect(wantsNoReview('revisa este contrato')).toBe(false)
  })

  it('el plan del Mac se queda en una sola tarea: Codex diseña, construye y prueba', () => {
    const { tasks, changes } = streamlinePlan(MAC_PLAN, PETICION)
    expect(tasks).toHaveLength(1)
    expect(tasks[0]).toMatchObject({ key: 't2', agentId: 'codex', difficulty: 'hard', dependsOn: [] })
    expect(tasks[0].description).toMatch(/^Antes de construir, diseñar arquitectura y contratos:/)
    expect(tasks[0].description).toContain('Instrucciones de Implementar aplicación completa')
    expect(changes).toHaveLength(5)
  })

  it('con revisión pedida se mantienen las revisiones, pero con el modelo normal', () => {
    const { tasks } = streamlinePlan(MAC_PLAN, `${PETICION} Con revisión, por favor.`)
    expect(tasks.map((t) => t.key)).toEqual(['t2', 't3', 't4', 't5', 't6'])
    expect(tasks.find((t) => t.key === 't2')!.dependsOn).toEqual([])
    expect(tasks.filter((t) => t.key !== 't2').every((t) => t.difficulty === 'medium')).toBe(true)
  })

  it('no toca un plan que ya va en paralelo, ni una revisión que es la propia petición', () => {
    const paralelo = [task('a', 'Escribir el código', 'codex'), task('b', 'Escribir la documentación', 'gemini', [], 'medium')]
    expect(streamlinePlan(paralelo, 'haz el código y la documentación').tasks).toEqual(paralelo)
    const revisar = [task('a', 'Revisar el contrato', 'claude')]
    expect(streamlinePlan(revisar, 'revisa este contrato').tasks).toEqual(revisar)
  })

  it('quien dependía de una revisión quitada pasa a depender de lo que dependía esta', () => {
    const plan = [task('a', 'Construir la API', 'codex'), task('b', 'Validar la API', 'claude', ['a']), task('c', 'Documentar la API', 'gemini', ['b'], 'medium')]
    const { tasks } = streamlinePlan(plan, 'haz una API documentada')
    expect(tasks.map((t) => [t.key, t.dependsOn])).toEqual([
      ['a', []],
      ['c', ['a']]
    ])
  })

  it('detecta cuándo se pide trabajar en equipo o con un solo agente', () => {
    expect(wantsTeam('Haz la hoja de cálculo en equipo')).toBe(true)
    expect(wantsTeam('hazlo en paralelo entre varios agentes')).toBe(true)
    expect(wantsTeam(PETICION)).toBe(false)
    expect(wantsSolo('hazlo con un solo agente')).toBe(true)
    expect(wantsSolo('que lo haga solo Codex')).toBe(true)
    expect(wantsSolo(PETICION)).toBe(false)
  })

  it('lee los archivos ya hechos que el coordinador adjunta ("files")', () => {
    expect(parsePlan('{"reply":"ok","tasks":[],"files":["./artifacts/a.png","artifacts\\\\b.pdf","./artifacts/a.png"]}').files).toEqual(['artifacts/a.png', 'artifacts/b.pdf'])
    expect(parsePlan('{"reply":"ok","tasks":[]}').files).toEqual([])
    expect(parsePlan('{"reply":"ok","tasks":[],"chatTitle":"  Plan de redes  "}').chatTitle).toBe('Plan de redes')
    expect(parsePlan('{"reply":"ok","tasks":[]}').chatTitle).toBe('')
    // Las órdenes de kywai que lanza quien coordina: una lista o una sola, sin repetir, como mucho tres.
    expect(parsePlan('{"reply":"ok","tasks":[],"command":[" /radar IA ","/radar IA","/miniatura vertical","/demo https://kywai.app","/presentacion ventas"]}').command).toEqual(['/radar IA', '/miniatura vertical', '/demo https://kywai.app'])
    expect(parsePlan('{"reply":"ok","tasks":[],"command":"/radar IA"}').command).toEqual(['/radar IA'])
    expect(parsePlan('{"reply":"ok","tasks":[]}').command).toEqual([])
    expect(parsePlan('sin formato').command).toEqual([])
  })

  it('dice qué pedía el plan y se cae al limpiarlo, en vez de perderlo en silencio', () => {
    const lost = (o: object): string[] => parsePlan(JSON.stringify({ reply: 'ok', tasks: [], ...o })).lost.map((l) => `${l.fault}:${l.what}`)
    expect(lost({})).toEqual([])
    // Una pregunta con su texto pero sin dos opciones: no saldría su tarjeta.
    expect(lost({ questions: [{ question: '¿Sigo con el plan?', options: ['Sí'] }, { question: '¿Color?', options: ['Azul', 'Rojo'] }] })).toEqual(['question-invalid:¿Sigo con el plan?'])
    // Algo que añadir a una tarea sin decir qué, o qué sin decir a cuál.
    expect(lost({ addTo: [{ task: '#7' }, { text: 'en azul' }, { task: '3', text: 'más grande' }, {}] })).toEqual(['add-invalid:7', 'add-invalid:'])
    expect(parsePlan('sin formato').lost).toEqual([])
  })

  it('lee los agentes que el usuario quiere conectar ("connect"), sin repetir', () => {
    expect(parsePlan('{"reply":"ok","tasks":[],"connect":["codex"," claude ","codex"]}').connect).toEqual(['codex', 'claude'])
    expect(parsePlan('{"reply":"ok","tasks":[],"connect":"gemini"}').connect).toEqual(['gemini'])
    expect(parsePlan('{"reply":"ok","tasks":[]}').connect).toEqual([])
    expect(parsePlan('texto libre').connect).toEqual([])
  })

  it('lee el contrato común del plan (texto u objeto) y la integración final no se quita', () => {
    expect(parsePlan('{"reply":"ok","contract":"motor/ exporta evaluar()","tasks":[]}').contract).toBe('motor/ exporta evaluar()')
    expect(parsePlan('{"reply":"ok","contract":{"motor":"evaluar()"},"tasks":[]}').contract).toContain('"motor": "evaluar()"')
    expect(parsePlan('{"reply":"ok","after":"  ver qué\\n gana  ","tasks":[]}').after).toBe('ver qué gana')
    expect(parsePlan('{"reply":"ok","tasks":[]}').after).toBe('')
    expect(parsePlan('{"reply":"ok","tasks":[]}').contract).toBe('')
    const team = [task('m', 'Motor de fórmulas', 'codex'), task('u', 'Interfaz', 'claude'), task('i', 'Integrar y probar', 'codex', ['m', 'u'], 'medium')]
    expect(streamlinePlan(team, 'hazlo en equipo').tasks.map((t) => t.key)).toEqual(['m', 'u', 'i'])
  })

  it('si quien coordina decide, su reparto de un diseño se respeta: no se junta con quien lo usa', () => {
    const plan = [task('d', 'Diseñar la tienda y el pago', 'claude'), task('s', 'Servidor de cobros', 'codex'), task('u', 'Integrar y probar la tienda', 'codex', ['d', 's'])]
    const { tasks, changes } = streamlinePlan(plan, 'quiero cobrar con tarjeta en mi tienda', true)
    expect(tasks.map((t) => [t.key, t.agentId])).toEqual([['d', 'claude'], ['s', 'codex'], ['u', 'codex']])
    expect(changes).toEqual([])
    // Con los filtros antiguos, un diseño del que depende uno solo se sigue juntando, como antes.
    const texto = [task('d', 'Diseñar la API', 'claude'), task('p', 'Programar la API', 'codex', ['d'])]
    expect(streamlinePlan(texto, 'haz la API').tasks.map((t) => t.key)).toEqual(['p'])
  })

  it('un diseño del que dependen varias tareas se mantiene (sirve para construir a la vez)', () => {
    const plan = [task('d', 'Diseñar la API', 'claude'), task('a', 'Servidor', 'codex', ['d']), task('b', 'Interfaz', 'claude', ['d'])]
    expect(streamlinePlan(plan, 'haz la app').tasks.map((t) => t.key)).toEqual(['d', 'a', 'b'])
  })
})

describe('isPlanApproval', () => {
  it('detecta cuándo se piden dos versiones para elegir, o una sola', () => {
    expect(wantsTwoHands('Hazme la landing a dos manos')).toBe(true)
    expect(wantsTwoHands('quiero dos opciones de logo')).toBe(true)
    expect(wantsTwoHands('dame varias propuestas de portada')).toBe(true)
    expect(wantsTwoHands(PETICION)).toBe(false)
    expect(wantsOneHand('hazlo a una mano')).toBe(true)
    expect(wantsOneHand('una sola versión, por favor')).toBe(true)
    expect(wantsOneHand(PETICION)).toBe(false)
  })

  it('a dos manos: otra familia hace la misma tarea en su carpeta y una tercera elige; si no aplica, el plan se queda igual', () => {
    const agents: HandAgent[] = [
      { id: 'claude', name: 'Claude', provider: 'claude' },
      { id: 'gemini', name: 'Gemini', provider: 'gemini' },
      { id: 'codex', name: 'Codex', provider: 'codex' },
      { id: 'local', name: 'Qwen', provider: 'ollama', local: true }
    ]
    const landing: HandTask = { ...task('t1', 'Landing de la panadería', 'codex'), deliverable: 'file', acceptance: 'carga sin errores', files: [], continues: false }
    const { tasks, change } = twoHandsPlan([landing], 'Hazme la landing a dos manos', agents, 'artifacts/')
    expect(tasks.map((t) => [t.key, t.agentId, t.title, t.files, t.deliverable, t.dependsOn])).toEqual([
      ['t1', 'codex', 'Landing de la panadería (opción A)', ['artifacts/opcion-a/'], 'file', []],
      ['t1-b', 'claude', 'Landing de la panadería (opción B)', ['artifacts/opcion-b/'], 'file', []],
      ['t1-juez', 'gemini', 'Elegir la mejor opción de «Landing de la panadería»', [], 'text', ['t1', 't1-b']]
    ])
    expect(tasks[0].description).toContain('Crea TODO dentro de artifacts/opcion-a/')
    expect(tasks[1].description).toContain('Codex hace la misma tarea por su cuenta')
    expect(tasks[2].description).toMatch(/opción A en artifacts\/opcion-a\/ \(de Codex\)[\s\S]*en los dos órdenes/)
    expect(WINNER_RE.exec('GANA: B\n\nPorque…')?.[1]).toBe('B')
    expect(WINNER_RE.exec('**WINNER: A**\n\nBecause…')?.[1]).toBe('A')
    expect(change).toBe('«Landing de la panadería» a dos manos: Codex (A) y Claude (B); Gemini elige')
    // Sin tercera familia, juzga el autor (y se le avisa); sin otra familia, no hay dos manos.
    const two = twoHandsPlan([landing], 'a dos manos', agents.slice(0, 1).concat(agents[2]), 'artifacts/')
    expect(two.tasks[2].agentId).toBe('codex')
    expect(two.tasks[2].description).toContain('Tú hiciste la opción A')
    expect(twoHandsPlan([landing], 'a dos manos', [agents[2], agents[3]], 'artifacts/').tasks).toHaveLength(1)
    // No aplica: no se pidió, se pidió una sola, es continuación, es solo texto o hay varias tareas.
    expect(twoHandsPlan([landing], PETICION, agents, 'artifacts/').tasks).toEqual([landing])
    expect(twoHandsPlan([landing], 'a dos manos pero a una mano', agents, 'artifacts/').tasks).toEqual([landing])
    expect(twoHandsPlan([{ ...landing, continues: true }], 'a dos manos', agents, 'artifacts/').tasks).toHaveLength(1)
    expect(twoHandsPlan([{ ...landing, deliverable: 'text' }], 'a dos manos', agents, 'artifacts/').tasks).toHaveLength(1)
    expect(twoHandsPlan([landing, { ...landing, key: 't2' }], 'a dos manos', agents, 'artifacts/').tasks).toHaveLength(2)
  })

  it('un «sí» al plan lo aprueba sin volver a planificar', () => {
    for (const t of ['Sí', 'sí, adelante', 'Ok, dale!', 'Perfecto, empieza', 'de acuerdo', 'Me parece bien, gracias', 'Vale, manos a la obra', 'adelante con el plan', 'Yes', 'yes, go ahead', 'Looks good, thanks', 'sure, start', 'LGTM'])
      expect(isPlanApproval(t), t).toBe(true)
  })
  it('cualquier cambio, duda o negativa se toma como respuesta al plan', () => {
    for (const t of ['no', 'sí, pero que lo haga Claude', 'Cambia el agente de la interfaz', '¿Cuánto tardará?', 'ok pero en TypeScript', '', 'sí sí sí sí sí sí sí sí sí', 'yes but use Claude', 'no, change the design'])
      expect(isPlanApproval(t), t).toBe(false)
  })

  it('triaje: lo que pide hacer algo va directo al plan; lo demás lo decide quien coordina', () => {
    // Lo decide el triaje: charla, preguntas, dudas de kywai, seguir la conversación (antes iban todas al plan).
    for (const t of [
      'hola', 'gracias!', 'qué es una API?', 'what is a closure?', '¿Qué decidimos?', '¿Cómo entro desde el móvil?', '¿Qué versión de Vite usa?',
      'donde no lo veo', 'me quede aqui como sigo', 'sale esto al principio Bearer tambien lo pego o empiezo pegando el token',
      'cuánto cuesta el bitcoin hoy', '¿cómo arreglo el error del login?', 'ok', '¿qué puedo hacer con kywai?'
    ])
      expect(routeMessage(t), t).toBe('triage')
    // Plan completo: pedir hacer algo, continuar un trabajo, «a fondo», órdenes, archivos adjuntos o un encargo largo.
    for (const t of [
      'crea una landing', 'hazme un vídeo de gatos', 'arréglalo', 'escribe el README', 'Dame un informe de ventas', 'desinstala ollama', 'ya', 'hazlo', 'sigue',
      'explícame a fondo por qué falla', 'publica esto en Instagram', 'dame el archivo en el chat', 'muéstrame la imagen del logo', '/video gatos', '@codex hola', '', `${'palabra '.repeat(80)}`
    ])
      expect(routeMessage(t), t).toBe('full')
    expect(routeMessage('¿qué es esto?', { images: 0, others: 1 }), 'un archivo adjunto lleva plan').toBe('full')
    // Una captura con una pregunta: la mira un agente directamente, sin llamar antes a quien coordina.
    expect(routeMessage('¿qué ves aquí?', { images: 1, others: 0 })).toBe('look')
    expect(routeMessage('arregla lo que sale en la captura', { images: 1, others: 0 })).toBe('full')
    // Un enlace: lo abre un agente que puede leer la web (la respuesta al momento decía «no tengo acceso a URLs»).
    for (const t of ['este https://orkas.ai/?lang=es', 'qué opinas de https://ejemplo.com', 'mira www.kywai.app'])
      expect(routeMessage(t), t).toBe('look')
    expect(routeMessage('mi correo es hola@www.ejemplo.com'), 'un correo no es un enlace').toBe('triage')
    // Rehacer lo que ya entregó el equipo: va al plan, que lo vuelve a hacer de verdad (antes la respuesta al momento
    // decía «aquí tienes otra versión» sin dibujar nada).
    for (const t of ['esta mal no tiene calidad. tiene varias patas se nota qeu esta hecho con ia de la mala', 'otra versión porfa', 'otra vez pero de noche', 'repítela', 'try again'])
      expect(routeMessage(t), t).toBe('full')
  })

  it('saludos, «¿estás?» y «gracias» se contestan al instante; lo demás no', () => {
    for (const t of ['hola', 'Hola!!', 'buenas', 'buenos días', 'hey', 'hello', 'qué tal'])
      expect(instantReply(t), t).toBe('hello')
    for (const t of ['estas', '¿Estás?', 'estas ahi', '¿sigues ahí?', 'hola estas?', 'oye, ¿estás?', 'hay alguien?', 'ping', 'are you there?'])
      expect(instantReply(t), t).toBe('there')
    for (const t of ['como estas', '¿Cómo estás?', 'que tal estas', 'hola, ¿cómo vas?', 'how are you?'])
      expect(instantReply(t), t).toBe('how')
    for (const t of ['gracias', 'Muchas gracias!', 'mil gracias', 'thanks', 'thank you 🙏', 'gracias hermes'])
      expect(instantReply(t), t).toBe('thanks')
    for (const t of ['estas imágenes están mal', 'hola, hazme un logo', 'gracias, ahora cambia el título', '¿qué es una API?', 'ok', 'dale', ''])
      expect(instantReply(t), t).toBeNull()
  })

  it('mensaje muy corto de charla: encargo reducido; lo que pregunta qué se puede hacer, no', () => {
    for (const t of ['estas', 'q tal', 'y eso?', 'xq', 'jaja ok']) expect(isTinyMessage(t), t).toBe(true)
    for (const t of ['¿puedes hacer vídeos?', '¿qué recuerdas de mí?', 'cómo va el proyecto', '¿qué es una API REST y para qué sirve en la práctica?'])
      expect(isTinyMessage(t), t).toBe(false)
  })

  it('pregunta o aviso sin nada que hacer todavía: se contesta al momento también con Hermes', () => {
    for (const t of [
      'te voy apasar un pdf de miro para que lo coloques en cilab en la pizarrra que se llama kywai de acuerdo ?',
      'luego te mando las fotos, ¿vale?',
      '¿qué es una API?',
      'cuanto cuesta el plan pro?',
      "I'm going to send you a file"
    ])
      expect(isPlainQuestion(t), t).toBe(true)
    for (const t of ['crea un logo para kywai', 'arregla el botón de exportar', 'hazme un vídeo, ¿vale?', 'pon la pizarra en azul', '/video gatos', ''])
      expect(isPlainQuestion(t), t).toBe(false)
  })

  it('triaje: un aviso de lo que vendrá se contesta, no se planifica', () => {
    expect(triagePrompt('Hermes', 'español', 'te voy a pasar un pdf, ¿de acuerdo?', [])).toContain('No es PLAN hasta que llegue lo que anuncia')
  })

  it('triaje: lee los mensajes cortos sin tildes por lo más probable', () => {
    expect(triagePrompt('Hermes', 'español', 'estas', [])).toContain('«estas» es «¿estás?»')
  })

  it('triaje: encargo corto con memoria y manual, y cuatro respuestas posibles', () => {
    const prompt = triagePrompt('Hermes', 'español', '¿y eso qué significa?', ['Tú: explícame qué es un token', 'Hermes: Es un trozo de texto.'], ['## Memoria del proyecto', '- todo en TypeScript'])
    expect(prompt.length).toBeLessThan(4000)
    expect(prompt).not.toContain('VER_RESULTADO')
    expect(triagePrompt('Hermes', 'español', '¿qué dijo el equipo?', ['Codex [resultado de «Revisar la web»]: Va bien.'])).toContain('VER_RESULTADO: título de la tarea')
    expect(prompt).toContain('## Memoria del proyecto\n- todo en TypeScript')
    expect(prompt).toContain('## Conversación reciente\nTú: explícame qué es un token')
    expect(prompt).toContain('## Mensaje del usuario\n¿y eso qué significa?')
    // Traducir: la respuesta es el texto en el idioma pedido (el modelo propio contestaba «Buenos días» a «traduceme al ingles: buenos dias»).
    expect(prompt).toContain('Si pide traducir algo o escribirlo en otro idioma, hazlo: tu respuesta es solo ese texto en el idioma pedido')
    expect(prompt).toContain('traduces la pregunta; no la contestas')
    expect(prompt).not.toContain('ese texto va en el idioma que pide')
    // El contexto largo se recorta: es una llamada corta (con el cuarto camino, «PROFUNDO», unas 10 000 letras; con la regla de buscar en lo hablado, algo más).
    expect(triagePrompt('Hermes', 'español', 'hola', [], ['x'.repeat(20_000)]).length).toBeLessThan(10_900)
    expect(triageResult('  Un token es un trozo de texto.  ')).toEqual({ kind: 'answer', text: 'Un token es un trozo de texto.' })
    expect(triageResult('MIRAR: qué versión de Vite hay en package.json')).toEqual({ kind: 'look', note: 'qué versión de Vite hay en package.json' })
    // Dice que no puede abrir la web: el equipo sí puede, así que lo mira un agente en vez de contestar eso.
    for (const t of ['No tengo acceso a URLs ni a sitios web en tiempo real, así que no puedo abrir ese link.', 'No puedo abrir ese enlace.', "I can't browse the internet."])
      expect(triageResult(t), t).toEqual({ kind: 'look', note: '' })
    expect(triageResult('Los enlaces de la web de kywai están en el menú.')).toEqual({ kind: 'answer', text: 'Los enlaces de la web de kywai están en el menú.' })
    expect(triageResult('**MIRAR** el archivo de rutas\ny contestar')).toEqual({ kind: 'look', note: 'el archivo de rutas' })
    // Trabajo profundo: plan con el modelo potente de quien coordina.
    expect(triageResult('PROFUNDO')).toEqual({ kind: 'plan', deep: true })
    expect(triageResult('**PROFUNDO**')).toEqual({ kind: 'plan', deep: true })
    expect(triageResult('Es un trabajo grande. PROFUNDO')).toEqual({ kind: 'plan', deep: true })
    expect(triageResult('PLAN')).toEqual({ kind: 'plan' })
    // Una sola pieza pequeña: a un agente. Si duda y escribe también PLAN, manda el plan; dentro de una frase no cuenta.
    expect(triageResult('**DIRECTO**')).toEqual({ kind: 'solo' })
    expect(triageResult('Entendí: un script.\nDIRECTO')).toEqual({ kind: 'solo' })
    expect(triageResult('DIRECTO\nPLAN')).toEqual({ kind: 'plan' })
    expect(triageResult('UNO: Arreglar el total del carrito')).toEqual({ kind: 'solo', review: true, title: 'Arreglar el total del carrito' })
    expect(triageResult('**UNO**')).toEqual({ kind: 'solo', review: true })
    expect(triageResult('UNO: Arreglar\nPLAN')).toEqual({ kind: 'plan' })
    expect(triageResult('Son dos pasos.\nUNO: abre Ajustes.\nDOS: pulsa Guardar.').kind).toBe('answer')
    expect(triageResult('El vuelo directo sale a las 9.')).toEqual({ kind: 'answer', text: 'El vuelo directo sale a las 9.' })
    // Con un «Entendí: …» delante (20 dic 2026) el MIRAR salía al usuario y nadie miraba nada.
    expect(
      triageResult('**Entendí:** quieres ver las opciones con demanda real. Como depende de datos de hoy: **MIRAR: demanda actual de gatos, anime y plantas en Etsy** — para traerte una comparativa')
    ).toEqual({ kind: 'look', note: 'demanda actual de gatos, anime y plantas en Etsy — para traerte una comparativa' })
    expect(triageResult('Entendí: quieres montar la tienda.\n\nPLAN')).toEqual({ kind: 'plan' })
    expect(triageResult('Entendí: algo grande.\nPROFUNDO')).toEqual({ kind: 'plan', deep: true })
    // «mirar» en minúsculas es solo una palabra de la respuesta.
    expect(triageResult('Puedes mirar: el panel de la derecha.')).toEqual({ kind: 'answer', text: 'Puedes mirar: el panel de la derecha.' })
    for (const t of ['PLAN', ' plan. ', '**PLAN**', 'PLAN: hay que cambiar archivos', 'Eso necesita trabajo.\nPLAN', '{"reply":"x","tasks":[]}', '```json\n{}\n```', ''])
      expect(triageResult(t), t).toEqual({ kind: 'plan' })
    // Las palabras dentro de una frase normal no cuentan.
    expect(triageResult('Un plan de negocio es un documento.')).toEqual({ kind: 'answer', text: 'Un plan de negocio es un documento.' })
    expect(triageResult('Puedes mirar el tema en Ajustes.')).toEqual({ kind: 'answer', text: 'Puedes mirar el tema en Ajustes.' })
    // La respuesta al momento no adjunta nada: si dice que entrega algo, va al plan.
    for (const t of [
      'Aquí tienes otra versión: un golden retriever corriendo por la playa.',
      'Te dejo la imagen nueva con las cuatro patas.',
      "Here's the image you asked for.",
      'Ya he generado el vídeo.'
    ])
      expect(triageResult(t), t).toEqual({ kind: 'plan' })
    expect(triageResult('Aquí tienes la explicación: un token es un trozo de texto.')).toEqual({ kind: 'answer', text: 'Aquí tienes la explicación: un token es un trozo de texto.' })
    expect(triagePrompt('Hermes', 'español', 'hola', [])).toContain('Nunca digas «aquí tienes»')
  })

  it('selector de esfuerzo: Rápido lo pone todo fácil; Máximo, difícil y sin consultas rápidas', () => {
    const plan = [
      { key: 't1', difficulty: 'medium' as const, quick: false },
      { key: 't2', difficulty: 'easy' as const, quick: true }
    ]
    expect(withChatEffort(plan, undefined)).toBe(plan)
    expect(withChatEffort(plan, 'low').map((t) => t.difficulty)).toEqual(['easy', 'easy'])
    expect(withChatEffort(plan, 'high')).toEqual([
      { key: 't1', difficulty: 'hard', quick: false },
      { key: 't2', difficulty: 'hard', quick: false }
    ])
  })

  it('añadir a la tarea en marcha: número sin «#», texto limpio, sin repetir y como mucho 3', () => {
    expect(parseAdditions([{ task: '#4', text: ' que sea azul ' }, { task: '4', text: 'otra' }, { task: '', text: 'x' }, 'nada'])).toEqual([{ task: '4', text: 'que sea azul' }])
    expect(parseAdditions({ task: 7, text: 'y en inglés' })).toEqual([{ task: '7', text: 'y en inglés' }])
    expect(parseAdditions(undefined)).toEqual([])
    expect(parsePlan('{"reply":"ok","tasks":[],"addTo":[{"task":"2","text":"más grande"}]}').addTo).toEqual([{ task: '2', text: 'más grande' }])
  })

  it('plan en directo: del JSON a medias sale su mensaje y los títulos ya cerrados', () => {
    expect(planDraft('Pensando en ello')).toEqual({ reply: '', tasks: [] })
    expect(planDraft('```json\n{"rep')).toEqual({ reply: '', tasks: [] })
    expect(planDraft('```json\n{"reply": "Voy a repartir\\nesto en dos \\"partes\\" \\u00e1')).toEqual({ reply: 'Voy a repartir\nesto en dos "partes" á', tasks: [] })
    // Una barra o un \u a medias al final no se enseña rota.
    expect(planDraft('{"reply": "Hola\\').reply).toBe('Hola')
    expect(planDraft('{"reply": "Hola \\u00').reply).toBe('Hola')
    expect(planDraft('{"reply":"Listo","contract":"","tasks":[{"key":"t1","title":"Hacer la portada","description":"un \\"title\\": raro"},{"key":"t2","title":"Escribir te')).toEqual({
      reply: 'Listo',
      tasks: ['Hacer la portada']
    })
  })

  it('plan en directo: de lo que piensa se enseña el último párrafo, limpio y corto', () => {
    expect(planThought('**Planning the tasks**\n\nI will split this into two parts.\n')).toBe('I will split this into two parts.')
    expect(planThought('## Reparto\n- `Codex` hace el *script*')).toBe('- Codex hace el script')
    expect(planThought('  \n ')).toBe('')
    const long = planThought('a'.repeat(400))
    expect(long.length).toBe(160)
    expect(long.endsWith('…')).toBe(true)
  })
})

describe('investigación amplia', () => {
  it('reconoce cuándo se pide lo mismo para muchos elementos', () => {
    expect(wantsWide('Investiga estas 20 empresas y dime su precio')).toBe(true)
    expect(wantsWide('haz una investigación amplia de los rivales')).toBe(true)
    expect(wantsWide('compara 3 empresas')).toBe(false)
    expect(wantsWide(['Revisa estas webs:', ...Array.from({ length: 8 }, (_, i) => `- https://web${i}.com`)].join('\n'))).toBe(true)
    expect(wantsWide('arregla el login')).toBe(false)
    // Lotes de trabajo (idea de Kimi Work): lo mismo para muchos elementos, aunque no sea investigar.
    expect(wantsWide('Encuentra 30 negocios locales sin página web y hazle una a cada uno')).toBe(true)
    expect(wantsWide('escribe un correo para cada uno de estos 12 clientes potenciales')).toBe(true)
    expect(wantsWide('hazlo en lote con la hoja adjunta')).toBe(true)
    expect(wantsWide('busca 3 negocios')).toBe(false)
  })

  it('acepta un lote cuya lista prepara antes una tarea', () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ key: `n${i}`, dependsOn: ['lista'] }))
    const lote = [{ key: 'lista', dependsOn: [] }, ...items, { key: 'juntar', dependsOn: items.map((t) => t.key) }]
    expect(isWidePlan(lote)).toBe(true)
    expect(planTaskLimit(lote, true)).toBe(MAX_WIDE_TASKS)
    // Dos tareas de partida o una cadena no son un lote.
    expect(isWidePlan([{ key: 'otra', dependsOn: [] }, ...lote])).toBe(false)
    expect(isWidePlan([{ key: 'lista', dependsOn: [] }, ...items.map((t, i) => ({ ...t, dependsOn: i ? [`n${i - 1}`] : ['lista'] }))])).toBe(false)
  })

  it('acepta hasta 25 tareas solo si el plan tiene su forma', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ key: `t${i}`, dependsOn: [] }))
    const wide = [...items, { key: 'juntar', dependsOn: items.map((t) => t.key) }]
    expect(isWidePlan(wide)).toBe(true)
    expect(planTaskLimit(wide, true)).toBe(MAX_WIDE_TASKS)
    // Sin que el usuario lo pida con palabras, un lote repartido por el coordinador también se acepta entero.
    expect(planTaskLimit(wide, false)).toBe(MAX_WIDE_TASKS)
    const chain = items.map((t, i) => ({ ...t, dependsOn: i ? [`t${i - 1}`] : [] }))
    expect(planTaskLimit(chain, true)).toBe(MAX_PLAN_TASKS)
    expect(planTaskLimit(items.slice(0, 5), true)).toBe(MAX_PLAN_TASKS)
  })
})

describe('hilos en el plan', () => {
  it('lee «hilos» y «toHilo» del plan del coordinador y los limpia', () => {
    const p = parsePlan(
      '{"reply":"Abro un hilo","tasks":[],"hilos":[{"title":"«Arreglar el botón de exportar».","brief":"Que exportar funcione en Safari.","attach":["abc12345","abc12345"," ","def67890"],"agent":"claude"},{"title":"","brief":"sin título"}],"toHilo":["conv-1",{"hilo":"conv-2"},"conv-1"]}'
    )
    expect(p.hilos).toEqual([{ title: 'Arreglar el botón de exportar', brief: 'Que exportar funcione en Safari.', attach: ['abc12345', 'def67890'], agent: 'claude' }])
    expect(p.toHilo).toEqual([{ hilo: 'conv-1' }, { hilo: 'conv-2' }])
  })

  it('sin esos campos no hay hilos, y un texto que no es un plan tampoco', () => {
    const a = parsePlan('{"reply":"ok","tasks":[]}')
    expect(a.hilos).toEqual([])
    expect(a.toHilo).toEqual([])
    const b = parsePlan('hola')
    expect(b.hilos).toEqual([])
    expect(b.toHilo).toEqual([])
  })
})

describe('encargos con la parte fija delante', () => {
  it('el triaje empieza igual en todos los mensajes', () => {
    const a = triageParts('Claude', 'español', 'hola', [], [], '', true, true)
    const b = triageParts('Claude', 'español', '¿qué hora es?', ['Usuario: hola'], ['memoria'], '', true, true)
    expect(a.fixedChars).toBeGreaterThan(2000)
    expect(b.fixedChars).toBe(a.fixedChars)
    expect(b.prompt.slice(0, b.fixedChars)).toBe(a.prompt.slice(0, a.fixedChars))
  })

  it('el plan puede pedir hasta tres detalles de la guía', () => {
    expect(parsePlan('{"reply":"","tasks":[],"guide":["rutinas"," rutinas ","a","b","c"]}').guide).toEqual(['rutinas', 'a', 'b'])
    expect(parsePlan('{"reply":"","tasks":[]}').guide).toEqual([])
  })
})
