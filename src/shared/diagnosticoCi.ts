/**
 * Qué falló en una comprobación de GitHub, sacado de su registro con reglas y sin gastar cuota de ningún agente. El
 * registro lo escriben los programas del repositorio: aquí solo se copia, recortado, como un dato.
 */
export interface FalloCi {
  texto: string
  /** «archivo:línea», si el registro lo dice. */
  donde?: string
}

/** Fallos que se enseñan de cada comprobación. */
export const MAX_FALLOS = 3
const MAX_TEXTO = 220

/** El trabajo de GitHub Actions de una comprobación, sacado de su enlace (null si es de otro servicio). */
export function trabajoDeActions(url: string | undefined): string | null {
  return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+\/job\/(\d+)/.exec(url ?? '')?.[1] ?? null
}

/** GitHub no llegó a arrancar el trabajo (pagos, límite de gasto…): cambiar el código no lo arregla. */
export const noArranco = (mensaje: string): boolean => /\bjob was not started\b/i.test(mensaje)

const recorta = (s: string): string => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > MAX_TEXTO ? `${t.slice(0, MAX_TEXTO - 1)}…` : t
}

/** Sin el nombre del trabajo y del paso (`gh run view --log-failed`), la hora ni los colores. */
function limpia(linea: string): string {
  return (
    linea
      .replace(/^[^\t]*\t[^\t]*\t/, '')
      .replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, '')
      .replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
      .trimEnd()
  )
}

/** La ruta desde la carpeta del repositorio: el equipo que lo ejecuta lo guarda en «…/repo/repo/». */
function corta(ruta: string, repo: string): string {
  const r = ruta.replace(/^file:\/\//, '').replace(/\\/g, '/')
  const nombre = repo.split('/').pop() ?? ''
  const i = nombre ? r.lastIndexOf(`/${nombre}/${nombre}/`) : -1
  return i < 0 ? r : r.slice(i + nombre.length * 2 + 3)
}

/** Los fallos de un registro, los más claros primero. Vacío si no se reconoce ninguno. */
export function fallosDeRegistro(registro: string, repo = ''): FalloCi[] {
  const lineas = registro.split(/\r?\n/).map(limpia)
  const out = new Map<string, FalloCi>()
  const pon = (texto: string, ruta?: string, linea?: string): void => {
    const t = recorta(texto)
    const donde = ruta ? `${corta(ruta, repo)}${linea ? `:${linea}` : ''}` : undefined
    if (t && !out.has(`${donde}|${t}`)) out.set(`${donde}|${t}`, { texto: t, ...(donde ? { donde } : {}) })
  }
  /** El detalle de una prueba que falló: la primera línea cercana que lo dice. */
  const cerca = (i: number, re: RegExp, max = 12): RegExpExecArray | null => {
    for (let j = i + 1; j < Math.min(lineas.length, i + 1 + max); j++) {
      const m = re.exec(lineas[j]!)
      if (m) return m
    }
    return null
  }
  lineas.forEach((bruta, i) => {
    const l = bruta.replace(/^##\[error\]/, '')
    let m: RegExpExecArray | null
    // TypeScript: archivo.ts(12,3): error TS1234: …  o  archivo.ts:12:3 - error TS1234: …
    if ((m = /^(\S+?)[(:](\d+)[,:]\d+\)?(?::| -) (error TS\d+: .+)$/.exec(l))) pon(m[3]!, m[1], m[2])
    // Kotlin
    else if ((m = /^e: (file:\/\/\S+?):(\d+):\d+ (.+)$/.exec(l))) pon(m[3]!, m[1], m[2])
    // gcc, clang y Swift
    else if ((m = /^(\S+\.\w+):(\d+):\d+: (?:fatal )?error: (.+)$/.exec(l))) pon(m[3]!, m[1], m[2])
    // Rust
    else if (/^error\[E\d+\]: /.test(l)) {
      const d = cerca(i, /^\s*--> (.+?):(\d+):\d+/, 4)
      pon(l, d?.[1], d?.[2])
    }
    // Vitest y Jest
    else if ((m = /^\s*FAIL\s+(?:\|[^|]+\|\s+)?(\S+\.\w+) > (.+)$/.exec(l))) {
      const por = cerca(i, /^\s*(\w*Error: .+)$/, 4)
      pon(`${m[2]!.split(' > ').pop()}${por ? `: ${por[1]}` : ''}`, m[1])
    }
    // pytest
    else if ((m = /^FAILED (\S+?\.py)::(\S+)(?: - (.+))?$/.exec(l))) pon(`${m[2]}${m[3] ? `: ${m[3]}` : ''}`, m[1])
    // TAP (las pruebas de Node)
    else if ((m = /^\s*not ok \d+ - (.+)$/.exec(l))) {
      const lugar = cerca(i, /^\s*location: '(.+?):(\d+):\d+'/)
      const por = cerca(i, /^\s*error: '?(.+?)'?$/)
      pon(`${m[1]}${por && !/^[|>]-?$/.test(por[1]!) ? `: ${por[1]}` : ''}`, lugar?.[1], lugar?.[2])
    }
    // Gradle (JUnit)
    else if ((m = /^(\w+Test\w*) > (.+) FAILED$/.exec(l))) {
      const por = cerca(i, /^\s+(\S+) at (\S+):(\d+)$/, 3)
      pon(`${m[2]}${por ? `: ${por[1]}` : ''}`, por?.[2] ?? m[1], por?.[3])
    }
    // Go
    else if ((m = /^\s*--- FAIL: (\S+)/.exec(l))) {
      const por = cerca(i, /^\s+(\S+\.go):(\d+): (.+)$/, 6)
      pon(`${m[1]}${por ? `: ${por[3]}` : ''}`, por?.[1], por?.[2])
    }
  })
  if (out.size) return [...out.values()].slice(0, MAX_FALLOS)

  // Nada conocido: lo que GitHub marcó como error o, si solo dice con qué código salió, lo último que escribió el paso.
  for (const l of lineas) {
    const m = /^##\[error\](.+)$/.exec(l)
    if (m && !/^Process completed with exit code/i.test(m[1]!)) pon(m[1]!)
  }
  if (!out.size) {
    const fin = lineas.findIndex((l) => /^##\[error\]Process completed with exit code/i.test(l))
    const ultima = lineas.slice(Math.max(0, fin - 40), Math.max(0, fin)).reverse().find((l) => /\berror\b|\bfail(ed|ure)?\b/i.test(l))
    if (ultima) pon(ultima)
  }
  return [...out.values()].slice(0, MAX_FALLOS)
}
