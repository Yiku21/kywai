import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isKywaiCommand } from '@shared/chatCommands'
import { modBuildFinished, modCreatePrompt, modSlug, parseModCreateRequest, trackModBuild } from './modCreator'
import { initMods, listMods, modData, removeMod, setModData } from './mods'

let root = ''
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kywai-modcreator-'))
  initMods(join(root, 'data'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('/extension', () => {
  it('solo reconoce la orden y sus nombres cortos', () => {
    expect(parseModCreateRequest('hazme una extensión')).toBeNull()
    expect(parseModCreateRequest('/extensiones')).toBeNull()
    expect(parseModCreateRequest('/extension')).toEqual({ what: '' })
    expect(parseModCreateRequest('/extensión un muro de notas')?.what).toBe('un muro de notas')
    expect(parseModCreateRequest('/crea-mod: contador de horas')?.what).toBe('contador de horas')
    expect(isKywaiCommand('/extension algo')).toBe(true)
    // Con palabras: solo si dice «mod» (una «extensión de Chrome» es otra cosa).
    expect(parseModCreateRequest('creame un mod para que cuando me llegue un mensaje diga ajajajaj')?.what).toBe('para que cuando me llegue un mensaje diga ajajajaj')
    expect(parseModCreateRequest('Hazme un mod que me permita cambiar la app de tema')?.what).toBe('que me permita cambiar la app de tema')
    expect(parseModCreateRequest('make me a mod that plays a laugh')?.what).toBe('that plays a laugh')
    expect(parseModCreateRequest('crea una extensión de kywai con un contador')?.what).toBe('con un contador')
    expect(parseModCreateRequest('crea una extensión de Chrome')).toBeNull()
    expect(parseModCreateRequest('crea un modelo 3d')).toBeNull()
    expect(parseModCreateRequest('quiero un modo oscuro')).toBeNull()
    expect(modSlug('para que cuando me llegue un mensaje diga ajajajaj')).toBe('cuando-me-llegue-un-mensaje')
    expect(isKywaiCommand('/crea-extension algo')).toBe(true)
  })

  it('nombra el mod con la frase y no pisa uno instalado', () => {
    expect(modSlug('Un muro de notas de colores')).toBe('muro-de-notas-de-colores')
    expect(modSlug('Hazme un contador')).toBe('contador')
    expect(modSlug('¡!')).toBe('extension')
    expect(modSlug('muro de notas', ['muro-de-notas', 'muro-de-notas-2'])).toBe('muro-de-notas-3')
  })

  it('el encargo fija el nombre, sin hooks ni red, y guarda a través de kywai', () => {
    const p = modCreatePrompt({ what: 'un muro de notas' }, { name: 'muro-de-notas', dir: 'extensiones/muro-de-notas', lang: 'español', attachments: [] })
    expect(p).toContain('"name": "muro-de-notas"')
    expect(p).toContain('extensiones/muro-de-notas/')
    expect(p).toContain('"hooks" vacío')
    expect(p).toContain('Nunca "network"')
    expect(p).toContain('{kywai: "save"')
    expect(p).toContain('en español')
  })

  it('al terminar instala el mod con el nombre que se le dio y dice su panel', () => {
    const dir = join(root, 'proyecto', 'extensiones', 'muro-de-notas')
    mkdirSync(dir, { recursive: true })
    writeFileSync(
      join(dir, 'kywai-mod.json'),
      JSON.stringify({ name: 'otro-nombre', title: 'Muro de notas', description: 'Notas', panels: [{ id: 'principal', title: 'Muro', file: 'panel.html' }], commands: [], hooks: [], permissions: [] })
    )
    writeFileSync(join(dir, 'panel.html'), '<p>hola</p>')
    trackModBuild('r1', { projectId: 'p', dir, name: 'muro-de-notas' })
    expect(modBuildFinished('r1')).toEqual({ name: 'muro-de-notas', title: 'Muro de notas', panel: 'principal' })
    expect(listMods().map((m) => m.name)).toEqual(['muro-de-notas'])
    expect(JSON.parse(readFileSync(join(dir, 'kywai-mod.json'), 'utf8')).name).toBe('muro-de-notas')
    expect(modBuildFinished('r1')).toBeNull()
  })

  it('si el agente no dejó el manifiesto, no instala nada', () => {
    const dir = join(root, 'vacio')
    mkdirSync(dir)
    trackModBuild('r2', { projectId: 'p', dir, name: 'vacio' })
    expect(modBuildFinished('r2')).toEqual({ error: 'missing' })
    expect(listMods()).toEqual([])
  })

  it('los paneles guardan sus datos en kywai (no tienen localStorage)', () => {
    const dir = join(root, 'm')
    mkdirSync(dir)
    writeFileSync(join(dir, 'kywai-mod.json'), JSON.stringify({ name: 'm', title: 'M', description: '', panels: [{ id: 'a', title: 'A', file: 'p.html' }] }))
    writeFileSync(join(dir, 'p.html'), 'x')
    trackModBuild('r3', { projectId: 'p', dir, name: 'm' })
    modBuildFinished('r3')
    expect(modData('m')).toBeNull()
    setModData('m', JSON.stringify({ notas: ['hola'] }))
    expect(JSON.parse(modData('m')!)).toEqual({ notas: ['hola'] })
    expect(() => setModData('m', 'no es json')).toThrow()
    expect(() => setModData('otro', '{}')).toThrow()
    expect(() => setModData('m', 'x'.repeat(2 * 1024 * 1024 + 1))).toThrow()
    removeMod('m')
    expect(() => modData('m')).toThrow()
  })
})
