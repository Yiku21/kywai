/**
 * «¿Ya estaba roto?» (24 dic 2026; idea de Friday, reimplementada): cuando las pruebas del proyecto fallan al acabar una
 * tarea, kywai las repite una vez sobre la carpeta tal como estaba antes de empezarla y compara. Lo que ya fallaba no es
 * culpa de la tarea (ni se gastan vueltas en ello); lo que falla solo ahora, sí, diga lo que diga el agente.
 *
 * Aquí, solo lo que se puede saber leyendo las salidas (sin ejecutar nada).
 */

const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g
const DURATION = /\s*[([]?\s*\d+(?:[.,]\d+)?\s*(?:ms|s|m)\s*[)\]]?\s*$/

/** Cómo nombra cada programa de pruebas lo que falló (el nombre, en el primer grupo). */
const FAILED_LINE: RegExp[] = [
  /^\s*FAIL\s+(\S.*?\s>\s.+)$/, // Vitest: FAIL  archivo > grupo > prueba
  /^\s*[✕×✖]\s+(.+)$/, // Jest, Vitest y node --test
  /^\s*●\s+(.+›.+)$/, // Jest, cabecera del fallo
  /^\s*not ok \d+\s*-?\s*(.+?)(?:\s+#.*)?$/, // TAP
  /^FAILED\s+(\S+::\S+)/, // pytest
  /^\s*--- FAIL:\s+(\S+)/, // go test
  /^test\s+(\S+)\s+\.\.\.\s+FAILED$/, // cargo test
  /^rspec\s+\S+\s+#\s+(.+)$/, // RSpec
  /^\d+\)\s+([\w\\]+::\w+)/, // PHPUnit
  /^(?:FAIL|ERROR):\s+(\w+\s+\([\w.]+\))/ // unittest de Python
]
const HEADER = /^(?:failing tests|tests? failed|failed(?: tests?)?|failures?)\s*\d*:?$/i

/** Las pruebas que la salida dice que fallaron, sin repetir; null si no se puede leer ninguna. */
export function failingTests(output: string): string[] | null {
  const names = new Set<string>()
  for (const raw of output.replace(ANSI, '').split(/\r?\n/)) {
    const line = raw.trimEnd()
    for (const re of FAILED_LINE) {
      const m = re.exec(line)
      if (!m) continue
      const name = m[1].replace(DURATION, '').replace(/\s+/g, ' ').trim()
      if (name && name.length <= 300 && !HEADER.test(name)) names.add(name)
      break
    }
  }
  return names.size ? [...names] : null
}

/** En la copia no se pudo ni empezar o falta algo que no está en la instantánea: no dice nada del código de antes. */
const NOT_READY =
  /Cannot find (?:module|package)|ERR_MODULE_NOT_FOUND|command not found|not recognized as|ModuleNotFoundError|No module named|Missing script|ENOENT|No such file or directory|Failed to resolve import|environment variable/i

export interface CheckRun {
  status: 'passed' | 'failed' | 'unavailable'
  /** Las pruebas que fallaron, si la salida las nombra. */
  failing?: string[] | null
  output: string
}

/** Los fallos de ahora frente a los de antes. */
export interface AgainstBefore {
  /** Ya fallaban antes de la tarea. */
  old: string[]
  /** Fallan solo ahora: son de la tarea. */
  fresh: string[]
}

/**
 * Compara nombre a nombre. Null si no se puede afirmar nada: en la copia no se pudieron ejecutar, o fallaban también
 * antes pero sin nombres con los que comparar (podría ser otro fallo). Si antes pasaban, todo lo de ahora es nuevo.
 */
export function againstBefore(now: CheckRun, before: CheckRun): AgainstBefore | null {
  if (now.status !== 'failed' || before.status === 'unavailable') return null
  if (before.status === 'passed') return { old: [], fresh: now.failing ?? [] }
  if (!now.failing?.length || !before.failing?.length || NOT_READY.test(before.output)) return null
  const was = new Set(before.failing)
  return { old: now.failing.filter((n) => was.has(n)), fresh: now.failing.filter((n) => !was.has(n)) }
}

/** Todo lo que falla ya fallaba antes: la tarea no lo rompió. */
export const onlyOld = (c: AgainstBefore | null | undefined): boolean => !!c && c.old.length > 0 && c.fresh.length === 0
