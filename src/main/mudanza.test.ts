// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  checkSealed,
  collectMove,
  compareCounts,
  countWorkspace,
  mergeMovedConfig,
  mergeSealed,
  missingFiles,
  openPart,
  listPrefix,
  markedParts,
  packRecords,
  partsOf,
  resumePoint,
  placeMove,
  clearForReplace,
  MARCA_REEMPLAZO,
  PackReader,
  rewritePath,
  safePackPath,
  sealPart,
  sealTree,
  unsealTree,
  workDirName,
  type ManifestFile,
  type MovePlan,
  type PackItem,
  type ResumeMark
} from './mudanza'

let base = ''
const write = (file: string, text: string | Buffer): void => {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, text)
}
// Un «cifrado» de juguete: lo que importa es que cada lado usa el suyo.
const cipherA = { available: () => true, encrypt: (s: string) => 'A:' + Buffer.from(s).toString('base64'), decrypt: (s: string) => (s.startsWith('A:') ? Buffer.from(s.slice(2), 'base64').toString() : null) }
const cipherB = { available: () => true, encrypt: (s: string) => 'B:' + Buffer.from(s).toString('base64'), decrypt: (s: string) => (s.startsWith('B:') ? Buffer.from(s.slice(2), 'base64').toString() : null) }

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'mudanza-'))
})
afterEach(() => rmSync(base, { recursive: true, force: true }))

/** Una self host de ejemplo: dos proyectos (uno con carpeta de trabajo fuera), chats, adjuntos, Hermes y claves. */
function selfHost() {
  const home = join(base, 'origen')
  const userData = join(home, 'datos')
  const ws = join(userData, 'workspace')
  const work = join(home, 'repos', 'web')
  write(join(ws, 'config.json'), JSON.stringify({ configVersion: 9, language: 'es', agents: [{ id: 'claude' }, { id: 'codex' }], webAccess: { enabled: true, token: 'codigo-secreto-de-origen' }, setupDone: true }))
  write(join(ws, 'projects', 'p1', 'project.json'), JSON.stringify({ id: 'p1', name: 'Web', workDir: work, memory: [{ id: 'm1', text: 'usa pnpm' }], routines: [{ id: 'r1' }] }))
  write(join(ws, 'projects', 'p1', 'conversaciones', 'c1.json'), JSON.stringify({ id: 'c1', messages: [{ id: 1, text: `mira ${join(work, 'index.html')}` }, { id: 2 }] }))
  write(join(ws, 'projects', 'p1', 'attachments', 'foto.png'), randomBytes(5000))
  write(join(ws, 'projects', 'p2', 'project.json'), JSON.stringify({ id: 'p2', name: 'Notas' }))
  write(join(ws, 'projects', 'p2', 'conversaciones', 'c2.json'), JSON.stringify({ id: 'c2', messages: [{ id: 1 }] }))
  write(join(ws, 'habilidades', 'resumir', 'SKILL.md'), '# Resumir')
  write(join(ws, 'estudio-video', 'piper', 'voz.onnx'), 'pesado')
  write(join(ws, 'mobile-key'), 'llave')
  write(join(work, 'index.html'), '<h1>hola</h1>')
  write(join(work, 'node_modules', 'x', 'i.js'), 'no')
  write(join(userData, 'ajustes-interfaz.json'), JSON.stringify({ zoom: 1.2 }))
  write(join(userData, 'devices.json'), '{"d":1}')
  write(join(userData, 'agent-keys.json'), JSON.stringify({ deepseek: { value: cipherA.encrypt('sk-deepseek-123456'), encrypted: true } }))
  write(join(home, '.hermes', 'memories', 'MEMORY.md'), 'Noa prefiere español')
  write(join(home, '.hermes', 'config.yaml'), 'clave: no')
  return { home, userData, ws, work }
}

describe('pasar de self host a kywai Cloud', () => {
  it('al guardar no recorre las carpetas de trabajo que no van y cuenta lo que mira', async () => {
    const src = selfHost()
    const base = { platform: 'linux' as const, home: src.home, userData: src.userData, configDir: src.ws, workspace: src.ws, hermes: join(src.home, '.hermes'), projects: [{ id: 'p1', name: 'Web', workDir: src.work }] }
    let files = 0
    let bytes = 0
    const scan = await collectMove(base, { skipWork: ['p1'], onFile: (n) => ((files += 1), (bytes += n)) })
    expect(scan.workEntries['p1']).toEqual([])
    expect(files).toBe(scan.files)
    expect(bytes).toBe(scan.bytes)
    const full = await collectMove(base)
    expect(full.workEntries['p1']).toHaveLength(1)
  })

  it('lleva todo, lo comprueba, lo coloca y el recuento sale igual', async () => {
    const src = selfHost()
    const scan = await collectMove({
      platform: 'linux',
      home: src.home,
      userData: src.userData,
      configDir: src.ws,
      workspace: src.ws,
      hermes: join(src.home, '.hermes'),
      projects: [
        { id: 'p1', name: 'Web', workDir: src.work },
        { id: 'p2', name: 'Notas' }
      ]
    })
    const packs = scan.entries.map((e) => e.pack)
    expect(packs).toContain('ajustes/config.json')
    expect(packs).toContain('workspace/projects/p1/attachments/foto.png')
    expect(packs).toContain('hermes/memories/MEMORY.md')
    expect(packs).toContain('datos/ajustes-interfaz.json')
    // Nunca: llaves, equipos, cachés reinstalables, la config de Hermes.
    expect(packs.some((p) => /mobile-key|devices\.json|piper|config\.yaml|node_modules/.test(p))).toBe(false)
    expect(scan.workDirs).toEqual([expect.objectContaining({ projectId: 'p1', files: 1 })])

    // Secretos: se descifran con la llave de origen.
    const keys = unsealTree(JSON.parse(readFileSync(join(src.userData, 'agent-keys.json'), 'utf8')), cipherA)
    expect(keys.count).toBe(1)
    const items: PackItem[] = [...scan.entries, ...scan.workEntries['p1']!, { pack: 'secretos/agent-keys.json', data: Buffer.from(JSON.stringify(keys.data)) }]
    const manifest: ManifestFile[] = []
    const key = randomBytes(32)
    const sealed: Buffer[] = []
    for await (const part of partsOf(packRecords(items, manifest), 1024)) sealed.push(sealPart(key, part))
    expect(sealed.length).toBeGreaterThan(3)

    // El espacio: descifra, deshace y comprueba cada huella.
    const space = join(base, 'nube')
    const tree = join(space, '.kywai-mudanza', 'm1', 'arbol')
    const secrets: Record<string, Buffer> = {}
    const reader = new PackReader(tree, (name, data) => (secrets[name] = data))
    for (const s of sealed) await reader.push(openPart(key, s))
    expect(reader.done).toBe(true)
    expect(missingFiles(manifest.filter((f) => !f.p.startsWith('secretos/')), reader.files)).toEqual([])
    // Los secretos no tocan el disco en claro: se vuelven a cifrar con la llave del espacio.
    const resealed = sealTree(JSON.parse(secrets['agent-keys.json']!.toString()), cipherB)
    expect(JSON.stringify(resealed)).not.toContain('sk-deepseek')
    write(join(tree, 'secretos', 'agent-keys.json'), JSON.stringify(resealed))

    const to = { userData: join(space, 'cfg'), configDir: join(space, 'cfg', 'workspace'), workspace: join(space, 'cfg', 'workspace'), hermes: join(space, '.hermes') }
    write(join(to.configDir, 'config.json'), JSON.stringify({ webAccess: { enabled: true, token: 'codigo-de-la-nube' }, agents: [] }))
    write(join(to.userData, 'agent-keys.json'), JSON.stringify({ 'cloud:gemini': { value: cipherB.encrypt('clave-nube-xyz'), encrypted: true } }))
    const plan: MovePlan = {
      id: 'm1',
      platform: 'linux',
      from: { userData: src.userData, configDir: src.ws, workspace: src.ws, hermes: join(src.home, '.hermes'), workDirs: { p1: src.work } },
      to: { ...to, workDirs: { p1: join(space, 'proyectos', 'Web') } }
    }
    const before = await countWorkspace(src.ws, join(src.ws, 'config.json'))
    await placeMove(tree, join(space, '.kywai-mudanza', 'm1', 'copia-previa'), plan)
    const after = await countWorkspace(to.workspace, join(to.configDir, 'config.json'))

    const cfg = JSON.parse(readFileSync(join(to.configDir, 'config.json'), 'utf8'))
    expect(cfg.webAccess.token).toBe('codigo-de-la-nube')
    expect(cfg.agents).toHaveLength(2)
    // La config que tenía el espacio queda guardada.
    expect(existsSync(join(space, '.kywai-mudanza', 'm1', 'copia-previa', 'ajustes', 'config.json'))).toBe(true)
    const p1 = JSON.parse(readFileSync(join(to.workspace, 'projects', 'p1', 'project.json'), 'utf8'))
    expect(p1.workDir).toBe(join(space, 'proyectos', 'Web'))
    expect(readFileSync(join(space, 'proyectos', 'Web', 'index.html'), 'utf8')).toBe('<h1>hola</h1>')
    // Se mira el texto ya leído: en el JSON, con Windows, cada «\» de la ruta va escapado.
    const chat = JSON.parse(readFileSync(join(to.workspace, 'projects', 'p1', 'conversaciones', 'c1.json'), 'utf8')) as { messages: { text?: string }[] }
    expect(chat.messages[0].text).toContain(join(space, 'proyectos', 'Web', 'index.html'))
    expect(readFileSync(join(space, '.hermes', 'memories', 'MEMORY.md'), 'utf8')).toBe('Noa prefiere español')
    const finalKeys = JSON.parse(readFileSync(join(to.userData, 'agent-keys.json'), 'utf8'))
    expect(Object.keys(finalKeys).sort()).toEqual(['cloud:gemini', 'deepseek'])
    expect(checkSealed(finalKeys, cipherB)).toEqual({ total: 2, ok: 2 })

    const rows = compareCounts(before, after, { secrets: { before: 1, after: 1 }, files: { before: manifest.length, after: manifest.length } })
    expect(rows.every((r) => r.ok)).toBe(true)
    expect(rows.find((r) => r.what === 'messages')).toEqual({ what: 'messages', before: 3, after: 3, ok: true })
    expect(rows.find((r) => r.what === 'projects')!.after).toBe(2)
  })

  it('reemplazar aparta lo que tenía la nube a la copia previa y deja solo lo que llega', async () => {
    const space = join(base, 'nube-r')
    const to = { userData: join(space, 'cfg'), configDir: join(space, 'cfg', 'workspace'), workspace: join(space, 'cfg', 'workspace'), hermes: join(space, '.hermes') }
    const projectsHome = join(space, 'proyectos')
    const step = join(space, '.kywai-mudanza', 'r1')
    const backup = join(step, 'copia-previa')
    // Lo que ya había en la nube.
    write(join(to.configDir, 'config.json'), JSON.stringify({ webAccess: { enabled: true, token: 'codigo-de-la-nube' }, agents: [{ id: 'viejo' }] }))
    write(join(to.workspace, 'mobile-key'), 'llave-del-espacio')
    write(join(to.workspace, 'projects', 'viejo', 'project.json'), JSON.stringify({ id: 'viejo', name: 'De la nube' }))
    write(join(to.workspace, 'estudio-video', 'piper', 'voz.onnx'), 'instalado')
    write(join(to.workspace, 'estudio-video', 'mis-videos', 'v.mp4'), 'video de la nube')
    write(join(to.userData, 'ajustes-interfaz.json'), '{"tema":"nube"}')
    write(join(to.userData, 'agent-keys.json'), JSON.stringify({ 'cloud:gemini': { value: cipherB.encrypt('clave-nube'), encrypted: true } }))
    write(join(to.userData, 'cuenta-del-espacio.json'), '{"de":"espacio"}')
    write(join(to.hermes, 'memories', 'MEMORY.md'), 'memoria de la nube')
    write(join(projectsHome, 'Viejo', 'a.txt'), 'trabajo de la nube')
    // Lo que llega de la self host.
    const tree = join(step, 'arbol')
    write(join(tree, 'workspace', 'projects', 'p1', 'project.json'), JSON.stringify({ id: 'p1', name: 'Web', workDir: '/home/yo/web' }))
    write(join(tree, 'ajustes', 'config.json'), JSON.stringify({ webAccess: { enabled: false }, agents: [{ id: 'nuevo' }] }))
    write(join(tree, 'trabajo', 'p1', 'index.html'), '<h1>hola</h1>')
    write(join(tree, 'secretos', 'agent-keys.json'), JSON.stringify({ deepseek: { value: cipherB.encrypt('sk-1'), encrypted: true } }))
    const plan: MovePlan = {
      id: 'r1',
      platform: 'linux',
      mode: 'reemplazar',
      from: { userData: '/home/yo/.config/kywai', configDir: '/home/yo/ws', workspace: '/home/yo/ws', hermes: null, workDirs: { p1: '/home/yo/web' } },
      to: { ...to, workDirs: { p1: join(projectsHome, 'Web') } }
    }
    const first = await clearForReplace(backup, plan, projectsHome)
    expect(first.moved).toBeGreaterThan(4)
    // Una segunda vuelta (kywai se reinició colocando) no aparta nada más.
    expect((await clearForReplace(backup, plan, projectsHome)).moved).toBe(0)
    expect(existsSync(join(backup, MARCA_REEMPLAZO))).toBe(true)
    await placeMove(tree, backup, plan)

    // Lo de la nube ya no está…
    expect(existsSync(join(to.workspace, 'projects', 'viejo'))).toBe(false)
    expect(existsSync(join(to.userData, 'ajustes-interfaz.json'))).toBe(false)
    expect(existsSync(join(to.hermes, 'memories', 'MEMORY.md'))).toBe(false)
    expect(existsSync(join(projectsHome, 'Viejo'))).toBe(false)
    expect(existsSync(join(to.workspace, 'estudio-video', 'mis-videos'))).toBe(false)
    // …sino en la copia previa.
    expect(readFileSync(join(backup, 'workspace', 'projects', 'viejo', 'project.json'), 'utf8')).toContain('De la nube')
    expect(readFileSync(join(backup, 'hermes', 'memories', 'MEMORY.md'), 'utf8')).toBe('memoria de la nube')
    expect(readFileSync(join(backup, 'proyectos', 'Viejo', 'a.txt'), 'utf8')).toBe('trabajo de la nube')
    expect(readFileSync(join(backup, 'workspace', 'estudio-video', 'mis-videos', 'v.mp4'), 'utf8')).toBe('video de la nube')
    expect(existsSync(join(backup, 'secretos', 'agent-keys.json'))).toBe(true)
    // Lo que es del propio espacio se queda: el acceso web, su llave, lo instalado y lo que la mudanza no lleva.
    const cfg = JSON.parse(readFileSync(join(to.configDir, 'config.json'), 'utf8'))
    expect(cfg.webAccess.token).toBe('codigo-de-la-nube')
    expect(cfg.agents).toEqual([{ id: 'nuevo' }])
    expect(readFileSync(join(to.workspace, 'mobile-key'), 'utf8')).toBe('llave-del-espacio')
    expect(existsSync(join(to.workspace, 'estudio-video', 'piper', 'voz.onnx'))).toBe(true)
    expect(existsSync(join(to.userData, 'cuenta-del-espacio.json'))).toBe(true)
    // Solo queda lo que llegó, y las claves de la nube no se juntan con las que llegan.
    expect(existsSync(join(to.workspace, 'projects', 'p1', 'project.json'))).toBe(true)
    expect(readFileSync(join(projectsHome, 'Web', 'index.html'), 'utf8')).toBe('<h1>hola</h1>')
    expect(Object.keys(JSON.parse(readFileSync(join(to.userData, 'agent-keys.json'), 'utf8')))).toEqual(['deepseek'])
  })

  it('una pérdida sale en el recuento', () => {
    const p = { name: 'X', conversations: { c1: 5 }, attachments: 2, memory: 1, routines: 0 }
    const rows = compareCounts(
      { projects: { a: p }, skills: 1, agents: 1 },
      { projects: { a: { ...p, conversations: { c1: 4 } }, b: { ...p, conversations: { c9: 99 } } }, skills: 1, agents: 1 },
      { secrets: { before: 0, after: 0 }, files: { before: 3, after: 3 } }
    )
    expect(rows.find((r) => r.what === 'messages')!.ok).toBe(false)
  })

  it('un trozo cambiado o con otra clave no se acepta', () => {
    const key = randomBytes(32)
    const sealed = sealPart(key, Buffer.from('hola'))
    expect(openPart(key, sealed).toString()).toBe('hola')
    expect(() => openPart(randomBytes(32), sealed)).toThrow()
    sealed[14] ^= 1
    expect(() => openPart(key, sealed)).toThrow()
  })

  it('una huella que no coincide para el paquete', async () => {
    const manifest: ManifestFile[] = []
    const chunks: Buffer[] = []
    for await (const b of packRecords([{ pack: 'workspace/a.txt', data: Buffer.from('abc') }], manifest)) chunks.push(b)
    const all = Buffer.concat(chunks)
    all[all.indexOf('abc') + 1] = 'X'.charCodeAt(0)
    const reader = new PackReader(join(base, 't'), () => undefined)
    await expect(reader.push(all)).rejects.toThrow(/huella/)
    await reader.close()
  })

  it('un archivo que se borra o encoge mientras se sube no para la subida (1.30.61)', async () => {
    const dir = join(base, 's')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'borrado.txt'), 'adiós')
    writeFileSync(join(dir, 'encoge.log'), 'x'.repeat(5000))
    writeFileSync(join(dir, 'bien.txt'), 'hola')
    // Lo que se vio al mirar: luego uno se borra y otro encoge antes de que le toque.
    const items = [
      { pack: 'workspace/borrado.txt', abs: join(dir, 'borrado.txt'), size: 5 },
      { pack: 'workspace/encoge.log', abs: join(dir, 'encoge.log'), size: 5000 },
      { pack: 'workspace/bien.txt', abs: join(dir, 'bien.txt'), size: 4 }
    ]
    rmSync(join(dir, 'borrado.txt'))
    writeFileSync(join(dir, 'encoge.log'), 'corto')
    const manifest: ManifestFile[] = []
    const skipped: string[] = []
    const chunks: Buffer[] = []
    for await (const b of packRecords(items, manifest, skipped)) chunks.push(b)
    expect(skipped).toEqual(['workspace/borrado.txt'])
    expect(manifest.map((m) => [m.p, m.s])).toEqual([['workspace/encoge.log', 5], ['workspace/bien.txt', 4]])
    const reader = new PackReader(join(base, 't2'), () => undefined)
    await reader.push(Buffer.concat(chunks))
    await reader.close()
    expect(reader.done).toBe(true)
    expect(readFileSync(join(base, 't2', 'workspace', 'encoge.log'), 'utf8')).toBe('corto')
    expect(readFileSync(join(base, 't2', 'workspace', 'bien.txt'), 'utf8')).toBe('hola')
  })

  it('tras un corte sigue desde el último trozo aunque algo haya cambiado en el equipo (1.30.63)', async () => {
    const dir = join(base, 'r')
    const items: PackItem[] = []
    for (let i = 0; i < 60; i++) {
      const f = join(dir, `f${String(i).padStart(2, '0')}.bin`)
      write(f, randomBytes(i % 7 === 0 ? 9000 : 300 + i * 37))
      items.push({ pack: `workspace/f${String(i).padStart(2, '0')}.bin`, abs: f })
    }
    const size = 4096
    // Primera pasada: se mandan los trozos hasta el 12 y se corta.
    const manifest: ManifestFile[] = []
    const sent: Buffer[] = []
    const marks: Array<ResumeMark | null> = []
    const prefixAt = listPrefix(items)
    for await (const { part, mark } of markedParts(items, manifest, [], 0, size)) {
      expect(part.length).toBeLessThanOrEqual(size)
      marks.push(mark ? { ...mark, prefix: prefixAt(mark.item) } : null)
      sent.push(part)
      if (sent.length === 12) break
    }
    expect(marks.filter(Boolean).length).toBeGreaterThan(3)
    // Mientras tanto, en el equipo: cambia un archivo ya mandado y se borra otro que aún no.
    write(items[1]!.abs!, 'cambiado')
    rmSync(items[50]!.abs!)
    // El espacio tiene 0..11: se sigue desde el último trozo que empieza con un archivo entero.
    const have = new Set(sent.map((_, i) => i))
    const j = resumePoint({ marks }, have, items)
    expect(j).toBeGreaterThan(0)
    expect(j).toBeLessThanOrEqual(12)
    const at = marks[j]!
    manifest.length = at.manifest
    const skipped: string[] = []
    const rest: Buffer[] = []
    for await (const { part } of markedParts(items, manifest, skipped, at.item, size)) rest.push(part)
    const reader = new PackReader(join(base, 'rt'), () => undefined)
    for (const p of [...sent.slice(0, j), ...rest]) await reader.push(p)
    await reader.close()
    expect(reader.done).toBe(true)
    expect(skipped).toEqual(['workspace/f50.bin'])
    expect(manifest.map((m) => m.p)).toEqual(items.filter((_, i) => i !== 50).map((x) => x.pack))
    expect(readFileSync(join(base, 'rt', 'workspace', 'f59.bin'))).toEqual(readFileSync(items[59]!.abs!))
    // Con otra lista delante (un archivo nuevo al principio), no se fía de lo mandado: empieza de cero.
    const other = [{ pack: 'workspace/a-nuevo.txt', data: Buffer.from('x') }, ...items]
    expect(resumePoint({ marks }, have, other)).toBe(0)
  })

  it('no deja escribir fuera de su carpeta', () => {
    expect(safePackPath('workspace/projects/p1/project.json')).toBe(true)
    expect(safePackPath('workspace/../../etc/passwd')).toBe(false)
    expect(safePackPath('/etc/passwd')).toBe(false)
    expect(safePackPath('otra/cosa')).toBe(false)
    expect(safePackPath('trabajo/p1/a\\b')).toBe(false)
  })

  it('las rutas de Windows pasan a las del espacio', () => {
    const list = [{ from: 'C:\\Users\\Noa\\AppData\\Roaming\\AI Cowork', to: '/home/kywai/.config/AI Cowork', win: true }]
    expect(rewritePath('C:\\Users\\Noa\\AppData\\Roaming\\AI Cowork\\workspace\\projects\\p1', list)).toBe('/home/kywai/.config/AI Cowork/workspace/projects/p1')
    expect(rewritePath('c:\\users\\noa\\appdata\\roaming\\ai cowork', list)).toBe('/home/kywai/.config/AI Cowork')
    expect(rewritePath('C:\\Users\\Noa\\AppData\\Roaming\\AI Cowork2\\x', list)).toBe('C:\\Users\\Noa\\AppData\\Roaming\\AI Cowork2\\x')
  })

  it('una clave que no se puede leer se cuenta como perdida', () => {
    const r = unsealTree({ a: { value: 'roto', encrypted: true }, b: { value: 'plano-123', encrypted: false } }, cipherA)
    expect(r).toEqual({ data: { b: { value: 'plano-123', encrypted: false } }, count: 1, lost: 1 })
  })

  it('junta extensiones y secretos sin perder los del espacio', () => {
    expect(mergeSealed('mcp-servers.json', { servers: [{ id: 'a' }, { id: 'b', v: 1 }] }, { servers: [{ id: 'b', v: 2 }, { id: 'c' }] })).toEqual({ servers: [{ id: 'a' }, { id: 'b', v: 2 }, { id: 'c' }] })
    expect(mergeSealed('secretos-proyectos.json', { p1: { A: 1 } }, { p1: { B: 2 }, p2: { C: 3 } })).toEqual({ p1: { A: 1, B: 2 }, p2: { C: 3 } })
    expect(mergeMovedConfig({ webAccess: { token: 'n' }, face: 'x' }, { webAccess: { token: 'o' }, workspaceRoot: 'C:\\w', language: 'en' })).toEqual({ webAccess: { token: 'n' }, face: 'x', language: 'en', setupDone: false })
  })

  it('nombres de carpeta seguros y sin repetir', () => {
    const taken = new Set<string>()
    expect(workDirName('Mi Web ñandú', taken)).toBe('Mi-Web-nandu')
    expect(workDirName('mi web ñandú', taken)).toBe('mi-web-nandu-2')
    expect(workDirName('../..', taken)).toBe('proyecto')
  })
})
