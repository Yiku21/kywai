import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette, N8AO } from '@react-three/postprocessing'
import type { AgentConfig, StationConfig } from '@shared/types'
import { currentData, useCowork, useData } from '@/store/cowork'
import { musicLightLevel } from '@/lib/music'
import { useTheme } from '@/lib/theme'
import { LOST_WINDOW_MS, lostTooOften, view3dFailed, view3dOk } from '@/lib/viewHealth'
import { sceneQuality, useQuality } from './quality'
import { registry } from './registry'
import { Ambient } from './Ambient'
import { Backdrop } from './Backdrop'
import { Circuits } from './Circuits'
import { Zones } from './Zones'
import { FOG_FAR, FOG_NEAR, nightOf, palette } from './palette'
import { Core } from './Core'
import { Station } from './Station'
import { Robot } from './Robot'
import { SocialLife } from './SocialLife'
import { Sparks } from './Sparks'
import { Transfers } from './Transfers'
import { CameraRig } from './CameraRig'
import { CinemaLights } from './CinemaLights'
import { NightGlow } from './NightGlow'
import { LabelProjector } from './LabelProjector'
import { frameDue, sceneFps } from './frameRate'
import { usePointerOver, useSceneRest } from './sceneRest'
import { useMeter } from './perfStats'
import { PerfOverlay, PerfProbe } from './PerfMeter'
import { useSceneCovered } from './sceneCover'
import { t } from '@/lib/i18n'
import { withTempStations } from '@shared/tempStations'
import { polygonLayout } from './polygonLayout'

/**
 * Reloj de la escena y pulso de la música: se actualizan antes que cualquier otra animación.
 * El reloj solo avanza: react-three-fiber pone su `clock.elapsedTime` a 0 cada vez que cambia el frameloop
 * (pestaña oculta/visible, foco/sin foco), y si la escena lo usara el tiempo retrocedería y las animaciones en
 * curso se descontrolarían (un archivo que ya había llegado salía gigante y tardaba minutos en encogerse).
 * Cada paso se limita a 0,25 s para que, al volver tras un rato fuera, las animaciones sigan donde se quedaron.
 */
function SceneClock() {
  useFrame((_, delta) => {
    registry.time += Math.min(Math.max(delta, 0), 0.25)
    registry.beat = musicLightLevel(performance.now(), useCowork.getState().reducedEffects)
    // Con dos agentes ocupados el mapa ya va a tope; sube en un segundo y medio y baja algo más despacio.
    let busy = 0
    for (const rt of Object.values(currentData().runtimes)) if (rt.activity === 'working' || rt.activity === 'thinking') busy++
    const target = Math.min(1, busy / 2)
    const rate = target > registry.work ? 0.7 : 0.4
    registry.work += (target - registry.work) * Math.min(1, Math.min(Math.max(delta, 0), 0.25) * rate * 3)
  }, -100)
  return null
}

function Stations({ stations, showLights }: { stations: StationConfig[]; showLights: boolean }) {
  const agents = useData((d) => d.agents)
  const byStation = useMemo(() => {
    const m: Record<string, AgentConfig> = {}
    for (const a of Object.values(agents)) m[a.stationId] = a
    return m
  }, [agents])
  return (
    <>
      {stations.map((st) => (
        <Station key={st.id} station={st} occupant={byStation[st.id]} showLight={showLights} />
      ))}
    </>
  )
}

function Robots({ stations }: { stations: StationConfig[] }) {
  const agents = useData((d) => d.agents)
  const order = useData((d) => d.agentOrder)
  const [leaving, setLeaving] = useState<Record<string, AgentConfig>>({})
  const prev = useRef<Record<string, AgentConfig>>({})

  // Los agentes eliminados (sub-agentes que terminan) salen con una animación antes de desmontarse.
  useEffect(() => {
    const removed = Object.values(prev.current).filter((a) => !agents[a.id] && a.isSubagent)
    prev.current = agents
    if (!removed.length) return
    setLeaving((l) => ({ ...l, ...Object.fromEntries(removed.map((a) => [a.id, a])) }))
    const timer = window.setTimeout(() => {
      setLeaving((l) => {
        const c = { ...l }
        removed.forEach((a) => delete c[a.id])
        return c
      })
    }, 900)
    return () => window.clearTimeout(timer)
  }, [agents])

  const list = [
    ...order.map((id) => agents[id]).filter(Boolean).map((agent) => ({ agent, leaving: false })),
    ...Object.values(leaving)
      .filter((a) => !agents[a.id])
      .map((agent) => ({ agent, leaving: true }))
  ]

  return (
    <>
      {list.map(({ agent, leaving: isLeaving }) => {
        const st = stations.find((s) => s.id === agent.stationId)
        if (!st) return null
        return <Robot key={agent.id} agent={agent} station={st} stations={stations} leaving={isLeaving} />
      })}
    </>
  )
}

/**
 * Lo que tapa la interfaz por cada lado cuando el mundo ocupa toda la ventana (detrás del chat): el chat a la izquierda,
 * las barras arriba y abajo. El mundo se centra y se encuadra en la zona libre.
 */
export interface ViewInsets {
  left: number
  top: number
  bottom: number
}

/**
 * Centra lo que se ve en la zona libre sin mover la cámara (desplaza la proyección). Las etiquetas y los clics usan la
 * misma proyección, así que siguen en su sitio.
 */
function ViewShift({ view }: { view?: ViewInsets }) {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera
  const size = useThree((st) => st.size)
  const x = view ? view.left / 2 : 0
  const y = view ? (view.top - view.bottom) / 2 : 0
  useEffect(() => {
    if (x || y) camera.setViewOffset(size.width, size.height, -x, -y, size.width, size.height)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }, [camera, size.width, size.height, x, y])
  return null
}

/**
 * Dibuja la escena con tope de fotogramas: [MAX_FPS] con foco y [IDLE_FPS] sin foco (se sigue viendo a los robots
 * trabajar, pero gasta mucho menos). Mira cada refresco de pantalla y solo pide fotograma cuando toca, así que no hay
 * tirones aunque la pantalla vaya a 120 o 144 Hz.
 */
function FrameLimiter({ active, fps }: { active: boolean; fps: number }) {
  const invalidate = useThree((st) => st.invalidate)
  useEffect(() => {
    if (!active) return
    let last = -Infinity
    let id = 0
    const tick = (now: number) => {
      const next = frameDue(now, last, fps)
      if (next !== null) {
        last = next
        invalidate()
      }
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [active, fps, invalidate])
  return null
}

/**
 * Ritmo de dibujo: [MAX_FPS] con foco, [IDLE_FPS] sin foco y [REST_FPS] en reposo (un minuto sin agentes trabajando,
 * sin música y sin tocar el 3D; ver sceneRest.ts). El ajuste automático de calidad solo mide con foco y fuera de
 * reposo: a menos fotogramas bajaría la calidad sin motivo. Con el tope de [MAX_FPS], baja si no llega a 24.
 */
function Pacing({ visible, focused, adaptive, covered }: { visible: boolean; focused: boolean; adaptive: boolean; covered: boolean }) {
  const dom = useThree((st) => st.gl.domElement)
  const lower = useQuality((s) => s.lower)
  const raise = useQuality((s) => s.raise)
  // El panel del espacio entero (también las etiquetas, que van por encima del lienzo).
  const resting = useSceneRest(dom.parentElement?.parentElement ?? dom, visible)
  const engaged = usePointerOver(dom.parentElement?.parentElement ?? dom, visible)
  const fps = sceneFps(focused, resting, engaged)
  // Para el medidor de rendimiento (si está encendido lo enseña).
  useEffect(() => {
    useMeter.setState({ target: fps, resting })
  }, [fps, resting])
  return (
    <>
      {/* Con una ventana encima (Ajustes…), el 3D se queda en su último fotograma y no se mide (sceneCover.ts). */}
      <FrameLimiter active={visible && !covered} fps={fps} />
      {adaptive && focused && engaged && visible && !resting && !covered && <PerformanceMonitor onDecline={lower} onIncline={raise} flipflops={3} bounds={() => [24, 29]} />}
    </>
  )
}

/** Veces por segundo que se recalculan las sombras (la escena se dibuja a [MAX_FPS]). */
const SHADOW_FPS = 15

/**
 * Las sombras se recalculan [SHADOW_FPS] veces por segundo y no en cada fotograma: recalcularlas obliga a dibujar
 * otra vez todo lo que hace sombra, así que en cada fotograma la escena se dibujaba casi dos veces.
 */
function ShadowThrottle({ active }: { active: boolean }) {
  const gl = useThree((st) => st.gl)
  const since = useRef(Infinity)
  useEffect(() => {
    if (!active) return
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    return () => {
      gl.shadowMap.autoUpdate = true
    }
  }, [active, gl])
  useFrame((_, delta) => {
    if (!active) return
    since.current += delta
    if (since.current >= 1 / SHADOW_FPS - 0.004) {
      since.current = 0
      gl.shadowMap.needsUpdate = true
    }
  })
  return null
}

/** ¿Tiene foco la ventana? (un iframe propio, como el reproductor de música, cuenta como foco). */
function useWindowFocus(): boolean {
  const [focused, setFocused] = useState(() => document.hasFocus())
  useEffect(() => {
    const update = () => window.setTimeout(() => setFocused(document.hasFocus()), 0)
    window.addEventListener('focus', update)
    window.addEventListener('blur', update)
    return () => {
      window.removeEventListener('focus', update)
      window.removeEventListener('blur', update)
    }
  }, [])
  return focused
}

/**
 * Espacio digital 3D. [view]: lo que tapa la interfaz cuando ocupa toda la ventana (detrás del chat).
 * [paused]: el 3D no se ve (espacio cerrado o pestaña Chat en ventana estrecha): no se dibuja ni se anima nada.
 */
export function World({ view, paused = false }: { view?: ViewInsets; paused?: boolean } = {}) {
  const level = useQuality((s) => s.level)
  const max = useQuality((s) => s.max)
  const adaptive = useQuality((s) => s.adaptive)
  const covered = useSceneCovered()
  // Si la tarjeta gráfica pierde el lienzo (el sistema la reinicia), el 3D se quedaba en negro para siempre: se vuelve a
  // crear el lienzo entero.
  const [canvasGen, setCanvasGen] = useState(0)
  /** Cuándo se perdió el lienzo últimamente, y si este 3D sigue abierto (ver onCreated). */
  const lost = useRef<number[]>([])
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const meterOn = useMeter((m) => m.on)
  const q = useMemo(() => sceneQuality(level, max), [level, max])
  const reduced = useCowork((s) => s.reducedEffects)
  const configuredStations = useCowork((s) => s.config.stations)
  const agents = useData(d => d.agents)
  const [pageVisible, setVisible] = useState(() => !document.hidden)
  const visible = pageVisible && !paused
  const focused = useWindowFocus()
  // Cada tema tiene sus colores (palette.ts, ya aplicados al cambiarlo): la escena se vuelve a montar con ellos.
  const theme = useTheme()
  // Más los puestos temporales de los becarios cuando el de apoyo ya está ocupado (src/shared/tempStations.ts).
  // En polígono regular alrededor del núcleo.
  // El orquestador (primero de «plannerOrder») va siempre delante o en el centro, también al cambiarlo.
  const leadId = useCowork((s) => s.config.plannerOrder?.[0])
  const stations = useMemo(() => polygonLayout(withTempStations(configuredStations, agents), agents, leadId), [configuredStations, agents, leadId])
  const p = palette
  // Noche del espacio: la Ciudad digital oscura. La Oficina de noche es su propia paleta ('sede').
  const night = theme === 'clasico'
  const { bg, fog, lights: L } = useMemo(() => night ? nightOf(p) : p, [night, p])
  // La Oficina usa materiales físicos también en el suelo y la arquitectura.
  const worldLight = p.world ? (p.light ? 0.85 : 2.4) : 1
  const fogNear = p.world ? 70 : FOG_NEAR, fogFar = p.world ? 190 : FOG_FAR

  // Pausa total cuando la ventana o pestaña está oculta (y cuando el espacio 3D está cerrado: [paused]).
  useEffect(() => {
    const onVis = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    useMeter.setState({ paused: !visible })
  }, [visible])

  return (
    <>
    <PerfOverlay />
    <Canvas
      key={canvasGen}
      onCreated={({ gl }) => {
        // El 3D abrió: queda apuntado en el registro de salud (y se quita el aviso de «lo ves en 2D», si lo había).
        view3dOk()
        gl.domElement.addEventListener('webglcontextlost', () => {
          // Al cerrar el 3D (pasar a 2D, ocultarlo) el lienzo se suelta a propósito: eso no es un fallo.
          if (!alive.current) return
          const now = Date.now()
          lost.current = [...lost.current.filter((at) => now - at < LOST_WINDOW_MS), now]
          // Si se pierde una y otra vez, recrearlo sin fin deja la pantalla parpadeando: kywai pasa al 2D y lo dice.
          if (lostTooOften(lost.current, now)) {
            view3dFailed('la tarjeta gráfica perdió el lienzo varias veces seguidas')
            return
          }
          console.warn('[3D] la tarjeta gráfica perdió el lienzo; se vuelve a crear')
          window.setTimeout(() => setCanvasGen((g) => g + 1), 400)
        }, { once: true })
      }}
      dpr={q.dpr}
      shadows={!!p.world && q.shadows}
      // Con una ventana encima, ni a demanda: cualquier cambio de la escena (un agente que trabaja) pedía otro dibujo.
      frameloop={visible && !covered ? 'demand' : 'never'}
      camera={{ fov: 36, position: [0, 14, 38], near: 0.5, far: 420 }}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false }}
      onPointerMissed={() => useCowork.getState().select(null)}
      aria-label={t('Espacio digital con los agentes trabajando')}
    >
      <color key={`bg-${theme}`} attach="background" args={[bg]} />
      <fog key={`fog-${theme}`} attach="fog" args={[fog, fogNear, fogFar]} />
      <SceneClock />
      <Pacing visible={visible} focused={focused} adaptive={adaptive} covered={covered} />
      {meterOn && <PerfProbe />}
      <ShadowThrottle active={!!p.world && q.shadows} />

      <group key={theme}>
        <CinemaLights palette={p} lights={L} worldLight={worldLight} shadows={!!p.world && q.shadows} shadowSize={q.shadowMap} reduced={reduced} />

        {/* Entorno para reflejos de los visores (generado localmente, sin descargas) */}
        <Environment key={`reflections-${theme}`} resolution={p.world ? 256 : 128} frames={1}>
          <Lightformer form="rect" intensity={1.3} color={L.env[0]} position={[0, 4, 6]} scale={[9, 2.2, 1]} />
          <Lightformer form="rect" intensity={1.2} color={L.env[1]} position={[-6, 2, 1]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} />
          <Lightformer form="ring" intensity={0.9} color={L.env[2]} position={[5, 5, -3]} scale={2.5} />
          <Lightformer form="rect" intensity={0.6} color={L.env[3]} position={[0, -3, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        </Environment>

        {!p.world && <Backdrop reduced={reduced} />}
        <Ambient q={q} reduced={reduced} placed={stations} />
        {!p.world && <Circuits stations={stations} reduced={reduced} />}
        <Zones />
        <Core />
        <Stations stations={stations} showLights={q.stationLights} />
        <Transfers stations={stations} />
        <Sparks stations={stations} />
        <Robots stations={stations} />
        <SocialLife />
      </group>
      <NightGlow key={`night-${theme}`} night={night ? 1 : 0} />
      <CameraRig view={view} stations={stations} />
      <ViewShift view={view} />
      <LabelProjector />

      {q.bloom && (
        <EffectComposer multisampling={q.msaa} enableNormalPass={false}>
          <N8AO enabled={!!p.world && q.ao} aoRadius={0.55} intensity={1.1} distanceFalloff={0.8} quality="medium" halfRes />
          <Bloom mipmapBlur resolutionScale={q.bloomScale} intensity={(reduced ? 0.35 : 0.55) * (p.light ? 0.5 : night ? 1.6 : 1) * (p.bloom ?? 1)} luminanceThreshold={1} luminanceSmoothing={0.18} radius={0.6} />
          <Vignette offset={0.28} darkness={p.vignette + (night ? 0.15 : 0)} />
        </EffectComposer>
      )}
      {/* Interfaz Vidrio líquido (con cualquier tema): el cristal de verdad se dibuja aquí, sobre la imagen del espacio. Necesita el dibujo con
          efectos (calidad media o alta, que es cuando hay EffectComposer) y que el espacio se vea; si no, la interfaz
          vuelve sola al esmerilado de siempre (el «modo ligero»). Solo la calidad «Baja» elegida a mano lo quita: si el ajuste
          automático baja la calidad un momento, el cristal se queda (antes saltaba a esmerilado, a veces con el fondo en negro). */}
    </Canvas>
    </>
  )
}
