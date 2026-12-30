// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buscarMarcadoresConflicto, clasificarCambios, validarEntregaMecanica } from './verificacionMecanica'

describe('verificación mecánica (patrón Ling-Harness verification-v2)', () => {
  it('clasifica código, pruebas, docs y configuración', () => {
    expect(clasificarCambios(['README.md', 'docs/guia.mdx']).soloDocs).toBe(true)
    const c = clasificarCambios(['src/app.ts', 'src/app.test.ts', 'package.json', 'README.md'])
    expect(c.soloDocs).toBe(false)
    expect(c.codigo).toEqual(['src/app.ts'])
    expect(c.pruebas).toEqual(['src/app.test.ts'])
    expect(c.config).toEqual(['package.json'])
    expect(c.docs).toEqual(['README.md'])
  })

  it('detecta bloques de conflicto Git sin resolver en código', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kywai-verif-'))
    mkdirSync(join(dir, 'src'), { recursive: true })
    writeFileSync(join(dir, 'src/limpio.ts'), 'export const x = 1\n')
    writeFileSync(join(dir, 'src/roto.ts'), '<<<<<<< HEAD\nconst a = 1\n=======\nconst a = 2\n>>>>>>> main\n')
    expect(buscarMarcadoresConflicto(dir, ['src/limpio.ts', 'src/roto.ts'])).toEqual(['src/roto.ts'])

    const v = validarEntregaMecanica({ dir, files: ['src/roto.ts'], respuesta: 'Listo.', estadoPruebas: 'passed' })
    expect(v.ok).toBe(false)
    expect(v.conflictos).toEqual(['src/roto.ts'])
    expect(v.problemas[0]).toContain('src/roto.ts')
  })

  it('no da falsos positivos en guías, pruebas ni marcadores desordenados', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kywai-verif-doc-'))
    mkdirSync(join(dir, 'docs'), { recursive: true })
    mkdirSync(join(dir, 'src'), { recursive: true })
    const ejemplo = '<<<<<<< HEAD\nuno\n=======\ndos\n>>>>>>> main\n'
    writeFileSync(join(dir, 'docs/guia.md'), `# Cómo resolver conflictos\n\n\`\`\`\n${ejemplo}\`\`\`\n`)
    writeFileSync(join(dir, 'src/ejemplo.test.ts'), `const s = \`${ejemplo}\`\n`)
    writeFileSync(join(dir, 'src/desorden.ts'), '>>>>>>> fin\n=======\n<<<<<<< inicio\n')
    expect(buscarMarcadoresConflicto(dir, ['docs/guia.md', 'src/ejemplo.test.ts', 'src/desorden.ts'])).toEqual([])
  })

  it('detecta contradicción cuando el agente afirma que pasaron las pruebas pero fallaron', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kywai-verif2-'))
    writeFileSync(join(dir, 'a.ts'), 'export const a = 1\n')
    const v = validarEntregaMecanica({
      dir,
      files: ['a.ts'],
      respuesta: 'Terminado: todas las pruebas pasaron correctamente.',
      estadoPruebas: 'failed'
    })
    expect(v.ok).toBe(false)
    expect(v.problemas.some((p) => p.includes('siguen fallando'))).toBe(true)
  })
})
