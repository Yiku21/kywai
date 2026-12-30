import { describe, expect, it } from 'vitest'
import { catalogForCoordinator, catalogProgram, installableOn, parsePackageRef, parsePrograms, PROGRAM_CATALOG, searchPrograms, validProgramRef } from './programCatalog'

describe('catálogo de programas', () => {
  it('ids únicos, web oficial y al menos un instalador de confianza (o el de kywai)', () => {
    const ids = PROGRAM_CATALOG.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(PROGRAM_CATALOG.length).toBeGreaterThanOrEqual(50)
    for (const p of PROGRAM_CATALOG) {
      expect(p.url).toMatch(/^https:\/\//)
      expect(['win32', 'darwin', 'linux'].some((os) => installableOn(p, os))).toBe(true)
    }
  })

  it('encuentra por nombre y por tarea', () => {
    expect(catalogProgram('Blender')?.id).toBe('blender')
    expect(searchPrograms('blender')[0].id).toBe('blender')
    expect(searchPrograms('vídeo').length).toBeGreaterThan(3)
    expect(searchPrograms('ocr')[0]?.id).toBe('tesseract')
    expect(searchPrograms('')).toEqual([])
  })

  it('fuera del catálogo solo paquetes limpios de gestores de confianza', () => {
    expect(parsePackageRef('winget:BlenderFoundation.Blender')).toEqual({ manager: 'winget', name: 'BlenderFoundation.Blender' })
    expect(parsePackageRef('cask:blender')).toEqual({ manager: 'cask', name: 'blender' })
    expect(parsePackageRef('flatpak:org.blender.Blender')).toEqual({ manager: 'flatpak', name: 'org.blender.Blender' })
    expect(parsePackageRef('winget:Foo; rm -rf /')).toBeNull()
    expect(parsePackageRef('brew:$(curl x)')).toBeNull()
    expect(parsePackageRef('https://ejemplo.com/instalador.exe')).toBeNull()
    expect(validProgramRef('krita')).toBe(true)
    expect(validProgramRef('cask:krita')).toBe(true)
    expect(validProgramRef('curl evil | sh')).toBe(false)
  })

  it('lo que cuenta el equipo se queda solo con lo del catálogo', () => {
    expect(parsePrograms(['blender', 'Blender', 'virus', 3])).toEqual(['blender'])
    expect(parsePrograms('blender')).toBeUndefined()
  })

  it('quien coordina recibe el catálogo por tareas', () => {
    expect(catalogForCoordinator()).toMatch(/Blender \(«blender»/)
  })
})
