// Turno de noche: a la hora elegida, el Tablero coge las tarjetas marcadas «para la noche» (board.ts) mientras no se
// llegue al tope de cuota; si se llega, para también la que esté en marcha. Al acabar deja un solo resumen en «Te
// necesita». Lo que lleva gastado se guarda en turno-noche.json: reiniciar kywai a media noche no pone el tope a cero.
// Las tarjetas van con la regla de «el usuario no está» (orchestrator.ts): no se borra, paga, publica ni envía nada.
import { enReposo } from './reposo'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BoardCard } from '@shared/board'
import { enTurno, horasDeTurno, llegoAlTope, pctGastado, sumarGasto, turnoCerca, type GastoDeCuota, type TurnoNoche as Ajustes } from '@shared/turnoNoche'
import type { QuotaInfo } from '@shared/types'

export interface TarjetaDeNoche {
  projectId: string
  card: BoardCard
  /** El tablero de su proyecto está en pausa: no saldrá. */
  paused?: boolean
}

export interface ResumenDeNoche {
  hechas: TarjetaDeNoche[]
  fallidas: TarjetaDeNoche[]
  esperan: TarjetaDeNoche[]
  /** Tarjetas para la noche que no llegaron a salir. */
  quedan: number
  /** Lo que gastó cada cuota (solo las que bajaron), en %. */
  gasto: { label: string; pct: number }[]
  /** La cuota que llegó al tope, si se paró por eso. */
  tope?: string
}

export interface TurnoDeps {
  ajustes(): Ajustes | null
  /** Las tarjetas marcadas para la noche, de todos los proyectos. */
  tarjetas(): TarjetaDeNoche[]
  /** Pregunta a los agentes cuánta cuota les queda (no gasta). */
  cuotas(): Promise<QuotaInfo[]>
  /** Para una tarjeta en marcha porque se llegó al tope. */
  parar(t: TarjetaDeNoche): void
  /** Empezó el turno: que el Tablero coja las suyas. */
  empezar(): void
  resumen(r: ResumenDeNoche): void
}

/** Puede salir en cuanto se abra el turno. */
const lista = (t: TarjetaDeNoche): boolean => t.card.status === 'todo' && !t.card.ask && !t.paused

export const MIRAR_CADA_MS = 2 * 60_000
/** Horas antes del turno en las que el equipo ya no se duerme si hay tarjetas para la noche. */
const VELAR_ANTES_H = 4

interface Estado {
  /** Cuándo empezó este turno. */
  desde: number
  gasto: Record<string, GastoDeCuota>
  tope?: string
}

export class TurnoNoche {
  private estado: Estado | null = null
  private reloj: NodeJS.Timeout | null = null
  private mirando = false
  /** Peticiones ya paradas por el tope: si las reanudas tú, siguen. */
  private readonly paradas = new Set<string>()

  constructor(
    private readonly archivo: string,
    private readonly deps: TurnoDeps
  ) {
    try {
      const e = JSON.parse(readFileSync(archivo, 'utf8')) as Estado | null
      if (e && Number.isFinite(e.desde) && e.gasto && typeof e.gasto === 'object') this.estado = e
    } catch {
      /* sin turno a medias */
    }
  }

  start(): void {
    this.reloj = setInterval(() => void (enReposo() || this.mirar()), MIRAR_CADA_MS)
    this.reloj.unref?.()
  }

  stop(): void {
    if (this.reloj) clearInterval(this.reloj)
    this.reloj = null
  }

  /** ¿Puede el Tablero coger ahora una tarjeta de la noche? */
  abierto(now = Date.now()): boolean {
    const a = this.deps.ajustes()
    return !!a && !!this.estado && !this.estado.tope && enTurno(a, now) && !this.vieja(a, now)
  }

  /** El turno apuntado es de otra noche (kywai estuvo cerrado). */
  private vieja(a: Ajustes, now: number): boolean {
    return !!this.estado && now - this.estado.desde > horasDeTurno(a) * 3_600_000
  }

  /** Que el equipo no se duerma: es de noche, o falta poco, y hay tarjetas esperando. */
  velando(now = Date.now()): boolean {
    const a = this.deps.ajustes()
    if (!a || this.estado?.tope || !turnoCerca(a, now, VELAR_ANTES_H)) return false
    return this.deps.tarjetas().some(lista)
  }

  async mirar(now = Date.now()): Promise<void> {
    if (this.mirando) return
    this.mirando = true
    try {
      const a = this.deps.ajustes()
      const dentro = !!a && enTurno(a, now)
      const enMarcha = (): TarjetaDeNoche[] => this.deps.tarjetas().filter((t) => t.card.status === 'doing')
      if (a && this.vieja(a, now) && !enMarcha().length) this.cerrar()
      if (!this.estado) {
        // Sin nada para la noche no se abre el turno ni se pregunta por la cuota.
        if (!dentro || !this.deps.tarjetas().some(lista)) return
        const gasto = sumarGasto({}, await this.deps.cuotas())
        this.estado = { desde: now, gasto }
        this.guardar()
        this.deps.empezar()
        return
      }
      const activas = enMarcha()
      // También después de la hora: la que sigue en marcha cuenta para el tope hasta que acabe.
      this.estado.gasto = sumarGasto(this.estado.gasto, await this.deps.cuotas())
      const lleno = a && !this.estado.tope ? llegoAlTope(this.estado.gasto, a.tope) : null
      if (lleno) this.estado.tope = lleno.label
      this.guardar()
      if (this.estado.tope) {
        for (const t of enMarcha()) {
          if (!t.card.runId || this.paradas.has(t.card.runId)) continue
          this.paradas.add(t.card.runId)
          this.deps.parar(t)
        }
      }
      if (dentro || activas.length) return
      this.cerrar()
    } catch (e) {
      console.warn('[turno-noche] no se pudo mirar', e)
    } finally {
      this.mirando = false
    }
  }

  private cerrar(): void {
    const e = this.estado!
    this.estado = null
    this.paradas.clear()
    this.guardar()
    const todas = this.deps.tarjetas()
    const suyas = todas.filter((t) => (t.card.startedAt ?? 0) >= e.desde)
    if (!suyas.length) return
    this.deps.resumen({
      hechas: suyas.filter((t) => t.card.status === 'done'),
      fallidas: suyas.filter((t) => t.card.status === 'failed'),
      esperan: suyas.filter((t) => t.card.status === 'review'),
      quedan: todas.filter((t) => t.card.status === 'todo').length,
      gasto: Object.values(e.gasto)
        .map((g) => ({ label: g.label, pct: pctGastado(g) }))
        .filter((g) => g.pct > 0),
      ...(e.tope ? { tope: e.tope } : {})
    })
  }

  private guardar(): void {
    try {
      mkdirSync(join(this.archivo, '..'), { recursive: true })
      writeFileSync(`${this.archivo}.tmp`, JSON.stringify(this.estado), 'utf8')
      renameSync(`${this.archivo}.tmp`, this.archivo)
    } catch (e) {
      console.warn('[turno-noche] no se pudo guardar', e)
    }
  }
}
