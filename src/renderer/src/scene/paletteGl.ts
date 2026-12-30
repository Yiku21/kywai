// Las piezas de la paleta que necesitan el motor 3D (three): la mezcla de los brillos y los colores de los shaders del
// suelo, la ciudad y los paneles. Van aparte de palette.ts para que el tema (lib/theme.ts, que carga la ventana al abrir)
// no arrastre three al arranque: así el 3D solo se descarga al abrir el 3D.
import * as THREE from 'three'
import { palette, type ScenePalette } from './palette'

type V3 = [number, number, number]

/** Mezcla de los brillos: sumados en los temas oscuros; normales en los claros (sumados no se verían). */
export function glowBlending(): THREE.Blending {
  return palette.light ? THREE.NormalBlending : THREE.AdditiveBlending
}

const vec = (v: V3): THREE.Vector3 => new THREE.Vector3(...v)

/** Tinta del texto de los paneles (panelFrag). */
export function panelInk(p: ScenePalette = palette): THREE.Vector3 {
  return vec(p.ink ?? [1, 1, 1])
}

/** Uniforms del cristal esmerilado de los paneles (panelFrag); sin él, los hologramas de siempre. */
export function panelFrost(p: ScenePalette = palette): { uFrost: { value: number }; uFrostColor: { value: THREE.Vector3 } } {
  return { uFrost: { value: p.frost?.opacity ?? 0 }, uFrostColor: { value: vec(p.frost?.color ?? [0, 0, 0]) } }
}

/** Colores del suelo para su shader (floorFrag). */
export function floorUniforms(p: ScenePalette = palette): Record<string, { value: THREE.Vector3 | number }> {
  return {
    uFloorA: { value: vec(p.floorA) },
    uFloorB: { value: vec(p.floorB) },
    uFloorLine: { value: vec(p.floorLine) },
    uFloorTile: { value: vec(p.floorTile) },
    uFloorGlow: { value: vec(p.floorGlow) },
    uFloorSide: { value: vec(p.floorSide) }
  }
}

/** Colores de la ciudad para su shader (cityFrag). */
export function cityUniforms(p: ScenePalette = palette): Record<string, { value: THREE.Vector3 | number }> {
  return {
    uCityA: { value: vec(p.cityA) },
    uCityB: { value: vec(p.cityB) },
    uWin0: { value: vec(p.windows[0]) },
    uWin1: { value: vec(p.windows[1]) },
    uWin2: { value: vec(p.windows[2]) },
    uWinDim: { value: vec(p.windowDim) },
    uEdge0: { value: vec(p.edges[0]) },
    uEdge1: { value: vec(p.edges[1]) },
    uRoof: { value: vec(p.roof) },
    uLight: { value: p.light ? 1 : 0 }
  }
}
