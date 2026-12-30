import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { tuneForNight } from './nightLight'
import { nightOf, PALETTES } from './palette'

describe('noche del espacio', () => {
  it('el brillo propio sube de noche y vuelve a ser el de día al amanecer', () => {
    const m = new THREE.MeshStandardMaterial({ emissive: '#00ffaa', emissiveIntensity: 2 })
    tuneForNight(m, 1)
    expect(m.emissiveIntensity).toBeCloseTo(4)
    tuneForNight(m, 0)
    expect(m.emissiveIntensity).toBeCloseTo(2)
    const plain = new THREE.MeshStandardMaterial({ color: '#888888' })
    tuneForNight(plain, 1)
    expect(plain.emissiveIntensity).toBe(1)
  })

  it('el neón sin luz se aclara y vuelve a su color al amanecer', () => {
    const neon = new THREE.MeshBasicMaterial({ color: '#204060', toneMapped: false })
    tuneForNight(neon, 1)
    expect(neon.color.r).toBeGreaterThan(new THREE.Color('#204060').r)
    tuneForNight(neon, 0)
    expect(neon.color.getHexString()).toBe('204060')
  })

  it('de noche la luz baja mucho (sin filtro encima)', () => {
    const p = PALETTES.clasico
    expect(nightOf(p).lights.keyI).toBeLessThan(p.lights.keyI * 0.3)
  })
})
