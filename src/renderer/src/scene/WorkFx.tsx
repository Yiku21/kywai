import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { RobotBrain } from './robotBrain'
import { holoFrag, holoVert } from './shaders'
import { glowBlending } from './paletteGl'
import { registry } from './registry'

// Se ve trabajar a cada agente, con cualquier aspecto y en cualquier tema (en «kywai» la plataforma no tiene consola ni
// pantallas): mientras piensa o trabaja lleva a su lado una pantalla holográfica con lo que hace (código que corre al
// trabajar, barras al pensar), un aro de luz que gira a sus pies y un hilo de luz hasta el núcleo del proyecto por el
// que suben chispas. Todo va con el agente (si se mueve, se mueve con él) y se apaga en cuanto acaba.

/** Centro y radio de la esfera del proyecto (Core.tsx). */
const CORE_CENTER = new THREE.Vector3(0, 2.05, 0)
const CORE_R = 1.75
/** Chispas que suben por el hilo al proyecto. */
const SPARKS = 9

interface Props {
  brain: RobotBrain
  color: string
  /** Altura de los pies y de la cabeza del agente, en las unidades del grupo del robot. */
  feet: number
  head: number
  /** El que coordina no lleva hilo al núcleo (integra allí mismo). */
  link: boolean
  reduced: boolean
}

/** 0..1: cuánto se le ve trabajando (pensar también cuenta; esperar a otro no). */
export function workAmountTarget(visual: RobotBrain['visual']): number {
  return visual === 'working' ? 1 : visual === 'thinking' ? 0.85 : 0
}

export function WorkFx({ brain, color, feet, head, link, reduced }: Props) {
  const group = useRef<THREE.Group>(null!)
  const ring = useRef<THREE.Mesh>(null!)
  const screen = useRef<THREE.Group>(null!)
  const sparks = useRef<THREE.Group>(null!)
  const amt = useRef(0)

  const tint = useMemo(() => new THREE.Color(color), [color])
  const mats = useMemo(() => {
    const blending = glowBlending()
    const ring = new THREE.MeshBasicMaterial({ color: tint.clone().multiplyScalar(1.6), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending })
    const halo = new THREE.MeshBasicMaterial({ color: tint.clone().multiplyScalar(1.1), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending })
    const holo = new THREE.ShaderMaterial({
      vertexShader: holoVert,
      fragmentShader: holoFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: tint.clone().lerp(new THREE.Color('#ffffff'), 0.15) },
        uActive: { value: 1 },
        uMode: { value: 0 },
        uSeed: { value: brain.phase * 10 },
        uOpacity: { value: 0 },
        uAmbient: { value: 1 }
      }
    })
    const frame = new THREE.LineBasicMaterial({ color: tint.clone().multiplyScalar(1.5), transparent: true, opacity: 0, toneMapped: false, blending })
    const beam = new THREE.LineBasicMaterial({ color: tint.clone().multiplyScalar(1.3), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending })
    const spark = new THREE.MeshBasicMaterial({ color: tint.clone().lerp(new THREE.Color('#ffffff'), 0.35).multiplyScalar(1.6), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending })
    return { ring, halo, holo, frame, beam, spark }
  }, [tint, brain.phase])
  const geos = useMemo(() => {
    const ring = new THREE.RingGeometry(0.62, 0.72, 48, 1, 0, Math.PI * 1.35)
    const halo = new THREE.RingGeometry(0.58, 0.6, 48)
    const screen = new THREE.PlaneGeometry(0.78, 0.52)
    const frame = new THREE.EdgesGeometry(screen)
    const beam = new THREE.BufferGeometry().setFromPoints(new Array(24).fill(0).map(() => new THREE.Vector3()))
    const sparks = new THREE.IcosahedronGeometry(0.055, 1)
    return { ring, halo, screen, frame, beam, sparks }
  }, [])
  useEffect(
    () => () => {
      Object.values(mats).forEach((m) => m.dispose())
      Object.values(geos).forEach((g) => g.dispose())
    },
    [mats, geos]
  )

  const line = useMemo(() => {
    const l = new THREE.Line(geos.beam, mats.beam)
    l.raycast = () => {}
    l.frustumCulled = false
    return l
  }, [geos, mats])

  const curve = useMemo(() => new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()), [])
  const _world = useMemo(() => new THREE.Vector3(), [])
  const _scale = useMemo(() => new THREE.Vector3(), [])
  const _p = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, dt) => {
    const t = registry.time
    const target = brain.scale > 0.4 && !brain.leaving ? workAmountTarget(brain.visual) : 0
    amt.current += (target - amt.current) * Math.min(1, dt * (target > amt.current ? 5 : 2.5))
    const a = amt.current
    const g = group.current
    g.visible = a > 0.01
    if (!g.visible) return
    const thinking = brain.visual === 'thinking'
    const speed = reduced ? 0.35 : 1

    // Aro a los pies: gira (más rápido al trabajar) y late un poco.
    ring.current.rotation.z -= dt * (thinking ? 1.6 : 2.8) * speed
    mats.ring.opacity = a * (0.75 + Math.sin(t * 4) * 0.15 * speed)
    mats.halo.opacity = a * 0.35

    // Pantalla a su lado, de cara a la cámara (solo el giro horizontal): código al trabajar, barras al pensar.
    const sc = screen.current
    g.getWorldPosition(_world)
    g.getWorldScale(_scale)
    const camYaw = Math.atan2(state.camera.position.x - _world.x, state.camera.position.z - _world.z)
    sc.rotation.y = camYaw
    // A un lado según hacia dónde mira la cámara, para que no tape la cara.
    const side = brain.consoleSide >= 0 ? 1 : -1
    const off = 0.72 + (1 - a) * 0.25
    sc.position.set(Math.cos(camYaw) * off * side, feet + (head - feet) * 0.62 + Math.sin(t * 1.3 + brain.phase * 5) * 0.03 * speed, -Math.sin(camYaw) * off * side)
    sc.scale.setScalar(0.6 + a * 0.4)
    const u = mats.holo.uniforms
    u.uTime.value = t * speed
    u.uMode.value = thinking ? 1 : 0
    u.uOpacity.value = a * 0.95
    mats.frame.opacity = a * 0.7

    // Hilo hasta el núcleo del proyecto con chispas que suben.
    const ln = line
    const sp = sparks.current
    ln.visible = sp.visible = link
    if (!link) return
    const k = 1 / Math.max(1e-4, _scale.x)
    // Puntos en las coordenadas del grupo (que va escalado y movido con el agente).
    const from = curve.v0.set(0, feet + (head - feet) * 0.45, 0)
    _p.copy(_world).setY(CORE_CENTER.y).sub(CORE_CENTER)
    if (_p.lengthSq() < 1e-4) _p.set(0, 0, 1)
    _p.normalize().multiplyScalar(CORE_R * 0.92).add(CORE_CENTER)
    const to = curve.v2.copy(_p).sub(_world).multiplyScalar(k)
    curve.v1.copy(from).lerp(to, 0.5)
    curve.v1.y = Math.max(from.y, to.y) + 0.9 * k
    const pos = (geos.beam.getAttribute('position') as THREE.BufferAttribute)
    for (let i = 0; i < pos.count; i++) {
      curve.getPoint(i / (pos.count - 1), _p)
      pos.setXYZ(i, _p.x, _p.y, _p.z)
    }
    pos.needsUpdate = true
    geos.beam.computeBoundingSphere()
    mats.beam.opacity = a * (0.28 + Math.sin(t * 3 + brain.phase * 6) * 0.08 * speed)
    sp.children.forEach((m, i) => {
      const f = (i / SPARKS + t * (thinking ? 0.18 : 0.32) * speed) % 1
      curve.getPoint(f, m.position)
      // Nacen pequeñas, crecen a mitad de camino y se apagan al entrar en el proyecto.
      m.scale.setScalar(k * (0.5 + Math.sin(Math.PI * f) * 0.8))
    })
    mats.spark.opacity = a * 0.95
  })

  return (
    <group ref={group} visible={false}>
      <mesh ref={ring} geometry={geos.ring} material={mats.ring} position={[0, feet + 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => {}} />
      <mesh geometry={geos.halo} material={mats.halo} position={[0, feet + 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => {}} />
      <group ref={screen}>
        <mesh geometry={geos.screen} material={mats.holo} raycast={() => {}} />
        <lineSegments geometry={geos.frame} material={mats.frame} raycast={() => {}} />
      </group>
      <primitive object={line} />
      <group ref={sparks}>
        {Array.from({ length: SPARKS }, (_, i) => (
          <mesh key={i} geometry={geos.sparks} material={mats.spark} raycast={() => {}} />
        ))}
      </group>
    </group>
  )
}
