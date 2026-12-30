import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Solid } from './models'
import type { corporateSurface } from './corporateWorlds'

type Surface = ReturnType<typeof corporateSurface>

/** Fine-scale surface structure. Generated locally, so the worlds need no asset downloads. */
export function surfaceMaps(surface: Surface) {
  const N = 256, albedo = new Uint8Array(N * N * 4), normals = new Uint8Array(N * N * 4), rough = new Uint8Array(N * N * 4)
  const height = new Float32Array(N * N)
  const hash = (x: number, y: number) => {
    const a = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
    return a - Math.floor(a)
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const noise = hash(x, y), u = x / N * Math.PI * 2, v = y / N * Math.PI * 2
    let h = 0.5, shade = 0.9, r = 0.6
    if (surface === 'alloy' || surface === 'brass') { h = 0.45 + Math.sin(v * 110) * 0.006 + noise * 0.003; shade = 0.97 + noise * 0.015; r = 0.4 + noise * 0.035 }
    if (surface === 'paint') { h = 0.5 + noise * 0.004; shade = 0.97 + noise * 0.02; r = 0.5 + noise * 0.04 }
    if (surface === 'rubber') { h = 0.5 + noise * 0.02; shade = 0.9 + noise * 0.07; r = 0.85 }
    if (surface === 'stone') { const vein = Math.abs(Math.sin(u * 2 + 1.6 * Math.sin(v * 3))); h = 0.5 + noise * 0.004; shade = 0.97 - Math.exp(-vein * 60) * 0.045 + noise * 0.01; r = 0.5 + noise * 0.04 }
    if (surface === 'wood') { h = 0.45 + Math.sin(u * 22 + Math.sin(v * 2) * 2 + Math.sin(u * 4)) * 0.065 + noise * 0.025; shade = 0.65 + h * 0.45; r = 0.7 }
    if (surface === 'leaf') { h = 0.5 + Math.exp(-Math.abs(x - N / 2) * 0.4) * 0.1; shade = 0.7 + Math.sin(u) * 0.12 + noise * 0.06; r = 0.5 }
    height[y * N + x] = h
    const k = (y * N + x) * 4
    albedo.set([shade * 255, shade * 255, shade * 255, 255], k)
    rough.set([r * 255, r * 255, r * 255, 255], k)
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = height[y * N + (x + 1) % N] - height[y * N + (x + N - 1) % N]
    const dy = height[((y + 1) % N) * N + x] - height[((y + N - 1) % N) * N + x]
    const n = new THREE.Vector3(-dx * 1.5, -dy * 1.5, 1).normalize()
    normals.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], (y * N + x) * 4)
  }
  const texture = (data: Uint8Array) => {
    const t = new THREE.DataTexture(data, N, N)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    t.needsUpdate = true
    return t
  }
  const map = texture(albedo)
  map.colorSpace = THREE.SRGBColorSpace
  return { map, normalMap: texture(normals), roughnessMap: texture(rough) }
}

/** Curved, bevelled silhouettes replace the blockout primitives. */
export function detailedGeometry(shape: Solid, small = false): THREE.BufferGeometry {
  switch (shape) {
    case 'cushion': {
      const g=new RoundedBoxGeometry(1,1,1,6,.19),p=g.getAttribute('position')
      for(let i=0;i<p.count;i++) p.setZ(i,p.getZ(i)*(1+.12*Math.cos(p.getX(i)*Math.PI)*Math.cos(p.getY(i)*Math.PI)))
      g.computeVertexNormals();return g
    }
    case 'planter': return new THREE.LatheGeometry([[.61,-.5],[.88,.46],[.97,.46],[.99,.56],[.84,.56],[.79,.39],[.54,-.41],[.61,-.5]].map(([x,y])=>new THREE.Vector2(x,y)),64)
    case 'box': return new RoundedBoxGeometry(1, 1, 1, small ? 1 : 3, 0.035)
    case 'cylinder': {
      if (small) return new THREE.CylinderGeometry(1, 1, 1, 12, 1)
      // Borde redondeado real: conserva radio/altura y recoge la luz en columnas y maquinaria.
      return new THREE.LatheGeometry([
        [0, -.5], [.965, -.5], [.99, -.49], [1, -.465],
        [1, .465], [.99, .49], [.965, .5], [0, .5]
      ].map(([r, y]) => new THREE.Vector2(r, y)), 64)
    }
    case 'sphere': return new THREE.SphereGeometry(1, small ? 12 : 64, small ? 8 : 32)
    case 'ring': return new THREE.TorusGeometry(1, 0.012, small ? 6 : 12, small ? 40 : 128)
    case 'leaf': {
      const g = new THREE.PlaneGeometry(1, 1, 8, 10), p = g.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), x = p.getX(i), width = Math.pow(Math.sin((y + 0.5) * Math.PI), 0.75)
        p.setXYZ(i, x * width, y, Math.abs(x) * -0.14 + Math.sin((y + 0.5) * Math.PI) * 0.09)
      }
      g.computeVertexNormals()
      return g
    }
  }
}
