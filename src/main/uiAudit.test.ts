import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AUDIT_PAGE, GUION_FILE, MAX_STEPS, mergeProblems, outlineText, parseSteps, readGuion, stepsScript } from './uiAudit'

const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('revisión de la pantalla medida', () => {
  it('entiende el guion: pulsar, escribir, tecla y esperar (con tope)', () => {
    expect(parseSteps(undefined)).toEqual({ steps: [] })
    expect(parseSteps([{ clic: ' Enviar ' }, { escribir: 'yo@ejemplo.com', en: 'Correo' }, { tecla: 'Enter' }, { esperar: 99_000 }])).toEqual({
      steps: [{ clic: 'Enviar' }, { escribir: 'yo@ejemplo.com', en: 'Correo' }, { tecla: 'Enter' }, { esperar: 5000 }]
    })
    // También como { pasos: [...] }, que es como lo suele escribir un agente en el archivo.
    expect(parseSteps({ pasos: [{ clic: 'Menú' }] })).toEqual({ steps: [{ clic: 'Menú' }] })
  })

  it('un guion que no se entiende dice qué paso falla, en vez de seguir a medias', () => {
    expect(parseSteps([{ clic: 'A' }, { saltar: 'B' }]).error).toMatch(/Paso 2 no válido/)
    expect(parseSteps([{ tecla: 'F12' }]).error).toMatch(/Paso 1/)
    expect(parseSteps('pulsa enviar').error).toMatch(/lista de pasos/)
    expect(parseSteps(Array.from({ length: MAX_STEPS + 1 }, () => ({ clic: 'x' }))).error).toMatch(/como mucho 15/)
  })

  it('lee el guion que dejó el agente en la carpeta', () => {
    const dir = mkdtempSync(join(tmpdir(), 'guion-'))
    dirs.push(dir)
    expect(readGuion(dir)).toEqual({ steps: [] })
    mkdirSync(join(dir, '.ai-cowork'))
    writeFileSync(join(dir, GUION_FILE), '[{"clic": "Comprar"}]')
    expect(readGuion(dir)).toEqual({ steps: [{ clic: 'Comprar' }] })
    writeFileSync(join(dir, GUION_FILE), '{roto')
    expect(readGuion(dir).error).toMatch(/no es JSON válido/)
  })

  it('los scripts que corren en la página son JavaScript válido', () => {
    expect(() => new Function(`return ${AUDIT_PAGE}`)).not.toThrow()
    expect(() => new Function(`return ${stepsScript([{ clic: 'Enviar «ya»' }, { escribir: "l'O\"\n", en: 'Nombre' }])}`)).not.toThrow()
  })

  it('un fallo que sale en ordenador y en móvil se cuenta una vez', () => {
    expect(
      mergeProblems([
        { view: 'escritorio', problems: ['Imágenes que no cargan: a.png'] },
        { view: 'móvil', problems: ['Imágenes que no cargan: a.png', 'La página mide 700 px de ancho y la pantalla 390'] }
      ])
    ).toEqual(['[escritorio y móvil] Imágenes que no cargan: a.png', '[móvil] La página mide 700 px de ancho y la pantalla 390'])
    expect(mergeProblems([{ view: 'escritorio', problems: [] }])).toEqual([])
  })

  it('el esquema se corta sin partir una línea', () => {
    const lines = Array.from({ length: 50 }, (_, i) => `- botón «Botón ${i}»`)
    const out = outlineText(lines, 100)
    expect(out.length).toBeLessThan(110)
    expect(out.endsWith('- …')).toBe(true)
    expect(out.split('\n').slice(0, -1).every((l) => lines.includes(l))).toBe(true)
  })
})
