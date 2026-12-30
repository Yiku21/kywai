// Las líneas de la esfera del núcleo (Core.tsx).
import * as THREE from 'three'

/** Paralelos y meridianos de la esfera (líneas finas). */
export function sphereWire(r: number): THREE.BufferGeometry {
  const pts: number[] = []
  const seg = 72
  const ring = (lat: number, i: number, n: number): THREE.Vector3 => {
    const a = (i / n) * Math.PI * 2
    return new THREE.Vector3(Math.cos(lat) * Math.sin(a) * r, Math.sin(lat) * r, Math.cos(lat) * Math.cos(a) * r)
  }
  for (let k = -3; k <= 3; k++) {
    const lat = (k / 4) * (Math.PI / 2)
    for (let i = 0; i < seg; i++) {
      const a = ring(lat, i, seg)
      const b = ring(lat, i + 1, seg)
      pts.push(a.x, a.y, a.z, b.x, b.y, b.z)
    }
  }
  for (let m = 0; m < 12; m++) {
    const lon = (m / 12) * Math.PI * 2
    for (let i = 0; i < seg / 2; i++) {
      const la = -Math.PI / 2 + (i / (seg / 2)) * Math.PI
      const lb = -Math.PI / 2 + ((i + 1) / (seg / 2)) * Math.PI
      pts.push(
        Math.cos(la) * Math.sin(lon) * r, Math.sin(la) * r, Math.cos(la) * Math.cos(lon) * r,
        Math.cos(lb) * Math.sin(lon) * r, Math.sin(lb) * r, Math.cos(lb) * Math.cos(lon) * r
      )
    }
  }
  return lines(pts)
}

function lines(pts: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  return g
}
