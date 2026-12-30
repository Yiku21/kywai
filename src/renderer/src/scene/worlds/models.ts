import * as THREE from 'three'
import type { StationConfig } from '@shared/types'
import { addCorporateCore, addCorporatePlatform, addCorporateWorld } from './corporateWorlds'

/** Los escenarios con entorno propio: la Oficina de día y de noche (la Ciudad digital se dibuja en Ambient.tsx). */
export type WorldStyle = 'oficina' | 'sede'
export type Vec = [number, number, number]
export type Solid = 'box' | 'cylinder' | 'sphere' | 'ring' | 'leaf' | 'cushion' | 'planter'
export interface Piece {
  shape: Solid
  at: Vec
  size: Vec
  color: string
  glow?: number
  rotation?: Vec
  quaternion?: THREE.Quaternion
}

/** Models are deterministic and batched by geometry/material, including the small details. */
export class Model {
  pieces: Piece[] = []
  add(shape: Solid, at: Vec, size: Vec, color: string, glow = 0, rotation?: Vec) {
    this.pieces.push({ shape, at, size, color, glow, rotation })
  }
  box(at: Vec, size: Vec, color: string, glow = 0, rotation?: Vec) { this.add('box', at, size, color, glow, rotation) }
  ring(at: Vec, radius: number, color: string, rotation: Vec = [Math.PI / 2, 0, 0], glow = 0.6) {
    this.add('ring', at, [radius, radius, radius], color, glow, rotation)
  }
  beam(a: Vec, b: Vec, width: number, color: string, shape: Solid = 'cylinder') {
    const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
    this.pieces.push({ shape, at: a.map((x, i) => (x + b[i]) / 2) as Vec, size: [width, v.length(), width], color,
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()) })
  }
}

/** Architecture stays outside the work area so custom station layouts remain usable. */
export function environmentModel(style: WorldStyle, stations: StationConfig[], detail: boolean): Piece[] {
  const m = new Model()
  addCorporateWorld(m, style, stations, detail)
  return m.pieces
}

/** Platform top remains at y=.2 so the existing robots, pulses and hit areas agree. */
export function platformModel(style: WorldStyle): Piece[] {
  const m = new Model()
  addCorporatePlatform(m, style)
  return m.pieces
}

/** Solid centerpieces; documents and transfer effects remain handled by Core. */
export function centerpieceModel(style: WorldStyle): Piece[] {
  const m = new Model()
  addCorporateCore(m, style)
  return m.pieces
}
