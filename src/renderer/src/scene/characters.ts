// Piezas comunes de los agentes en el espacio 3D: el contrato de un personaje, lo que hace según su cerebro, el parpadeo
// y el modelo propio de «Crea tu agente». El peluche y el objeto de cada agente están en plushCard.ts y objetoCard.ts.
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { RobotBrain } from './robotBrain'

/** Personaje animado listo para poner en la escena. */
export interface Character {
  root: THREE.Group
  /** Altura del modelo (de los pies a la cabeza) en unidades del modelo. */
  height: number
  update(dt: number, brain: RobotBrain, t: number): void
  dispose(): void
}

export interface AgentState {
  visual: RobotBrain['visual']
  eyeSleep: number
  callAmt: number
  checkAmt: number
  fatigue: number
}

/** Lo que hace el agente en el 3D → estado común del peluche y del objeto. */
export function agentStateFor(b: AgentState): string {
  if (b.callAmt > 0.05) return 'notifying'
  if (b.visual === 'offline' || b.eyeSleep > 0.5) return 'sleeping'
  if (b.checkAmt > 0.3) return 'celebrate'
  switch (b.visual) {
    case 'thinking':
      return 'pensando'
    case 'working':
      return 'working'
    case 'waiting':
      return 'humming'
    case 'error':
      return 'failed'
    default:
      return b.fatigue >= 0.6 ? 'drowsy' : 'idle'
  }
}

/** Duración de un parpadeo (s). */
const BLINK = 0.18

/** Cuánto está cerrado el párpado (0 abierto, 1 cerrado) a `dt` segundos del inicio del parpadeo. */
export function blinkAmount(dt: number): number {
  return dt < 0 || dt > BLINK ? 0 : Math.sin((dt / BLINK) * Math.PI)
}

/** Segundos hasta el siguiente parpadeo (entre 2,5 y 6, y a veces uno doble enseguida). `r` es un número al azar de 0 a 1. */
export function nextBlinkGap(r: number): number {
  return r < 0.15 ? 0.25 : 2.5 + r * 3.5
}

const loader = new GLTFLoader()

/**
 * Carga un .glb. En la app de escritorio la interfaz se abre desde file://, donde fetch() no funciona
 * (GLTFLoader lo usa): ahí se lee con XMLHttpRequest, que Electron sí permite, y se interpreta aparte.
 */
async function loadGlb(url: string): Promise<GLTF> {
  const abs = new URL(url, location.href)
  if (abs.protocol !== 'file:') return loader.loadAsync(url)
  const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('GET', abs.href)
    xhr.responseType = 'arraybuffer'
    xhr.onload = () => (xhr.response ? resolve(xhr.response as ArrayBuffer) : reject(new Error(`vacío: ${url}`)))
    xhr.onerror = () => reject(new Error(`no se pudo leer ${url}`))
    xhr.send()
  })
  return loader.parseAsync(buf, '')
}

/**
 * El modelo 3D de «Crea tu agente» (Meshy, sin esqueleto): se deja de 1 m con la base en el suelo y se mueve entero,
 * como una gominola: respira en reposo, bota al trabajar, se ladea al pensar y se hunde despacio al dormir.
 */
export async function buildLookCharacter(url: string): Promise<Character> {
  const gltf = await loadGlb(url)
  const model = gltf.scene
  const materials: THREE.Material[] = []
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true
      o.receiveShadow = false
      o.raycast = () => {}
      const m = (o.material as THREE.MeshStandardMaterial).clone()
      // Brillante, como el dibujo: Meshy lo deja bastante mate.
      m.roughness = Math.min(m.roughness ?? 0.5, 0.3)
      if (m.map) m.map.anisotropy = 4
      o.material = m
      materials.push(m)
    }
  })
  const box = new THREE.Box3().setFromObject(model)
  const size = box.getSize(new THREE.Vector3())
  const k = 1 / Math.max(0.001, size.y)
  model.scale.setScalar(k)
  const center = box.getCenter(new THREE.Vector3())
  model.position.set(-center.x * k, -box.min.y * k, -center.z * k)
  const body = new THREE.Group()
  body.add(model)
  const root = new THREE.Group()
  root.add(body)
  let phase = 0
  return {
    root,
    height: 1,
    update(dt, brain, t) {
      const v = brain.visual
      phase += dt * (v === 'working' ? 7 : v === 'thinking' ? 2.2 : v === 'resting' || v === 'offline' ? 0.8 : 1.8)
      const s = Math.sin(phase)
      if (v === 'working') {
        // Botecitos con aplastar y estirar.
        const up = Math.abs(s)
        body.position.y = up * 0.06
        body.scale.set(1 + (1 - up) * 0.05, 1 - (1 - up) * 0.06, 1 + (1 - up) * 0.05)
        body.rotation.z = 0
      } else if (v === 'resting' || v === 'offline') {
        body.position.y = 0
        body.scale.set(1.04 + s * 0.01, 0.94 + s * 0.015, 1.04 + s * 0.01)
        body.rotation.z = 0.08
      } else {
        // Respira; al pensar o esperar se ladea despacio.
        body.position.y = 0
        body.scale.set(1 - s * 0.012, 1 + s * 0.02, 1 - s * 0.012)
        body.rotation.z = v === 'thinking' || v === 'waiting' ? Math.sin(t * 0.9) * 0.1 : Math.sin(t * 0.6) * 0.025
      }
    },
    dispose() {
      materials.forEach((m) => m.dispose())
      model.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose()
      })
    }
  }
}
