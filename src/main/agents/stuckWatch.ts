// «Aviso de atasco» del agente local (idea de LocalCode, mjwsolo/localcode, Apache 2.0; reimplementada aquí). Un modelo
// pequeño a veces repite la misma llamada a una herramienta o choca una y otra vez con el mismo error sin avanzar, y
// se come los pasos hasta acabar sin nada. Se vigilan las llamadas: la primera vez que se atasca se le pide que
// cambie de enfoque; si se atasca otra vez, se le pide que pare y cuente lo que ya tiene (sin herramientas).

/** Veces seguidas (en la ventana) que la misma llamada o el mismo error cuentan como atasco. */
export const STUCK_REPEATS = 3
/** Últimas llamadas que se miran. */
const WINDOW = 6

export type StuckVerdict = 'ok' | 'nudge' | 'stop'

/** Lo que identifica una llamada: herramienta y argumentos, sin espacios de más. */
function callKey(name: string, args: string): string {
  let a = args.trim()
  try {
    a = JSON.stringify(JSON.parse(a))
  } catch {
    /* argumentos no JSON: tal cual */
  }
  return `${name}\u0000${a}`
}

/** Lo que identifica un fallo: herramienta y el mensaje de error sin cifras (rutas y líneas cambian poco). */
function failKey(name: string, result: string): string | null {
  if (!result.startsWith('Error')) return null
  return `${name}\u0000${result.slice(0, 160).replace(/\d+/g, '#')}`
}

export class StuckWatch {
  private calls: string[] = []
  private fails: string[] = []
  private warned = false

  /** Apunta una llamada y su resultado; dice si sigue bien, si hay que avisarle o si hay que pararlo. */
  record(name: string, args: string, result: string): StuckVerdict {
    this.calls = [...this.calls, callKey(name, args)].slice(-WINDOW)
    const fail = failKey(name, result)
    this.fails = fail ? [...this.fails, fail].slice(-WINDOW) : []
    const last = this.calls[this.calls.length - 1]
    const sameCall = this.calls.filter((k) => k === last).length >= STUCK_REPEATS
    const sameFail = !!fail && this.fails.length >= STUCK_REPEATS && this.fails.slice(-STUCK_REPEATS).every((k) => k === fail)
    if (!sameCall && !sameFail) return 'ok'
    // Tras un aviso se empieza a contar de nuevo: solo un atasco NUEVO lo para.
    this.calls = []
    this.fails = []
    if (this.warned) return 'stop'
    this.warned = true
    return 'nudge'
  }
}
