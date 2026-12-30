import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { StationConfig } from '@shared/types'
import type { QualitySettings } from '../quality'
import { registry } from '../registry'
import { centerpieceModel, environmentModel, platformModel, type Piece, type WorldStyle } from './models'
import { detailedGeometry, surfaceMaps } from './surfaces'
import { useCowork } from '@/store/cowork'
import { CORPORATE_GLASS, corporateSurface } from './corporateWorlds'

/** Shared geometry and material per batch; cleaned up when changing theme. No per-frame rebuilds. */
export function WorldModel({ pieces, style }: { pieces: Piece[]; style: WorldStyle }) {
  const resources = useMemo(() => {
    const textures = new Map<string, ReturnType<typeof surfaceMaps>>()
    const geometry = new Map<string, THREE.BufferGeometry>()
    const wind = { value: 0 }
    const groups = new Map<string, Piece[]>()
    for (const p of pieces) {
      const key = `${p.shape}:${p.color}:${p.glow ?? 0}`
      const group = groups.get(key) ?? []
      group.push(p)
      groups.set(key, group)
    }
    const batches = [...groups].map(([key, parts]) => {
      const first = parts[0]
      const small = parts.every(p => Math.max(...p.size) < 0.13)
      const geometryKey = `${first.shape}:${small}`
      if (!geometry.has(geometryKey)) geometry.set(geometryKey, detailedGeometry(first.shape, small))
      const geo = geometry.get(geometryKey)!
      const surface = corporateSurface(first.shape, first.color)
      if (!textures.has(surface)) textures.set(surface, surfaceMaps(surface))
      const maps = textures.get(surface)!
      const metallic = surface === 'alloy' || surface === 'brass'
      const mat = new THREE.MeshPhysicalMaterial({ color: first.color, roughness: 1,
        metalness: metallic ? 0.72 : 0.02, ...maps,
        normalScale: new THREE.Vector2(0.35, 0.35), clearcoat: surface === 'stone' || surface === 'paint' ? 0.25 : metallic ? 0.08 : 0,
        clearcoatRoughness: 0.3, envMapIntensity: metallic ? 1.0 : 0.7,
        side: first.shape === 'leaf' ? THREE.DoubleSide : THREE.FrontSide,
        emissive: first.color, emissiveIntensity: first.glow || 0 })
      // Vidrio de los muros cortina y las salas de reuniones de los temas de empresa: se ve la ciudad a través.
      if (CORPORATE_GLASS.includes(first.color)) { mat.map=null;mat.normalMap=null;mat.roughnessMap=null;mat.roughness=.06;mat.metalness=.1;mat.clearcoat=1;mat.transparent=true;mat.opacity=style === 'oficina' ? .16 : .2;mat.depthWrite=false;mat.envMapIntensity=1.4 }
      if (first.shape === 'leaf') {
        mat.onBeforeCompile = shader => {
          shader.uniforms.worldWind = wind
          shader.vertexShader = `uniform float worldWind;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.x += sin(worldWind + instanceMatrix[3].x * 0.8 + instanceMatrix[3].z * 0.5) * 0.035 * (position.y + 0.5);`)
        }
        mat.customProgramCacheKey = () => 'world-leaf-wind'
      }
      const mesh = new THREE.InstancedMesh(geo, mat, parts.length)
      mesh.castShadow = !small && !(first.glow && first.glow > 0.4) && !CORPORATE_GLASS.includes(first.color)
      mesh.receiveShadow = true
      const matrix = new THREE.Matrix4(), pos = new THREE.Vector3(), size = new THREE.Vector3(), quat = new THREE.Quaternion()
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i]
        quat.copy(p.quaternion ?? new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rotation ?? [0, 0, 0]))))
        matrix.compose(pos.set(...p.at), quat, size.set(...p.size))
        mesh.setMatrixAt(i, matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
      mesh.name = `world-${key}`
      return mesh
    })
    return { batches, textures, geometry, wind }
  }, [pieces, style])
  useFrame(() => {
    resources.wind.value = useCowork.getState().reducedEffects ? 0 : registry.time * 0.7
  })
  useEffect(() => () => {
    resources.textures.forEach(maps => Object.values(maps).forEach(t => t.dispose()))
    resources.geometry.forEach(g => g.dispose())
    resources.batches.forEach(m => {
      ;(m.material as THREE.Material).dispose()
      m.dispose()
    })
  }, [resources])
  return <group>{resources.batches.map(m => <primitive key={m.uuid} object={m} />)}</group>
}

export function WorldPlatform({ style }: { style: WorldStyle }) {
  const pieces = useMemo(() => platformModel(style), [style])
  return <WorldModel pieces={pieces} style={style} />
}

export function WorldCenterpiece({ style }: { style: WorldStyle }) {
  const pieces = useMemo(() => centerpieceModel(style), [style])
  return <WorldModel pieces={pieces} style={style} />
}

export function WorldScenery({ style, stations, q }: { style: WorldStyle; stations: StationConfig[]; q: QualitySettings }) {
  const detail = q.structures > 120
  const pieces = useMemo(() => environmentModel(style, stations, detail), [style, stations, detail])
  return <group name={`environment-${style}`}><WorldModel pieces={pieces} style={style} /></group>
}
