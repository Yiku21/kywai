import * as THREE from 'three'
import { createAnimator, renderAvatarSvg } from 'open-bot-avatar'
import { mountAvatar, type AvatarMaterial, type MountedAvatar } from 'open-bot-avatar/dom'
import { fluffy } from 'open-bot-avatar/materials/fluffy'
import { glass } from 'open-bot-avatar/materials/glass'
import type { ObjetoAcabado } from '@shared/agentFigure'
import { COORDINATOR_COLOR, objetoColor, objetoEyeColor, objetoFor, objetoState } from '@/lib/objetos'
import type { AgentConfig } from '@shared/types'
import { agentStateFor, type Character } from './characters'
import type { RobotBrain } from './robotBrain'

// Aspecto «Objetos» en el espacio 3D: el objeto del agente (lib/objetos.ts) en un cartel que mira a la cámara, de pie
// sobre su plataforma, como el peluche (plushCard.ts). Liso, cada fotograma es el dibujo del motor (open-bot-avatar) en
// SVG pintado en un lienzo. Afelpado o cristal (13 dic 2026: «lo puse cristal y en el 3D me sale plano»), el motor
// lo pinta con su material en un lienzo de la página, invisible, y cada fotograma se copia al cartel.

const TEXELS = 256
/** Fotogramas por segundo del cartel (el objeto se mueve despacio: no hace falta más). */
const FPS = 12
const FEET = 0.08

/** Estado del agente en el 3D → pose de kywai (la misma tabla que el peluche). */
const POSE: Record<string, string> = {
  notifying: 'te-necesita',
  sleeping: 'duerme',
  celebrate: 'celebra',
  pensando: 'piensa',
  working: 'trabaja',
  humming: 'espera',
  failed: 'error',
  drowsy: 'cansado',
  idle: 'reposo'
}

type Who = Pick<AgentConfig, 'name'> & Partial<Pick<AgentConfig, 'id' | 'color' | 'avatar' | 'provider' | 'isSubagent' | 'specialty' | 'figure'>>

const MATERIAL: Record<ObjetoAcabado, AvatarMaterial> = { liso: 'flat', afelpado: fluffy, cristal: glass }
/** Tamaño (px de CSS) del lienzo invisible donde el motor pinta los acabados. */
const HOST = 192

/** Copia el lienzo del motor (con su posición y su movimiento, que van en CSS) al lienzo del cartel. */
function copyLive(host: HTMLElement, ctx: CanvasRenderingContext2D): boolean {
  const src = host.querySelector('canvas')
  if (!src || !src.width) return false
  const left = parseFloat(src.style.left) || 0
  const top = parseFloat(src.style.top) || 0
  const w = parseFloat(src.style.width) || src.width
  const h = parseFloat(src.style.height) || src.height
  let m: DOMMatrix
  try {
    m = new DOMMatrix(src.style.transform || 'none')
  } catch {
    m = new DOMMatrix()
  }
  const k = TEXELS / HOST
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, TEXELS, TEXELS)
  ctx.setTransform(k, 0, 0, k, 0, 0)
  ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f)
  ctx.drawImage(src, left, top, w, h)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  return true
}

export function buildObjetoCharacter(agent: Who, opts: { key?: string; reduced?: () => boolean; acabado?: ObjetoAcabado } = {}): Character | null {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = TEXELS
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const definition = objetoFor(agent, opts.key)
  const color = opts.key === 'cotorra' ? COORDINATOR_COLOR : objetoColor(agent)
  const eyeColor = objetoEyeColor(color)
  const animator = createAnimator()
  // Afelpado o cristal: el motor pinta en un lienzo de la página (fijo, transparente y sin recibir el ratón: así sigue
  // «visible» para el motor y no se para).
  const acabado = opts.acabado ?? 'liso'
  let live: MountedAvatar | null = null
  let host: HTMLDivElement | null = null
  let liveState = ''
  if (acabado !== 'liso' && typeof document !== 'undefined') {
    host = document.createElement('div')
    host.setAttribute('aria-hidden', 'true')
    host.style.cssText = `position:fixed;left:0;top:0;width:${HOST}px;height:${HOST}px;opacity:0;pointer-events:none;z-index:-1;contain:strict`
    document.body.appendChild(host)
    try {
      live = mountAvatar(host, { definition, color, eyeColor, material: MATERIAL[acabado], label: '', reducedMotion: opts.reduced?.() ? true : 'system' })
    } catch {
      host.remove()
      host = null
      live = null
    }
  }
  const img = new Image()
  img.decoding = 'async'
  let busy = false
  let dead = false
  img.onload = () => {
    busy = false
    if (dead) return
    ctx.clearRect(0, 0, TEXELS, TEXELS)
    ctx.drawImage(img, 0, 0, TEXELS, TEXELS)
    texture.needsUpdate = true
  }
  img.onerror = () => {
    busy = false
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, toneMapped: false })
  const plane = new THREE.PlaneGeometry(1, 1)
  plane.translate(0, 0.5 - FEET, 0)
  const card = new THREE.Mesh(plane, mat)
  card.name = 'objeto'
  card.raycast = () => {}
  card.frustumCulled = false
  const root = new THREE.Group()
  root.name = 'personaje-objeto'
  root.add(card)
  const parentQ = new THREE.Quaternion()
  card.onBeforeRender = (_r, _s, camera) => {
    root.getWorldQuaternion(parentQ).invert()
    card.quaternion.copy(parentQ.multiply(camera.quaternion))
    card.updateMatrixWorld(true)
  }

  const gray = new THREE.Color('#9aa0ad')
  const white = new THREE.Color('#ffffff')
  let time = 0
  let acc = 1
  return {
    root,
    height: 1 - FEET,
    update(dt: number, brain: RobotBrain) {
      time += dt
      acc += dt
      mat.color.copy(white).lerp(gray, brain.offlineAmt * 0.8)
      mat.opacity = 1 - brain.offlineAmt * 0.35
      if (acc < 1 / FPS || busy) return
      acc = 0
      const pose = POSE[agentStateFor({ visual: brain.visual, eyeSleep: brain.eyeSleep, callAmt: brain.callAmt, checkAmt: brain.checkAmt, fatigue: brain.fatigue })] ?? 'reposo'
      const { state, mood } = objetoState(pose)
      if (live && host) {
        const key = `${state}|${mood}`
        if (key !== liveState) {
          liveState = key
          live.update({ state, mood })
        }
        if (copyLive(host, ctx)) texture.needsUpdate = true
        return
      }
      const reducedMotion = !!opts.reduced?.()
      const step = animator.step({ now: performance.now(), state, mood, target: null, reducedMotion })
      const svg = renderAvatarSvg(definition, {
        color,
        eyeColor,
        size: TEXELS,
        time: reducedMotion ? 0 : time,
        state,
        mood,
        stateAge: step.stateAge,
        motionBlend: step.motionBlend,
        gaze: step.gaze,
        reducedMotion
      })
      busy = true
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    },
    dispose() {
      dead = true
      live?.destroy()
      host?.remove()
      img.onload = null
      plane.dispose()
      mat.dispose()
      texture.dispose()
    }
  }
}
