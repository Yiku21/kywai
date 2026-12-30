import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mentionsSecret, namesUsedInFolder, secretsForTask, secretWords } from './secretosDeTarea'
import { secretsPromptNote } from './projectSecrets'

const all = { GHL_PIT: 'pit-1234', OPENAI_API_KEY: 'sk-5678', STRIPE_SECRET_KEY: 'sk_live_9' }

describe('qué secretos recibe cada tarea', () => {
  it('una tarea que no necesita un secreto no lo recibe en su entorno', async () => {
    const r = await secretsForTask({ all, always: [], text: 'Cambia el color del botón de la portada' })
    expect(r.env).toEqual({})
    expect(r.left.sort()).toEqual(Object.keys(all).sort())
  })

  it('recibe los que nombra lo pedido, por nombre o por su parte propia', async () => {
    const r = await secretsForTask({ all, always: [], text: 'Publica el post en GHL y resume con OpenAI' })
    expect(r.env).toEqual({ GHL_PIT: 'pit-1234', OPENAI_API_KEY: 'sk-5678' })
    expect(r.left).toEqual(['STRIPE_SECRET_KEY'])
    expect((await secretsForTask({ all, always: [], text: 'usa $STRIPE_SECRET_KEY' })).env).toEqual({ STRIPE_SECRET_KEY: 'sk_live_9' })
  })

  it('no se confunde con palabras genéricas ni con trozos de otras palabras', () => {
    expect(secretWords('OPENAI_API_KEY')).toEqual(['OPENAI'])
    expect(secretWords('GHL_PIT')).toEqual(['GHL'])
    expect(mentionsSecret('pon una API key nueva', 'OPENAI_API_KEY')).toBe(false)
    expect(mentionsSecret('arregla el stripes.css', 'STRIPE_SECRET_KEY')).toBe(false)
    expect(mentionsSecret('cobra con Stripe', 'STRIPE_SECRET_KEY')).toBe(true)
  })

  it('«Todas las tareas» y el código del proyecto también cuentan', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'secretos-tarea-'))
    mkdirSync(join(dir, 'src'))
    mkdirSync(join(dir, 'node_modules', 'x'), { recursive: true })
    writeFileSync(join(dir, 'src', 'pagos.ts'), 'const key = process.env.STRIPE_SECRET_KEY\n')
    writeFileSync(join(dir, 'node_modules', 'x', 'i.js'), 'process.env.OPENAI_API_KEY')
    expect([...(await namesUsedInFolder(dir, ['STRIPE_SECRET_KEY', 'OPENAI_API_KEY']))]).toEqual(['STRIPE_SECRET_KEY'])
    const r = await secretsForTask({ all, always: ['GHL_PIT'], text: 'Arregla el formulario', dir })
    expect(Object.keys(r.env).sort()).toEqual(['GHL_PIT', 'STRIPE_SECRET_KEY'])
    expect(r.left).toEqual(['OPENAI_API_KEY'])
  })

  it('el encargo nombra los que se quedan fuera, sin su valor', () => {
    const note = secretsPromptNote(['GHL_PIT'], {}, ['OPENAI_API_KEY'])
    expect(note).toContain('$GHL_PIT')
    expect(note).toContain('OPENAI_API_KEY')
    expect(note).not.toContain('sk-5678')
    expect(secretsPromptNote([], {}, ['OPENAI_API_KEY'])).toContain('no recibe')
  })
})
