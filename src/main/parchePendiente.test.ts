import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MARCA_SIN_SUBIR, autorizados, buscaParche, conRemoto, lineasPendientes, mandaSubir, pideSubir, pideVerAntesDeSubir, reposDe, repasaParche, type Parche, subeAlFinal, mandaSubirAlgo, reglaDeSubir, subirSinPreguntar } from './parchePendiente'

const p = (taskId: string, title: string, chat = 'c1', estado: 'espera' | 'negado' = 'espera'): Parche => ({ taskId, title, description: '', estado, chat })

describe('pide ver los cambios antes de subirlos', () => {
  it.each([
    'No subas nada sin mi permiso', 'no lo subas hasta que yo lo apruebe', 'Enséñame el parche antes de subirlo', 'pídeme permiso para hacer push',
    'antes de publicarlo, muéstramelo', 'no lo subas todavía', "don't push until I approve it", 'No hagas push sin preguntarme',
    'Quiero ver los cambios antes de subirlos', 'Enséñame los cambios antes de subirlos', 'Déjame verlo antes de subirlo',
    'No subas los cambios, quiero verlos primero', 'Quiero revisarlo antes de que lo subas', 'No lo subas', 'Show me the changes before pushing',
    'Let me see the changes before you push', 'No hagas push sin que yo lo vea', 'No subas nada hasta que yo te diga', 'Antes de hacer push, enséñame el diff',
    'I want to review it before you push', 'Do not push until I approve', 'no subas nada a GitHub sin que yo lo apruebe', 'Avísame antes de hacer el push',
    'Pregúntame antes de subir nada', 'No hagas commit ni push sin preguntarme', 'Arregla el login. No subas nada.',
    'Pídeme permiso antes de subir', 'Quiero verlo antes de que se suba', 'Espera a que lo revise antes de subirlo', 'Primero lo reviso yo y después lo subes', 'Que el equipo no suba nada sin mi permiso', 'No lo subas hasta que me preguntes', 'Pregúntame antes de subir', 'No subas ningún cambio sin mi permiso', 'Primero enséñame los cambios y luego los subes',
    'No abras el PR hasta que yo lo vea', 'Fix the bug, but do not push it yet', 'Abre un PR, pero no hagas push hasta que yo lo vea'
  ])('sí: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(true))
  it.each([
    'Sube el arreglo al PR 12', 'arregla el botón', 'no subas el precio', 'revisa el PR y dime qué ves', 'súbelo', 'Enséñame cómo publicar la web',
    'Show me how to push to GitHub', 'Muéstrame qué hace falta para publicar la app', 'Muestra una confirmación antes de publicar el post',
    'El formulario debe pedir confirmación antes de publicar el anuncio', 'Haz que la app pregunte al usuario antes de subir la foto',
    'Ask the user to confirm before uploading', 'Add a review step to push notifications', 'Avísame para publicar el vídeo', 'Show the button to publish',
    'No subas el precio hasta que te diga', 'No publiques la oferta sin confirmar el stock', 'Muestra un aviso para subir el archivo',
    'Review PR 12 before merge and merge it if tests pass', 'Revisa el PR 12 y dame tu aprobación para fusionar',
    'Arregla el login y súbelo directamente, no me preguntes antes de subirlo', 'Súbelo, no hace falta que me lo enseñes antes de subirlo', "You don't need to ask me before pushing", 'Arregla que la app no suba nada sin permiso del usuario',
    'Arregla el cobro y abre un PR. No hagas merge.', 'Abre un PR y avísame antes de fusionarlo', 'Open a PR and ask me before merging', 'No hagas push a main, usa una rama',
    'Never push to main. Open a PR instead.', 'Abre un PR y no lo fusiones', 'Mira los issues, arregla uno y abre un PR. No hagas merge.', 'Muéstrame cómo hacer push'
  ])('no: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(false))
  it('un «no lo subas» suelto en el encargo del equipo no cuenta como suyo', () => {
    expect(pideVerAntesDeSubir('Prepara la rama y no la subas', false)).toBe(false)
    expect(pideVerAntesDeSubir('No subas nada sin permiso del usuario; enséñame el diff antes de subirlo', false)).toBe(true)
  })
})

describe('manda subir', () => {
  it.each(['súbelo', 'Vale, sube el parche', 'puedes subirlo', 'haz push', 'push it', 'Sube los cambios', 'Sí, súbelo a GitHub', 'Puedes subirlo ya', 'Ya lo puedes subir', 'Dale, súbelo', 'Venga súbelo', 'Push the changes', 'Yes, push it', 'Sube los dos', 'Súbelo a la rama main', 'Súbelo a GitHub, encárgaselo al equipo', 'Me gusta, súbelo', 'lo he visto, súbelo', 'Me parece bien, súbelo', 'Tienes mi permiso, súbelo', 'Haz commit y push', 'Abre el PR', 'Looks good, push it', 'pousse-le', 'pode subir', '推送吧', 'इसे पुश करो'])('sí: %s', (s) => expect(mandaSubir(s)).toBe(true))
  it.each([
    'no lo subas', 'no hagas push', '¿sube solo?', 'no súbelo todavía', 'súbelo cuando te diga que lo apruebo, no lo subas aún', 'mira el parche',
    'Sube el precio del plan Pro a 20 €', 'Sube la foto a Instagram', 'Súbelo a Drive', 'Sube el volumen del vídeo', 'Ya sube el botón un poco más arriba',
    'Vale, sube el informe a Notion', 'Sube los cambios a Notion', 'Arregla el login y súbelo', 'Sube todo a Drive', 'Push it to the left', 'Sube el código postal en el formulario',
    'Súbelo un poco, está muy abajo', 'Súbelo a 20 €', 'Súbelo todo menos el menú', 'sube todo excepto lo del menú', 'sube los cambios salvo el menú', 'Sube los cambios, sin el menú', 'Sube los cambios del footer', 'Sube la rama del login', 'Sube los cambios, todos menos el menú', 'Publica el código de descuento'
  ])('no: %s', (s) => expect(mandaSubir(s)).toBe(false))

  const a = p('1', 'Arreglar el menú (PR 12)')
  const b = p('2', 'Arreglar el pie (PR 13)')
  it('autoriza el que nombra, el único del chat o los dos si lo dice', () => {
    expect(autorizados('súbelo', [a], 'c1')).toEqual({ si: [a], duda: [] })
    expect(autorizados('sube el parche del PR 13', [a, b], 'c1')).toEqual({ si: [b], duda: [] })
    expect(autorizados('Sube los cambios de Arreglar el menu (PR 12)', [a, b], 'otro')).toEqual({ si: [a], duda: [] })
    expect(autorizados('Sube «Arreglar el menú (PR 12)»', [a, b], 'otro')).toEqual({ si: [a], duda: [] })
    expect(autorizados('No subas «Arreglar el menú (PR 12)»', [a, b], 'c1')).toEqual({ si: [], duda: [] })
    for (const s of ['Súbelos', 'Sube los dos', 'Súbelo todo']) expect(autorizados(s, [a, b], 'c1')).toEqual({ si: [a, b], duda: [] })
  })
  it('ante la duda pregunta: nunca se queda sin salida ni adivina', () => {
    expect(autorizados('súbelo', [a, b], 'c1')).toEqual({ si: [], duda: [a, b] })
    expect(autorizados('súbelo', [a], 'otro')).toEqual({ si: [], duda: [a] })
    expect(autorizados('sube el parche del PR 99', [a], 'c1')).toEqual({ si: [], duda: [a] })
    expect(autorizados('Ha quedado bien el menú. Súbelo y sigue con lo demás', [a], 'c1').duda.length + autorizados('Ha quedado bien el menú. Súbelo.', [a], 'c1').duda.length).toBe(2)
    // Deja fuera el menú: sigue parado. Si habla de otra cosa, se pregunta.
    const menu = p('m', 'Arreglar el menú')
    for (const s of ['Sube los cambios, todos menos el menú', 'Súbelo todo salvo el menú', 'Sube todo menos arreglar el menú']) expect(autorizados(s, [menu], 'c1').si).toEqual([])
    expect(autorizados('Sube los cambios del footer', [menu], 'c1')).toEqual({ si: [], duda: [menu] })
    expect(autorizados('Sube arreglar el menú', [menu], 'otro').si).toEqual([menu])
    for (const s of ['Arregla el login y súbelo', 'Arregla el cobro y abre un PR. No hagas merge.', 'Abre el PR 12 y dime qué falla', 'Sube el precio', 'Súbelo un poco, está muy abajo', 'no lo subas', 'Arregla el pie y no lo subas']) expect(autorizados(s, [a], 'c1')).toEqual({ si: [], duda: [] })
  })
})

it('sabe si el permiso es para subir', () => {
  for (const s of ['subir los cambios a GitHub', 'hacer push de la rama', 'ejecutar git merge']) expect(pideSubir(s)).toBe(true)
  for (const s of ['borrar la base de datos', 'instalar dependencias', 'subir la foto a Instagram']) expect(pideSubir(s)).toBe(false)
})

it('las demás tareas saben cuáles son', () => {
  expect(lineasPendientes([])).toEqual([])
  const t = lineasPendientes([p('1', 'Arreglo'), p('2', 'Otro', 'c1', 'negado')]).join('\n')
  expect(t).toContain('- «Arreglo»')
  expect(t).toContain('dijo que no')
})

describe('lo que hay sin subir', () => {
  let dir = ''
  let repo = ''
  const git = (...a: string[]): string => execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim()
  const pon = (f: string, text: string): void => writeFileSync(join(repo, f), text)
  const guarda = (f: string, text: string): string => {
    pon(f, text)
    git('add', f)
    git('commit', '-q', '-m', f)
    return git('rev-parse', 'HEAD')
  }
  const busca = (touched: string[], mas: Partial<Parameters<typeof buscaParche>[0]> = {}) => buscaParche({ dir, touched, desde: Date.now() - 60_000, salida: '', ...mas })
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'parche-'))
    const remoto = join(dir, '.remoto.git')
    execFileSync('git', ['init', '-q', '--bare', remoto])
    repo = join(dir, 'app')
    mkdirSync(repo)
    git('init', '-q', '-b', 'main')
    for (const [k, v] of [['user.email', 'prueba@example.com'], ['user.name', 'Prueba'], ['core.autocrlf', 'false']]) git('config', k, v)
    git('remote', 'add', 'origin', remoto)
    guarda('base.ts', 'base\n')
    git('push', '-q', 'origin', 'main')
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))

  it('encuentra el commit y el contenido, y deja de esperar al subirlo', async () => {
    expect(reposDe(dir, ['app/base.ts'])).toEqual([resolve(repo)])
    expect(await conRemoto([repo])).toEqual([repo])
    expect(await busca(['app/base.ts'])).toBeNull()
    const c = guarda('a.ts', 'a\n')
    const r = await busca(['app/a.ts'])
    expect(r?.marcas).toEqual(expect.arrayContaining([c, git('rev-parse', 'HEAD:a.ts')]))
    expect(await repasaParche(r!.repos, r!.marcas)).not.toBeNull()
    git('push', '-q', 'origin', 'main')
    expect(await repasaParche(r!.repos, r!.marcas)).toBeNull()
    expect(await busca(['app/a.ts'])).toBeNull()
  }, 60_000)

  it('guardado con git stash sigue siendo suyo hasta que se borra', async () => {
    pon('base.ts', 'guardado\n')
    const r = await busca(['app/base.ts'])
    git('stash')
    expect(await repasaParche(r!.repos, r!.marcas, r!.archivos)).not.toBeNull()
    git('stash', 'drop')
    expect(await repasaParche(r!.repos, r!.marcas, r!.archivos)).toBeNull()
  }, 60_000)

  it('un cambio sin commit también, solo si es de la tarea, y se olvida al descartarlo', async () => {
    pon('base.ts', 'cambiado\n')
    expect(await busca(['app/otra.ts'])).toBeNull()
    const r = await busca(['app/base.ts'])
    expect(r?.marcas).toHaveLength(1)
    expect(await repasaParche(r!.repos, r!.marcas)).not.toBeNull()
    // Aunque luego otra tarea lo meta en un commit suyo.
    git('commit', '-q', '-am', 'otro')
    expect(await repasaParche(r!.repos, r!.marcas)).not.toBeNull()
    git('reset', '-q', '--hard', 'HEAD~1')
    expect(await repasaParche(r!.repos, r!.marcas)).toBeNull()
  }, 60_000)

  it('si otra tarea sigue con su archivo, el contenido nuevo tampoco sale', async () => {
    guarda('a.ts', 'antes\n')
    git('push', '-q', 'origin', 'main')
    writeFileSync(join(repo, 'a.ts'), 'negado\n')
    const r = (await busca(['app/a.ts']))!
    writeFileSync(join(repo, 'a.ts'), 'negado\n// comentario\n')
    const nuevo = git('hash-object', 'a.ts')
    expect(r.marcas).not.toContain(nuevo)
    expect(await repasaParche(r.repos, r.marcas, r.archivos)).toContain(nuevo)
    git('checkout', '-q', '--', 'a.ts')
    expect(await repasaParche(r.repos, r.marcas, r.archivos)).toBeNull()
  }, 60_000)

  it('no se apunta los commits de otra tarea', async () => {
    const suyo = guarda('otra.ts', 'otra\n')
    const mio = guarda('mia.ts', 'mia\n')
    const r = await busca(['app/mia.ts'], { ajeno: (c, files) => c === suyo && files.includes('app/otra.ts') })
    expect(r?.marcas).toContain(mio)
    expect(r?.marcas).not.toContain(suyo)
  }, 60_000)
})

describe('frases de la cuarta revisión', () => {
  it.each(['Quiero revisar el código antes del push', 'enséñame el diff antes del PR', 'Prefiero revisar los cambios yo antes de subirlos', 'show me the diff before the push'])('undécima, pide verlo: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(true))
  it.each(['Pasa las pruebas antes del push', 'Revisa el código antes del PR'])('undécima, no pide verlo: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(false))
  it.each(['No lo mandes a GitHub sin preguntarme', 'no quiero que subas nada sin verlo yo antes'])('pide verlo: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(true))
  it.each(['No me mandes el código', 'No envíes nada al cliente sin mi permiso', 'No lo subas sin probarlo a GitHub y ya'])('no es lo mismo: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(false))
  it.each(['cambia el color a verde y súbelo', 'Arréglalo y luego súbelo a GitHub.'])('lo quiere arriba: %s', (s) => expect(subeAlFinal(s)).toBe(true))
  it.each(['arréglalo y súbelo un poco', 'cambia el color', 'arréglalo y no lo subas'])('no manda subir: %s', (s) => expect(subeAlFinal(s)).toBe(false))
})

describe('frases de la quinta revisión', () => {
  it.each(['no subas nada hasta que te dé el ok', 'no subas nada hasta que te dé el sí', 'no lo subas hasta que te dé luz verde', 'espera a que lo revise para subirlo'])('pide verlo: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(true))
  it.each(['Enséñame cómo queda antes de publicarlo en la web'])('no va de GitHub: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(false))
  it.each(['Arregla el pago. No subas nada sin mi permiso.', 'Nunca hagas push sin preguntarme', "Don't push anything without my approval", MARCA_SIN_SUBIR])('vale para lo que siga: %s', (s) => expect(reglaDeSubir(s)).toBe(true))
  it.each(['Enséñame los cambios antes de subirlos', 'No subas nada todavía', 'No me gusta nada el menú', 'Súbelo'])('solo para esto: %s', (s) => expect(reglaDeSubir(s)).toBe(false))
  it.each(['Ya puedes subir los cambios sin preguntarme', 'No me preguntes antes de subirlos', 'Sube los cambios sin preguntar', 'you can push without asking'])('deja de valer: %s', (s) => expect(subirSinPreguntar(s)).toBe(true))
  it.each(['No subas nada sin preguntarme', 'No puedes subir nada sin mi permiso', 'Escribe la ayuda', 'Súbelo'])('sigue valiendo: %s', (s) => expect(subirSinPreguntar(s)).toBe(false))
  it.each(['Arregla el pie y abre un PR', 'Arréglalo y súbelo a GitHub', 'Haz push', 'Sube a GitHub los cambios de «X»'])('manda subir: %s', (s) => expect(mandaSubirAlgo(s)).toBe(true))
  it.each(['Sube el precio a 20 €', 'Escribe la ayuda', 'arréglalo pero no lo subas', 'Súbelo a Drive', 'súbelo todo menos el menú'])('no manda subir: %s', (s) => expect(mandaSubirAlgo(s)).toBe(false))
  it.each(['Tienes permiso', 'Sí, te doy permiso.'])('da permiso: %s', (s) => expect(mandaSubir(s)).toBe(true))
  it.each(['Sí', 'Tienes permiso para borrar la rama', 'No tienes permiso'])('no basta: %s', (s) => expect(mandaSubir(s)).toBe(false))
})

describe('frases de la sexta revisión', () => {
  it.each(['Prohibido hacer push sin permiso', 'Que nadie haga push sin mi permiso', 'Evita hacer push sin preguntarme', 'Has hecho push sin preguntarme', '¿Por qué has hecho push sin preguntarme?', "You can't push without asking me", 'I told you not to push without asking', 'You must not push without permission',
    'Recuerda: está prohibido hacer push sin mi permiso', 'Puedes subir siempre que te dé permiso', '¿Puedes subirlo sin preguntarme?', 'Si pasan las pruebas puedes subirlo sin preguntarme', 'Ayer subiste los cambios sin permiso', 'No quiero que puedas subir los cambios sin preguntarme'])('no levanta la regla: %s', (s) => expect(subirSinPreguntar(s)).toBe(false))
  it.each(['Prohibido hacer push sin permiso', 'Que nadie haga push sin mi permiso', 'Evita hacer push sin preguntarme', "You can't push without asking me", 'You must not push without permission'])('pide verlo: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(true))
  it.each(['No hace falta que me preguntes antes de subir los cambios', 'A partir de ahora, puedes subir los cambios sin preguntarme', 'Vale, ya puedes hacer push siempre'])('la levanta: %s', (s) => expect(subirSinPreguntar(s)).toBe(true))
  it.each(['Está prohibido hacer push', '¿Por qué has hecho push?', 'Nunca abras un PR'])('no manda subir: %s', (s) => expect(mandaSubirAlgo(s)).toBe(false))
})

describe('frases de la séptima revisión', () => {
  it.each(['La foto del producto sale borrosa al subirla, arréglalo.', 'Arregla el error que sale al hacer push.', 'El cliente tiene que poder subirlo desde el móvil.', 'Cuando el cliente sube el código, sale un error', 'El cliente entra, sube el código y falla',
    'Cambia el texto del botón «Subir cambios» por «Guardar»', 'Cambia el texto a "Haz push"', 'Arregla el script de subir los cambios', 'Mira por qué falla al hacer push desde la terminal', 'Arregla el botón de pagar. Solo súbelo cuando yo te diga.', 'El precio está muy bajo, súbelo',
    'Recorta la foto y súbela', 'Abre el PR 12 y arregla lo que dice', 'Subir los cambios tarda mucho, míralo'])('no manda subir: %s', (s) => expect(mandaSubirAlgo(s)).toBe(false))
  it.each(['Arregla el pie, haz commit y haz push', 'El botón está mal, arréglalo y abre un PR', 'Arregla el login y luego súbelo a GitHub', 'Vale, sube el parche', 'Ya puedes subirlo a GitHub', 'Fix the footer and open a PR', 'Sube los cambios a GitHub'])('manda subir: %s', (s) => expect(mandaSubirAlgo(s)).toBe(true))
  it.each(['Solo súbelo cuando yo te diga', 'Súbelo cuando te lo diga', 'Súbelo si te doy el ok', 'No se sube nada sin mi permiso', 'Arregla el pie y déjalo sin subir', 'Arréglalo y déjalo en local'])('pide verlo: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(true))
  it.each(['No publiques nada en Instagram sin mi permiso', 'Arréglalo y súbelo', 'Súbelo cuando puedas'])('no pide verlo: %s', (s) => expect(pideVerAntesDeSubir(s)).toBe(false))
  it('«ya puedes subir sin preguntarme», tal cual', () => expect(subirSinPreguntar('Ya puedes subir sin preguntarme')).toBe(true))
})

describe('frases de la octava revisión', () => {
  it.each(['Primero enséñame los cambios y luego súbelos', 'Arregla el pie, enséñamelo y luego súbelo', 'Enséñame los cambios y después súbelos', 'Primero enséñamelo, luego súbelo', 'Dame los cambios para revisarlos y luego súbelos', 'Enséñamelo y súbelo',
    'Enséñame el resultado antes de hacer el PR', 'Déjamelo ver antes de subirlo', 'Súbelo solo con mi visto bueno', 'No hagas ningún push'])('pide verlo y no lo manda: %s', (s) => {
    expect(pideVerAntesDeSubir(s)).toBe(true)
    expect(mandaSubirAlgo(s)).toBe(false)
  })
  it.each(['Arregla el pie y haz un PR', 'Arregla la pantalla que enseña los precios y sube los cambios'])('sigue siendo una orden: %s', (s) => expect(mandaSubirAlgo(s)).toBe(true))
})

describe('frases de la novena revisión', () => {
  it.each(['Está muy abajo, súbelo.', 'Haz el botón más grande y sube todo el menú.', 'Junta las dos tablas y sube ambos títulos.', 'Pon el logo más pequeño y súbelo.'])('puede ser moverlo: %s', (s) => expect(mandaSubirAlgo(s)).toBe(false))
  it.each(['A partir de ahora sube sin preguntar', 'No hace falta que me preguntes antes de subir'])('levanta la regla: %s', (s) => expect(subirSinPreguntar(s)).toBe(true))
  it('«si me gusta lo subes» pide verlo', () => expect(pideVerAntesDeSubir('Cuando termines me lo enseñas y si me gusta lo subes')).toBe(true))
})
