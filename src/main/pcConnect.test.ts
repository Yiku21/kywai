import { describe, expect, it } from 'vitest'
import { parseInstallRequest, resolveProgram, wantsDevices } from './pcConnect'

describe('«/instalar» y «/equipos»', () => {
  it('entiende el programa y el equipo', () => {
    expect(parseInstallRequest('/instalar blender')).toEqual({ program: 'blender' })
    expect(parseInstallRequest('/instalar comfyui en Mac mini')).toEqual({ program: 'comfyui', device: 'Mac mini' })
    expect(parseInstallRequest('/install cask:krita on PC')).toEqual({ program: 'cask:krita', device: 'PC' })
    expect(parseInstallRequest('instala blender')).toBeNull()
    expect(wantsDevices('/equipos')).toBe(true)
    expect(wantsDevices('/equipos y más')).toBe(false)
  })
  it('lo que se pide se lleva al catálogo o a un paquete limpio', () => {
    expect(resolveProgram('Blender')).toBe('blender')
    expect(resolveProgram('winget:KDE.Krita')).toBe('winget:KDE.Krita')
    expect(resolveProgram('algo que no existe xyz')).toBeNull()
  })
})
