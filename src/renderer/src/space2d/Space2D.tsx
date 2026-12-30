// El espacio de los agentes en 2D: el tema puesto dibujado como un escenario, la cotorra coordinadora en su percha y
// cada agente con la pose de lo que está haciendo. Sin WebGL: imágenes y animaciones de CSS, mucho más ligero que el 3D.
// Las imágenes se cambian en assets/espacio2d/ (ver scenes.ts y el MANUAL, «Espacio 2D»).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { AgentConfig, AgentId } from '@shared/types'
import { needsYou } from '@shared/inbox'
import { useCowork, useData } from '@/store/cowork'
import { effectiveRuntimes } from '@/lib/agentBusy'
import { useTheme } from '@/lib/theme'
import { mascotLabel } from '@/lib/mascot'
import { lookImage } from '@/lib/agentLook'
import { lookStateFor } from '@shared/agentLook'
import { PlushAvatar } from '@/lib/PlushAvatar'
import { t } from '@/lib/i18n'
import { useInboxAlert } from '@/lib/inboxAlert'
import { reportView } from '@/lib/viewHealth'
import { coordinatorName } from '@/ui/common/agents'
import { Backdrop2D } from './Backdrop2D'
import { isLight, lookFor, sceneFolder } from './scenes'
import { leaderMood, poseFor, type Pose2D } from './pose'
import { DOCK, LEAD, flowLayout, flowPath } from './flow'
import { SCENES_2D, useScene2D, type Scene2D } from './sceneChoice'
import { Booth, SceneBackdrop } from './SceneDecor'
import { ringLayout, threadPath, type RingLayout } from './ring'
import s from './Space2D.module.css'

/** Imágenes de assets/espacio2d/: «<carpeta>/<archivo>» → url. */
const FILES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('@/assets/espacio2d/**/*.{webp,png}', { eager: true, import: 'default' }) as Record<string, string>).map(([path, url]) => {
    const rel = path.slice(path.indexOf('/espacio2d/') + '/espacio2d/'.length)
    return [rel.replace(/\.(webp|png)$/, ''), url]
  })
)

function file(name: string): string | undefined {
  return FILES[name]
}

/** Nombre de cada escena en el selector y lo que enseña (al pasar el ratón). */
const SCENE_NAME: Record<Scene2D, () => string> = {
  flujo: () => t('Flujo'),
  mesa: () => t('Mesa'),
  aldea: () => t('Aldea'),
  tren: () => t('Tren'),
  cristal: () => t('Cristal'),
  tema: () => t('Tema')
}
const SCENE_HINT: Record<Scene2D, () => string> = {
  flujo: () => t('Cada agente en su puesto, con los envíos viajando entre ellos'),
  mesa: () => t('Mesa de ideas: el proyecto sobre un tablero de papel, cada agente en su hoja'),
  aldea: () => t('Aldea: cada agente en su casita-taller, unidas por caminos'),
  tren: () => t('Tren nocturno: cada agente en su compartimento, con el paisaje pasando'),
  cristal: () => t('Cristal: cada agente en su puesto, sobre ondas de seda que se mueven y brillan'),
  tema: () => t('El tema puesto dibujado como escenario')
}

/** Número estable a partir de un texto (para que cada hoja de la Mesa tenga su inclinación). */
function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Cuánto tarda en viajar un sobre de un agente a otro (igual que la animación del CSS). */
const TRAVEL_MS = 2600
/** Los envíos más recientes que esto se ven viajar. */
const TRAVEL_SHOW_MS = 7000
/** Las tareas terminadas en este tiempo salen en la caja de «Entregas». */
const DELIVERED_MS = 30 * 60_000

function poseText(pose: Pose2D, waitingName?: string): string {
  switch (pose) {
    case 'trabaja':
      return t('Trabajando')
    case 'piensa':
      return t('Pensando')
    case 'espera':
      return waitingName ? t('Espera a {name}', { name: waitingName }) : t('Esperando')
    case 'te-necesita':
      return t('Te necesita')
    case 'error':
      return t('Tiene un problema')
    case 'celebra':
      return t('¡Terminado!')
    case 'duerme':
      return t('Durmiendo')
    default:
      return t('Disponible')
  }
}

/** Alto del dibujo de un agente en la fila de delante, según el alto del panel (igual que en el CSS). */
export function spriteHeight(h: number): number {
  return Math.min(210, Math.max(70, h * 0.26))
}

/**
 * El peluche llena todo su cuadro (los dibujos traen aire alrededor): se dibuja a este tamaño del dibujo normal para
 * que no se vea enorme ni pise a los vecinos (igual que --s2-fig en el CSS).
 */
export const FIGURE_K = 0.64
/** Tamaño del peluche de la cotorra, respecto a la cotorra dibujada (igual que en el CSS, .birdFig). */
const BIRD_FIG_K = 0.8

/** Alto de la cotorra dibujada en su percha, según el alto del panel (igual que .bird en el CSS). */
function birdHeight(h: number): number {
  return Math.min(190, Math.max(70, h * 0.24))
}

/** Ancho de la plataforma del coordinador en Flujo, Aldea y Tren (.perch .station en el CSS, con su inclinación). */
function perchWidth(h: number): number {
  return birdHeight(h) * 1.15 + Math.min(46, Math.max(16, h * 0.062)) * 0.33
}

/** Alto de la etiqueta (nombre y estado) sin escalar, y la escala mínima a la que se sigue leyendo. */
const LABEL_H = 52
const LABEL_MIN = 0.78
/** Ancho que necesita una etiqueta legible: los agentes de una fila nunca se acercan más. */
const LABEL_W = 92

/**
 * Sitio de cada agente (en % del panel) y su escala. Los agentes van en filas debajo del coordinador, cada fila un poco
 * más pequeña que la de delante. Se prueba con 1, 2, 3… filas y se queda la que deja a los agentes más grandes sin que
 * se pisen: ni entre ellos, ni entre filas, ni con el coordinador. Así se adapta al número de agentes y al tamaño del panel.
 */
export function seats(n: number, w = 1200, h = 680): Array<{ x: number; y: number; scale: number }> {
  if (n <= 0) return []
  const sprite = spriteHeight(h)
  const figure = sprite + Math.min(38, Math.max(14, h * 0.046)) // dibujo + plataforma
  const slotW = sprite * 1.05
  const usable = w * 0.94
  const top = h * 0.3 + 10 // debajo de la etiqueta del coordinador
  const bottom = h * 0.975
  const band = bottom - top
  const DEPTH = 0.88 // cada fila de detrás, un 12 % más pequeña
  const rowH = (k: number): number => figure * k + LABEL_H * Math.max(k, LABEL_MIN)
  const rowW = (k: number): number => Math.max(slotW * k, LABEL_W * Math.max(k, LABEL_MIN))

  let best: { counts: number[]; k: number; score: number } | null = null
  for (let rows = 1; rows <= Math.min(n, 8); rows++) {
    // Las filas de detrás son más pequeñas y caben más: el reparto sigue lo que cabe en cada una.
    const weights = Array.from({ length: rows }, (_, r) => DEPTH ** -r)
    const wsum = weights.reduce((x, y) => x + y, 0)
    const counts = weights.map((wt) => Math.floor((n * wt) / wsum))
    for (let left = n - counts.reduce((x, y) => x + y, 0), r = 0; left > 0; r = (r + 1) % rows, left--) counts[r]++
    if (counts.some((c) => c === 0)) continue
    // La mayor escala que cabe a lo ancho en cada fila y a lo alto con todas las filas.
    const fits = (k: number): boolean =>
      counts.every((c, r) => c * rowW(k * DEPTH ** r) <= usable) && counts.reduce((sum, _, r) => sum + rowH(k * DEPTH ** r), 0) <= band
    let k = 1
    while (k > 0.08 && !fits(k)) k *= 0.97
    // Si ni así cabe (las etiquetas no se encogen más), esta forma no vale; se queda solo si no hay otra.
    const score = fits(k) ? k : k - 1
    if (!best || score > best.score + 0.01) best = { counts, k, score }
  }
  const { counts, k } = best!
  // Lo que sobra a lo alto se reparte entre las filas (sin separarlas demasiado).
  const heights = counts.map((_, r) => rowH(k * DEPTH ** r))
  const gap = counts.length > 1 ? Math.min(h * 0.05, (band - heights.reduce((x, y) => x + y, 0)) / (counts.length - 1)) : 0
  const out: Array<{ x: number; y: number; scale: number }> = []
  let base = bottom
  counts.forEach((count, r) => {
    const scale = k * DEPTH ** r
    const step = (rowW(scale) / w) * 100
    const spread = Math.min(94, step * count * 1.08)
    for (let i = 0; i < count; i++) out.push({ x: count === 1 ? 50 : 50 - spread / 2 + spread * ((i + 0.5) / count), y: (base / h) * 100, scale })
    base -= heights[r] + gap
  })
  // El orden de pintado lo da zIndex (la y): los de delante, encima.
  return out.reverse()
}

function useSize(ref: RefObject<HTMLDivElement | null>): { w: number; h: number } {
  const [size, setSize] = useState({ w: 1200, h: 680 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 1200, h: el.clientHeight || 680 }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

/** Recuerda cuándo terminó cada agente y desde cuándo descansa (para celebrar y para dormirse). */
function useTimeline(runtimes: Record<AgentId, { activity: string } | undefined>, ids: AgentId[]) {
  const last = useRef<Record<string, string>>({})
  const doneAt = useRef<Record<string, number>>({})
  const idleSince = useRef<Record<string, number>>({})
  const [now, setNow] = useState(() => Date.now())
  const at = Date.now()
  for (const id of ids) {
    const act = runtimes[id]?.activity ?? 'idle'
    const prev = last.current[id]
    if (prev !== act) {
      if (act === 'idle' && (prev === 'working' || prev === 'thinking')) doneAt.current[id] = at
      if (act === 'idle' || act === 'offline') idleSince.current[id] = at
      else delete idleSince.current[id]
      last.current[id] = act
    }
  }
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 2000)
    return () => window.clearInterval(timer)
  }, [])
  return { doneAt: doneAt.current, idleSince: idleSince.current, now: Math.max(now, at) }
}

/**
 * Las mismas comprobaciones que el resto: una imagen del 2D que no carga no deja un icono roto en el escenario (se
 * esconde) y queda apuntada en el registro de salud; si a los pocos segundos de abrir no falló ninguna, el 2D abrió bien.
 */
function useImageWatch(stage: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const el = stage.current
    if (!el) return
    let broken = false
    const onError = (e: Event): void => {
      if (!(e.target instanceof HTMLImageElement)) return
      e.target.style.visibility = 'hidden'
      if (broken) return
      broken = true
      reportView('2d', false, 'una imagen del escenario no cargó')
    }
    const onLoad = (e: Event): void => {
      if (e.target instanceof HTMLImageElement) e.target.style.visibility = ''
    }
    // Los fallos de carga no suben por el árbol: se escuchan en la fase de captura.
    el.addEventListener('error', onError, true)
    el.addEventListener('load', onLoad, true)
    const timer = window.setTimeout(() => {
      if (!broken) reportView('2d', true)
    }, 4000)
    return () => {
      window.clearTimeout(timer)
      el.removeEventListener('error', onError, true)
      el.removeEventListener('load', onLoad, true)
    }
  }, [stage])
}

export function Space2D({ paused }: { paused?: boolean }) {
  const theme = useTheme()
  const night = theme === 'clasico' || theme === 'sede'
  const look = lookFor(theme)
  const folder = sceneFolder(theme)
  const agents = useData((d) => d.agents)
  const order = useData((d) => d.agentOrder)
  // Con su tarea aún en marcha (kywai monta el vídeo…), el agente se ve trabajando, como en el chat (lib/agentBusy.ts).
  const rawRuntimes = useData((d) => d.runtimes)
  const tasks = useData((d) => d.tasks)
  const runtimes = useMemo(() => effectiveRuntimes(rawRuntimes, tasks), [rawRuntimes, tasks])
  const inbox = useCowork((st) => st.inbox)
  const leaderId = useCowork((st) => st.config.plannerOrder?.[0])
  const selected = useCowork((st) => (st.selection?.type === 'agent' ? st.selection.id : undefined))
  const select = useCowork((st) => st.select)
  const reduced = useCowork((st) => st.reducedEffects)
  const scene = useScene2D((st) => st.scene)
  /** Escenas con cada agente en su puesto (todas menos «Tema»). */
  const flujo = scene !== 'tema'
  const transfers = useData((d) => d.transfers)
  const stageRef = useRef<HTMLDivElement>(null)
  const size = useSize(stageRef)
  useImageWatch(stageRef)

  const list = useMemo(() => order.map((id) => agents[id]).filter((a): a is AgentConfig => !!a), [order, agents])
  const leader = list.find((a) => a.id === leaderId && !a.isSubagent)
  const team = list.filter((a) => a !== leader)
  const { doneAt, idleSince, now } = useTimeline(runtimes, list.map((a) => a.id))
  const asking = useMemo(() => new Set(inbox.filter((i) => needsYou(i) && !i.resolvedAt && !i.dismissedAt && i.agentId).map((i) => i.agentId)), [inbox])

  const poseOf = (a: AgentConfig): Pose2D => {
    const rt = runtimes[a.id]
    return poseFor({ activity: rt?.activity, needsYou: asking.has(a.id) || !!rt?.notice, doneAt: doneAt[a.id], idleSince: idleSince[a.id], now })
  }
  const poses = team.map(poseOf)
  const mood = leaderMood(leader ? poseOf(leader) : 'reposo', poses)
  // La Mesa con su ilustración pone a los agentes en corro, cada uno en su hoja (ring.ts); las demás, en columnas (flow.ts).
  const mesaArt = scene === 'mesa' && !!file('escenas/mesa/fondo')
  const flowTeam = team.map((a) => ({ id: a.id, waitingFor: runtimes[a.id]?.waitingFor }))
  const spriteH = spriteHeight(size.h) * FIGURE_K
  const birdW = birdHeight(size.h) * BIRD_FIG_K
  // En Flujo cuenta también la plataforma de la cotorra (más ancha que ella), para que no se corte por la izquierda.
  const leadW = scene !== 'tema' && !file(`escenas/${scene}/percha`) ? Math.max(birdW, perchWidth(size.h)) : birdW
  const flow = !flujo ? null : mesaArt ? ringLayout(flowTeam, size.w, size.h, spriteH, undefined, birdW) : flowLayout(flowTeam, size.w, size.h, spriteH, 52, leadW)
  const cards = mesaArt ? (flow as RingLayout).cards : null
  /** El camino entre dos puntos: hilo que cuelga en la Mesa, líneas con esquinas en las demás. */
  const pathOf = (a: { x: number; y: number }, b: { x: number; y: number }, ha: number, hb: number): string => (mesaArt ? threadPath(a, b) : flowPath(a, b, ha, hb))
  const places = flow ? flow.places : seats(team.length, size.w, size.h)
  const light = flujo ? scene === 'mesa' || scene === 'aldea' : isLight(look)
  const teamIds = new Set(team.map((a) => a.id))
  /** Punto de la escena Flujo de un remitente o destinatario (el núcleo, tú o el coordinador salen del coordinador). */
  const endpoint = (id: string): string => (teamIds.has(id) ? id : LEAD)
  const travelling = flow ? transfers.filter((tr) => now - tr.createdAt < TRAVEL_SHOW_MS && endpoint(tr.fromId) !== endpoint(tr.toId)) : []
  // Cada agente se queda en su puesto (se mueve y se anima ahí, pero no se va andando a ver a otro): los envíos viajan
  // solos como sobres por la línea que los une.
  const flying = travelling
  const delivered = flow ? Object.values(tasks).filter((tk) => tk.status === 'done' && tk.finishedAt && now - tk.finishedAt < DELIVERED_MS).length : 0

  const bg = (night && file(`${folder}/fondo-noche`)) || file(`${folder}/fondo`)
  const front = file(`${folder}/delante`)
  const plat = file(`${folder}/plataforma`)
  const perch = file(`${folder}/percha`)
  // Las ilustraciones de las escenas Mesa, Aldea y Tren (assets/espacio2d/escenas/<escena>/), si están: si no, se dibujan con código.
  const art = (name: string): string | undefined => (flujo && scene !== 'flujo' ? file(`escenas/${scene}/${name}`) : undefined)
  const artBg = art('fondo')
  const artBooth = art('puesto')
  const artDock = art('entregas')
  const artPerch = art('percha')
  const PERCH = flow ? { x: flow.lead.x, y: flow.lead.y } : { x: 50, y: 30 }

  const vars = {
    '--s2-accent': look.accent,
    '--s2-accent2': look.accent2,
    '--s2-ink': look.ink,
    '--s2-pill': look.pill,
    '--s2-plat-top': look.plat[0],
    '--s2-plat-bottom': look.plat[1],
    '--s2-plat-glow': look.plat[2],
    '--s2-shadow': light ? 'rgba(40,30,20,0.28)' : 'rgba(0,0,0,0.55)'
  } as CSSProperties

  return (
    <div
      ref={stageRef}
      className={s.stage}
      style={flujo ? undefined : vars}
      data-paused={paused || reduced || undefined}
      data-family={look.family}
      data-light={light || undefined}
      data-scene={scene}
      data-clear={scene === 'cristal' || undefined}
    >
      {scene === 'flujo' ? (
        <div className={s.grid} aria-hidden="true" />
      ) : scene === 'cristal' ? (
        // El fondo de cristal ya está detrás de toda la ventana (App.tsx).
        null
      ) : flujo ? (
        artBg ? (
          <img className={s.backdrop} src={artBg} alt="" draggable={false} />
        ) : (
          <SceneBackdrop scene={scene} w={size.w} h={size.h} />
        )
      ) : bg ? (
        <img className={s.backdrop} src={bg} alt="" draggable={false} />
      ) : (
        <Backdrop2D className={s.backdrop} look={look} night={night} />
      )}

      {cards &&
        team.map((a, i) => (
          // La hoja de cada agente: sale (con un pequeño salto) cuando entra el agente y se va cuando se va.
          <img
            key={`hoja-${a.id}`}
            className={s.card}
            src={file('escenas/mesa/hoja')}
            alt=""
            draggable={false}
            style={{ left: cards[i].x, top: cards[i].y, width: cards[i].w, '--s2-tilt': `${((hash(a.id) % 7) - 3) * 0.8}deg` } as CSSProperties}
          />
        ))}
      {cards && cards.length > 1 && (
        <svg className={s.links} viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
          {cards.map((c, i) => {
            if (cards.length === 2 && i === 1) return null
            const n = cards[(i + 1) % cards.length]
            // De la chincheta de una hoja a la de la siguiente.
            const pin = (q: { x: number; y: number; w: number }, right: boolean) => ({ x: q.x + (right ? 0.38 : -0.38) * q.w, y: q.y - 0.3 * q.w * 0.81 })
            const ra = n.x >= c.x
            return <path key={i} className={s.ringThread} d={threadPath(pin(c, ra), pin(n, !ra))} />
          })}
        </svg>
      )}
      {flow && (
        <svg className={s.links} viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
          {flow.links.map(([from, to]) => {
            const i = team.findIndex((a) => a.id === to)
            const pose = poses[i]
            const busy = pose === 'trabaja' || pose === 'piensa' || travelling.some((tr) => endpoint(tr.fromId) === from && endpoint(tr.toId) === to)
            return (
              <path
                key={`${from}-${to}`}
                className={s.flowLink}
                data-on={busy || undefined}
                data-hot={pose === 'te-necesita' || pose === 'error' || undefined}
                d={pathOf(flow.anchors[from], flow.anchors[to], flow.half[from], flow.half[to])}
              />
            )
          })}
          {team.map((a, i) =>
            poses[i] === 'celebra' ? <path key={`${a.id}-dock`} className={s.flowLink} data-on d={pathOf(flow.anchors[a.id], flow.anchors[DOCK], flow.half[a.id], flow.half[DOCK])} /> : null
          )}
        </svg>
      )}
      {flow && (
        <div className={s.dock} data-art={artDock || mesaArt ? true : undefined} style={{ left: `${(flow.dock.x / size.w) * 100}%`, top: `${(flow.dock.y / size.h) * 100}%` }} aria-label={t('Entregas')}>
          {artDock && <img className={s.dockImg} src={artDock} alt="" draggable={false} />}
          <span className={s.dockBoxes} aria-hidden="true">
            {Array.from({ length: Math.min(3, delivered) }, (_, i) => (
              <i key={i} />
            ))}
          </span>
          <span className={s.dockText}>{delivered ? t('Entregas · {n}', { n: delivered }) : t('Entregas')}</span>
        </div>
      )}
      {flow &&
        flying.map((tr) => {
          const from = endpoint(tr.fromId)
          const to = endpoint(tr.toId)
          const d = pathOf(flow.anchors[from], flow.anchors[to], flow.half[from], flow.half[to])
          return <span key={tr.id} className={s.doc} style={{ offsetPath: `path('${d}')`, animationDelay: `${-Math.min(TRAVEL_MS, Math.max(0, now - tr.createdAt - 400))}ms` }} title={tr.payload.title} />
        })}
      {flow &&
        team.map((a, i) =>
          poses[i] === 'celebra' ? (
            <span
              key={`${a.id}-entrega-${doneAt[a.id] ?? 0}`}
              className={s.doc}
              data-loop
              style={{ offsetPath: `path('${pathOf(flow.anchors[a.id], flow.anchors[DOCK], flow.half[a.id], flow.half[DOCK])}')` }}
            />
          ) : null
        )}

      <svg className={s.links} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={flujo ? { display: 'none' } : undefined}>
        {team.map((a, i) => {
          const p = places[i]
          const pose = poses[i]
          if (pose === 'duerme' || pose === 'reposo') return null
          const hot = pose === 'te-necesita' || pose === 'error'
          const tx = p.x
          const ty = p.y - 26 * p.scale
          return (
            <path
              key={a.id}
              className={s.link}
              data-hot={hot || undefined}
              data-busy={pose === 'trabaja' || undefined}
              d={`M${PERCH.x} ${PERCH.y + 6} Q ${(PERCH.x + tx) / 2} ${PERCH.y + 4} ${tx} ${ty}`}
              vectorEffect="non-scaling-stroke"
            />
          )
        })}
      </svg>

      <button
        type="button"
        className={s.perch}
        style={{ left: `${PERCH.x}%`, top: `${PERCH.y}%`, '--s2-lead': flow?.lead.scale ?? 1 } as CSSProperties}
        onClick={() => {
          // Con el «!» (alguien te necesita), abre lo que avisa en vez de la ficha del coordinador.
          const warned = team.find((a, i) => poses[i] === 'te-necesita' || poses[i] === 'error')
          if (mood === 'te-necesita' && asking.size) useInboxAlert.getState().requestOpen()
          else if (mood === 'te-necesita' && warned) select({ type: 'agent', id: warned.id })
          else if (leader) select({ type: 'agent', id: leader.id })
        }}
        data-selected={(leader && selected === leader.id) || undefined}
        aria-label={`${leader ? coordinatorName(leader.name) : 'kywai'}: ${mascotLabel(mood)}`}
        title={mascotLabel(mood)}
      >
        <span className={`${s.bird} ${s.birdFig}`} data-mood={mood}>
          <PlushAvatar pick={{ key: 'cotorra' }} agent={{ name: 'kywai' }} pose={mood === 'coordina' ? 'trabaja' : mood} size="100%" pokeable />
        </span>
        {mesaArt ? null : artPerch ? (
          <img className={s.perchArt} src={artPerch} alt="" draggable={false} />
        ) : flujo ? (
          <span className={s.station} data-on={mood !== 'reposo' && mood !== 'duerme' ? true : undefined} aria-hidden="true" />
        ) : perch ? (
          <img className={s.perchImg} src={perch} alt="" draggable={false} />
        ) : (
          <span className={s.perchBar} aria-hidden="true" />
        )}
        <span className={s.pill}>
          <span className={s.dot} data-pose={mood === 'te-necesita' ? 'te-necesita' : mood === 'coordina' ? 'trabaja' : 'reposo'} />
          {leader ? coordinatorName(leader.name) : `kywai · ${t('Coordinador')}`}
        </span>
      </button>

      {team.map((a, i) => {
        const p = places[i]
        const pose = poses[i]
        // Con aspecto propio («Crea tu agente»), su expresión para esta pose; si no, su peluche (se puede tocar).
        const own = lookImage(a, lookStateFor(pose))
        const rt = runtimes[a.id]
        const waiting = rt?.waitingFor ? agents[rt.waitingFor]?.name : undefined
        const label = `${a.name} · ${poseText(pose, waiting)}`
        return (
          <button
            key={a.id}
            type="button"
            className={s.agent}
            style={{ left: `${p.x}%`, top: `${p.y}%`, '--s2-scale': p.scale, zIndex: Math.round(p.y) } as CSSProperties}
            data-pose={pose}
            data-selected={selected === a.id || undefined}
            onClick={() => select({ type: 'agent', id: a.id })}
            aria-label={label}
            title={rt?.lastActivity ? `${label}\n${rt.lastActivity}` : label}
          >
            <span className={s.body}>
              {flujo ? (
                <>
                  <Booth scene={scene} color={a.color} art={artBooth} on={pose === 'trabaja' || pose === 'piensa' || pose === 'celebra'} />
                  <span className={s.station} data-art={artBooth || mesaArt ? true : undefined} data-on={pose === 'trabaja' || pose === 'piensa' || pose === 'celebra' || undefined} aria-hidden="true" />
                </>
              ) : plat ? (
                <img className={s.platImg} src={plat} alt="" draggable={false} />
              ) : (
                <span className={s.plat} aria-hidden="true" />
              )}
              {own ? (
                <img className={s.sprite} src={own} alt="" draggable={false} />
              ) : (
                <PlushAvatar agent={a} pose={pose} size="var(--s2-fig)" className={s.sprite} noFx pokeable />
              )}
            </span>
            {pose === 'piensa' && (
              <span className={s.think} aria-hidden="true">
                <b />
                <b />
                <b />
              </span>
            )}
            {pose === 'espera' && <span className={s.wait} aria-hidden="true">⏳</span>}
            {(pose === 'te-necesita' || pose === 'error') && (
              // El «!» abre lo que avisa: lo que te pregunta (en «Te necesita») o, si es un aviso del agente, su ficha.
              <span
                className={s.alert}
                aria-hidden="true"
                onClick={(e) => {
                  e.stopPropagation()
                  if (asking.has(a.id)) useInboxAlert.getState().requestOpen()
                  else select({ type: 'agent', id: a.id })
                }}
              >
                !
              </span>
            )}
            {pose === 'duerme' && (
              <span className={s.zz} aria-hidden="true">
                Z<small>z</small>
              </span>
            )}
            {flujo && pose === 'celebra' && (
              <span className={s.done} aria-hidden="true">
                ✓
              </span>
            )}
            {pose === 'celebra' && (
              <span className={s.confetti} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
            )}
            <span className={s.pill}>
              <span className={s.dot} data-pose={pose} />
              <span className={s.name}>{a.name}</span>
            </span>
            <span className={s.state}>{poseText(pose, waiting)}</span>
          </button>
        )
      })}

      {front && <img className={s.front} src={front} alt="" draggable={false} />}

      <div className={s.sceneSwitch} role="radiogroup" aria-label={t('Escena del espacio 2D')}>
        {SCENES_2D.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={scene === id}
            className={s.sceneOpt}
            onClick={() => useScene2D.getState().setScene(id)}
            title={SCENE_HINT[id]()}
          >
            {SCENE_NAME[id]()}
          </button>
        ))}
      </div>
    </div>
  )
}
