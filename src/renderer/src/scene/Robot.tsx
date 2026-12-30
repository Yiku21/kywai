import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { AgentConfig, AgentRuntime, QuotaInfo, StationConfig } from '@shared/types'
import { avatarFor } from '@shared/defaults'
import { currentData, useCowork } from '@/store/cowork'
import { effectiveRuntime } from '@/lib/agentBusy'
import { buildRobot } from './robotModel'
import { lowestPoint } from './groundContact'
import { applyEyes } from './robotEyes'
import { personaFor } from './personality'
import { useBubbles } from './bubbleStore'
import { useComposer } from '@/ui/left/composerStore'
import { palette } from './palette'
import { RobotBrain, chatPoint } from './robotBrain'
import { registry } from './registry'
import { GEO, bellTexture, checkTexture, questionTexture, warnTexture, zzzTexture } from './assets'
import { useInboxAlert } from '@/lib/inboxAlert'
import { playVoice, voiceProfile } from '@/lib/audio'
import { t as tr } from '@/lib/i18n'
import { ROBOT_Y, consoleOffset, consoleSide, coreBay, stationVec } from './layout'
import { setAnchorObject, setAnchorOpacity, useSceneHover } from './anchors'
import { lookImage, lookModel } from '@/lib/agentLook'
import { buildLookCharacter, type Character } from './characters'
import { useAgentSkin } from './agentSkin'
import { buildObjetoCharacter } from './objetoCard'
import { useObjetoAcabado } from '@/lib/objetos'
import { buildPlushCharacter } from './plushCard'
import { plushFor } from '@/lib/plush'
import { WorkFx } from './WorkFx'

/** Altura de referencia del peluche en el 3D: la de un robot de cuerpo medio con antena. */
const PLUSH_SPAN = 1.42

/** Tamaño de los robots respecto a su modelo. */
const ROBOT_SCALE = 1.3

/** Andando, cada cuánto se vuelve a buscar el suelo bajo un agente como mucho. */
const GROUND_EVERY_MS = 150

interface Props {
  agent: AgentConfig
  station: StationConfig
  stations: StationConfig[]
  leaving: boolean
}

/**
 * 0..1: lo cansado que está un agente. Poca cuota en su cuenta (umbral de aviso → 0,6; de alerta → 1)
 * o el contexto de su tarea casi lleno (desde el 75 %).
 */
export function agentFatigue(
  agentId: string,
  rt: AgentRuntime | undefined,
  quotas: QuotaInfo[],
  thresholds: { warn: number; alert: number }
): number {
  let f = 0
  for (const q of quotas) {
    if (q.unlimited || q.remainingPct == null || !q.agentIds.includes(agentId)) continue
    if (q.remainingPct < thresholds.alert) f = Math.max(f, 1)
    else if (q.remainingPct <= thresholds.warn) f = Math.max(f, 0.6)
  }
  const ctx = rt?.context
  if (ctx?.capacity && ctx.capacity > 0) {
    const used = ctx.used / ctx.capacity
    if (used > 0.75) f = Math.max(f, Math.min(1, (used - 0.75) / 0.2) * 0.8)
  }
  return Math.round(f * 10) / 10
}


export function Robot({ agent, station, stations, leaving }: Props) {
  const outer = useRef<THREE.Group>(null!)
  const indicators = useRef<THREE.Group>(null!)
  const thinkGroup = useRef<THREE.Group>(null!)
  const waitMesh = useRef<THREE.Mesh>(null!)
  const check = useRef<THREE.Sprite>(null!)
  const zzz = useRef<THREE.Sprite>(null!)
  const warn = useRef<THREE.Sprite>(null!)
  const question = useRef<THREE.Sprite>(null!)
  const bell = useRef<THREE.Sprite>(null!)
  const anchor = useRef<THREE.Group>(null!)
  const [hovered, setHovered] = useState(false)
  const hoverAmt = useRef(0)

  const avatar = avatarFor(agent)
  const avatarKey = JSON.stringify(avatar)
  // El peluche o el objeto del agente (agentSkin.ts) va encima del robot dibujado con código, que queda debajo, escondido,
  // como base de los indicadores y del puntero, y se ve si el agente tiene aspecto propio sin modelo 3D.
  const skin = useAgentSkin((s) => s.skin)
  const model = useMemo(() => buildRobot(avatar, agent.color), [avatarKey, agent.color]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => model.dispose(), [model])
  /** Punto más bajo del robot (pies, cuerpo o patas), en unidades del modelo, para apoyarlo en su plataforma. */
  const lowest = useMemo(() => lowestPoint(model.root), [model])

  // El coordinador es siempre la cotorra de kywai, sea cual sea su CLI.
  const leads = useCowork((s) => s.config.plannerOrder?.[0] === agent.id) && !agent.isSubagent
  const [character, setCharacter] = useState<Character | null>(null)
  /** Altura del suelo bajo el personaje (plataforma, mesa…) y dónde se midió. */
  const ground = useRef<{ y: number; x: number; z: number; at: number } | null>(null)
  const groundRay = useMemo(() => new THREE.Raycaster(), [])
  const hiddenParts = useRef<{ prev: Map<THREE.Object3D, boolean>; keep: Set<THREE.Object3D> } | null>(null)
  // El aspecto propio de «Crea tu agente» va por delante (salvo en la cotorra coordinadora).
  const ownModel = leads ? null : lookModel(agent)
  const plushPick = leads ? { key: 'cotorra' } : !ownModel && !lookImage(agent) ? plushFor(agent) : null
  // El acabado elegido en su ficha va encima del peluche (la cotorra coordinadora, sin acabado).
  const plushFinish = leads ? undefined : agent.figure?.texture
  // Con «Objetos», el mismo agente es su objeto (scene/objetoCard.ts) en lugar del peluche.
  const objetos = skin === 'objetos'
  const acabadoGlobal = useObjetoAcabado((st) => st.acabado)
  const objetoAcabado = agent.figure?.objetoAcabado ?? acabadoGlobal
  const plushKey = plushPick ? `${objetos ? `objeto|${agent.figure?.objeto ?? ''}|${agent.figure?.color ?? agent.color}|${objetoAcabado}|` : ''}${plushPick.key}|${plushPick.tint ?? ''}|${plushFinish ?? ''}` : ''
  useEffect(() => {
    if (plushPick) {
      const c = objetos
        ? buildObjetoCharacter(agent, { key: leads ? 'cotorra' : undefined, acabado: objetoAcabado, reduced: () => useCowork.getState().reducedEffects })
        : buildPlushCharacter(plushPick, { reduced: () => useCowork.getState().reducedEffects, finish: plushFinish, color: agent.color })
      if (!c) return
      setCharacter(c)
      return () => {
        c.dispose()
        setCharacter(null)
      }
    }
    if (!ownModel) return
    let alive = true
    let built: Character | null = null
    buildLookCharacter(ownModel)
      .then((c) => {
        if (!alive) return c.dispose()
        built = c
        setCharacter(c)
      })
      .catch(() => {
        /* sin el modelo se queda el robot de siempre */
      })
    return () => {
      alive = false
      built?.dispose()
      setCharacter(null)
    }
  }, [skin, leads, ownModel, plushKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!character) return
    const c = character.root
    // Pies un poco por debajo del cuerpo del robot y la cabeza a su altura, para que los indicadores y el nombre sigan en su sitio.
    const span = model.top - model.bottom
    // El peluche mide lo mismo para todos: no sigue la altura del robot de debajo (que cambia con su cuerpo y su
    // adorno: antena, orejas, pelo…), o unos agentes salían hasta un 40 % más pequeños que otros.
    const k = ((plushPick ? PLUSH_SPAN : span) + 0.35) * 1.15 / character.height
    c.scale.setScalar(k)
    c.position.set(0, model.bottom - 0.3, 0)
    c.userData.k = k
    ground.current = null
    // Zona invisible para el puntero (los robots escondidos y la malla con esqueleto no la reciben).
    const hitGeo = new THREE.CapsuleGeometry(0.42, Math.max(0.1, span - 0.5), 4, 10)
    const hitMat = new THREE.MeshBasicMaterial({ visible: false })
    const hit = new THREE.Mesh(hitGeo, hitMat)
    hit.position.y = (model.top + model.bottom) / 2 - 0.1
    model.root.add(c, hit)
    const prev = new Map<THREE.Object3D, boolean>()
    hiddenParts.current = { prev, keep: new Set([c, hit]) }
    return () => {
      model.root.remove(c, hit)
      for (const [o, v] of prev) o.visible = v
      hiddenParts.current = null
      hitGeo.dispose()
      hitMat.dispose()
    }
  }, [character, model, !!plushPick]) // eslint-disable-line react-hooks/exhaustive-deps

  const brain = useMemo(() => new RobotBrain(agent.id), [agent.id])
  // Carácter y bocadillos.
  const persona = personaFor(agent)
  brain.persona = persona
  useEffect(() => {
    brain.onSay = (e) => {
      if (!leaving) useBubbles.getState().say(agent.id, persona.id, e)
    }
    return () => {
      brain.onSay = null
    }
  }, [brain, agent.id, persona.id, leaving])
  // Si escribes en el chat, se despiertan y miran hacia él.
  useEffect(() => {
    let prev = useComposer.getState().text
    return useComposer.subscribe((c) => {
      if (c.text !== prev && c.text.trim().length > 0 && c.text.length > prev.length) brain.onUserTyping(registry.time)
      prev = c.text
    })
  }, [brain])
  const reduced = useCowork((s) => s.reducedEffects)
  brain.reduced = reduced

  // El coordinador (el primero en planificar) avisa de lo nuevo en «Te necesita»: campanita sobre la cabeza mientras
  // no lo mires y, al llegar, se vuelve hacia ti, saluda y te llama (bocadillo y su voz, si las voces están activadas).
  const callIn3d = useInboxAlert((s) => s.callIn3d)
  const isCoordinator = leads && callIn3d
  const ringingNow = useInboxAlert((s) => s.ringing)
  const ringing = ringingNow && isCoordinator
  const ringAmt = useRef(0)
  useEffect(() => {
    if (!isCoordinator || leaving) return
    let last = useInboxAlert.getState().calledAt
    return useInboxAlert.subscribe((st) => {
      if (st.calledAt === last) return
      last = st.calledAt
      if (!st.calledAt) return
      brain.callUser(registry.time)
      const text = tr('¡Te necesito! Hay algo nuevo en «Te necesita».')
      useBubbles.getState().call(agent.id, text)
      // Habla cuando termina el timbre (que también arranca el audio si kywai se acaba de abrir).
      window.setTimeout(() => playVoice(agent.id, voiceProfile(agent.provider), text), 1700)
    })
  }, [isCoordinator, leaving, brain, agent.id, agent.provider])

  const indicatorMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color(avatar.eyeColor).multiplyScalar(1.3), toneMapped: false }),
    [avatarKey] // eslint-disable-line react-hooks/exhaustive-deps
  )
  const waitMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#a9bddb', transparent: true, opacity: 0.85 }), [])
  const checkMat = useMemo(
    () => new THREE.SpriteMaterial({ map: checkTexture, color: new THREE.Color('#5ff0a6').multiplyScalar(1.4), transparent: true, toneMapped: false, depthWrite: false }),
    []
  )
  const bellMat = useMemo(
    () => new THREE.SpriteMaterial({ map: bellTexture, color: new THREE.Color('#ffc94d').multiplyScalar(1.5), transparent: true, toneMapped: false, depthWrite: false }),
    []
  )
  useEffect(() => () => bellMat.dispose(), [bellMat])
  // Símbolos de ánimo junto a la cabeza: dormido, error y duda.
  const moodMats = useMemo(() => {
    const mk = (map: THREE.Texture, color: THREE.ColorRepresentation, k: number) =>
      new THREE.SpriteMaterial({ map, color: new THREE.Color(color).multiplyScalar(k), transparent: true, toneMapped: false, depthWrite: false })
    return { zzz: mk(zzzTexture, avatar.eyeColor, 1.2), warn: mk(warnTexture, '#ff5a6a', 1.4), question: mk(questionTexture, avatar.eyeColor, 1.3) }
  }, [avatarKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      indicatorMat.dispose()
      waitMat.dispose()
      checkMat.dispose()
      moodMats.zzz.dispose()
      moodMats.warn.dispose()
      moodMats.question.dispose()
    },
    [indicatorMat, waitMat, checkMat, moodMats]
  )

  // Posiciones de referencia (estación, punto junto al núcleo, consola)
  useLayoutEffect(() => {
    brain.home.copy(stationVec(station, ROBOT_Y))
    brain.bay.copy(coreBay(station))
    brain.consolePos.copy(stationVec(station, ROBOT_Y + 0.1)).add(consoleOffset(station))
    brain.consoleSide = consoleSide(station)
  }, [brain, station])

  // Registro + aparición (sub-agentes)
  useEffect(() => {
    registry.brains.set(agent.id, brain)
    registry.stationAgent.set(station.id, agent.id)
    if (agent.isSubagent) brain.spawn(registry.time)
    return () => {
      if (registry.brains.get(agent.id) === brain) registry.brains.delete(agent.id)
      if (registry.stationAgent.get(station.id) === agent.id) registry.stationAgent.delete(station.id)
    }
  }, [agent.id, agent.isSubagent, brain, station.id])

  useEffect(() => {
    if (leaving) brain.leave(registry.time)
  }, [leaving, brain])

  useEffect(() => {
    if (leaving) return
    const id = `robot:${agent.id}`
    setAnchorObject(id, anchor.current)
    return () => setAnchorObject(id, null)
  }, [agent.id, leaving])

  // Estado real del agente → entradas del cerebro (sin renders de React).
  useEffect(() => {
    let last = ''
    let lastMood = ''
    let lastActivity = ''
    let lastTask = ''
    let lastFatigue = 0
    const apply = () => {
      const d = currentData()
      // Libre en el servidor pero con su tarea aún en marcha (kywai monta el vídeo…): se le ve trabajando, como en el chat.
      const rt = effectiveRuntime(agent.id, d.runtimes[agent.id], d.tasks)
      const activity = rt?.activity ?? 'idle'
      const location = rt?.location ?? 'station'
      const waitFor = rt?.waitingFor ?? ''
      // Ánimo: cansado con poca cuota o el contexto casi lleno; esfuerzo según la tarea que tiene entre manos.
      const fatigue = agentFatigue(agent.id, rt, d.quotas, useCowork.getState().config.thresholds)
      const task = rt?.taskId ? d.tasks[rt.taskId] : undefined
      const taskEffort = task ? (task.difficulty === 'hard' ? 1 : task.difficulty === 'medium' ? 0.5 : 0.15) : 0
      const startedAt = task?.startedAt ?? null
      // Bocadillos: le llega una tarea, se bloquea o se cansa.
      const busyNow = activity === 'thinking' || activity === 'working'
      const wasBusy = lastActivity === 'thinking' || lastActivity === 'working'
      const taskId = rt?.taskId ?? ''
      if (lastActivity) {
        if (busyNow && (!wasBusy || (taskId && taskId !== lastTask))) brain.onSay?.('task')
        else if (activity === 'error' && lastActivity !== 'error') brain.onSay?.('error')
        else if (fatigue >= 0.6 && lastFatigue < 0.6) brain.onSay?.('tired')
      }
      lastActivity = activity
      lastTask = taskId
      lastFatigue = fatigue
      const mood = `${fatigue}|${taskEffort}|${startedAt}`
      if (mood !== lastMood) {
        lastMood = mood
        brain.fatigue = fatigue
        brain.taskEffort = taskEffort
        brain.taskStartedAt = startedAt
      }
      const sig = `${activity}|${location}|${waitFor}`
      if (sig === last) return
      last = sig
      let waitPos: THREE.Vector3 | null = null
      if (waitFor) {
        const other = d.agents[waitFor]
        const st = other && stations.find((x) => x.id === other.stationId)
        if (st) waitPos = stationVec(st, ROBOT_Y)
      }
      brain.setInputs(activity, location, waitPos, registry.time)
    }
    apply()
    return useCowork.subscribe(apply)
  }, [agent.id, brain, stations])

  useEffect(() => {
    model.root.traverse((o) => {
      if (o instanceof THREE.Sprite) o.raycast = () => {}
      if (o instanceof THREE.Mesh && palette.world) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
  }, [model])

  /**
   * Altura de lo que hay bajo el agente (plataforma, mesa, suelo…), sin contar el propio agente, luces, partículas
   * ni cosas transparentes. Se mide de nuevo al moverse más de un palmo y cada 1,5 s (al abrir, el tema
   * puede cargar después que el agente); si no, sirve la última medida.
   */
  const _down = useMemo(() => new THREE.Vector3(0, -1, 0), [])
  const _from = useMemo(() => new THREE.Vector3(), [])
  const measureGround = (scene: THREE.Scene, camera: THREE.Camera): number | null => {
    const g = outer.current
    const gr = ground.current
    // También cada poco aunque no se mueva: al abrir, el tema (y su plataforma) puede cargar después que el agente.
    const now = performance.now()
    if (gr && now - gr.at < 1500 && Math.hypot(gr.x - g.position.x, gr.z - g.position.z) <= 0.25) return gr.y
    // Andando, como mucho una medida cada [GROUND_EVERY_MS]: el rayo recorre toda la escena y, con varios agentes
    // moviéndose, se lanzaba casi en cada fotograma. Entre medida y medida, sirve la última (los pies se ajustan suave).
    if (gr && now - gr.at < GROUND_EVERY_MS) return gr.y
    // El rayo sale por encima de la cabeza: si el robot ya está medio metido en la plataforma, desde su centro el rayo
    // saldría por dentro de ella y no la vería. Vale la superficie más alta que quede por debajo de su cintura.
    const sy = g.scale.y * model.root.scale.y
    const waist = g.position.y + ((lowest + model.top) / 2) * sy
    _from.set(g.position.x, g.position.y + model.top * sy + 0.3, g.position.z)
    groundRay.set(_from, _down)
    groundRay.far = (model.top - lowest) * sy + 4
    groundRay.camera = camera
    let hits: THREE.Intersection[] = []
    try {
      hits = groundRay.intersectObjects(scene.children, true)
    } catch {
      /* algún objeto a medio montar: se mide en el siguiente fotograma */
      return gr?.y ?? null
    }
    let y: number | null = null
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object
      let ok = !(hit.object instanceof THREE.Sprite) && !(hit.object instanceof THREE.Points) && !(hit.object instanceof THREE.Line)
      const mat = (hit.object as THREE.Mesh).material as THREE.Material | undefined
      if (mat && (!mat.visible || (mat.transparent && mat.opacity < 0.3))) ok = false
      while (ok && o) {
        if (o === g || !o.visible) ok = false
        o = o.parent
      }
      if (ok && hit.point.y > waist) ok = false
      if (ok) {
        y = hit.point.y
        break
      }
    }
    ground.current = y == null ? null : { y, x: g.position.x, z: g.position.z, at: now }
    return y
  }

  /**
   * Cualquier aspecto se apoya en su plataforma: si la parte más baja del robot (pies, cuerpo o patas) quedaría
   * dentro de lo que tiene debajo, se sube lo justo. Si flota por encima, como los robots de siempre, se deja.
   */
  const lift = useRef(0)
  const keepAboveGround = (scene: THREE.Scene, camera: THREE.Camera, dt: number) => {
    const g = outer.current
    const gy = measureGround(scene, camera)
    let need = 0
    if (gy != null) {
      const feet = g.position.y + lowest * g.scale.y * model.root.scale.y
      need = Math.max(0, gy + 0.005 - feet)
    }
    // Sube rápido (que no se vea hundido) y baja suave.
    lift.current += (need - lift.current) * Math.min(1, dt * (need > lift.current ? 20 : 6))
    g.position.y += lift.current
  }

  /**
   * Pone los pies del personaje sobre lo que tenga debajo (el robot flota, el personaje no) y lo mantiene derecho:
   * del cabeceo y el balanceo del robot solo se queda una parte, y nada del aplastado al botar.
   */
  const _feet = useMemo(() => new THREE.Vector3(), [])
  const placeCharacter = (scene: THREE.Scene, camera: THREE.Camera, c: THREE.Object3D) => {
    const g = outer.current
    const r = model.root
    const k = (c.userData.k as number) ?? 1
    // Se mide siempre (también al caminar): la medida se guarda y solo se repite al moverse un palmo o cada 1,5 s.
    const gy = measureGround(scene, camera)
    const sy = Math.max(1e-4, g.scale.y * r.scale.y)
    const floor = gy ?? g.position.y + (model.bottom - 0.3) * g.scale.y
    // Los pies se ponen en el suelo mirando su altura real en el mundo: el robot de debajo bota, cabecea y se aplasta,
    // y si solo se corrigiera al estar parado el personaje se hundiría con cada bote.
    c.updateWorldMatrix(true, false)
    const feet = _feet.setFromMatrixPosition(c.matrixWorld).y
    c.position.y += (floor + 0.01 - feet) / sy
    c.rotation.set(-brain.pitch * 0.8, 0, -brain.roll * 0.8, 'ZXY')
    c.scale.set(k / r.scale.x, k / r.scale.y, k / r.scale.z)
  }

  useFrame((state, dt) => {
    const t = registry.time
    chatPoint(state.camera, t, brain.chatPos)
    brain.update(t, dt, state.camera.position)
    const g = outer.current
    g.position.copy(brain.pos)
    const sc = Math.max(0.0001, brain.scale)
    g.scale.setScalar(sc * ROBOT_SCALE)
    g.visible = brain.scale > 0.01
    if (!leaving) setAnchorOpacity(`robot:${agent.id}`, brain.scale < 0.4 ? 0 : Math.min(1, (brain.scale - 0.4) / 0.4))

    hoverAmt.current += ((hovered ? 1 : 0) - hoverAmt.current) * Math.min(1, dt * 10)
    const h = hoverAmt.current

    const r = model.root
    r.rotation.set(brain.pitch, brain.yawWithSpin, brain.roll, 'YXZ')
    const sq = brain.squashY
    const hs = 1 + h * 0.04
    r.scale.set(hs / Math.sqrt(sq), hs * sq, hs / Math.sqrt(sq))

    applyEyes(model, brain, h)
    if (!character) keepAboveGround(state.scene, state.camera, dt)

    if (character && hiddenParts.current) {
      // Con personaje, el robot de siempre se esconde; se recuerda cómo estaba para devolverlo igual.
      const hd = hiddenParts.current
      for (const o of r.children) {
        if (hd.keep.has(o)) continue
        if (!hd.prev.has(o)) hd.prev.set(o, o.visible)
        o.visible = false
      }
      character.update(dt, brain, t)
      placeCharacter(state.scene, state.camera, character.root)
    }

    model.bodyMat.emissiveIntensity = 0.06 + brain.glow * 0.55 + h * 0.08
    if (model.logoMat) model.logoMat.opacity = 0.5 + brain.glow * 1.4 - brain.offlineAmt * 0.3
    model.thrusterMat.opacity = 0.18 + brain.glow * 1.1 - brain.restAmt * 0.12

    // Accesorios: movimiento secundario
    const w = Math.sin(t * 1.6 + brain.phase * 9)
    for (let i = 0; i < model.ears.length; i++) {
      const side = i === 0 ? -1 : 1
      const ear = model.ears[i]
      ear.rotation.z = -side * (0.1 + brain.restAmt * 0.32 + w * 0.035 * (reduced ? 0.3 : 1)) - brain.roll * 0.6
      ear.rotation.x = brain.restAmt * 0.35 - brain.ackAmt * 0.3 + brain.pitch * -0.4
    }
    if (model.antenna) {
      model.antenna.rotation.z = -brain.roll * 1.4 + w * 0.06 * (reduced ? 0.3 : 1)
      model.antenna.rotation.x = -brain.pitch * 0.9
      if (model.antennaMat) {
        const blink = brain.visual === 'thinking' || brain.visual === 'working' ? 0.5 + 0.5 * Math.sin(t * 5) : 0
        model.antennaMat.emissiveIntensity = 0.6 + brain.glow * 1.5 + blink * 0.8
      }
    }
    if (model.tuft) {
      model.tuft.rotation.z = -brain.roll * 0.7 + w * 0.04 * (reduced ? 0.3 : 1) - brain.restAmt * 0.12
      model.tuft.rotation.x = -brain.pitch * 0.5
    }
    if (model.halo) {
      // Flota y se mece; brilla más al pensar o trabajar y se apaga al reposar.
      model.halo.position.y = model.top - 0.08 + Math.sin(t * 1.3 + brain.phase * 7) * 0.02 * (reduced ? 0.3 : 1) - brain.restAmt * 0.05
      model.halo.rotation.y = brain.roll * 0.8
      model.halo.rotation.z = w * 0.05 * (reduced ? 0.3 : 1)
      if (model.haloMat) model.haloMat.opacity = 0.55 + brain.glow * 0.8 - brain.restAmt * 0.25 - brain.offlineAmt * 0.4
    }

    // Indicadores sobre la cabeza
    indicators.current.quaternion.copy(state.camera.quaternion)
    const th = brain.thinkingAmt
    thinkGroup.current.visible = th > 0.02
    thinkGroup.current.scale.setScalar(Math.max(0.001, th))
    thinkGroup.current.children.forEach((c, i) => {
      const a = t * (reduced ? 1.2 : 2.4) + (i * Math.PI * 2) / 3
      c.position.set(Math.cos(a) * 0.17, Math.sin(t * 4 + i) * 0.03, Math.sin(a) * 0.17)
    })
    thinkGroup.current.rotation.x = 0.5
    const wa = brain.waitingAmt
    waitMesh.current.visible = wa > 0.02
    waitMesh.current.scale.setScalar(Math.max(0.001, wa))
    waitMesh.current.rotation.z -= dt * (reduced ? 0.8 : 1.8)
    const ck = brain.checkAmt
    check.current.visible = ck > 0.02
    check.current.scale.setScalar(Math.max(0.001, ck * 0.4))
    check.current.position.y = 0.05 + ck * 0.12
    checkMat.opacity = ck
    // Símbolos de ánimo: «zzz» que sube despacio, «⚠» que late y «?» que se balancea.
    const mood = (sp: THREE.Sprite, mat: THREE.SpriteMaterial, amt: number, size: number) => {
      sp.visible = amt > 0.02
      if (!sp.visible) return
      sp.scale.setScalar(size * amt)
      mat.opacity = amt
    }
    const zz = brain.eyeSleep
    mood(zzz.current, moodMats.zzz, zz, 0.38)
    if (zz > 0.02) zzz.current.position.set(0.32, 0.02 + ((t * 0.25 + brain.phase) % 1) * 0.08, 0)
    const wr = brain.eyeError
    mood(warn.current, moodMats.warn, wr, 0.28 * (1 + Math.sin(t * 4) * 0.08 * (reduced ? 0 : 1)))
    const q = brain.questionAmt
    mood(question.current, moodMats.question, q, 0.26)
    if (q > 0.02) question.current.material.rotation = Math.sin(t * 2.2) * 0.2 * (reduced ? 0.3 : 1)
    // Campanita de «Te necesita»: palpita (y se mece al llamarte) hasta que abres la bandeja.
    ringAmt.current += ((ringing ? 1 : 0) - ringAmt.current) * Math.min(1, dt * 5)
    const ra = ringAmt.current
    const bs = bell.current
    bs.visible = ra > 0.02
    if (bs.visible) {
      const pulse = reduced ? 0 : 0.5 + 0.5 * Math.sin(t * 4.2)
      bs.scale.setScalar(Math.max(0.001, ra * 0.4 * (1 + pulse * 0.14)))
      bs.position.y = 0.34 + (thinkGroup.current.visible ? 0.12 : 0)
      bellMat.opacity = ra * (0.75 + pulse * 0.25)
      bellMat.color.setRGB(1, 0.79, 0.3).multiplyScalar(1.2 + pulse * 0.6)
      bellMat.rotation = Math.sin(t * (brain.callAmt > 0.05 ? 9 : 2.4)) * (brain.callAmt > 0.05 ? 0.35 : 0.12) * (reduced ? 0.3 : 1)
    }
  })

  // La etiqueta, justo encima de los indicadores (puntos, reloj, campanita): más arriba tapaba a los de detrás.
  const labelY = model.top + 0.55

  return (
    <group ref={outer}>
      <primitive
        object={model.root}
        onPointerOver={(e: { stopPropagation(): void }) => {
          e.stopPropagation()
          setHovered(true)
          useSceneHover.getState().set(agent.id)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          if (useSceneHover.getState().agentId === agent.id) useSceneHover.getState().set(null)
          document.body.style.cursor = ''
        }}
        onClick={(e: { stopPropagation(): void }) => {
          e.stopPropagation()
          // Mientras lleva la campanita, tocarlo abre «Te necesita» (no su ficha); si no, abre su ficha.
          if (ringing) useInboxAlert.getState().requestOpen()
          else useCowork.getState().select({ type: 'agent', id: agent.id })
        }}
      />
      <group ref={indicators} position={[0, model.top + 0.2, 0]}>
        <group ref={thinkGroup}>
          <mesh geometry={GEO.thinkDot} material={indicatorMat} />
          <mesh geometry={GEO.thinkDot} material={indicatorMat} />
          <mesh geometry={GEO.thinkDot} material={indicatorMat} />
        </group>
        <mesh ref={waitMesh} geometry={GEO.waitArc} material={waitMat} />
        <sprite ref={check} material={checkMat} />
        <sprite ref={zzz} material={moodMats.zzz} position={[0.32, 0.02, 0]} />
        <sprite ref={warn} material={moodMats.warn} position={[0.32, 0.02, 0]} />
        <sprite ref={question} material={moodMats.question} position={[0.3, 0.04, 0]} />
        <sprite
          ref={bell}
          material={bellMat}
          position={[0, 0.34, 0]}
          visible={false}
          // Clic en la campanita: abre solo «Te necesita» y no la ficha del agente que está debajo.
          onPointerOver={(e: { stopPropagation(): void }) => {
            if (!ringing) return
            e.stopPropagation()
            document.body.style.cursor = 'pointer'
          }}
          onPointerOut={() => {
            if (ringing) document.body.style.cursor = ''
          }}
          onClick={(e: { stopPropagation(): void }) => {
            if (!ringing) return
            e.stopPropagation()
            useInboxAlert.getState().requestOpen()
          }}
        />
      </group>
      <group ref={anchor} position={[0, labelY, 0]} />
      {!leaving && <WorkFx brain={brain} color={agent.color} feet={character ? model.bottom - 0.3 : lowest} head={model.top} link={!leads} reduced={reduced} />}
    </group>
  )
}
