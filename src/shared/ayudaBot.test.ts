import { describe, expect, it } from 'vitest'
import { AYUDA_FUNCIONES, tx } from './ayuda'
import { BUILTIN_COMMANDS } from './chatCommands'
import { buscarAyuda, palabrasClave, promptAyuda, respuestaLocal } from './ayudaBot'
import { LANGS } from './i18n'

describe('el robot de kywai: búsqueda en la base de conocimiento', () => {
  it('cada función se encuentra por su propio título, en todos los idiomas', () => {
    for (const { id: lang } of LANGS) {
      for (const f of AYUDA_FUNCIONES) {
        const ids = buscarAyuda(tx(f.titulo, lang), lang, (s) => s, 5).map((h) => h.id)
        expect(ids, `${lang}: ${f.id}`).toContain(f.id)
      }
    }
  })

  it('entiende las dudas de siempre', () => {
    const primero = (q: string, lang: 'es' | 'en' = 'es') => buscarAyuda(q, lang)[0]
    expect(primero('¿Cómo hablo con kywai por voz?')).toMatchObject({ tipo: 'funcion', id: 'voz' })
    expect(primero('como conecto telegram')).toMatchObject({ tipo: 'funcion', id: 'mensajeria' })
    expect(primero('tengo dos cuentas de Claude')).toMatchObject({ tipo: 'funcion', id: 'multicuenta' })
    expect(primero('como agrego amigos')).toMatchObject({ tipo: 'funcion', id: 'amigos' })
    expect(primero('can I control my PC from the cloud?', 'en')).toMatchObject({ tipo: 'funcion', id: 'pc' })
  })

  it('una orden «/» escrita con su nombre (o un alias) sale la primera', () => {
    expect(buscarAyuda('/presentacion', 'es')[0]).toMatchObject({ tipo: 'orden', id: 'presentacion' })
    expect(buscarAyuda('para qué sirve /diapositivas', 'es')[0]).toMatchObject({ tipo: 'orden', id: 'presentacion' })
    for (const c of BUILTIN_COMMANDS) expect(buscarAyuda(`/${c.name}`, 'es').some((h) => h.tipo === 'orden' && h.id === c.name), c.name).toBe(true)
  })

  it('lo que no tiene que ver con kywai no devuelve nada', () => {
    expect(buscarAyuda('mi gato es naranja', 'es')).toEqual([])
    expect(buscarAyuda('', 'es')).toEqual([])
  })

  it('las palabras sueltas y los saludos no cuentan; el chino se parte en pares', () => {
    expect(palabrasClave('hola, ¿cómo estás?')).not.toContain('hola')
    expect(palabrasClave('怎么用语音对话')).toEqual(expect.arrayContaining(['语音', '音对', '对话']))
  })
})

describe('el robot de kywai: respuesta de la propia base', () => {
  it('contesta con el apartado, sus pasos y lo relacionado', () => {
    const r = respuestaLocal('¿Cómo hablo con kywai por voz?', 'es')
    expect(r).toContain('**Hablar en tiempo real**')
    expect(r).toMatch(/\n1\. /)
    expect(r).toContain('También te puede servir')
  })

  it('para una orden da su sintaxis y descripción', () => {
    const r = respuestaLocal('/presentacion', 'es')
    expect(r).toContain('`/presentacion')
  })

  it('sin coincidencias lo dice con sinceridad, y a un saludo le pide la duda', () => {
    expect(respuestaLocal('mi gato es naranja', 'es')).toContain('No encuentro nada')
    expect(respuestaLocal('hola', 'es')).toContain('Soy el robot de kywai')
  })

  it('contesta en el idioma pedido', () => {
    const voz = AYUDA_FUNCIONES.find((f) => f.id === 'voz')!
    expect(respuestaLocal('how do I talk to kywai by voice?', 'en')).toContain(`**${tx(voz.titulo, 'en')}**`)
    expect(respuestaLocal('gato', 'fr')).toContain('Je ne trouve rien')
    expect(respuestaLocal('我的猫咪是橙色的', 'zh')).toContain('没有找到')
    expect(respuestaLocal('怎么用语音和 kywai 对话', 'zh')).toContain('**实时语音对话**')
  })
})

describe('el robot de kywai: el encargo para quien coordina', () => {
  it('lleva las reglas, el índice de todas las funciones, lo más parecido y la pregunta', () => {
    const p = promptAyuda('¿Cómo conecto Telegram?', [], 'es')
    expect(p).toContain('SOLO con la base de conocimiento')
    for (const f of AYUDA_FUNCIONES) expect(p).toContain(tx(f.titulo, 'es'))
    expect(p).toContain('## Lo más parecido a la pregunta')
    expect(p).toContain('Telegram, WhatsApp, Slack y Teams')
    expect(p.trimEnd().endsWith('¿Cómo conecto Telegram?')).toBe(true)
  })

  it('pide contestar en el idioma del usuario y no inventar', () => {
    expect(promptAyuda('hi', [], 'fr')).toContain('responde en Français')
    expect(promptAyuda('hi', [], 'es')).toContain('nunca inventes')
  })

  it('suma el historial (los últimos turnos) y los extractos del manual', () => {
    const turnos = Array.from({ length: 10 }, (_, i) => ({ quien: i % 2 ? ('robot' as const) : ('usuario' as const), texto: `turno ${i}` }))
    const p = promptAyuda('¿y en el móvil?', turnos, 'es', ['## Extractos del manual', 'Órbita es la app del móvil'])
    expect(p).toContain('Usuario: turno 8')
    expect(p).not.toContain('turno 3')
    expect(p).toContain('Órbita es la app del móvil')
  })
})
