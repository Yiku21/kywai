import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILTIN_COMMANDS } from './chatCommands'
import { FUNCIONES, FUNCION_CATS, PISTAS, SIGUIENTES, buscarFunciones, funcionDeMensaje, funcionElegida, funcionOwner, siguientesPasos, sugerirFuncion } from './funciones'

const root = join(__dirname, '..', '..')

describe('panel de funciones', () => {
  it('ninguna orden de kywai se queda fuera y no hay funciones repetidas ni inventadas', () => {
    const cmds = FUNCIONES.map((f) => f.command)
    expect(new Set(cmds).size).toBe(cmds.length)
    expect([...cmds].sort()).toEqual(BUILTIN_COMMANDS.map((c) => c.name).sort())
  })

  it('cada categoría tiene funciones y ninguna es de marketing', () => {
    for (const no of ['video', 'imagen', 'radar', 'musica', 'sonido', 'avatar']) expect(FUNCIONES.some((f) => f.command === no), no).toBe(false)
    for (const c of FUNCION_CATS) expect(FUNCIONES.some((f) => f.cat === c.id), c.id).toBe(true)
  })

  it('las funciones empiezan por la categoría de web y apps', () => {
    expect(FUNCIONES[0].cat).toBe('web')
    expect(FUNCION_CATS.map((c) => c.id)).toEqual(['web', 'mas'])
  })

  it('busca sin acentos, por nombre, frase u otras formas', () => {
    expect(buscarFunciones('landing', null).map((f) => f.command)).toContain('diseno')
    expect(buscarFunciones('powerpoint', null).map((f) => f.command)).toContain('presentacion')
    expect(buscarFunciones('precio', 'mas').map((f) => f.command)).toContain('vigilar')
    expect(buscarFunciones('', 'web').every((f) => f.cat === 'web')).toBe(true)
    expect(buscarFunciones('zzzz nada', null)).toEqual([])
  })

  it('el dueño es el especialista de la persona, o nadie (Agente kywai)', () => {
    const agents = [{ id: 'kywai', specialty: undefined }, { id: 'leo-mercado', specialty: { id: 'mercado', engine: 'claude' } }]
    // Un especialista antiguo solo hace la función que lo nombra; las de ahora no nombran ninguno.
    expect(funcionOwner({ command: 'vigilar', cat: 'mas', title: 'x', blurb: 'y', specialist: 'mercado' }, agents)?.id).toBe('leo-mercado')
    expect(funcionOwner(FUNCIONES.find((f) => f.command === 'vigilar')!, agents)).toBeNull()
    expect(funcionOwner(FUNCIONES.find((f) => f.command === 'juego')!, agents)).toBeNull()
  })

  it('reconoce una función ya elegida en el cuadro', () => {
    expect(funcionElegida('/diseno landing')).toMatchObject({ funcion: { command: 'diseno' }, prefix: '/diseno ' })
    expect(funcionElegida('/vigilar web')).toMatchObject({ funcion: { command: 'vigilar' }, prefix: '/vigilar ' })
    expect(funcionElegida('/diseno')).toBeNull()
    expect(funcionElegida('/video un perro')).toBeNull()
    expect(funcionElegida('/plantilla-mia hola')).toBeNull()
    expect(funcionElegida('hola /vigilar ')).toBeNull()
  })

  // Lo de kywai Cloud y el móvil no está en la copia pública (scripts/abierto): sin nube/, no se prueba.
  it.runIf(existsSync('nube'))('Órbita y el iPhone tienen las mismas funciones, categorías y especialistas', () => {
    const want = FUNCIONES.map((f) => `${f.command}|${f.cat}|${f.specialist ?? ''}`)
    const kt = readFileSync(join(root, 'android/app/src/main/kotlin/com/aicowork/remote/ui/orbita/Funciones.kt'), 'utf8')
    const kotlin = [...kt.matchAll(/F\("([^"]+)", Cat\.(\w+), t\("[^"]*"\), t\("[^"]*"\)(?:, "([^"]*)")?\)/g)].map((m) => `${m[1]}|${m[2].toLowerCase()}|${m[3] ?? ''}`)
    expect(kotlin).toEqual(want)
    const sw = readFileSync(join(root, 'ios/KywaiCore/Sources/KywaiCore/Funciones.swift'), 'utf8')
    const swift = [...sw.matchAll(/F\("([^"]+)", \.(\w+), "[^"]*", "[^"]*"(?:, "([^"]*)")?\)/g)].map((m) => `${m[1]}|${m[2]}|${m[3] ?? ''}`)
    expect(swift).toEqual(want)
  })
})

describe('fase 2: el especialista sale solo y los siguientes pasos', () => {
  const cmd = (text: string): string | null => sugerirFuncion(text)?.command ?? null

  it('sugiere la función que encaja con lo escrito, con o sin acentos', () => {
    expect(cmd('Hazme una landing para mi cafetería')).toBe('diseno')
    expect(cmd('Prepara las diapositivas del lunes')).toBe('presentacion')
    expect(cmd('Hazme un vídeo de mi cafetería')).toBeNull()
    expect(cmd('avísame si cambia el precio de mi competencia')).toBe('vigilar')
  })

  it('gana la pista más larga y no sugiere nada si no encaja o es una orden', () => {
    expect(cmd('hazme una pagina web de mi perro')).toBe('diseno')
    expect(cmd('hola, ¿qué tal?')).toBeNull()
    expect(cmd('/diseno una landing')).toBeNull()
    expect(cmd('@Sofi publica')).toBeNull()
    expect(cmd('seo')).toBeNull()
    expect(cmd('preseo de algo')).toBeNull()
  })

  it('las pistas y los pasos apuntan a funciones que existen', () => {
    const cmds = new Set(FUNCIONES.map((f) => f.command))
    for (const [c, pistas] of Object.entries(PISTAS)) {
      expect(cmds.has(c), c).toBe(true)
      for (const p of pistas) expect(p, c).toMatch(/^[a-z0-9ñ ]+$/)
    }
    for (const [c, next] of Object.entries(SIGUIENTES)) for (const n of [c, ...next]) expect(cmds.has(n), n).toBe(true)
  })

  it('reconoce la función de un mensaje enviado', () => {
    expect(funcionDeMensaje('/diseno una landing')?.command).toBe('diseno')
    expect(funcionDeMensaje('/uso')?.command).toBe('uso')
    expect(funcionDeMensaje('un perro')).toBeNull()
  })

  it.runIf(existsSync('nube'))('Órbita y el iPhone tienen las mismas pistas y los mismos siguientes pasos', () => {
    const want = (o: Readonly<Record<string, readonly string[]>>) => Object.entries(o).map(([k, v]) => `${k}=${v.join('|')}`)
    const block = (src: string, start: RegExp, end: string) => {
      const i = src.search(start)
      return src.slice(i, src.indexOf(end, i))
    }
    const entries = (txt: string, re: RegExp) => [...txt.matchAll(re)].map((m) => `${m[1]}=${[...m[2].matchAll(/"([^"]*)"/g)].map((x) => x[1]).join('|')}`)
    const kt = readFileSync(join(root, 'android/app/src/main/kotlin/com/aicowork/remote/ui/orbita/Funciones.kt'), 'utf8')
    const ktRe = /"([^"]+)" to listOf\(([^)]*)\)/g
    expect(entries(block(kt, /val PISTAS/, '\n    )'), ktRe)).toEqual(want(PISTAS))
    expect(entries(block(kt, /val SIGUIENTES/, '\n    )'), ktRe)).toEqual(want(SIGUIENTES))
    const sw = readFileSync(join(root, 'ios/KywaiCore/Sources/KywaiCore/Funciones.swift'), 'utf8')
    const swRe = /"([^"]+)": \[([^\]]*)\]/g
    expect(entries(block(sw, /static let pistas/, '\n    ]'), swRe)).toEqual(want(PISTAS))
    expect(entries(block(sw, /static let siguientes/, '\n    ]'), swRe)).toEqual(want(SIGUIENTES))
  })

  it('ofrece siguientes pasos solo cuando ya hay respuesta y nadie trabaja', () => {
    const u = (text: string) => ({ author: { type: 'user' }, text })
    const a = (text: string, streaming = false) => ({ author: { type: 'agent' }, text, streaming })
    expect(siguientesPasos([u('/diseno una landing'), a('Listo')], false)?.next.map((f) => f.command)).toEqual(['seguridad'])
    expect(siguientesPasos([u('/diseno una landing'), a('Listo')], true)).toBeNull()
    expect(siguientesPasos([u('/diseno una landing')], false)).toBeNull()
    expect(siguientesPasos([u('/diseno una landing'), a('Voy', true)], false)).toBeNull()
    expect(siguientesPasos([u('/diseno una landing'), a('Listo'), u('gracias'), a('De nada')], false)).toBeNull()
    expect(siguientesPasos([u('/uso'), a('Te queda…')], false)).toBeNull()
  })
})

describe('iPhone: las que se hacen nada más elegirlas', () => {
  it.runIf(existsSync('nube'))('son las órdenes sin nada detrás', () => {
    const sw = readFileSync(join(root, 'ios/KywaiCore/Sources/KywaiCore/Funciones.swift'), 'utf8')
    const runs = [...(/static let runs: Set<String> = \[([^\]]*)\]/.exec(sw)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort()
    expect(runs).toEqual(BUILTIN_COMMANDS.filter((c) => !c.args).map((c) => c.name).sort())
  })
})
