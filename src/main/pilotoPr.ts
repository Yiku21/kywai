/**
 * «Piloto automático» de «Revisar código» (24 dic 2026: «que él solo empiece a corregir los problemas, sin ir tú a
 * darle clic»; idea del Autopilot de Friday, escrita desde cero). Apagado de fábrica: lo enciende la persona.
 *
 * Con él encendido mira cada pocos minutos TUS pull requests abiertos y, en cada uno, lo primero que haga falta: pone la
 * rama al día, encarga al equipo (una tarjeta del Tablero) lo que falla, los conflictos y los comentarios, y cuando
 * está en verde lo revisa un agente y encarga lo que encuentre. Topes: un encargo por commit, tres por pull request, y una
 * revisión a la vez. No toca los borradores (alguien sigue en ellos) salvo que se le pida en ese PR, ni los de otras
 * personas. Nunca fusiona, aprueba ni quita el borrador.
 */
import { enReposo } from './reposo'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { prId, type PrComentario, type PrDetalle, type PrLista, type PrPiloto, type PrPilotoEstado, type PrRef, type PrRevision } from '@shared/revisarPr'

export const PILOTO_CADA_MS = 3 * 60_000
export const PILOTO_INTENTOS = 3

interface Ficha {
  /** Lo que eligió la persona para este PR: 'si' (aunque sea borrador) o 'no' (no tocarlo). */
  modo?: 'si' | 'no'
  estado?: PrPilotoEstado
  intentos: number
  revisiones: number
  /** El commit del último encargo, el último que se mandó revisar y el último que se puso al día. */
  encargado?: string
  revisado?: string
  alDia?: string
  /** Comentarios ya encargados: el equipo no los puede dar por resueltos en GitHub, así que no se repiten. */
  comentarios: string[]
}

export interface PilotoDeps {
  file: string
  lista(): Promise<PrLista>
  detalle(ref: PrRef): Promise<PrDetalle>
  encargo(ref: PrRef, solo: (d: PrDetalle) => PrDetalle): Promise<{ text: string; projectId?: string }>
  revisar(ref: PrRef): Promise<PrRevision>
  ponerAlDia(ref: PrRef, sha: string): Promise<void>
  /** Deja el encargo en marcha (una tarjeta del Tablero). */
  encargar(projectId: string, texto: string): void
  /** ¿Ya encargó este commit el vigilante de los PR del equipo (vigiaPr.ts)? */
  yaEncargado(ref: PrRef, sha: string): boolean
  /** Se acabaron los intentos. */
  rendirse(projectId: string, d: PrDetalle): void
  cambio(): void
}

const clave = (c: PrComentario): string => `${c.author}|${c.path ?? ''}|${c.line ?? ''}|${c.at ?? 0}`

/** Lo que el piloto atiende de un PR: ni comprobaciones canceladas, ni comentarios de desconocidos, ni hallazgos leves o antiguos. */
export function paraElPiloto(d: PrDetalle, vistos: string[]): PrDetalle {
  const rev = d.revisionAgente
  const { revisionAgente: _, ...resto } = d
  return {
    ...resto,
    checks: d.checks.filter((c) => !c.cancelada),
    // En un repositorio público puede comentar cualquiera: solo cuentan los de quien colabora en él.
    comentarios: d.comentarios.filter((c) => c.confianza && !vistos.includes(clave(c))),
    ...(rev?.estado === 'lista' && rev.sha === d.headSha ? { revisionAgente: { ...rev, hallazgos: rev.hallazgos.filter((h) => h.gravedad !== 'leve') } } : {})
  }
}

export class PilotoPr {
  private on = false
  private prs: Record<string, Ficha> = {}
  private mirando = false
  private reloj: NodeJS.Timeout | null = null

  constructor(private deps: PilotoDeps) {
    try {
      const v = JSON.parse(readFileSync(deps.file, 'utf8')) as { on?: unknown; prs?: Record<string, Partial<Ficha>> }
      this.on = v.on === true
      for (const [id, f] of Object.entries(v.prs ?? {})) this.prs[id] = { ...f, intentos: Number(f.intentos) || 0, revisiones: Number(f.revisiones) || 0, comentarios: Array.isArray(f.comentarios) ? f.comentarios : [] }
    } catch {
      /* aún no se ha usado */
    }
  }

  start(): void {
    const vuelta = (): void => void (enReposo() || this.mirar())
    this.reloj ??= setInterval(vuelta, PILOTO_CADA_MS)
    this.reloj.unref?.()
    vuelta()
  }

  stop(): void {
    if (this.reloj) clearInterval(this.reloj)
    this.reloj = null
  }

  estado(): PrPiloto {
    return { on: this.on, prs: Object.fromEntries(Object.entries(this.prs).map(([id, f]) => [id, { ...(f.modo ? { modo: f.modo } : {}), ...(f.estado ? { estado: f.estado } : {}), intentos: f.intentos }])) }
  }

  poner(on: boolean): PrPiloto {
    this.on = on
    this.guardar()
    if (on) void this.mirar()
    return this.estado()
  }

  /** «Que lo lleve también» o «No tocar este». Pedírselo de nuevo le devuelve los intentos. */
  ponerEn(ref: PrRef, modo: 'si' | 'no'): PrPiloto {
    this.prs[prId(ref)] = { comentarios: this.prs[prId(ref)]?.comentarios ?? [], intentos: 0, revisiones: 0, modo }
    this.guardar()
    if (this.on) void this.mirar()
    return this.estado()
  }

  /** ¿Manda él en este PR (lo lleva, o se le dijo que no se toque)? Entonces el vigilante de los PR del equipo lo deja. */
  lleva(ref: PrRef): boolean {
    const id = prId(ref).toLowerCase()
    const f = Object.entries(this.prs).find(([k]) => k.toLowerCase() === id)?.[1]
    return this.on && !!f && (f.modo === 'no' || (!!f.estado && !['borrador', 'sin-proyecto'].includes(f.estado)))
  }

  async mirar(): Promise<void> {
    if (!this.on || this.mirando) return
    this.mirando = true
    try {
      const l = await this.deps.lista()
      if (l.problema) return
      const mios = l.prs.filter((p) => p.state === 'abierto' && p.grupos.includes('tuyos'))
      const abiertos = new Set(mios.map(prId))
      for (const id of Object.keys(this.prs)) if (!abiertos.has(id)) delete this.prs[id]
      let revisando = false
      for (const p of mios) {
        if (!this.on) break
        const f = (this.prs[prId(p)] ??= { intentos: 0, revisiones: 0, comentarios: [] })
        if (f.modo === 'no') continue
        if (p.draft && f.modo !== 'si') {
          f.estado = 'borrador'
          continue
        }
        try {
          f.estado = await this.paso(p, f, revisando)
          revisando ||= f.estado === 'revisando'
        } catch (e) {
          // Sin red, Tablero lleno…: se vuelve a mirar en la próxima vuelta sin gastar intentos.
          console.warn('[piloto de PR]', prId(p), (e as Error).message)
        }
      }
      this.guardar()
    } catch (e) {
      console.warn('[piloto de PR] no se pudo mirar GitHub:', (e as Error).message)
    } finally {
      this.mirando = false
    }
  }

  private async paso(ref: PrRef, f: Ficha, revisando: boolean): Promise<PrPilotoEstado> {
    const completo = await this.deps.detalle(ref)
    if (!completo.projectId) return 'sin-proyecto'
    const sha = completo.headSha
    if (f.encargado === sha || this.deps.yaEncargado(ref, sha)) return 'arreglando'
    if (completo.conflictos === 'mirando' || completo.checks.some((c) => c.estado === 'marcha')) return 'esperando'
    if (completo.revisionAgente?.estado === 'en-marcha') return 'revisando'
    const solo = (d: PrDetalle): PrDetalle => paraElPiloto(d, f.comentarios)
    const d = solo(completo)
    const falla = d.checks.some((c) => c.estado === 'mal') || d.conflictos === 'si' || d.comentarios.length > 0 || !!d.revisionAgente?.hallazgos.length
    if (falla) {
      if (f.intentos >= PILOTO_INTENTOS) {
        if (f.estado !== 'rendido') this.deps.rendirse(completo.projectId, completo)
        return 'rendido'
      }
      const { text } = await this.deps.encargo(ref, solo)
      this.deps.encargar(completo.projectId, text)
      f.intentos++
      f.encargado = sha
      f.comentarios = [...f.comentarios, ...d.comentarios.map(clave)].slice(-100)
      return 'arreglando'
    }
    if (d.atrasado && f.alDia !== sha) {
      f.alDia = sha
      await this.deps.ponerAlDia(ref, sha)
      return 'esperando'
    }
    const vista = completo.revisionAgente?.estado === 'lista' && completo.revisionAgente.sha === sha
    if (!vista && f.revisado !== sha && f.revisiones < PILOTO_INTENTOS) {
      if (revisando) return 'esperando'
      await this.deps.revisar(ref)
      f.revisado = sha
      f.revisiones++
      return 'revisando'
    }
    return 'listo'
  }

  private guardar(): void {
    try {
      mkdirSync(dirname(this.deps.file), { recursive: true })
      writeFileSync(`${this.deps.file}.tmp`, JSON.stringify({ on: this.on, prs: this.prs }))
      renameSync(`${this.deps.file}.tmp`, this.deps.file)
    } catch (e) {
      console.warn('[piloto de PR] no se pudo guardar:', (e as Error).message)
    }
    this.deps.cambio()
  }
}
