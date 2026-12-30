import { describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { profileForCoordinator, readProfile, saveProfile } from './userProfile'
import { asEngine } from './agents'

describe('perfil', () => {
  it('editar el nombre no borra lo que contó antes en la bienvenida', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'perfil-')), 'perfil-cloud.json')
    writeFileSync(path, JSON.stringify({ name: 'Ana', interview: { company: 'Café Lumbre' } }))
    expect((await readProfile(path)).name).toBe('Ana')
    await saveProfile(path, { name: 'Anita', reference: 'femenino', interests: 'x' })
    expect((await readProfile(path)).name).toBe('Anita')
    expect(readFileSync(path, 'utf8')).toContain('Café Lumbre')
  })

  it('quien coordina recibe el perfil tal cual', () => {
    expect(profileForCoordinator('')).toBe('')
    expect(profileForCoordinator('{"name":"Ana"}')).toBe('{"name":"Ana"}')
  })
})

describe('especialistas de antes', () => {
  it('trabaja con las credenciales de su motor y conserva su nombre', () => {
    const opts = { agent: { id: 'jeff-seo', name: 'Jeff SEO', provider: 'claude', specialty: { id: 'seo', engine: 'claude' } } } as never
    const run = asEngine(opts) as unknown as { agent: { id: string; name: string } }
    expect(run.agent).toMatchObject({ id: 'claude', name: 'Jeff SEO' })
    const plain = { agent: { id: 'claude', name: 'Claude', provider: 'claude' } } as never
    expect(asEngine(plain)).toBe(plain)
  })
})
