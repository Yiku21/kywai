import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mcpSkillGet, mcpSkillList, mcpSkillRead } from './mcpSkills'
import type { Skill } from './skills'

const root = mkdtempSync(join(tmpdir(), 'kywai-mcp-skills-'))
mkdirSync(join(root, 'publicar', 'guias'), { recursive: true })
const md = '---\nname: publicar-version\ndescription: Cómo publicamos una versión\nlicense: MIT\n---\n\n1. Subir el número. Mira guias/pasos.md.\n'
writeFileSync(join(root, 'publicar', 'SKILL.md'), md)
writeFileSync(join(root, 'publicar', 'guias', 'pasos.md'), '# Pasos\n')
writeFileSync(join(root, 'publicar', '.secreto'), 'no')
writeFileSync(join(root, 'informe.md'), '# Informes en tres niveles\n\nResumen, detalle y anexos.\n')

const skills: Skill[] = [
  { name: 'publicar-version', description: 'Cómo publicamos una versión', file: join(root, 'publicar', 'SKILL.md') },
  { name: 'informe', description: 'Informes en tres niveles', file: join(root, 'informe.md') },
  { name: 'con espacios', description: 'No cabe en una dirección', file: join(root, 'informe.md') },
  { name: 'Publicar-Version', description: 'Repetida', file: join(root, 'informe.md') }
]

describe('habilidades por MCP (SEP-2640)', () => {
  it('lista cada una con su encabezado y la huella de cada archivo, sin ocultos ni repetidas', () => {
    const list = mcpSkillList(skills)
    expect(list.map((s) => s.uri)).toEqual(['skill://publicar-version/SKILL.md', 'skill://informe/SKILL.md'])
    const pub = list[0]
    expect(pub.frontmatter).toEqual({ name: 'publicar-version', description: 'Cómo publicamos una versión', license: 'MIT' })
    expect(pub.resources.map((r) => r.uri)).toEqual(['skill://publicar-version/SKILL.md', 'skill://publicar-version/guias/pasos.md'])
    expect(pub.resources[0]).toEqual({ uri: 'skill://publicar-version/SKILL.md', digest: `sha256:${createHash('sha256').update(md).digest('hex')}`, size: Buffer.byteLength(md) })
  })

  it('a un .md sin encabezado se le pone uno, y la huella es la de lo que se sirve', () => {
    const inf = mcpSkillGet(skills, 'skill://informe/SKILL.md')!
    const read = mcpSkillRead(skills, 'skill://informe/SKILL.md')!
    expect(read.mimeType).toBe('text/markdown')
    expect(read.text).toMatch(/^---\nname: informe\ndescription: "Informes en tres niveles"\n---\n\n# Informes/)
    expect(inf.resources[0].digest).toBe(`sha256:${createHash('sha256').update(read.text!).digest('hex')}`)
    expect(inf.frontmatter).toMatchObject({ name: 'informe', description: 'Informes en tres niveles' })
  })

  it('solo da archivos de la ficha: nada fuera de su carpeta ni direcciones raras', () => {
    expect(mcpSkillRead(skills, 'skill://publicar-version/guias/pasos.md')?.text).toBe('# Pasos\n')
    expect(mcpSkillRead(skills, 'skill://publicar-version/../informe.md')).toBeNull()
    expect(mcpSkillRead(skills, 'skill://publicar-version/.secreto')).toBeNull()
    expect(mcpSkillRead(skills, 'skill://otra/SKILL.md')).toBeNull()
    expect(mcpSkillGet(skills, 'skill://publicar-version/guias/pasos.md')).toBeNull()
    expect(mcpSkillGet(skills, 'file:///etc/passwd')).toBeNull()
  })
})
