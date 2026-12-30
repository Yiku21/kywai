import { afterAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as store from './projects'
import { instructionsOf, memoryPromptSections } from './memory'
import { createProjectWithContext, expandContextPaths } from './nuevoProyecto'
import { setRutasPrivadas } from './rutasPrivadas'

const root = mkdtempSync(join(tmpdir(), 'kywai-nuevo-'))
const docs = mkdtempSync(join(tmpdir(), 'kywai-nuevo-docs-'))
store.initProjects(root)
afterAll(() => {
  store.flushAll()
  rmSync(root, { recursive: true, force: true })
  rmSync(docs, { recursive: true, force: true })
})

writeFileSync(join(docs, 'brief.md'), '# Brief\n')
mkdirSync(join(docs, 'carpeta', 'node_modules'), { recursive: true })
mkdirSync(join(docs, 'carpeta', '.git'), { recursive: true })
writeFileSync(join(docs, 'carpeta', 'precios.csv'), 'a,b\n')
writeFileSync(join(docs, 'carpeta', '.oculto'), 'x')
writeFileSync(join(docs, 'carpeta', 'node_modules', 'pesado.js'), 'x')

describe('ventana «Nuevo proyecto»', () => {
  it('de una carpeta copia sus archivos, sin ocultos ni dependencias', () => {
    const files = expandContextPaths([join(docs, 'carpeta'), join(docs, 'brief.md'), 'relativa.txt', join(docs, 'no-existe')])
    expect(files.map((f) => f.split(/[\\/]/).pop())).toEqual(['precios.csv', 'brief.md'])
  })

  it.skipIf(process.platform === 'win32')('no copia lo privado de kywai ni sigue enlaces, y sus proyectos sí', () => {
    const base = mkdtempSync(join(tmpdir(), 'kywai-nuevo-datos-'))
    const data = join(base, 'AI Cowork')
    const mio = join(data, 'workspace', 'projects', 'p')
    mkdirSync(mio, { recursive: true })
    writeFileSync(join(data, 'clave-local.key'), 'x')
    writeFileSync(join(data, 'workspace', 'config.json'), 'x')
    writeFileSync(join(mio, 'mio.txt'), 'x')
    symlinkSync(join(docs, 'brief.md'), join(mio, 'enlace.md'))
    setRutasPrivadas({ data, workspaces: [join(data, 'workspace')] })
    try {
      expect(expandContextPaths([base, join(data, 'clave-local.key')]).map((f) => f.split('/').pop())).toEqual(['mio.txt'])
      const p = createProjectWithContext('Sin claves', { filePaths: [join(data, 'clave-local.key')] })
      expect(store.getProject(p.id).attachments).toEqual([])
      expect(store.copyAttachments(p.id, [join(data, 'clave-local.key'), join(mio, 'mio.txt')]).map((a) => a.name)).toEqual(['mio.txt'])
    } finally {
      setRutasPrivadas(null)
      rmSync(base, { recursive: true, force: true })
    }
  })

  it('guarda de qué trata como instrucciones y los archivos como documentos de referencia', () => {
    const p = createProjectWithContext('Web nueva', {
      about: '  Rediseñar la web  ',
      filePaths: [join(docs, 'brief.md'), join(docs, 'carpeta')]
    })
    expect(p.name).toBe('Web nueva')
    expect(instructionsOf(p.id)).toBe('Rediseñar la web')
    const st = store.getProject(p.id)
    expect(st.attachments.map((a) => a.name).sort()).toEqual(['brief.md', 'precios.csv'])
    expect(st.contextIds).toHaveLength(2)
    const prompt = memoryPromptSections(p.id).join('\n')
    expect(prompt).toContain('Rediseñar la web')
    expect(prompt).toContain('## Documentos de referencia del proyecto')
    expect(prompt).toContain(join(p.dir, 'attachments', 'brief.md'))
  })

  it('solo con el nombre funciona como antes', () => {
    const p = createProjectWithContext('Solo nombre')
    expect(instructionsOf(p.id)).toBe('')
    expect(store.getProject(p.id).contextIds).toBeUndefined()
    expect(memoryPromptSections(p.id).join('\n')).not.toContain('Documentos de referencia')
  })
})
