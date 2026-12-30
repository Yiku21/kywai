import { describe, expect, it } from 'vitest'
import { BUILTIN_COMMANDS } from '@shared/chatCommands'
import { PLANNED_COMMANDS, actionFixRequest, actionLine, checkActions, commandName, faultSummary, hasActions, plannedCommand, type ActionChecks, type PlanActions } from './planActions'

const nada: PlanActions = { command: [], routine: '', connect: [], addTo: [], files: [] }

// Un equipo de mentira: sabe qué agentes hay, qué tareas existen y qué archivos están.
const sabe: ActionChecks = {
  // Como el motor: la orden tiene que ser de kywai y de las que lanza quien coordina; a la presentación le hace falta su tema.
  command: (o) => {
    const c = plannedCommand(o)
    return 'fault' in c ? c.fault : c.name === 'presentacion' && o.trim().split(/\s+/).length < 2 ? 'command-incomplete' : null
  },
  routine: (c) => (/cada|a las/.test(c) ? null : 'routine-invalid'),
  connect: (w) => (w === 'codex' ? null : w === 'ollama' ? 'connect-local' : 'connect-unknown'),
  addTo: (t) => (t === '3' ? null : t === '5' ? 'add-agent' : 'add-unknown'),
  file: (f) => (f === 'informe.pdf' ? null : 'file-missing')
}

describe('las acciones de quien coordina se comprueban antes de contestar', () => {
  it('lo que vale pasa tal cual y no hay nada que avisar', () => {
    const pide: PlanActions = { command: ['/presentacion plan de ventas'], routine: 'cada lunes a las 9:00 resume', connect: ['codex'], addTo: [{ task: '3', text: 'en azul' }], files: ['informe.pdf'] }
    const r = checkActions(pide, sabe)
    expect(r.ok).toEqual(pide)
    expect(r.problems).toEqual([])
  })

  it('lo que no vale se quita, con su motivo, y lo demás se queda', () => {
    const r = checkActions(
      { command: ['/presentacion plan de ventas', '/inventada'], routine: 'resume las novedades', connect: ['codex', 'ollama', 'pepito'], addTo: [{ task: '3', text: 'a' }, { task: '5', text: 'b' }, { task: '9', text: 'c' }], files: ['informe.pdf', 'no-esta.png'] },
      sabe
    )
    expect(r.ok).toEqual({ command: ['/presentacion plan de ventas'], routine: '', connect: ['codex'], addTo: [{ task: '3', text: 'a' }], files: ['informe.pdf'] })
    expect(r.problems.map((p) => `${p.kind}:${p.fault}:${p.what}`)).toEqual([
      'command:command-unknown:/inventada',
      'routine:routine-invalid:resume las novedades',
      'connect:connect-unknown:pepito',
      'addTo:add-agent:5',
      'addTo:add-unknown:9'
    ])
  })

  it('un archivo que aún no existe solo es un fallo si el plan no encarga ni lanza nada que pueda hacerlo', () => {
    const pide: PlanActions = { ...nada, files: ['informe.pdf', 'no-esta.png'] }
    expect(checkActions(pide, sabe).problems.map((p) => `${p.fault}:${p.what}`)).toEqual(['file-missing:no-esta.png'])
    // Con tareas en el plan (o una orden o un añadido que valen), se quita sin más: llegará con su entrega.
    for (const r of [checkActions(pide, sabe, { making: true }), checkActions({ ...pide, command: ['/presentacion plan de ventas'] }, sabe), checkActions({ ...pide, addTo: [{ task: '3', text: 'a' }] }, sabe)]) {
      expect(r.problems).toEqual([])
      expect(r.ok.files).toEqual(['informe.pdf'])
    }
    // Una orden que no vale no la va a hacer nadie: el archivo sigue siendo un fallo.
    expect(checkActions({ ...pide, command: ['/inventada'] }, sabe).problems.map((p) => p.fault)).toEqual(['command-unknown', 'file-missing'])
  })

  it('un agente local entre otros que sí se conectan no es un fallo; si es el único, sí', () => {
    const varios = checkActions({ ...nada, connect: ['codex', 'ollama'] }, sabe)
    expect(varios.ok.connect).toEqual(['codex'])
    expect(varios.problems).toEqual([])
    const solo = checkActions({ ...nada, connect: ['ollama'] }, sabe)
    expect(solo.ok.connect).toEqual([])
    expect(solo.problems.map((p) => `${p.fault}:${p.what}`)).toEqual(['connect-local:ollama'])
    // El que no existe se dice siempre, aunque los demás valgan.
    expect(checkActions({ ...nada, connect: ['codex', 'pepito'] }, sabe).problems.map((p) => p.fault)).toEqual(['connect-unknown'])
  })

  it('en una rutina no se proponen rutinas ni se ayuda a conectar: esas dos no se miran', () => {
    const pide: PlanActions = { ...nada, routine: 'sin hora', connect: ['pepito'], command: ['/inventada'] }
    const r = checkActions(pide, sabe, { routineRun: true })
    expect(r.ok.routine).toBe('sin hora')
    expect(r.ok.connect).toEqual(['pepito'])
    expect(r.problems.map((p) => p.fault)).toEqual(['command-unknown'])
    expect(hasActions({ ...nada, routine: 'sin hora', connect: ['pepito'] }, { routineRun: true })).toBe(false)
  })

  it('sabe si el plan pedía alguna acción', () => {
    expect(hasActions(nada)).toBe(false)
    expect(hasActions({ ...nada, command: ['/presentacion x'] })).toBe(true)
    expect(hasActions({ ...nada, routine: 'cada día' })).toBe(true)
    expect(hasActions({ ...nada, connect: ['codex'] })).toBe(true)
    expect(hasActions({ ...nada, addTo: [{ task: '3', text: 'a' }] })).toBe(true)
    expect(hasActions({ ...nada, files: ['informe.pdf'] })).toBe(true)
  })

  it('a quien coordina se le dice qué acción no vale, por qué y sus tres salidas', () => {
    const { problems } = checkActions({ ...nada, command: ['/inventada x'], addTo: [{ task: '9', text: 'c' }], connect: ['pepito'] }, sabe)
    const t = actionFixRequest('Ya está en marcha.', problems)
    expect(t).toContain('Tu respuesta anterior a este mismo mensaje fue: «Ya está en marcha.»')
    expect(t).toContain('"command": «/inventada x» no es una orden de kywai')
    expect(t).toContain('"addTo": no hay ninguna tarea #9 en este proyecto')
    expect(t).toContain('"connect": no hay ningún agente «pepito» en el equipo')
    expect(t).toContain('Escríbela bien')
    expect(t).toContain('otra acción que sí valga')
    expect(t).toContain('di claro en "reply" qué no se puede hacer')
    expect(t).toContain('No digas en "reply" que algo está en marcha')
  })

  it('al usuario se le dice qué no se hizo, sin repetir y sin jerga', () => {
    const { problems } = checkActions({ ...nada, command: ['/inventada', '/inventada'], routine: 'sin hora', connect: ['ollama'], addTo: [{ task: '5', text: 'b' }], files: ['no-esta.png'] }, sabe)
    const l = actionLine(problems)
    expect(l.split('\n')).toEqual([
      '⚠ Esto de mi respuesta no se ha hecho (kywai lo comprobó):',
      '- La orden «/inventada»: no existe en kywai.',
      '- La rutina: no decía bien cuándo o qué hacer.',
      '- Conectar «ollama»: no se conecta con una cuenta; se configura en Ajustes.',
      '- Añadirlo a la tarea #5: ya terminó y su agente no está disponible ahora.',
      '- Adjuntar «no-esta.png»: no existe en el proyecto.'
    ])
    expect(actionLine([])).toBe('')
  })

  it('una acción larguísima se recorta al contarla', () => {
    const { problems } = checkActions({ ...nada, command: [`/inventada ${'muy largo '.repeat(80)}`] }, sabe)
    expect(problems[0].what.length).toBeLessThanOrEqual(160)
    expect(problems[0].what.endsWith('…')).toBe(true)
  })

  it('al registro de salud va solo la clase de fallo, nunca lo que escribió nadie', () => {
    const { problems } = checkActions({ ...nada, command: ['/inventada el secreto de Ana'], connect: ['pepito'], files: ['nominas-de-ana.pdf', 'otra.pdf'] }, sabe)
    const w = faultSummary(problems)
    expect(w).toBe('orden que no existe; agente que no existe; archivo que no existe')
    expect(w).not.toMatch(/Ana|pepito|nominas/)
  })
})

describe('lo que se cae al limpiar el plan también se dice', () => {
  const lost: PlanActions['lost'] = [
    { fault: 'question-invalid', what: '¿Sigo con el plan?' },
    { fault: 'add-invalid', what: '7' }
  ]

  it('una pregunta sin opciones y una adición a medias son acciones que no valen', () => {
    const r = checkActions({ ...nada, command: ['/presentacion plan de ventas'], lost }, sabe)
    expect(r.ok.command).toEqual(['/presentacion plan de ventas'])
    expect(r.problems.map((p) => `${p.kind}:${p.fault}:${p.what}`)).toEqual(['questions:question-invalid:¿Sigo con el plan?', 'addTo:add-invalid:7'])
    expect(hasActions({ ...nada, lost })).toBe(true)
    expect(hasActions({ ...nada, lost: [] })).toBe(false)
  })

  it('en una rutina nadie está delante para contestar: su pregunta no se mira, lo demás sí', () => {
    const r = checkActions({ ...nada, lost }, sabe, { routineRun: true })
    expect(r.problems.map((p) => p.fault)).toEqual(['add-invalid'])
    expect(hasActions({ ...nada, lost: [lost![0]] }, { routineRun: true })).toBe(false)
  })

  it('a quien coordina se le dice cómo arreglarlo y al usuario qué no ha salido', () => {
    const { problems } = checkActions({ ...nada, lost: [...lost!, { fault: 'add-invalid', what: '' }] }, sabe)
    const encargo = actionFixRequest('Elige una opción y sigo.', problems)
    expect(encargo).toContain('"questions": la pregunta «¿Sigo con el plan?» no puede salir como tarjeta: necesita al menos 2 opciones')
    expect(encargo).toContain('"addTo": una de las adiciones (tarea #7) está a medias')
    expect(encargo).toContain('"addTo": una de las adiciones está a medias')
    expect(actionLine(problems).split('\n')).toEqual([
      '⚠ Esto de mi respuesta no se ha hecho (kywai lo comprobó):',
      '- La pregunta «¿Sigo con el plan?»: no llevaba opciones para elegir, así que no sale su tarjeta. Contéstala con tus palabras.',
      '- Añadir algo a una tarea: no decía a cuál o qué añadir.'
    ])
    expect(faultSummary(problems)).toBe('pregunta sin opciones; adición a medias')
  })
})

describe('rutas fijas: las órdenes de kywai que lanza quien coordina', () => {
  it('reconoce la orden por su nombre o por cualquiera de sus otras formas', () => {
    expect(commandName('/diseno landing de mi cafetería')).toBe('diseno')
    expect(commandName('  /Landing')).toBe('diseno')
    expect(commandName('/presentación plan de ventas')).toBe('presentacion')
    expect(commandName('/slides 10 diapositivas')).toBe('presentacion')
    // Ni una ruta de archivo o de una web, ni texto suelto, ni una orden inventada.
    for (const no of ['/home/noa/proyecto', '/login', 'presentacion IA', '/video gatos', '/radar IA', '/no-existe tema', '/', '']) expect(commandName(no)).toBeNull()
  })

  it('solo lanza las que crean algo dentro del proyecto; las demás las lanza el usuario', () => {
    expect(plannedCommand('/presentacion plan')).toEqual({ name: 'presentacion' })
    expect(plannedCommand('/vigilar mira esto')).toEqual({ fault: 'command-user' })
    expect(plannedCommand('/rutina cada día a las 9: resume')).toEqual({ fault: 'command-user' })
    expect(plannedCommand('/secreto CLAVE valor')).toEqual({ fault: 'command-user' })
    expect(plannedCommand('/inventada')).toEqual({ fault: 'command-unknown' })
    expect(plannedCommand('/landing de mi cafetería')).toEqual({ name: 'diseno' })
    expect(plannedCommand('/stl soporte de 80 mm')).toEqual({ name: 'imprimir3d' })
    // Toda ruta fija es una orden de kywai de verdad, y ninguna publica, programa, guarda secretos ni cambia código.
    for (const n of PLANNED_COMMANDS) expect(BUILTIN_COMMANDS.some((c) => c.name === n)).toBe(true)
    for (const no of ['rutina', 'secreto', 'arreglar', 'extension', 'vigilar', 'manual', 'consejo', 'aprende']) expect(PLANNED_COMMANDS).not.toContain(no)
  })

  it('la que no vale se quita con su motivo: inventada, de las del usuario o incompleta', () => {
    const r = checkActions({ ...nada, command: ['/diseno landing', '/inventada x', '/vigilar mi web', '/presentacion'] }, sabe)
    expect(r.ok.command).toEqual(['/diseno landing'])
    expect(r.problems.map((p) => `${p.kind}:${p.fault}:${p.what}`)).toEqual(['command:command-unknown:/inventada x', 'command:command-user:/vigilar mi web', 'command:command-incomplete:/presentacion'])
    const texto = actionFixRequest('Ya va.', r.problems)
    expect(texto).toContain('"command": «/inventada x» no es una orden de kywai')
    expect(texto).toContain('/presentacion, /diseno, /juego')
    expect(texto).toContain('"command": «/vigilar mi web» es una orden que solo lanza el usuario')
    expect(texto).toContain('"command": a «/presentacion» le falta el tema o un documento adjunto para poder lanzarla')
    const aviso = actionLine(r.problems)
    expect(aviso).toContain('- La orden «/inventada x»: no existe en kywai.')
    expect(aviso).toContain('- La orden «/vigilar mi web»: tienes que lanzarla tú; escríbela en el chat.')
    expect(aviso).toContain('- La orden «/presentacion»: le faltaba algo para poder lanzarla.')
    expect(faultSummary(r.problems)).toBe('orden que no existe; orden que solo lanza el usuario; orden incompleta')
  })

  it('una orden que vale cuenta como algo en marcha: el archivo que aún no existe llegará con ella', () => {
    const r = checkActions({ ...nada, command: ['/presentacion plan de ventas'], files: ['no-esta.pptx'] }, sabe)
    expect(r.problems).toEqual([])
    expect(r.ok.files).toEqual([])
  })
})
