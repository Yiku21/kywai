// @vitest-environment node
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { apuntarMirado, archivosDelPaso, dondeMirarLines, initDondeMirar, mirando, olvidarMirado, type Mirado } from './dondeMirar'
import { progressBaseline } from './progressFiles'

let root = ''
const near = { runId: 'r9', conversationId: 'c9' }
const mirado = (over: Partial<Mirado>): Mirado => ({ key: 't1', runId: 'r1', conversationId: 'c1', title: 'Arreglar el pago', about: 'El botón de pagar no responde', agent: 'Codex', at: 1, changed: [], read: ['src/pago.ts'], ...over })

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'aicw-mirar-'))
  initDondeMirar(join(root, 'ws'))
  mkdirSync(join(root, 'src'))
  mkdirSync(join(root, 'node_modules'))
  for (const f of ['src/pago.ts', 'src/raro (1).ts', 'src/web.tsx', 'README.md', 'node_modules/x.js', 'logo.png']) writeFileSync(join(root, f), 'x')
})

describe('dónde mirar', () => {
  it('saca los archivos de lo que lee Claude, de las órdenes de Codex y de lo que cambian', () => {
    expect(archivosDelPaso({ type: 'tool', tool: 'read', title: '', body: `${join(root, 'src/pago.ts')} (líneas 1–80)` }, root).read).toEqual(['src/pago.ts'])
    expect(archivosDelPaso({ type: 'tool', tool: 'read', title: '', body: join(root, 'src/raro (1).ts') }, root).read).toEqual(['src/raro (1).ts'])
    expect(archivosDelPaso({ type: 'tool', tool: 'command', title: '', body: "sed -n '1,9p' ./src/pago.ts | grep x; cat src/web.tsx README.md node_modules/x.js logo.png src/no.ts ../fuera.ts" }, root).read).toEqual(['src/pago.ts', 'src/web.tsx'])
    expect(archivosDelPaso({ type: 'tool', tool: 'edit', title: '', body: `cambiado: ${join(root, 'src/web.tsx')}` }, root)).toEqual({ changed: ['src/web.tsx'], read: [] })
  })

  it('lo que cambió no se repite en lo que consultó, y lo más abierto va primero', () => {
    const m = mirando(root)
    for (const body of ['cat src/web.tsx', 'cat src/pago.ts', 'head src/pago.ts']) m.seen({ type: 'tool', tool: 'command', title: '', body })
    expect(m.files().read).toEqual(['src/pago.ts', 'src/web.tsx'])
    m.seen({ type: 'tool', tool: 'edit', title: '', body: 'cambiado: src/pago.ts' })
    expect(m.files()).toEqual({ changed: ['src/pago.ts'], read: ['src/web.tsx'] })
  })

  it('da lo de su petición y su hilo siempre, y lo de otros solo si hablan de lo mismo y el archivo sigue ahí', () => {
    apuntarMirado('p', mirado({}))
    apuntarMirado('p', mirado({ key: 't2', title: 'Traducir la portada', about: 'Al francés', read: ['src/web.tsx'] }))
    apuntarMirado('p', mirado({ key: 't3', title: 'Pago antiguo', about: 'pagar', read: ['src/borrado.ts'] }))
    const text = dondeMirarLines('p', root, 'El botón de pagar falla con tarjeta', near).join('\n')
    expect(text).toContain('«Arreglar el pago» (Codex): consultó `src/pago.ts`')
    expect(text).not.toContain('web.tsx')
    expect(text).not.toContain('borrado')
    expect(dondeMirarLines('p', root, 'zzz', { runId: 'x', conversationId: 'c1' }).join('\n')).toContain('web.tsx')
    expect(dondeMirarLines('p', root, 'zzz', near)).toEqual([])
    expect(dondeMirarLines('otro', root, 'pagar', near)).toEqual([])
  })

  it('lo de otro chat solo sale si la carpeta es del usuario, y se olvida al borrar el chat', () => {
    apuntarMirado('p', mirado({}))
    expect(dondeMirarLines('p', root, 'el pago', { ...near, chats: ['c9'] })).toEqual([])
    expect(dondeMirarLines('p', root, 'el pago', { ...near, chats: ['c9', 'c1'] })).not.toEqual([])
    olvidarMirado('p', new Set(['r1']))
    initDondeMirar(join(root, 'ws'))
    expect(dondeMirarLines('p', root, 'el pago', near)).toEqual([])
  })

  it('se guarda en el disco y lo siguiente de la misma tarea se suma', () => {
    apuntarMirado('p', mirado({}))
    apuntarMirado('p', mirado({ read: [], changed: ['src/pago.ts', 'src/web.tsx'] }))
    initDondeMirar(join(root, 'ws'))
    expect(dondeMirarLines('p', root, 'x', { runId: 'r1', conversationId: 'c1' }).at(-1)).toBe('- «Arreglar el pago» (Codex): cambió `src/pago.ts`, `src/web.tsx`')
  })
})

it('en una copia aparte se compara contra la copia recién hecha', () => {
  const project = new Map([['a.md', { mtime: 1, size: 1 }]])
  const known = new Map([['a.md', { mtime: 9, size: 1 }]])
  expect(progressBaseline('/copia', { dir: '/copia', known }, project)).toBe(known)
  expect(progressBaseline('/copia', { dir: '/copia' }, project)).toBeNull()
  expect(progressBaseline('/proyecto', undefined, project)).toBe(project)
})
