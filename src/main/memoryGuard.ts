// Lo que la memoria del proyecto NO guarda (24 nov 2026, v1.21.5; idea de AnyModelBot). La memoria la leen todos los
// agentes en cada encargo, así que una clave o una contraseña ahí acabaría en los mensajes a cualquier modelo.
// - Claves, contraseñas, tokens y números de tarjeta o de cuenta: se tapan siempre («[clave oculta]»), lo anote quien
//   lo anote. Para eso están los secretos del proyecto (projectSecrets.ts), cifrados y que no ven los modelos.
// - Teléfonos, direcciones y correos: solo si los dice el usuario. Si es un agente quien los quiere recordar, no se
//   guarda y se le pide que pregunte antes al usuario.
// - «No volver a recordarlo»: al borrar una entrada así, su texto queda en una lista del proyecto y nadie (salvo el
//   propio usuario al escribirlo él) puede volver a meterlo.
// Funciones puras: las usan memory.ts y sus pruebas.

export type SensitiveKind = 'secret' | 'card' | 'contact'

const SECRET_PATTERNS: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sk|pk|rk)-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{16,}\b/g,
  /\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}\b/g,
  /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bhf_[A-Za-z0-9]{20,}\b/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  /\b\d{6,12}:[A-Za-z0-9_-]{30,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/gi
]

/** «contraseña: X», «password = X», «api key: X», «token X»… → tapa el valor. */
const LABELLED = /\b(contrase(?:ñ|n)a|clave(?:\s+(?:de\s+)?(?:api|acceso|secreta))?|password|passwd|pass|pwd|api[\s_-]?key|secret|token|pin)\b(\s*(?:[:=]|es|is)\s*)(["'«]?)([^\s"'»,;]{4,})/giu

/** Una cadena larga que mezcla letras y cifras (típica de una clave), sin espacios. */
const LONG_MIXED = /\b(?=[A-Za-z0-9_-]{32,}\b)(?=[A-Za-z_-]*\d)(?=[0-9_-]*[A-Za-z])[A-Za-z0-9_-]{32,}\b/g

const CARD = /\b(?:\d[ -]?){13,19}\b/g
const IBAN = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/
const PHONE = /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/g
const ADDRESS =
  /\b(?:calle|c\/|avda\.?|avenida|av\.|paseo|plaza|pza\.?|carrer|rua|rue|street|st\.|road|rd\.|avenue|ave\.|boulevard|blvd\.?|camino|carretera|colonia|piso|apartamento|apto\.?)\s+[\p{L}\d .'-]{2,40}?\s*(?:n[ºo°]?\.?\s*)?\d{1,5}\b/iu
const ZIP_CITY = /\b\d{5}\s+[\p{Lu}][\p{L}]+/u

function luhn(digits: string): boolean {
  let sum = 0
  let dbl = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48
    if (dbl) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
    dbl = !dbl
  }
  return sum % 10 === 0
}

export const HIDDEN = '[clave oculta]'

/** Tapa claves, contraseñas, tokens, tarjetas y cuentas bancarias. Devuelve el texto y si tapó algo. */
export function maskSecrets(text: string): { text: string; masked: SensitiveKind[] } {
  const masked = new Set<SensitiveKind>()
  let out = text
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, () => {
      masked.add('secret')
      return HIDDEN
    })
  }
  out = out.replace(LABELLED, (_m, label: string, sep: string, q: string, value: string) => {
    if (value === HIDDEN.slice(1) || /^\[/.test(value)) return `${label}${sep}${q}${value}`
    masked.add('secret')
    return `${label}${sep}${q}${HIDDEN}`
  })
  out = out.replace(LONG_MIXED, () => {
    masked.add('secret')
    return HIDDEN
  })
  out = out.replace(CARD, (m) => {
    const d = m.replace(/\D/g, '')
    if (d.length < 13 || d.length > 19 || !luhn(d)) return m
    masked.add('card')
    return '[tarjeta oculta]'
  })
  out = out.replace(IBAN, (m) => {
    if (m.replace(/\s/g, '').length < 15) return m
    masked.add('card')
    return '[cuenta oculta]'
  })
  return { text: out, masked: [...masked] }
}

/** ¿Lleva un teléfono, una dirección o un correo? */
export function hasContactData(text: string): boolean {
  if (EMAIL.test(text) || ADDRESS.test(text) || ZIP_CITY.test(text)) return true
  for (const m of text.match(PHONE) ?? []) {
    const d = m.replace(/\D/g, '')
    // Un teléfono tiene de 9 a 15 cifras; no confunde años, versiones ni horas.
    if (d.length >= 9 && d.length <= 15 && !/^\d{4}[-./]\d{2}[-./]\d{2}/.test(m.trim())) return true
  }
  return false
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Clave con la que se guarda en la lista de «no volver a recordar». */
export function forgetKey(text: string): string {
  return fold(text).slice(0, 200)
}

/** ¿Este texto es (casi) uno que el usuario pidió no volver a recordar? */
export function isForgotten(text: string, forgotten: readonly string[] | undefined): boolean {
  if (!forgotten?.length) return false
  const k = forgetKey(text)
  if (!k) return false
  return forgotten.some((f) => f && (f === k || (f.length >= 12 && (k.includes(f) || f.includes(k)) && Math.min(f.length, k.length) / Math.max(f.length, k.length) > 0.6)))
}

export interface GuardResult {
  /** El texto que se puede guardar (con lo secreto tapado), o null si no se guarda. */
  text: string | null
  masked: SensitiveKind[]
  /** Por qué no se guarda. */
  refused?: 'contact' | 'forgotten' | 'only-secret'
}

/** Lo que entra en la memoria: tapa lo secreto y decide si se guarda. */
export function guardMemoryText(text: string, opts: { byUser: boolean; forgotten?: readonly string[] }): GuardResult {
  const { text: clean, masked } = maskSecrets(text)
  if (!opts.byUser && isForgotten(text, opts.forgotten)) return { text: null, masked, refused: 'forgotten' }
  if (!opts.byUser && hasContactData(clean)) return { text: null, masked: [...masked, 'contact'], refused: 'contact' }
  // Si al tapar no queda nada con sentido (solo era la clave), no merece la pena guardarlo.
  const rest = fold(clean.split(HIDDEN).join(' ').replace(/\[(?:tarjeta|cuenta) oculta\]/g, ' '))
  if (masked.length && rest.replace(/\b\w{1,2}\b/g, '').trim().length < 3) return { text: null, masked, refused: 'only-secret' }
  return { text: clean, masked }
}
