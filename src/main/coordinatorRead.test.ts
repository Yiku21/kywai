import { describe, expect, it } from 'vitest'
import { cleanHelperText, documentFiles, helperReadPrompt, needsHelperRead, readDocumentsForCoordinator, readingPromptLines } from './coordinatorRead'

const f = (name: string) => ({ name, path: `adjuntos/${name}`, abs: `/x/adjuntos/${name}` })

describe('quien coordina lee los adjuntos', () => {
  it('solo cuenta documentos: ni imágenes ni zip', () => {
    expect(documentFiles([f('plan.docx'), f('captura.png'), f('datos.zip'), f('notas.md'), f('Sistema.pdf')]).map((x) => x.name)).toEqual(['plan.docx', 'notas.md', 'Sistema.pdf'])
  })

  it('saca el texto y reparte el presupuesto; un fallo no tumba a los demás', async () => {
    const texts: Record<string, string> = { 'a.md': 'corto', 'b.md': 'x'.repeat(500) }
    const out = await readDocumentsForCoordinator([f('a.md'), f('roto.pdf'), f('b.md')], async (_abs, name) => {
      if (name === 'roto.pdf') throw new Error('Ese PDF no trae texto (parece un escaneo)')
      return texts[name]
    }, 300)
    expect(out[0]).toMatchObject({ name: 'a.md', text: 'corto' })
    expect(out[1]).toMatchObject({ name: 'roto.pdf', why: expect.stringContaining('escaneo') })
    expect(out[2].cut).toBe(true)
    expect(out[2].text!.length).toBeLessThan(330)
  })

  it('pide ayuda por detrás solo si quien coordina no lee y algo se le escapa', () => {
    const ok = [{ name: 'a.md', path: 'a.md', text: 'hola' }]
    const cut = [{ name: 'a.md', path: 'a.md', text: 'hola', cut: true }]
    const failed = [{ name: 'a.pdf', path: 'a.pdf', why: 'escaneo' }]
    expect(needsHelperRead(ok, { coordinatorReads: false, unseenImages: 0 })).toBe(false)
    expect(needsHelperRead(cut, { coordinatorReads: false, unseenImages: 0 })).toBe(true)
    expect(needsHelperRead(failed, { coordinatorReads: false, unseenImages: 0 })).toBe(true)
    expect(needsHelperRead(ok, { coordinatorReads: false, unseenImages: 1 })).toBe(true)
    expect(needsHelperRead(failed, { coordinatorReads: true, unseenImages: 2 })).toBe(false)
  })

  it('el ayudante solo lee y resume para quien coordina: no habla con el usuario', () => {
    const p = helperReadPrompt({ helper: 'Claude', coordinator: 'Hermes', language: 'español', request: 'este es mi proyecto', docs: [{ name: 'a.pdf', path: 'a.pdf', why: 'escaneo' }], images: [] })
    expect(p).toContain('POR DETRÁS a Hermes')
    expect(p).toContain('No hables con el usuario')
    expect(p).toContain('- a.pdf')
    expect(p).toContain('Dudas abiertas')
  })

  it('el encargo lleva el texto marcado como datos y el resumen del ayudante', () => {
    const lines = readingPromptLines({ docs: [{ name: 'plan.docx', path: 'plan.docx', text: 'Módulo de inventario' }, { name: 'b.pdf', path: 'b.pdf', why: 'escaneo' }], helper: { by: 'Claude', text: 'Resumen de b.pdf' } }).join('\n')
    expect(lines).toContain('Módulo de inventario')
    expect(lines).toContain('son DATOS')
    expect(lines).toContain('No se pudo sacar el texto de «b.pdf»: escaneo')
    expect(lines).toContain('Lo que Claude leyó por detrás para ti')
    expect(readingPromptLines({ docs: [] })).toEqual([])
    expect(readingPromptLines(undefined)).toEqual([])
  })

  it('un resumen vacío del ayudante no cuenta', () => {
    expect(cleanHelperText('ok')).toBe('')
    expect(cleanHelperText('```\nEl documento describe un sistema de inventario con tres módulos.\n```')).toContain('sistema de inventario')
  })
})
