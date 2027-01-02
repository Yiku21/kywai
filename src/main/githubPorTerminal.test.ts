import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { MemoryEntry } from '@shared/types'
import { NOTA_TERMINAL, haySesionGh, notaTerminal, soloDeGithub, viaDelProyecto, viaGithub, viaParaSiempre } from './githubPorTerminal'

const nota = (text: string, updatedAt: number, status: MemoryEntry['status'] = 'confirmed'): MemoryEntry => ({ id: `m${updatedAt}`, kind: 'preference', text, status, by: 'user', byName: 'Tú', createdAt: updatedAt, updatedAt })

describe('por dónde va GitHub', () => {
  it.each(['Usa GitHub por terminal', 'no uses Composio', 'entra a GitHub desde la terminal', 'usa la terminal para GitHub', 'los PR con gh', 'use GitHub from the terminal', "don't use composio", 'Usa la terminal para el repo', 'usa gh', 'Composio falla, usa GitHub por terminal', 'Usa GitHub por terminal porque Composio falla', 'Para GitHub usa la terminal', 'Para GitHub, usa la terminal', 'Usa git y gh, no Composio', 'Revisa el PR 12 desde la terminal', 'Haz el PR sin Composio', 'No uses Composio. Usa GitHub por terminal.', NOTA_TERMINAL])('terminal: %s', (s) => expect(viaGithub(s)).toBe('terminal'))
  it.each(['usa Composio para GitHub', 'GitHub por Composio, no por terminal', 'Sin problema, usa Composio'])('composio: %s', (s) => expect(viaGithub(s)).toBe('composio'))
  it.each(['Revisa el PR 12 en GitHub', 'abre la terminal', 'no uses la terminal', 'mi correo de Gmail',
    'mirad por qué no funciona Composio con Gmail', '¿Por qué no funciona Composio?', 'No me deja conectar Composio', 'No puedo entrar en Composio', 'No uses Composio para Gmail', 'usa Composio para Gmail',
    'Revisa el PR 12: el color sale mal en la terminal', 'Revisa el PR 5, los errores en consola siguen', 'Haz en el repositorio un CLI que se maneje desde la terminal',
    'Arregla el repo para que se pueda usar desde la terminal', 'Crea un repo con una app que se abra en la terminal', 'Pon en el README del repo cómo instalarlo desde la consola',
    'Haz un CLI que maneje GitHub desde la terminal', 'El script de release usa gh para crear la versión', 'Escribe un tutorial de GitHub desde la terminal', '¿Puedo usar GitHub desde la terminal?', 'No me funciona GitHub desde la terminal'])('no lo dice: %s', (s) => expect(viaGithub(s)).toBeNull())

  it('manda lo de ahora y después lo último confirmado', () => {
    const mem = [nota(NOTA_TERMINAL, 2), nota('GitHub con Composio', 1)]
    expect(viaDelProyecto('revisa el PR', mem)).toBe('terminal')
    expect(viaDelProyecto('esta vez usa Composio', mem)).toBe('composio')
    expect(viaDelProyecto('revisa el PR', [nota(NOTA_TERMINAL, 2, 'provisional')])).toBeNull()
  })
  it('solo se guarda si habla de GitHub y vale para siempre', () => {
    expect(viaParaSiempre('Usa GitHub por terminal')).toBe('terminal')
    expect(viaParaSiempre('Usa Composio para GitHub')).toBe('composio')
    for (const s of ['No uses Composio', 'Esta vez usa GitHub por terminal', 'Revisa el PR 12 desde la terminal']) expect(viaParaSiempre(s)).toBeNull()
  })
  it('sabe si la tarea necesita otra app', () => {
    const title = 'Apps conectadas: GitHub (puede enviar), Gmail y Google Drive'
    expect(viaGithub('No uses GitHub por terminal')).not.toBe('terminal')
    for (const s of ['Revisa el PR de GitHub', 'Mirar los issues', 'Sube la rama']) expect(soloDeGithub(s, title)).toBe(true)
    for (const s of ['Manda el informe por Gmail', 'resume los correos de hoy', 'qué hay en mi calendario mañana', 'Pasa los issues a Notion', 'Arregla el botón']) expect(soloDeGithub(s, title)).toBe(false)
  })
  it('ve la sesión de gh sin leerla', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gh-'))
    try {
      writeFileSync(join(dir, 'hosts.yml'), '')
      expect(haySesionGh({ GH_CONFIG_DIR: dir })).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
  it('la nota no manda a pedir un token si ya hay sesión', () => {
    expect(notaTerminal(false, true)).toContain('ya tiene la sesión')
    expect(notaTerminal(true, false)).toContain('otras apps')
  })
})

it('«deja de usar GitHub por terminal» también lo quita', () => expect(viaGithub('Deja de usar GitHub por terminal')).toBe('composio'))
it('«no uses la terminal para GitHub» vuelve a Composio', () => expect(viaGithub('No uses la terminal para GitHub')).toBe('composio'))
it('«no uses GitHub por Composio» es por terminal', () => expect(viaGithub('No uses GitHub por Composio')).toBe('terminal'))
