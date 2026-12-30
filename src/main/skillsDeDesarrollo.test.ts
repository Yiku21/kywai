import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PACK_SOURCES } from './skillPack'

// Las librerías ofensivas de .claude/skills (claude-red y claude-bughunter) son solo para que Claude audite el propio
// código de kywai: no viajan con la app ni se instalan en los equipos de la gente. Estas pruebas lo dejan fijo.
const repo = join(__dirname, '..', '..')
const OFENSIVAS = /snailsploit|claude-red|elementalsouls|bughunter/i

describe('skills de desarrollo fuera de la app', () => {
  it('el núcleo de kywai 2.0 (Tauri) solo copia out/nucleo y out/renderer', () => {
    const script = readFileSync(join(repo, 'scripts', 'empaquetar-nucleo.mjs'), 'utf8')
    expect(script).not.toMatch(/\.claude/)
    expect(script).toContain("for (const parte of ['nucleo', 'renderer'])")
  })

  // Lo de kywai Cloud y el móvil no está en la copia pública (scripts/abierto): sin nube/, no se prueba.
  it.runIf(existsSync('nube'))('la imagen de kywai Cloud solo se queda con out/, build/ y las dependencias', () => {
    const docker = readFileSync(join(repo, 'nube', 'docker', 'Dockerfile'), 'utf8')
    expect(docker).toContain('cp -r out build package.json package-lock.json /app/')
    expect(docker).toContain('COPY --from=construir --chown=kywai:kywai /app /app')
    expect(docker).not.toMatch(/COPY[^\n]*\.claude/)
  })

  it('el paquete de habilidades que se instala en los equipos no trae las ofensivas', () => {
    expect(PACK_SOURCES.filter((s) => OFENSIVAS.test(s.source))).toEqual([])
  })
})
