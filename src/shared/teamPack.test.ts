import { describe, expect, it } from 'vitest'
import { findSecret, parsePackCommand, parseTeamPack, slugCommand } from './teamPack'

const NOW = new Date(2026, 10, 29, 10, 0).getTime()

const GOOD = `---
nombre: Equipo de contenido
descripcion: Redacta y revisa
---
## Rol: Redactor de blogs
orden: redactor
agente: claude
plan: sí
Escribe un artículo sobre {tema} con tono cercano.

## Rol: Revisor
Revisa el texto que te paso: {texto}

## Rutina: Resumen del lunes
cuando: lunes a las 9:00
Resume lo que se hizo la semana pasada.

## Notas
Esto es solo documentación.
`

describe('paquetes de equipo en Markdown', () => {
  it('lee roles, rutinas y cabecera; ignora el resto', () => {
    const r = parseTeamPack(GOOD, NOW)
    if (!('pack' in r)) throw new Error(r.errors.join('; '))
    expect(r.pack.name).toBe('Equipo de contenido')
    expect(r.pack.description).toBe('Redacta y revisa')
    expect(r.pack.roles).toEqual([
      { name: 'Redactor de blogs', command: 'redactor', prompt: 'Escribe un artículo sobre {tema} con tono cercano.', askPlan: true, agent: 'claude' },
      { name: 'Revisor', command: 'revisor', prompt: 'Revisa el texto que te paso: {texto}', askPlan: false }
    ])
    expect(r.pack.routines).toEqual([{ name: 'Resumen del lunes', request: 'Resume lo que se hizo la semana pasada.', trigger: { type: 'weekly', days: [1], time: '09:00' } }])
    expect(r.pack.ignored).toEqual(['Notas'])
  })

  it('sin cabecera también vale, con el nombre por defecto', () => {
    const r = parseTeamPack('## Rol: Ayudante\nHaz lo que te pida.', NOW)
    expect('pack' in r && r.pack.name).toBe('Equipo')
    expect('pack' in r && r.pack.roles[0].command).toBe('ayudante')
  })

  it('rechaza el archivo entero si parece traer una clave o una contraseña', () => {
    for (const bad of ['token de acceso: \u0067hp_abcdefghijklmnopqrstuvwxyz0123456789', 'usa \u0073k-ant-abcdefghijklmnopqrstuvwx', 'password: hunter2hunter2', '-----BEGIN RSA PRIVATE KEY-----', '\u0041KIAABCDEFGHIJKLMNOP']) {
      const r = parseTeamPack(`## Rol: A\n${bad}`, NOW)
      expect('errors' in r && r.errors[0]).toMatch(/clave|contraseña|token|AWS/i)
    }
    // Un hueco de plantilla no es una contraseña.
    expect(findSecret('Pregunta por la contraseña: {clave}')).toBeNull()
    expect(findSecret('Revisa el token de sesión del usuario')).toBeNull()
  })

  it('junta todos los errores para arreglarlos de una vez', () => {
    const r = parseTeamPack('## Rol: Vacío\n\n## Rol: Rutina rara\nHaz algo\n## Rol: Directo\norden: rutina\nHaz algo\n## Rutina: Sin hora\nHaz algo\n## Rutina: Hora mala\ncuando: cuando me apetezca\nHaz algo', NOW)
    if (!('errors' in r)) throw new Error('debía fallar')
    expect(r.errors.join('\n')).toContain('«Vacío» no tiene texto')
    expect(r.errors.join('\n')).toContain('«/rutina» ya es una orden de kywai')
    expect(r.errors.join('\n')).toContain('necesita una línea «cuando')
    expect(r.errors.join('\n')).toContain('Hora mala')
  })

  it('pide al menos un rol o una rutina, y respeta los límites', () => {
    expect('errors' in parseTeamPack('---\nnombre: Vacío\n---\n## Notas\nnada', NOW)).toBe(true)
    expect('errors' in parseTeamPack('', NOW)).toBe(true)
    const many = Array.from({ length: 13 }, (_, i) => `## Rol: R${i}\nHaz algo`).join('\n')
    const r = parseTeamPack(many, NOW)
    expect('errors' in r && r.errors.join(' ')).toContain('Como mucho 12')
    expect('errors' in parseTeamPack(`## Rol: Largo\n${'a'.repeat(41_000)}`, NOW)).toBe(true)
  })

  it('el nombre se vuelve una orden válida', () => {
    expect(slugCommand('Redactor de blogs')).toBe('redactor-de-blogs')
    expect(slugCommand('¡Análisis rápido!')).toBe('analisis-rapido')
    expect(slugCommand('???')).toBe('')
  })

  it('«/paquete» y sus formas', () => {
    expect(parsePackCommand('/paquete')).toEqual({ action: 'help' })
    expect(parsePackCommand('/paquete confirmar')).toEqual({ action: 'confirm' })
    expect(parsePackCommand('/pack cancelar')).toEqual({ action: 'cancel' })
    expect(parsePackCommand('/paquete https://github.com/a/b/blob/main/x.md')).toEqual({ action: 'load', source: 'https://github.com/a/b/blob/main/x.md' })
    expect(parsePackCommand('/paquetes ~/equipos/x.md')).toEqual({ action: 'load', source: '~/equipos/x.md' })
    expect(parsePackCommand('/paquetear algo')).toBeNull()
    expect(parsePackCommand('hola /paquete')).toBeNull()
  })
})
