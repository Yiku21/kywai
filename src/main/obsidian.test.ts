import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { MemoryEntry } from '@shared/types'
import { memoryNote, safeFolderName, vaultNotes } from './obsidian'

const entry = (id: string, kind: MemoryEntry['kind'], text: string, extra: Partial<MemoryEntry> = {}): MemoryEntry =>
  ({ id, kind, text, status: 'confirmed', by: 'user', byName: 'Tú', createdAt: Date.UTC(2026, 11, 18), updatedAt: Date.UTC(2026, 11, 18), ...extra }) as MemoryEntry

describe('carpeta de Obsidian del proyecto', () => {
  let dir = ''
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  it('da un nombre de carpeta válido en cualquier sistema', () => {
    expect(safeFolderName('Mi web: tienda/2026?')).toBe('Mi web tienda 2026')
    expect(safeFolderName('  ...  ')).toBe('Proyecto')
    expect(safeFolderName('Proyecto.')).toBe('Proyecto')
  })

  it('escribe la memoria por secciones, sin lo sustituido y con los pendientes como casillas', () => {
    const md = memoryNote(
      'Tienda',
      [
        entry('m1', 'decision', 'Todo en TypeScript'),
        entry('m2', 'pending', 'Falta el pago con tarjeta', { by: 'claude', byName: 'Claude', taskTitle: 'Carrito', status: 'provisional' }),
        entry('m3', 'fact', 'Ya no vale', { status: 'superseded' })
      ],
      true,
      Date.UTC(2026, 11, 19)
    )
    expect(md).toContain('proyecto: "Tienda"')
    expect(md).toContain('tags: [kywai, memoria]')
    expect(md).toContain('[[Instrucciones]]')
    expect(md).toContain('## Decisiones\n\n- Todo en TypeScript _(tú, 2026-12-18)_')
    expect(md).toContain('- [ ] Falta el pago con tarjeta _(Claude, «Carrito», 2026-12-18)_')
    expect(md).not.toContain('Ya no vale')
    expect(md).not.toContain('## Datos')
  })

  it('cuenta las notas del usuario sin las de kywai ni las carpetas ocultas', () => {
    dir = mkdtempSync(join(tmpdir(), 'boveda-'))
    mkdirSync(join(dir, '.obsidian'))
    mkdirSync(join(dir, 'kywai', 'Tienda'), { recursive: true })
    mkdirSync(join(dir, 'wiki'))
    writeFileSync(join(dir, '.obsidian', 'app.md'), 'x')
    writeFileSync(join(dir, 'kywai', 'Tienda', 'Memoria.md'), 'x')
    writeFileSync(join(dir, 'wiki', 'Ideas.md'), 'x')
    writeFileSync(join(dir, 'Diario.md'), 'x')
    writeFileSync(join(dir, 'foto.png'), 'x')
    expect(vaultNotes(dir).map((n) => n.rel).sort()).toEqual(['Diario.md', 'wiki/Ideas.md'])
  })
})
