import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanSecretName, ProjectSecrets, secretsPromptNote } from './projectSecrets'
import { liveRead } from './liveRead'
import { withSecretValues } from './coworkMcp'
import type { KeyCipher } from './secrets'
import type { ChatMessage } from '@shared/types'

let dir: string
const reverse = (s: string): string => [...s].reverse().join('')
const cipher: KeyCipher = { available: () => true, encrypt: (p) => `enc:${reverse(p)}`, decrypt: (s) => (s.startsWith('enc:') ? reverse(s.slice(4)) : null) }
const PIT = 'pit-1a2b3c4d-5e6f-7a8b-9c0d-112233445566'

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cowork-secretos-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('secretos del proyecto', () => {
  it('se guardan cifrados y la lista nunca trae el valor', () => {
    const file = join(dir, 's.json')
    const s = new ProjectSecrets(file, cipher)
    const list = s.set('p1', { name: 'ghl pit', value: `  ${PIT}\n`, note: 'Token de GHL, solo lectura' })
    expect(list).toEqual([{ name: 'GHL_PIT', note: 'Token de GHL, solo lectura', updatedAt: expect.any(Number) }])
    expect(JSON.stringify(list)).not.toContain(PIT)
    expect(readFileSync(file, 'utf8')).not.toContain(PIT)
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(s.env('p1')).toEqual({ GHL_PIT: PIT })
    // Cada proyecto tiene los suyos.
    expect(s.env('p2')).toEqual({})
    expect(new ProjectSecrets(file, cipher).env('p1')).toEqual({ GHL_PIT: PIT })
  })

  it('si el equipo no puede cifrar, no guarda el secreto (nunca en claro)', () => {
    const file = join(dir, 's.json')
    const plain: KeyCipher = { available: () => false, encrypt: (p) => p, decrypt: (v) => v }
    const s = new ProjectSecrets(file, plain)
    expect(() => s.set('p1', { name: 'GHL_PIT', value: PIT })).toThrow(/no puede cifrar/)
    expect(existsSync(file)).toBe(false)
  })

  it('cifra lo que una versión anterior guardó en claro', () => {
    const file = join(dir, 's.json')
    writeFileSync(file, JSON.stringify({ p1: { GHL_PIT: { value: PIT, encrypted: false, updatedAt: 1 } } }))
    const s = new ProjectSecrets(file, cipher)
    expect(s.env('p1')).toEqual({ GHL_PIT: PIT })
    expect(readFileSync(file, 'utf8')).not.toContain(PIT)
    expect(new ProjectSecrets(file, cipher).env('p1')).toEqual({ GHL_PIT: PIT })
  })

  it('cambiar la nota o el nombre sin volver a pegar el valor lo conserva', () => {
    const s = new ProjectSecrets(join(dir, 's.json'), cipher)
    s.set('p1', { name: 'GHL_PIT', value: PIT })
    s.set('p1', { name: 'GHL_TOKEN', previous: 'GHL_PIT', note: 'nuevo nombre' })
    expect(s.list('p1').map((x) => x.name)).toEqual(['GHL_TOKEN'])
    expect(s.env('p1')).toEqual({ GHL_TOKEN: PIT })
    expect(() => s.set('p1', { name: 'OTRO' })).toThrow(/valor/)
  })

  it('un secreto «solo para una web» no va al entorno del agente', () => {
    const s = new ProjectSecrets(join(dir, 's.json'), cipher)
    s.set('p1', { name: 'OPENAI', value: 'sk-1234567890', host: 'https://API.openai.com/v1/models' })
    s.set('p1', { name: 'GHL_PIT', value: PIT })
    expect(s.list('p1').find((x) => x.name === 'OPENAI')?.host).toBe('api.openai.com')
    expect(s.env('p1')).toEqual({ GHL_PIT: PIT })
    expect(s.bound('p1')).toEqual({ OPENAI: { value: 'sk-1234567890', host: 'api.openai.com' } })
    expect(s.redact('sk-1234567890')).toBe('[secreto OPENAI]')
    // Cambiar la nota conserva la web; vaciarla la quita.
    s.set('p1', { name: 'OPENAI', note: 'x' })
    expect(s.bound('p1').OPENAI?.host).toBe('api.openai.com')
    s.set('p1', { name: 'OPENAI', host: '' })
    expect(s.bound('p1')).toEqual({})
    expect(s.env('p1').OPENAI).toBe('sk-1234567890')
    expect(() => s.set('p1', { name: 'OPENAI', host: 'no es una web' })).toThrow(/api.openai.com/)
    expect(secretsPromptNote([], { OPENAI: 'api.openai.com' })).toContain('peticion_api')
  })

  it('«Todas las tareas» se guarda, se conserva al cambiar la nota y nunca va con una web', () => {
    const s = new ProjectSecrets(join(dir, 's.json'), cipher)
    s.set('p1', { name: 'GHL_PIT', value: PIT, always: true })
    expect(s.alwaysNames('p1')).toEqual(['GHL_PIT'])
    expect(s.set('p1', { name: 'GHL_PIT', note: 'otra nota' })[0].always).toBe(true)
    s.set('p1', { name: 'GHL_PIT', always: false })
    expect(s.alwaysNames('p1')).toEqual([])
    s.set('p1', { name: 'OPENAI_API_KEY', value: 'sk-123456', host: 'api.openai.com', always: true })
    expect(s.alwaysNames('p1')).toEqual([])
    expect(s.list('p1').find((x) => x.name === 'OPENAI_API_KEY')?.always).toBeUndefined()
  })

  it('no admite nombres reservados ni valores muy cortos', () => {
    expect(cleanSecretName('mi-clave api')).toBe('MI_CLAVE_API')
    expect(() => cleanSecretName('PATH')).toThrow(/reservado/)
    expect(() => cleanSecretName('CLAUDE_CONFIG_DIR')).toThrow(/reservado/)
    expect(() => cleanSecretName('KYWAI_X')).toThrow(/reservado/)
    expect(() => cleanSecretName('1ABC')).toThrow()
    expect(() => cleanSecretName('ÑANDÚ')).toThrow()
    const s = new ProjectSecrets(join(dir, 's.json'), cipher)
    expect(() => s.set('p1', { name: 'X', value: 'abc' })).toThrow(/corto/)
  })

  it('tapa el valor en cualquier texto, también escapado en JSON o en una URL', () => {
    const s = new ProjectSecrets(join(dir, 's.json'), cipher)
    s.set('p1', { name: 'GHL_PIT', value: PIT })
    s.set('p2', { name: 'CLAVE_RARA', value: 'a"b/c d+e' })
    expect(s.redact(`curl -H "Authorization: Bearer ${PIT}"`)).toBe('curl -H "Authorization: Bearer [secreto GHL_PIT]"')
    expect(s.redact(JSON.stringify({ v: 'a"b/c d+e' }))).toBe('{"v":"[secreto CLAVE_RARA]"}')
    expect(s.redact(`https://x.test/?k=${encodeURIComponent('a"b/c d+e')}`)).toBe('https://x.test/?k=[secreto CLAVE_RARA]')
    expect(s.redact('nada que tapar')).toBe('nada que tapar')
    // Al quitarlo deja de taparse; al eliminar el proyecto se van todos.
    s.remove('p2', 'CLAVE_RARA')
    expect(s.redact('a"b/c d+e')).toBe('a"b/c d+e')
    s.forgetProject('p1')
    expect(s.list('p1')).toEqual([])
    expect(s.redact(PIT)).toBe(PIT)
  })

  it('el encargo solo lleva los nombres y el navegador escribe el valor con {{secreto:NOMBRE}}', () => {
    const note = secretsPromptNote(['GHL_PIT', 'GHL_LOCATION_ID'])
    expect(note).toContain('$GHL_PIT')
    expect(note).not.toContain(PIT)
    // Sin secretos solo va qué hacer si falta una clave: el cuadro de kywai, nunca pedirla en el chat.
    expect(secretsPromptNote([])).toContain('pedir_secreto')
    expect(note).toContain('SECRETO: NOMBRE')
    const env = { GHL_PIT: PIT }
    expect(withSecretValues('Bearer {{secreto:GHL_PIT}}', 'p1', env)).toBe(`Bearer ${PIT}`)
    expect(withSecretValues('{{ secreto: ghl_pit }}', 'p1', env)).toBe(PIT)
    expect(() => withSecretValues('{{secreto:OTRO}}', 'p1', env)).toThrow(/pedir_secreto/)
  })

  it('el redactor en streaming tapa secretos partidos entre trozos (plano, JSON y URL) sin filtrar prefijos', () => {
    const s = new ProjectSecrets(join(dir, 's.json'), cipher)
    s.set('p1', { name: 'GHL_PIT', value: PIT })
    s.set('p2', { name: 'CLAVE_RARA', value: 'a"b/c d+e' })
    const stream = s.createStreamRedactor()
    const chunks = [
      `Hola ${PIT.slice(0, 8)}`,
      PIT.slice(8, 20),
      `${PIT.slice(20)} y url=${encodeURIComponent('a"b/c d+e').slice(0, 6)}`,
      `${encodeURIComponent('a"b/c d+e').slice(6)} fin pit-`
    ]
    const emitted: string[] = []
    for (const c of chunks) {
      const out = stream.push(c)
      if (out) emitted.push(out)
    }
    expect(emitted.some((e) => e.includes(PIT.slice(0, 8)))).toBe(false)
    const tail = stream.flush()
    if (tail) emitted.push(tail)
    const full = emitted.join('')
    expect(full).toBe('Hola [secreto GHL_PIT] y url=[secreto CLAVE_RARA] fin pit-')
    expect(full).not.toContain(PIT)
  })

  it('liveRead también tapa secretos en el título del mensaje y en la lista de otros', async () => {
    const s = new ProjectSecrets(join(dir, 's.json'), cipher)
    s.set('p1', { name: 'GHL_PIT', value: PIT })
    const msgs: ChatMessage[] = [
      { id: 'm1', projectId: 'p1', author: { type: 'agent', agentId: 'claude' }, text: `Usé ${PIT} en el despliegue`, createdAt: 1 },
      { id: 'm2', projectId: 'p1', author: { type: 'agent', agentId: 'codex' }, text: `Otro con ${PIT}`, createdAt: 2 }
    ]
    const r = await liveRead(msgs, [], 'despliegue', { resolve: () => null, redact: (t) => s.redact(t), agentName: (id) => id })
    expect(r.texto).not.toContain(PIT)
    expect(r.titulo).not.toContain(PIT)
    expect(r.titulo).toContain('[secreto GHL_PIT]')
    expect((r.otros ?? []).join('\n')).not.toContain(PIT)
  })
})
