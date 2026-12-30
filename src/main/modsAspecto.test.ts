// Mods que cambian sonidos, el aspecto (hoja de estilo) y que traen código propio con permiso (7 dic).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanModCss } from '@shared/extensions'
import { allowModScript, initMods, installModFolder, listMods, modScriptResponse, modSound, modStyle, parseManifest, setModEnabled } from './mods'

let root = ''

function mod(dir: string, manifest: object, files: Record<string, string | Buffer> = {}): string {
  const d = join(root, 'src', dir)
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'kywai-mod.json'), JSON.stringify(manifest))
  for (const [k, v] of Object.entries(files)) writeFileSync(join(d, k), v)
  return d
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kywai-mods-aspecto-'))
  initMods(join(root, 'data'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('sonidos de los mods', () => {
  it('«ajajajaj» al llegar un mensaje: un mod de solo sonidos se instala', () => {
    installModFolder(mod('risa', { name: 'risa', title: 'Risa', sounds: [{ on: 'message', say: '  ajajajaj  ' }, { on: 'message', say: 'otra' }] }))
    expect(listMods()[0].sounds).toEqual([{ on: 'message', say: 'ajajajaj' }])
    expect(modSound('risa', 'message')).toBeNull()
  })

  it('valida el aviso y el audio', () => {
    const has = (rel: string): boolean => rel === 'risa.mp3'
    expect(() => parseManifest(JSON.stringify({ name: 'a', sounds: [{ on: 'siempre', say: 'x' }] }), has)).toThrow(/on/)
    expect(() => parseManifest(JSON.stringify({ name: 'a', sounds: [{ on: 'message' }] }), has)).toThrow(/say/)
    expect(() => parseManifest(JSON.stringify({ name: 'a', sounds: [{ on: 'message', file: 'otra.mp3' }] }), has)).toThrow(/audio/)
    expect(() => parseManifest(JSON.stringify({ name: 'a', sounds: [{ on: 'message', file: '../risa.mp3' }] }), has)).toThrow(/audio/)
    expect(parseManifest(JSON.stringify({ name: 'a', sounds: [{ on: 'taskComplete', file: './risa.mp3' }] }), has).sounds).toEqual([{ on: 'taskComplete', file: 'risa.mp3' }])
  })

  it('el audio llega como data: solo con el mod encendido, y uno de más de 1 MB no se instala', () => {
    installModFolder(mod('audio', { name: 'audio', sounds: [{ on: 'message', file: 'a.mp3' }] }, { 'a.mp3': Buffer.from('ID3hola') }))
    expect(modSound('audio', 'message')).toBe(`data:audio/mpeg;base64,${Buffer.from('ID3hola').toString('base64')}`)
    setModEnabled('audio', false)
    expect(modSound('audio', 'message')).toBeNull()
    expect(() => installModFolder(mod('grande', { name: 'grande', sounds: [{ on: 'message', file: 'g.wav' }] }, { 'g.wav': Buffer.alloc(1024 * 1024 + 1) }))).toThrow(/1 MB/)
  })
})

describe('aspecto de los mods', () => {
  it('la hoja de estilo no puede salir a internet', () => {
    const css = cleanModCss('@import url(https://x.com/a.css);\nbody{background:url("https://x.com/p?d=1") , url(data:image/png;base64,AA);font-family:"x"}\na{background-image:image-set("https://x.com/i.png" 1x)}\nb{background:u\\72l(https://x.com)}')
    expect(css).not.toMatch(/x\.com\/a\.css|@import/)
    expect(css).toContain('url(data:image/png;base64,AA)')
    expect(css).not.toMatch(/url\(\s*["']?https/)
    expect(css).not.toMatch(/image-set\(/)
    expect(css).not.toContain('\\')
  })

  it('un mod de solo estilo se instala y su hoja se sirve limpia mientras está encendido', () => {
    installModFolder(mod('redondo', { name: 'redondo', style: 'estilo.css' }, { 'estilo.css': 'button{border-radius:99px;background:url(http://malo)}' }))
    expect(listMods()[0].style).toBe('estilo.css')
    expect(modStyle('redondo')).toBe('button{border-radius:99px;background:none}')
    setModEnabled('redondo', false)
    expect(modStyle('redondo')).toBeNull()
    expect(() => parseManifest(JSON.stringify({ name: 'a', style: 'falta.css' }), () => false)).toThrow(/css/)
  })
})

describe('código de los mods', () => {
  it('no corre sin permiso, y el permiso caduca si el código cambia', () => {
    const dir = mod('auto', { name: 'auto', script: 'mod.js' }, { 'mod.js': 'kywai.decir("hola")' })
    installModFolder(dir)
    let m = listMods()[0]
    expect(m.script).toBe('mod.js')
    expect(m.scriptAllowed).toBe(false)
    expect(m.scriptPreview).toBe('kywai.decir("hola")')
    expect(modScriptResponse('auto.js').status).toBe(404)
    m = allowModScript('auto', true)[0]
    expect(m.scriptAllowed).toBe(true)
    const r = modScriptResponse(`auto.js?v=${m.scriptHash}`)
    expect(r.status).toBe(200)
    expect(r.body).toBe('kywai.decir("hola")')
    expect(r.headers['Content-Type']).toMatch(/javascript/)
    // Reinstalar el mismo código guarda el permiso; cambiarlo lo quita.
    installModFolder(dir)
    expect(listMods()[0].scriptAllowed).toBe(true)
    writeFileSync(join(dir, 'mod.js'), 'kywai.decir("adiós")')
    installModFolder(dir)
    expect(listMods()[0].scriptAllowed).toBe(false)
    expect(modScriptResponse('auto.js').status).toBe(404)
  })

  it('apagado no se sirve, y los nombres raros tampoco', () => {
    installModFolder(mod('auto', { name: 'auto', script: 'mod.js' }, { 'mod.js': '1' }))
    allowModScript('auto', true)
    setModEnabled('auto', false)
    expect(modScriptResponse('auto.js').status).toBe(404)
    expect(modScriptResponse('..%2Fmods.json').status).toBe(404)
    expect(() => parseManifest(JSON.stringify({ name: 'a', script: 'mod.txt' }), () => true)).toThrow(/js/)
  })
})

describe('mods de ejemplo', () => {
  it('risa, estilo-redondo y contador-mensajes se instalan', () => {
    for (const n of ['risa', 'estilo-redondo', 'contador-mensajes']) installModFolder(join(__dirname, '..', '..', 'docs', 'mods', n))
    const mods = listMods()
    expect(mods.find((m) => m.name === 'risa')?.sounds).toEqual([{ on: 'message', say: 'ajajajaj' }])
    expect(modStyle('estilo-redondo')).toContain('border-radius')
    expect(mods.find((m) => m.name === 'contador-mensajes')?.scriptAllowed).toBe(false)
  })
})
