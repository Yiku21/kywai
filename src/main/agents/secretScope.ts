// Puente entre los secretos del proyecto (projectSecrets.ts, que necesita la carpeta de datos) y el lanzamiento
// de los agentes: las variables que recibe el programa de una tarea y la función que tapa sus valores en lo que
// devuelve (tanto en texto completo como en streaming partido entre trozos). Aparte, para que las pruebas lo usen tal cual.
import { AsyncLocalStorage } from 'node:async_hooks'

/** Un valor concreto a tapar y, si se conoce, el nombre del secreto. */
export interface SecretMask {
  needle: string
  name?: string
}

/** Redactor con memoria entre fragmentos: retiene cualquier prefijo parcial de un secreto hasta confirmar si sigue o no. */
export interface SecretStreamRedactor {
  push(chunk: string): string
  flush(): string
}

/** Las variables de entorno secretas del encargo en curso (solo dentro de runAgent con `secrets`). */
export const secretScope = new AsyncLocalStorage<Record<string, string>>()

const identityRedactor = (text: string): string => text
let redactor: (text: string) => string = identityRedactor
let maskCapture: ((masks: ReadonlyArray<SecretMask>) => void) | null = null

/** La app la conecta al arrancar con ProjectSecrets.redact. */
export function setSecretRedactor(fn: (text: string) => string): void {
  redactor = fn
}

/** ProjectSecrets informa de sus máscaras activas cuando se le consulta, sin cambiar cómo se conecta en index.ts. */
export function reportSecretMasks(masks: ReadonlyArray<SecretMask>): void {
  maskCapture?.(masks)
}

/** Las formas de un valor secreto que deben taparse (tal cual, escapado en JSON y en URL). */
export function secretValueForms(value: string, minLen = 4): string[] {
  if (!value) return []
  const out = new Set<string>()
  if (value.length >= minLen) out.add(value)
  else out.add(value)
  const json = JSON.stringify(value).slice(1, -1)
  if (json.length >= minLen) out.add(json)
  try {
    const url = encodeURIComponent(value)
    if (url.length >= minLen) out.add(url)
  } catch {
    /* carácter Unicode suelto */
  }
  return [...out]
}

/** Máscaras construidas a partir de un mapa nombre → valor (p. ej. currentSecretEnv o secretos del proyecto). */
export function masksFromRecord(env: Record<string, string>, withName = false): SecretMask[] {
  const out: SecretMask[] = []
  for (const [name, value] of Object.entries(env)) {
    if (!value) continue
    for (const needle of secretValueForms(value)) out.push(withName ? { needle, name } : { needle })
  }
  return out
}

function probeRedactorMasks(): ReadonlyArray<SecretMask> | null {
  if (redactor === identityRedactor) return []
  let captured: ReadonlyArray<SecretMask> | null = null
  const prev = maskCapture
  maskCapture = (m) => {
    captured = m
  }
  try {
    redactor('')
  } catch {
    /* ignorar */
  } finally {
    maskCapture = prev
  }
  return captured
}

function mergeMasks(sources: ReadonlyArray<ReadonlyArray<SecretMask>>): SecretMask[] {
  const byNeedle = new Map<string, SecretMask>()
  for (const list of sources) {
    for (const m of list) {
      if (!m.needle) continue
      const existing = byNeedle.get(m.needle)
      if (!existing || (!existing.name && m.name)) byNeedle.set(m.needle, m)
    }
  }
  return [...byNeedle.values()].sort((a, b) => b.needle.length - a.needle.length)
}

function indexMasks(masks: ReadonlyArray<SecretMask>): Map<string, SecretMask[]> {
  const byFirst = new Map<string, SecretMask[]>()
  for (const m of masks) {
    const ch = m.needle[0]
    let bucket = byFirst.get(ch)
    if (!bucket) byFirst.set(ch, (bucket = []))
    bucket.push(m)
  }
  return byFirst
}

/**
 * Escanea `buf` de izquierda a derecha con máscaras ordenadas de más larga a más corta.
 * Sustituye coincidencias completas y retiene al final cualquier sufijo que sea prefijo propio de una máscara.
 */
export function scanMasksStreaming(buf: string, masks: ReadonlyArray<SecretMask>): { emitted: string; rest: string } {
  if (!buf || !masks.length) return { emitted: buf, rest: '' }
  const byFirst = indexMasks(masks)
  let out = ''
  let lastEmit = 0
  let i = 0
  while (i < buf.length) {
    const cands = byFirst.get(buf[i])
    if (!cands) {
      i++
      continue
    }
    const rem = buf.length - i
    let holdPrefix = false
    for (const m of cands) {
      if (m.needle.length > rem && m.needle.startsWith(buf.slice(i))) {
        holdPrefix = true
        break
      }
    }
    if (holdPrefix) {
      out += buf.slice(lastEmit, i)
      return { emitted: out, rest: buf.slice(i) }
    }
    let matched: SecretMask | null = null
    for (const m of cands) {
      if (m.needle.length <= rem && buf.startsWith(m.needle, i)) {
        matched = m
        break
      }
    }
    if (matched) {
      out += buf.slice(lastEmit, i) + (matched.name ? `[secreto ${matched.name}]` : '[secreto]')
      i += matched.needle.length
      lastEmit = i
      continue
    }
    i++
  }
  out += buf.slice(lastEmit)
  return { emitted: out, rest: '' }
}

/** Aplica todas las máscaras al texto completo (sin retener prefijos). */
export function applyMasks(text: string, masks: ReadonlyArray<SecretMask>): string {
  if (!text || !masks.length) return text
  let out = text
  for (const m of masks) {
    if (out.includes(m.needle)) out = out.split(m.needle).join(m.name ? `[secreto ${m.name}]` : '[secreto]')
  }
  return out
}

/** Tapa los valores secretos de un texto. */
export function redactSecrets(text: string): string {
  if (!text) return text
  try {
    text = redactor(text)
  } catch {
    // La redacción de las variables del proceso sigue disponible.
  }
  const own = mergeMasks([masksFromRecord(currentSecretEnv(), false)])
  return applyMasks(text, own)
}

/**
 * Tapa secretos en una instantánea en directo (p. ej. borrador o salida acumulada que se va actualizando): además de
 * tapar valores completos, oculta cualquier prefijo parcial de un secreto conocido al final del texto para que no se
 * vea a medias antes de llegar el siguiente trozo.
 */
export function redactLiveText(text: string, extraMasks: ReadonlyArray<SecretMask> = []): string {
  if (!text) return text
  const fromRedactor = probeRedactorMasks()
  const masks = mergeMasks([fromRedactor ?? [], extraMasks, masksFromRecord(currentSecretEnv(), false)])
  const scanned = scanMasksStreaming(text, masks)
  let out = scanned.emitted
  if (fromRedactor === null) {
    try {
      out = redactor(out)
    } catch {
      /* mantener lo ya escaneado */
    }
  }
  return out
}

/** Margen de ventana deslizante cuando se instala un redactor opaco (sin lista de máscaras de ProjectSecrets). */
const OPAQUE_HOLD_CHARS = 256

/**
 * Crea un redactor incremental para canales en streaming (onDraft, onText, onThinking, deltas de onTrace).
 * Retiene los prefijos parciales de cualquier secreto conocido entre trozos y los libera al llamar a `flush()`.
 */
export function createSecretStreamRedactor(extraMasks: ReadonlyArray<SecretMask> = []): SecretStreamRedactor {
  let buf = ''
  let opaqueBuf = ''
  const resolve = (): { masks: SecretMask[]; opaque: boolean } => {
    const probed = probeRedactorMasks()
    const masks = mergeMasks([probed ?? [], extraMasks, masksFromRecord(currentSecretEnv(), false)])
    return { masks, opaque: probed === null }
  }
  return {
    push(chunk: string): string {
      if (!chunk) return ''
      const { masks, opaque } = resolve()
      buf += chunk
      const scanned = scanMasksStreaming(buf, masks)
      buf = scanned.rest
      if (!opaque) return scanned.emitted
      opaqueBuf += scanned.emitted
      try {
        opaqueBuf = redactor(opaqueBuf)
      } catch {
        /* mantener lo ya escaneado */
      }
      if (opaqueBuf.length <= OPAQUE_HOLD_CHARS) return ''
      const cut = opaqueBuf.length - OPAQUE_HOLD_CHARS
      const out = opaqueBuf.slice(0, cut)
      opaqueBuf = opaqueBuf.slice(cut)
      return out
    },
    flush(): string {
      const { masks, opaque } = resolve()
      const rest = applyMasks(buf, masks)
      buf = ''
      if (!opaque) return rest
      opaqueBuf += rest
      let out = opaqueBuf
      opaqueBuf = ''
      try {
        out = redactor(out)
      } catch {
        /* mantener lo ya escaneado */
      }
      return out
    }
  }
}

/** Las variables secretas del encargo en curso (vacío fuera de un encargo). */
export function currentSecretEnv(): Record<string, string> {
  return secretScope.getStore() ?? {}
}

let boundProvider: (projectId: string) => Record<string, { value: string; host: string }> = () => ({})

/** La app la conecta al arrancar con ProjectSecrets.bound. */
export function setBoundSecretProvider(fn: (projectId: string) => Record<string, { value: string; host: string }>): void {
  boundProvider = fn
}

/** Los secretos de un proyecto que son solo para una web (valor y web). Nunca van al agente. */
export function boundSecretsFor(projectId: string): Record<string, { value: string; host: string }> {
  try {
    return boundProvider(projectId)
  } catch {
    return {}
  }
}

let provider: (projectId: string) => Record<string, string> = () => ({})

/** La app la conecta al arrancar con ProjectSecrets.env. */
export function setSecretEnvProvider(fn: (projectId: string) => Record<string, string>): void {
  provider = fn
}

/** Las variables secretas de un proyecto (vacío si no tiene o no se pueden descifrar). */
export function secretEnvFor(projectId: string): Record<string, string> {
  try {
    return provider(projectId)
  } catch {
    return {}
  }
}

let alwaysProvider: (projectId: string) => string[] = () => []

/** La app la conecta al arrancar con ProjectSecrets.alwaysNames. */
export function setSecretAlwaysProvider(fn: (projectId: string) => string[]): void {
  alwaysProvider = fn
}

/** Los secretos de un proyecto marcados «Todas las tareas». */
export function alwaysSecretsFor(projectId: string): string[] {
  try {
    return alwaysProvider(projectId)
  } catch {
    return []
  }
}
