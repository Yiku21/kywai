import { parseSecretCommand } from './chatCommands'
import { describe, expect, it } from 'vitest'
import { BUILTIN_COMMANDS, commandSuggestions, isKywaiOrder, PRIMER_PLANO, rememberInput, REMEMBER_COMMAND, visibleCommands } from './chatCommands'

describe('lista del «/»', () => {
  const templates = [
    { id: 't1', command: 'revisar-pr', name: 'Revisar PR', icon: '🔍' },
    { id: 't2', command: 'rutina', name: 'Choca con kywai' }
  ]
  const mods = [{ name: 'traducir', description: 'Traduce al inglés', mod: 'Traductor' }]

  it('con «/» sola salen todas: primero arreglar y seguridad, luego el resto de kywai, luego plantillas y mods', () => {
    const all = commandSuggestions('', { templates, mods })
    const rest = BUILTIN_COMMANDS.map((c) => c.name).filter((n) => !PRIMER_PLANO.includes(n))
    expect(all.map((c) => c.command)).toEqual([...PRIMER_PLANO, ...rest, 'revisar-pr', 'traducir'])
    expect(all.slice(0, 3).map((c) => c.command)).toEqual(['arreglar', 'seguridad', 'sprite'])
    expect(all.every((c) => c.description.length > 0)).toBe(true)
  })

  it('filtra por lo escrito y entiende los otros nombres', () => {
    expect(commandSuggestions('vi').map((c) => c.command)).toEqual(['videojuego', 'vigilar'])
    expect(commandSuggestions('rad')).toEqual([])
    expect(commandSuggestions('model').map((c) => c.command)).toEqual(['model'])
    expect(commandSuggestions('usa').map((c) => c.command)).toEqual(['usage'])
    expect(commandSuggestions('re', { templates }).map((c) => c.command)).toEqual(['repasar-habilidades', 'recuerda', 'revisar-pr'])
  })

  it('las que no llevan nada detrás se hacen al elegirlas', () => {
    const by = Object.fromEntries(commandSuggestions('').map((c) => [c.command, c]))
    expect(by.model.runs).toBe(true)
    expect(by.uso.runs).toBe(true)
    expect(by.juego.runs).toBe(false)
    expect(by.juego.args).toBe('[móvil] de qué va')
  })

  it('no se esconde nada: los juegos, el 3D o explorar siguen en la lista, detrás de arreglar y seguridad', () => {
    const shown = commandSuggestions('').map((c) => c.command)
    for (const n of ['sprite', 'imprimir3d', 'juego', 'manual', 'extension', 'consejo', 'explorar', 'ordenar-app']) {
      expect(shown).toContain(n)
      expect(shown.indexOf(n)).toBeGreaterThan(shown.indexOf('seguridad'))
    }
    expect(isKywaiOrder('/juego de naves')).toBe(true)
    expect(visibleCommands().length).toBe(BUILTIN_COMMANDS.length)
    for (const n of PRIMER_PLANO) expect(BUILTIN_COMMANDS.some((c) => c.name === n), n).toBe(true)
  })

  it('una plantilla con el nombre de una orden de kywai no sale', () => {
    expect(commandSuggestions('rut', { templates }).map((c) => c.kind)).toEqual(['builtin'])
  })
})

describe('«/recuerda»', () => {
  it('reconoce la orden y el tipo de dato', () => {
    const m = REMEMBER_COMMAND.exec('/recuerda decisión: usar MIT')
    expect(m && rememberInput(m[2])).toEqual({ kind: 'decision', text: 'usar MIT' })
    expect(rememberInput('el servidor es el Mac mini')).toEqual({ kind: 'fact', text: 'el servidor es el Mac mini' })
    expect(rememberInput('descartado: Vercel, no deja WebSockets')).toEqual({ kind: 'ruled_out', text: 'Vercel, no deja WebSockets' })
  })
})

describe('«/secreto»', () => {
  it('saca nombre y valor de las formas habituales', () => {
    expect(parseSecretCommand('/secreto ghl-pit pit-1234-abcd')).toEqual({ name: 'GHL_PIT', value: 'pit-1234-abcd' })
    expect(parseSecretCommand('/secreto GHL_PIT = pit-1234')).toEqual({ name: 'GHL_PIT', value: 'pit-1234' })
    expect(parseSecretCommand('/secret API_KEY: sk 12 34')).toEqual({ name: 'API_KEY', value: 'sk 12 34' })
    expect(parseSecretCommand('/secreto CRED {"a":\n1}')).toEqual({ name: 'CRED', value: '{"a":\n1}' })
  })
  it('sola abre la pestaña y sin valor explica cómo', () => {
    expect(parseSecretCommand('/secreto')).toBeNull()
    expect(parseSecretCommand('/secretos  ')).toBeNull()
    expect(parseSecretCommand('/secreto GHL_PIT')).toEqual({ error: expect.stringContaining('/secreto GHL_PIT') })
    expect(parseSecretCommand('hola /secreto X y')).toBeNull()
    expect(parseSecretCommand('/secretaria algo')).toBeNull()
  })
})

describe('orden de kywai (firma «kywai · con …»)', () => {
  it('«/presentacion», «/seguridad» y «/juego» son órdenes de kywai; las de vídeo y redes ya no', () => {
    expect(isKywaiOrder('/presentacion plan de ventas')).toBe(true)
    expect(isKywaiOrder('  /seguridad el login')).toBe(true)
    expect(isKywaiOrder('/juego de naves')).toBe(true)
    expect(isKywaiOrder('/video un gato astronauta')).toBe(false)
    expect(isKywaiOrder('/radar nicho')).toBe(false)
  })
  it('«/directo», un texto normal o una orden que no existe no lo son', () => {
    expect(isKywaiOrder('/directo Claude hola')).toBe(false)
    expect(isKywaiOrder('/dm Claude hola')).toBe(false)
    expect(isKywaiOrder('hazme un vídeo')).toBe(false)
    expect(isKywaiOrder('/ordenquenoexiste algo')).toBe(false)
  })
})
