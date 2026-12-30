/**
 * Los programas de los agentes se ponen al día solos (idea de Orca y Para). Un agente viejo falla de formas raras: no
 * conoce los modelos nuevos o su cuenta deja de aceptarlo. Claude Code ya se actualiza él mismo; aquí van los que se
 * instalan con npm y Codex con su instalador oficial.
 *
 * Una vez al día, y solo con todos los agentes parados: cambiar el programa de uno que trabaja lo cortaría. Nunca salta
 * a otra versión mayor (1.x → 2.x), que puede cambiar cómo se maneja, ni repite una versión que ya no entró.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const MIRAR_CADA_MS = 30 * 60_000
export const UNA_VEZ_CADA_MS = 24 * 60 * 60_000

export interface Pendiente {
  paquete: string
  actual: string
  nueva: string
}

export interface AlDiaDeps {
  permitido: () => boolean
  trabajando: () => boolean
  /** Los paquetes de npm de los agentes encendidos. */
  paquetes: () => string[]
  /** La salida de `npm outdated -g --json` (acaba con código 1 cuando hay algo que actualizar). */
  anticuados: () => Promise<string>
  /** Codex puesto con su instalador oficial: versión de aquí y la última. null si no está o vino de otro sitio. */
  codex: () => Promise<{ actual: string; nueva: string } | null>
  instalar: (p: Pendiente) => Promise<boolean>
  hecho: (puestos: Pendiente[]) => void
}

/** El paquete de una orden sencilla `npm install -g paquete[@latest]`; con versión fija u opciones, null (no se toca). */
export function paqueteDe(cmd: string | undefined): string | null {
  const m = /^npm (?:install|i) -g ((?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*)(?:@latest)?$/i.exec(cmd?.trim() ?? '')
  return m ? m[1] : null
}

const partes = (v: string): number[] | null => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v)
  return m ? m.slice(1).map(Number) : null
}

/** ¿Es `nueva` posterior a `actual` dentro de la misma versión mayor? Las de prueba (1.2.0-beta) no cuentan. */
export function conviene(actual: string, nueva: string): boolean {
  const a = partes(actual)
  const b = partes(nueva)
  if (!a || !b || a[0] !== b[0]) return false
  return b[1] !== a[1] ? b[1] > a[1] : b[2] > a[2]
}

export function leerAnticuados(json: string, paquetes: string[]): Pendiente[] {
  let data: unknown
  try {
    data = JSON.parse(json.slice(json.indexOf('{'), json.lastIndexOf('}') + 1))
  } catch {
    return []
  }
  if (!data || typeof data !== 'object') return []
  const out: Pendiente[] = []
  for (const paquete of new Set(paquetes)) {
    if (!Object.hasOwn(data, paquete)) continue
    const v = (data as Record<string, { current?: unknown; latest?: unknown }>)[paquete]
    if (typeof v?.current === 'string' && typeof v.latest === 'string' && conviene(v.current, v.latest)) out.push({ paquete, actual: v.current, nueva: v.latest })
  }
  return out
}

interface Estado {
  ultima: number
  /** La última versión que se intentó de cada uno: si no entró, no se repite cada día. */
  intentadas: Record<string, string>
}

export class AgentesAlDia {
  private enMarcha = false
  private readonly file: string

  constructor(
    dir: string,
    private readonly d: AlDiaDeps
  ) {
    this.file = join(dir, 'agentes-al-dia.json')
  }

  private leer(): Estado {
    try {
      const v = existsSync(this.file) ? (JSON.parse(readFileSync(this.file, 'utf8')) as Partial<Estado>) : {}
      return { ultima: Number(v.ultima) || 0, intentadas: v.intentadas && typeof v.intentadas === 'object' ? v.intentadas : {} }
    } catch {
      return { ultima: 0, intentadas: {} }
    }
  }

  async mirar(now = Date.now()): Promise<void> {
    if (this.enMarcha || !this.d.permitido() || this.d.trabajando()) return
    const st = this.leer()
    if (now - st.ultima < UNA_VEZ_CADA_MS && now >= st.ultima) return
    this.enMarcha = true
    try {
      const paquetes = this.d.paquetes()
      const pendientes = paquetes.length ? leerAnticuados(await this.d.anticuados(), paquetes) : []
      const codex = await this.d.codex()
      if (codex && conviene(codex.actual, codex.nueva)) pendientes.push({ paquete: 'codex', ...codex })
      const puestos: Pendiente[] = []
      for (const p of pendientes) {
        if (st.intentadas[p.paquete] === p.nueva) continue
        // Ha empezado una petición: lo que falte, en la siguiente mirada (no se apunta el día).
        if (this.d.trabajando()) {
          this.guardar(st)
          if (puestos.length) this.d.hecho(puestos)
          return
        }
        st.intentadas[p.paquete] = p.nueva
        if (await this.d.instalar(p).catch(() => false)) puestos.push(p)
      }
      st.ultima = now
      this.guardar(st)
      if (puestos.length) this.d.hecho(puestos)
    } catch {
      // Sin red o sin npm: se vuelve a mirar mañana.
      this.guardar({ ...st, ultima: now })
    } finally {
      this.enMarcha = false
    }
  }

  private guardar(st: Estado): void {
    try {
      writeFileSync(this.file, JSON.stringify(st))
    } catch {
      /* sin disco: se repite en la siguiente mirada */
    }
  }
}

let reloj: ReturnType<typeof setInterval> | null = null

export function startAgentesAlDia(dir: string, d: AlDiaDeps): void {
  if (reloj) clearInterval(reloj)
  const v = new AgentesAlDia(dir, d)
  reloj = setInterval(() => void v.mirar(), MIRAR_CADA_MS)
  reloj.unref?.()
}
