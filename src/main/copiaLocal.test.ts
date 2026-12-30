// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BadPassword, checkBackupPassword, readBackup, readBackupHeader, writeBackup } from './copiaLocal'
import { collectMove, countWorkspace, type MovePlan, type PackItem } from './mudanza'
import { MoveReceiver } from './mudanzaRecibir'

let base = ''
const write = (file: string, text: string): void => {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, text)
}
const cipher = { available: () => true, encrypt: (s: string) => 'N:' + Buffer.from(s).toString('base64'), decrypt: (s: string) => (s.startsWith('N:') ? Buffer.from(s.slice(2), 'base64').toString() : null) }

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'copia-local-'))
})
afterEach(() => rmSync(base, { recursive: true, force: true }))

async function makeBackup(password?: string) {
  const ws = join(base, 'antes', 'workspace')
  write(join(ws, 'config.json'), JSON.stringify({ agents: [{ id: 'claude' }, { id: 'codex' }], webAccess: { token: 'viejo' } }))
  write(join(ws, 'projects', 'p1', 'project.json'), JSON.stringify({ id: 'p1', name: 'Uno', memory: [{ t: 'a' }] }))
  write(join(ws, 'projects', 'p1', 'conversaciones', 'c1.json'), JSON.stringify({ id: 'c1', messages: [{ text: 'hola' }, { text: 'adiós' }] }))
  write(join(ws, 'projects', 'p1', 'attachments', 'foto.png'), 'x'.repeat(5000))
  const src = { platform: process.platform, home: join(base, 'antes'), userData: join(base, 'antes'), configDir: ws, workspace: ws, hermes: null, projects: [] }
  const scan = await collectMove(src)
  const secret: PackItem = { pack: 'secretos/agent-keys.json', data: Buffer.from(JSON.stringify({ deepseek: { value: 'sk-secreto-123', encrypted: false } })) }
  const items: PackItem[] = [...scan.entries, secret]
  const file = join(base, 'copia.kywai')
  await writeBackup({
    file,
    items,
    ...(password ? { password } : {}),
    platform: process.platform,
    host: 'equipo',
    bytes: items.reduce((n, i) => n + (i.data?.length ?? i.size ?? 0), 0),
    counts: await countWorkspace(ws, join(ws, 'config.json')),
    from: { userData: src.userData, configDir: ws, workspace: ws, hermes: null },
    workDirs: [],
    secrets: 1
  })
  return { file, ws }
}

describe('copia de seguridad local', () => {
  it('con contraseña: va cifrada, lleva las claves y se lee entera', async () => {
    const { file } = await makeBackup('una-buena-contraseña')
    const raw = readFileSync(file)
    expect(raw.includes(Buffer.from('sk-secreto-123'))).toBe(false)
    expect(raw.includes(Buffer.from('adiós'))).toBe(false)
    const { header } = await readBackupHeader(file)
    expect(header.secrets).toBe(true)
    expect(header.key).toBeUndefined()
    await expect(checkBackupPassword(file, 'otra')).rejects.toBeInstanceOf(BadPassword)
    await expect(checkBackupPassword(file)).rejects.toBeInstanceOf(BadPassword)
    await checkBackupPassword(file, 'una-buena-contraseña')
    const secrets: string[] = []
    const r = await readBackup(file, join(base, 'arbol'), 'una-buena-contraseña', (_n, d) => secrets.push(d.toString()))
    expect(secrets[0]).toContain('sk-secreto-123')
    expect(r.trailer.manifest.length).toBe(r.got.length)
    expect(readFileSync(join(base, 'arbol', 'workspace', 'projects', 'p1', 'conversaciones', 'c1.json'), 'utf8')).toContain('adiós')
  })

  it('sin contraseña: no lleva claves ni secretos', async () => {
    const { file } = await makeBackup()
    const secrets: string[] = []
    const r = await readBackup(file, join(base, 'arbol'), undefined, (_n, d) => secrets.push(d.toString()))
    expect(secrets).toEqual([])
    expect(r.trailer.manifest.some((f) => f.p.startsWith('secretos/'))).toBe(false)
    expect(readFileSync(file).includes(Buffer.from('sk-secreto-123'))).toBe(false)
  })

  it('una copia estropeada o cortada no se carga', async () => {
    const { file } = await makeBackup('una-buena-contraseña')
    const raw = readFileSync(file)
    const bad = Buffer.from(raw)
    bad[bad.length - 40] ^= 0xff
    writeFileSync(join(base, 'mala.kywai'), bad)
    await expect(readBackup(join(base, 'mala.kywai'), join(base, 'a1'), 'una-buena-contraseña', () => undefined)).rejects.toThrow(/dañada|no cuadra/)
    writeFileSync(join(base, 'corta.kywai'), raw.subarray(0, raw.length - 100))
    await expect(readBackup(join(base, 'corta.kywai'), join(base, 'a2'), 'una-buena-contraseña', () => undefined)).rejects.toThrow(/incompleta/)
    writeFileSync(join(base, 'otro.kywai'), 'hola')
    await expect(readBackupHeader(join(base, 'otro.kywai'))).rejects.toThrow(/No es una copia/)
  })

  it('cargar: coloca al arrancar, guarda antes lo que pisa y cuenta que todo llegó', async () => {
    const { file, ws } = await makeBackup('una-buena-contraseña')
    // Después de la copia, algo va mal: se pierde el chat y cambia la config.
    rmSync(join(ws, 'projects', 'p1', 'conversaciones', 'c1.json'))
    write(join(ws, 'config.json'), JSON.stringify({ agents: [], webAccess: { token: 'actual' } }))
    const here = { userData: join(base, 'antes'), configDir: ws, workspace: ws, hermes: null }
    const rec = new MoveReceiver({ root: join(base, 'cargadas'), here, projectsHome: join(base, 'proyectos'), cipher, freeBytes: () => 1e12, restart: () => undefined })
    const id = await rec.begin()
    const secrets: Array<[string, Buffer]> = []
    const r = await readBackup(file, rec.treeOf(id), 'una-buena-contraseña', (n, d) => secrets.push([n, d]))
    const plan: MovePlan = { id, platform: process.platform, from: { ...r.trailer.from, workDirs: {} }, to: { ...here, workDirs: {} } }
    expect(await rec.ready(id, plan, r.trailer.manifest, r.got, secrets, r.trailer.counts, r.trailer.secrets)).toBe(true)
    await rec.placePending()
    const st = rec.status(id)!
    expect(st.state).toBe('listo')
    expect(st.report!.rows.every((x) => x.ok)).toBe(true)
    expect(rec.latest()?.id).toBe(id)
    expect(readFileSync(join(ws, 'projects', 'p1', 'conversaciones', 'c1.json'), 'utf8')).toContain('adiós')
    // El código de acceso de ahora se queda; los agentes vuelven.
    expect(JSON.parse(readFileSync(join(ws, 'config.json'), 'utf8'))).toMatchObject({ webAccess: { token: 'actual' }, agents: [{ id: 'claude' }, { id: 'codex' }] })
    // La config que se pisó está en la copia previa.
    expect(readFileSync(join(base, 'cargadas', id, 'copia-previa', 'ajustes', 'config.json'), 'utf8')).toContain('actual')
    const keys = readFileSync(join(base, 'antes', 'agent-keys.json'), 'utf8')
    expect(keys).not.toContain('sk-secreto-123')
    expect(JSON.parse(keys).deepseek.encrypted).toBe(true)
    expect(existsSync(rec.treeOf(id))).toBe(false)
    expect(statSync(file).size).toBeGreaterThan(5000)
  })
})
