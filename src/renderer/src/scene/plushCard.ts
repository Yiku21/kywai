import * as THREE from 'three'
import { PLUSH, PLUSH_BLUSH, plushEyeColor, plushEyes, plushImage, plushMood, type PlushPick } from '@/lib/plush'
import { figureTextureBoxFilter } from '@/lib/figureTexture'
import type { FigureTexture } from '@shared/agentFigure'
import { agentStateFor, blinkAmount, nextBlinkGap, type Character } from './characters'
import type { RobotBrain } from './robotBrain'

// Aspecto «Peluche» en el espacio 3D: el mismo peluche de la ficha y el chat (lib/plush.ts) pintado en un lienzo que va
// en un cartel mirando a la cámara, de pie sobre la plataforma del agente.
// El dibujo no tiene ojos: se pintan en cada fotograma con la cara de lo que hace el agente, mirando a su alrededor y
// parpadeando. El cuerpo respira, salta al celebrar o al llamarte, tiembla con un error y cabecea dormido.

const TEXELS = 256
const FPS = 30
/** Dónde quedan los pies (la base de la cabeza) en el dibujo, de abajo arriba (lo recorta así build-peluche). */
const FEET = 0.06
/** Parte alta del dibujo con adorno: la cabeza llena lo mismo que un personaje, algo más baja (como las formas). */
const HEAD = 0.9
const SLIM = 0.8

/** Estado del agente en el 3D → pose del peluche. */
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

export function buildPlushCharacter(pick: PlushPick, opts: { reduced?: () => boolean; finish?: FigureTexture; color?: string } = {}): Character | null {
  const geo = PLUSH[pick.key]
  const src = plushImage(pick.key, 384)
  if (!geo || !src) return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = TEXELS
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // Los de base se tiñen una vez con el color del agente en un lienzo aparte.
  let art: CanvasImageSource | null = null
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    let base: CanvasImageSource = img
    if (pick.tint) {
      const tinted = document.createElement('canvas')
      tinted.width = tinted.height = TEXELS
      const tc = tinted.getContext('2d')
      if (!tc) return
      tc.drawImage(img, 0, 0, TEXELS, TEXELS)
      tc.globalCompositeOperation = 'multiply'
      tc.fillStyle = pick.tint
      tc.fillRect(0, 0, TEXELS, TEXELS)
      tc.globalCompositeOperation = 'destination-in'
      tc.drawImage(img, 0, 0, TEXELS, TEXELS)
      base = tinted
    }
    // El acabado (galaxia, neón…) se pinta una vez en el pelo; el visor se vuelve a poner encima, sin acabado.
    const filter = figureTextureBoxFilter(opts.finish, opts.color ?? '#5b7fe5', TEXELS)
    if (filter) {
      const done = document.createElement('canvas')
      done.width = done.height = TEXELS
      const dc = done.getContext('2d')
      if (dc) {
        dc.filter = filter
        dc.drawImage(base, 0, 0, TEXELS, TEXELS)
        dc.filter = 'none'
        dc.save()
        dc.clip(visor)
        dc.drawImage(base, 0, 0, TEXELS, TEXELS)
        dc.restore()
        base = done
      }
    }
    art = base
  }

  const eyeColor = plushEyeColor(pick.key)
  const k = TEXELS / 100
  const [x0, y0, x1, y1] = geo.v
  const visor = new Path2D()
  visor.roundRect((x0 + 1.5) * k, (y0 + 1.5) * k, (x1 - x0 - 3) * k, (y1 - y0 - 3) * k, (y1 - y0) * 0.32 * k)
  img.src = src

  let pose = 'reposo'
  let time = 0
  let blinkAt = -1
  let nextBlink = 1 + Math.random() * 2
  let lookAt = 0.5
  let lx = 0
  let ly = 0
  let tx = 0
  let ty = 0

  const draw = (): void => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, TEXELS, TEXELS)
    if (!art) return
    const mood = plushMood(pose)
    const t = time
    // Movimiento del cuerpo (en píxeles del lienzo y radianes), con el pivote en la base de la cabeza.
    let dy = 0
    let rot = 0
    let sx = 1
    let sy = 1
    switch (mood.move) {
      case 'hop': {
        const h = Math.abs(Math.sin(t * 6.5))
        dy = -h * TEXELS * 0.07
        sx = 1 + (1 - h) * 0.03
        sy = 1 - (1 - h) * 0.03
        break
      }
      case 'shake':
        rot = Math.sin(t * 28) * 0.05 * Math.max(0, 1 - (t % 2) / 1.2)
        break
      case 'ponder':
        rot = Math.sin(t * 2.6) * 0.08
        break
      case 'doze':
        rot = Math.sin(t * 1.6) * 0.07
        dy = TEXELS * 0.03
        break
      case 'busy':
        rot = Math.sin(t * 7) * 0.025
        dy = -Math.abs(Math.sin(t * 7)) * TEXELS * 0.015
        break
      default: {
        const b = Math.sin(t * 1.9)
        sx = 1 + b * 0.012
        sy = 1 - b * 0.012
      }
    }
    const px = TEXELS / 2
    const py = TEXELS * (1 - FEET)
    ctx.translate(px, py + dy)
    ctx.rotate(rot + lx * 0.04)
    ctx.scale(sx, sy)
    ctx.translate(-px, -py)
    // El adorno de arriba se balancea aparte (dos trozos del mismo dibujo).
    const cut = geo.top * k
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, TEXELS, cut + 3 * k)
    ctx.clip()
    const pivotY = cut + 2 * k
    ctx.translate(px, pivotY)
    ctx.rotate(Math.sin(t * 2) * 0.07 - lx * 0.08)
    ctx.translate(-px, -pivotY)
    ctx.drawImage(art, 0, 0, TEXELS, TEXELS)
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, cut, TEXELS, TEXELS - cut)
    ctx.clip()
    ctx.drawImage(art, 0, 0, TEXELS, TEXELS)
    ctx.restore()
    // Ojos y mejillas dentro del visor, con brillo.
    ctx.save()
    ctx.clip(visor)
    ctx.scale(k, k)
    ctx.globalAlpha = mood.face === 'heart' || mood.face === 'happy' ? 0.6 : 0.28
    ctx.fillStyle = PLUSH_BLUSH
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse((x0 + x1) / 2 + side * (x1 - x0) * 0.33, y1 - (y1 - y0) * 0.22, (x1 - x0) * 0.08, (y1 - y0) * 0.08, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    const since = t - blinkAt
    const open = mood.face === 'open' || mood.face === 'wide' ? 1 - blinkAmount(since) : 1
    ctx.shadowBlur = 3 * k
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const e of plushEyes(geo, mood.face, mood.still ? 0 : lx, mood.still ? 0 : ly, open)) {
      const color = e.color ?? eyeColor
      ctx.shadowColor = color
      const path = new Path2D(e.d)
      if (e.fill) {
        ctx.fillStyle = color
        ctx.fill(path)
      } else {
        ctx.strokeStyle = color
        ctx.lineWidth = e.w ?? 2
        ctx.stroke(path)
      }
    }
    ctx.restore()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, toneMapped: false })
  const plane = new THREE.PlaneGeometry(1, 1)
  plane.translate(0, 0.5 - FEET, 0)
  const card = new THREE.Mesh(plane, mat)
  card.name = 'peluche'
  card.raycast = () => {}
  card.frustumCulled = false
  const root = new THREE.Group()
  root.name = 'personaje-peluche'
  root.add(card)
  const parentQ = new THREE.Quaternion()
  card.onBeforeRender = (_r, _s, camera) => {
    root.getWorldQuaternion(parentQ).invert()
    card.quaternion.copy(parentQ.multiply(camera.quaternion))
    card.updateMatrixWorld(true)
  }

  const gray = new THREE.Color('#9aa0ad')
  const white = new THREE.Color('#ffffff')
  let acc = 0
  return {
    root,
    height: (HEAD - FEET) / SLIM,
    update(dt: number, brain: RobotBrain) {
      const state = agentStateFor({ visual: brain.visual, eyeSleep: brain.eyeSleep, callAmt: brain.callAmt, checkAmt: brain.checkAmt, fatigue: brain.fatigue })
      pose = POSE[state] ?? 'reposo'
      mat.color.copy(white).lerp(gray, brain.offlineAmt * 0.8)
      mat.opacity = 1 - brain.offlineAmt * 0.35
      time += dt
      // Mira a su alrededor: cada poco elige otro punto (casi siempre hacia ti) y los ojos van hacia él.
      if (time > lookAt) {
        const toYou = Math.random() < 0.55
        tx = toYou ? 0 : (Math.random() - 0.5) * 1.6
        ty = toYou ? 0 : (Math.random() - 0.5) * 0.9
        lookAt = time + 1.2 + Math.random() * 2.4
      }
      lx += (tx - lx) * Math.min(1, dt * 8)
      ly += (ty - ly) * Math.min(1, dt * 8)
      if (time >= nextBlink) {
        blinkAt = time
        nextBlink = time + nextBlinkGap(Math.random())
      }
      acc += dt
      // La cara se repinta y se sube a la tarjeta gráfica [FPS] veces por segundo solo cuando se mueve deprisa (bota,
      // tiembla, trabaja); respirando, pensando o dormitando, la mitad: el movimiento es lento y no se nota.
      const move = plushMood(pose).move
      const quick = move === 'hop' || move === 'shake' || move === 'busy'
      const step = 1 / (opts.reduced?.() || !quick ? FPS / 2 : FPS)
      if (acc < step) return
      acc = 0
      draw()
      texture.needsUpdate = true
    },
    dispose() {
      img.onload = null
      plane.dispose()
      mat.dispose()
      texture.dispose()
    }
  }
}
