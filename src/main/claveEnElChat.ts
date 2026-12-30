// Una clave pegada en el chat con el cuadro seguro abierto (25 dic 2026). Antes solo se recogía el código de AWS: el
// resto le llegaba a quien coordina como texto, se quedaba en el historial y se reenviaba al hilo, con el cuadro abierto.
// Aquí solo se reconoce (sin efectos): qué valor es, para qué cuadro y cómo queda el mensaje sin él.

export interface PastedKeys {
  /** Lo que se guarda, cada valor en su cuadro. Vacío si hay una clave pero no se sabe para cuál es. */
  fills: Array<{ name: string; value: string }>
  /** El mensaje con cada valor cambiado por `mask(nombre)`. */
  shown: string
  /** Además de la clave dice algo más: el mensaje, ya sin ella, sigue su camino. */
  more: boolean
  /** Traía otra clave que no se sabe de qué cuadro es: va tapada, pero no está en `fills`. */
  unsaved: boolean
}

export interface PasteOptions {
  /** Hay una pregunta sin contestar: una palabra suelta («miempresa2024») puede ser su respuesta, no la clave. */
  strict?: boolean
}

/** Claves con forma conocida: lo son aunque vayan en medio de una frase. */
const KNOWN =
  /^(?:(?:sk-|sk_|rk_|pk_live|ghp_|gho_|ghs_|ghu_|github_pat_|glpat-|xox[abeprs]-|AKIA|ASIA|AIza|ya29\.|eyJ|shp(?:at|ss|ca)_|SG\.|hf_|r8_|sbp_|sb_secret_|npm_|dop_v1_|pit-|whsec_)[\w.\-+/=]{8,}|https:\/\/hooks\.slack\.com\/\S+|https:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/\S+)$/
/** Una dirección con la contraseña dentro (postgres://usuario:clave@servidor/base). */
const URL_WITH_KEY = /^[a-z][a-z0-9+.-]*:\/\/[^\s/:@]*:[^\s@]+@\S+$/i
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[a-z]{2,}$/i
/** Una clave en varias líneas (PEM) o la cuenta de servicio de Google (JSON): un solo valor. */
const PEM = /-----BEGIN [A-Z0-9 ]+-----[\s\S]*?(?:-----END [A-Z0-9 ]+-----|$)/
const JSON_KEY = /"(?:private_key|client_secret|refresh_token)"\s*:/i
/** La contraseña de aplicación de Google (cuatro grupos de cuatro letras). */
const GROUPS = /^[a-z]{4}(?: [a-z]{4}){3}(?![\p{L}\d])/u

const LABEL = '(?:contrase[ñn]as?|claves?|tokens?|api[ _-]?keys?|keys?|password|passwd|pass|pin|c[oó]digo|code|credencial(?:es)?|secret[oa]?|senha|chave|mot de passe|cl[eé])'
/** El mensaje habla de la clave que entrega. */
const ABOUT_KEY = new RegExp(`(?<![\\p{L}\\d])${LABEL}(?![\\p{L}\\d])`, 'iu')
/** «La contraseña de la base es X», «clave: X», «token=X». */
const LABELED = new RegExp(`(?<![\\p{L}\\d_?&])${LABEL}((?:[ \\t]+[\\p{L}\\d]+){0,7}?)[ \\t*]*(=|:|[ \\t](?:es|is|est|é)[ \\t]*:?(?=[ \\t]))[ \\t*]*`, 'giu')
/** Nombres de credencial que pone cada uno («DB_PASS», «openaiKey»), y los que solo lo parecen («max_tokens»). */
const CREDENTIAL_NAME = /pass|pwd|key|token|secret|clave|contrase|auth|cred|anon|_pat$|_pit$/i
const NOT_CREDENTIAL_NAME = /^(?:max|min|num|total|limit|n)_|tokens$|author|keyboard|keyword/i
/** Una línea de un «.env» con otro nombre («OPENAI_KEY=…» cuando el cuadro es OPENAI_API_KEY). */
const ENV_LINE = /(?<![\w$./?&-])([A-Za-z]\w*)["'`*]*[ \t]*(=|:(?!\/\/))[ \t]*/gu
/** Las etiquetas tras las que vale también una palabra corriente («contraseña: perrogrande»; no «la clave es simplicidad»). */
const PLAIN_OK = /^(?:contrase|pass|senha|mot de passe)/i
/** «Pon el código VERANO2024», «aquí tienes el archivo informe2024»: habla de otra cosa. */
const OTHER_THING = /(?<!\p{L})(?:c[oó]digo|code|archivo|fichero|enlace|link|informe|documento|carpeta|foto|imagen|cup[oó]n|versi[oó]n|campa[ñn]a|tabla|modelo|p[aá]gina|usuario|pedido|factura|n[uú]mero)(?!\p{L})/iu
/** «Aquí tienes», «te la paso», «esta es». */
const HANDS_OVER = /(?<!\p{L})(?:aqu[ií]|ah[ií]|toma|ten|here|te (?:la|lo) (?:paso|dejo|doy)|te (?:paso|dejo|doy)|es(?:t[ae])? es)(?!\p{L})/iu
/** Pregunta por ella o dice que no la tiene. */
const NOT_GIVING = /(?<!\p{L})(?:no (?:(?:la|lo|las) )?(?:tengo|tiene|s[eé]|sabe|recuerdo|encuentro|funciona|vale|sirve|es)|est[aá] en|sin (?:la )?(?:clave|contrase[ñn]a)|olvid[eé]|perd[ií])(?!\p{L})/iu
/** Lo que se contesta en vez de una clave («DB_PASSWORD: no la tengo», «la clave es la misma»). */
const NOT_A_KEY =
  /^(?:no|s[ií]|ok|vale|ningun[oa]?|nada|falta|pendiente|luego|despu[eé]s|ma[ñn]ana|ya|la|el|lo|las|los|un|una|mi|tu|su|es|est[aá]|muy|m[aá]s|para|de|del|en|que|se|te|me|al|otra?|es[ae]|est[ae]|aquella|mism[oa]|igual|vieja|nueva|vac[ií][ao]|car[ao]|larga?o?|corta?o?|secret[oa]|privad[oa]|p[uú]blic[oa]|obligatori[oa]|necesari[oa]|opcional|segur[oa]|espera|espere|cancelar?|cancela|saltar?|omitir|desconocid[oa]|temporal|gratis|\p{L}+(?:ad|id)[oa]|in?correct[oa]|v[aá]lid[oa]|none|null|yes|the|not|a|my|err[oó]ne[oa]|fals[oa]|f[aá]cil|buen[oa]|mal[oa]|fuerte|d[eé]bil|simple|rar[oa]|confidencial|personal|num[eé]ric[oa]|visible|string|text|texto|number|varchar|boolean|dif[ií]cil|d[aá]mela|dime|p[ií]d\p{L}*|falla|fallo|wrong|expired|wait|skip|missing|required|same|soon|\?+|\.+|…|[*•]+)$/iu

/** Los trozos del nombre: «GMAIL_APP_PASSWORD» habla de una contraseña, no de un correo. */
const has = (name: string, words: RegExp): boolean => name.split('_').some((p) => words.test(p))
const isCode = (name: string): boolean => has(name, /^(?:PIN|OTP|CODE|CODIGO|2FA|MFA)$/)
const isCredential = (name: string): boolean => has(name, /^(?:PASSWORD|PASSWD|PASS|PWD|KEY|APIKEY|TOKEN|SECRET|PAT|PIT|CLAVE|CONTRASENA)$/)

/** Lo que tiene cifras o signos y no es una clave: webs, correos, archivos, versiones, medidas, colores, modelos… */
const NOT_KEYS = [
  /^[{[]/,
  /^(?:https?|ftp|file):\/\//i,
  EMAIL,
  /^1password$/i,
  /\(\)$/,
  /^q[1-4][-_]?\d{2,4}$/i,
  /^@/,
  /^(?:\.{0,2}|~)\/\S*$|^[a-z]:\\/i,
  /^[\w-]+(?:[./][\w-]+)*\.[a-z]{2,5}\d?(?::\d+)?$/i,
  /^localhost(?::\d+)?$/i,
  /^v?\d+(?:[.,:/-]\d+)+$/i,
  /^\d+(?:[x×]\d+)+(?:px|cm|mm)?$/i,
  /^\d+(?:[.,]\d+)?\s?(?:%|€|\$|px|cm|mm|kg|gb|mb|tb|km|min|horas?|d[ií]as?|usd|eur)$/i,
  /^#[0-9a-f]{3,8}$/i,
  /^#\d+$/,
  /^(?:gpt|claude|gemini|llama|qwen|gemma|mistral|deepseek|grok|sonnet|opus|haiku|iphone|ipad|galaxy|pixel|windows|android|ios|macos|node|python|next|react|vue|php|java|web|html|css|es|sqlite|oauth|http|ipv|utf-|sha|md|mp|primary|secondary|accent|gray|h)[-_ ]?\d[\w.-]*$/i,
  /^(?:claude|gemini|llama|qwen|deepseek|gpt)-[a-z][\w.-]*$/i,
  /^(?:opci[oó]n|option|fase|phase|paso|step|parte|part|tarea|task|hilo|plan|versi[oó]n|punto|pregunta|n[uú]mero|sprint|semana|mes|a[ñn]o)[-_ ]?\d+$/iu,
  /^\+\d[\d()-]{6,}$/
]

/** ¿Una sola palabra puede ser la clave de este cuadro? Una palabra corriente («continúa», «WhatsApp») no lo es. */
function keyShaped(token: string, name: string): boolean {
  if (KNOWN.test(token) || URL_WITH_KEY.test(token)) return true
  if (!isCredential(name)) {
    if (has(name, /^(?:URL|URI|HOST|HOSTNAME|ENDPOINT|SERVER|SERVIDOR|DSN|DOMAIN|DOMINIO|WEBHOOK)$/) && /^(?:[a-z][a-z0-9+.-]*:\/\/\S+|localhost(?::\d+)?|[\w-]+(?:\.[\w-]+)+(?::\d+)?)$/i.test(token)) return true
    if (has(name, /^(?:EMAIL|CORREO|MAIL|USER|USERNAME|USUARIO|LOGIN)$/) && EMAIL.test(token)) return true
    if (has(name, /^(?:PIN|OTP|CODE|CODIGO|PORT|PUERTO|2FA|MFA)$/) && /^\d{2,10}$/.test(token)) return true
  }
  // Los signos con los que acaba una frase no hacen una clave («gracias!!»).
  const core = token.replace(/^[¿¡]+|[?!.…,;:)]+$/gu, '')
  if (NOT_KEYS.some((re) => re.test(token) || re.test(core))) return false
  if (core.length < 6) return false
  const letters = /\p{L}/u.test(core)
  const digits = /\d/.test(core)
  if (letters && (digits || /[!#$%&*+=?^~|<>@{}[\]\\]/.test(core))) return true
  if (/[a-z][A-Z]/.test(core) && core.length >= 16) return true
  return !digits && core.length >= 24 && !/[-_]/.test(core)
}

/** En medio de una frase cualquiera se pide más: forma conocida, o un bloque largo de letras y cifras mezcladas. */
function clearlyKey(token: string, text: string): boolean {
  if (KNOWN.test(token) || URL_WITH_KEY.test(token)) return true
  if (token.length < 16 || NOT_KEYS.some((re) => re.test(token))) return false
  if (ABOUT_ID.test(text)) return false
  const about = ABOUT_KEY.test(text)
  if (UUID.test(token) || /^[0-9a-f]+$/i.test(token)) return about
  const run = token.split(/[-_.]/).sort((a, b) => b.length - a.length)[0] ?? ''
  return /\p{L}/u.test(run) && /\d/.test(run) && token.length >= 20 && (run.length >= 16 || about)
}

/** Un id de sesión, un commit o el de una hoja de Google también son un bloque largo de letras y cifras. */
const ABOUT_ID = /(?<!\p{L})(?:sesi[oó]n|session|commit|sha|hoja|sheet|documento|carpeta|hilo|conversaci[oó]n|archivo|id)(?!\p{L})/iu

/** El valor sin lo que lo rodea (comillas, negrita, paréntesis) ni la coma o el punto que cierra la frase. */
function bareToken(raw: string): string {
  const s = raw.replace(/^[«»"'“”‘’`*(<[]+/u, '').replace(raw.match(/^[«»"'“”‘’`*(<[]/u) ? /[«»"'“”‘’`*)>\]]+[.,;]*$/u : /["'`»”]+[.,;]*$/u, '')
  // «{apiKey:"sk-…"}» en una línea: lo que cierra el JSON detrás de la comilla no es de la clave.
  const t = s.replace(/["'][)>\]},;]+$/u, '').replace(/[,;]+$/u, '').replace(/\*\*$/, '')
  // «(la clave es sk-…)»: de las de forma conocida se sabe dónde acaban.
  const exact = t.replace(/[)\]}>!?.…]+$/u, '')
  return KNOWN.test(exact) ? exact : t.replace(/[.…]+$/u, '')
}

/**
 * El valor que va detrás de «NOMBRE=» o «la contraseña es». `loose`: también una palabra corriente («perrogrande»), que
 * solo vale si con ella acaba el mensaje. Vacío si ahí no hay una clave.
 */
function valueAfter(seg: string, sep: string, name: string, loose: boolean): string {
  const line = seg.replace(/^[\s*]+/, '').split('\n')[0]!.trim()
  if (!line) return ''
  const quoted = /^(["'`«“])([^\n]*?)(["'`»”])(?=[\s.,;)}\]]|$)/u.exec(line)
  if (quoted && quoted[2]!.trim().length >= 4) return quoted[2]!
  const words = line.split(/\s+/)
  const first = words[0]!
  const groups = GROUPS.exec(line)
  if (groups && !isMostlyWords(groups[0])) return groups[0]
  if (isCode(name)) {
    const digits = /^\d{3}[ -]\d{3}(?!\d)/.exec(line)
    if (digits) return digits[0]
  }
  // «NOMBRE=mi clave larga»: una frase como clave, solo con el igual y pegada.
  const splits = /[,;]|\s(?:y|e|and)\s/i.test(line) && !NOT_A_KEY.test(bareToken(first))
  if (sep === '=' && words.length > 1 && !splits && words.length <= 8 && !/^\s/.test(seg) && !keyShaped(bareToken(first), name) && !NOT_GIVING.test(line)) return line
  // Un signo pegado al final puede ser de la clave («Perro2024!»); el punto y la coma, de la frase.
  const token = bareToken(first)
  if (token.length < 4 || NOT_A_KEY.test(token.replace(/[!?]+$/, ''))) return ''
  if (keyShaped(token, name)) return token
  if (/[?¿]/.test(line)) return ''
  if (words.length === 1) return loose && !NOT_KEYS.some((re) => re.test(token)) ? token : sep === '=' ? token : ''
  // «contraseña: perrogrande y publica la web».
  return loose && /^\S+(?:,|\s+(?:y|e|and)\s)/i.test(line) ? token : ''
}

/** «haz esto para hoy» no son cuatro grupos de letras de una contraseña… salvo que no digan nada. */
const isMostlyWords = (s: string): boolean => s.split(' ').filter((w) => /^(?:para|esto|esta|este|como|pero|todo|toda|algo|cada|aqui|solo|sino|bien|nada|hace|haga|pone|lees|dice|esas|esos|unos|unas|otro|otra|with|this|that|from|have|what|your|when|make|then|only|just|here)$/.test(w)).length > 0

/** Palabras con las que se entrega una clave y no piden nada más. */
const FILLER =
  /^(?:aqu[ií]|ah[ií]|tienes?|va|van|te|se|la|lo|las|los|el|un|una|mi|tu|su|es|est[aá]|est[aeo]|es[aeo]|paso|dejo|doy|pongo|mando|env[ií]o|toma|ten|usa|úsala|usala|guarda|gu[aá]rdala|pon|ponla|de|del|para|por|favor|y|e|a|al|en|con|que|ya|s[ií]|ok|vale|hola|buenas|gracias|listo|lista|sigue|sigas|seguir|contin[uú]a|adelante|puedes|cuadro|seguro|chat|nueva|buena|correcta|here|is|the|my|it|this|use|for|you|go|on|please|thanks|voici|merci|obrigad[oa]|aqui|export|set)$/iu

function saysMore(text: string, values: string[], names: string[]): boolean {
  let s = text
  for (const v of values) s = s.split(v).join(' \u0000 ')
  for (const n of names) s = s.replace(nameRe(n, 'giu'), ' ')
  s = s.replace(/[A-Za-z]\w*=\s*(?=\u0000)/g, ' ').replace(ENV_LINE, (all, name: string) => (/_|[a-z][A-Z]|^[A-Z0-9]+$/.test(name) || CREDENTIAL_NAME.test(name) ? ' ' : all))
  if (/[?¿]/.test(s)) return true
  // «la clave de la api de openai»: de qué es, no otro encargo.
  s = s.replace(new RegExp(`(?<![\\p{L}\\d])${LABEL}(?:\\s+(?:de|del|para|of|for|da|do|du)\\s+(?:(?:la|el|los|las|mi|the|my)\\s+)?[\\p{L}\\d]+)*(?![\\p{L}\\d])`, 'giu'), ' ')
  return (s.match(/[\p{L}]{2,}/gu) ?? []).some((w) => !FILLER.test(w))
}

/** Las claves de forma conocida, también dentro de un JSON o una configuración pegada. */
const known = (text: string): string[] => text.split(/[\s"'`{}[\],;()<>]+/).map((w) => w.replace(/[.…]+$/u, '')).filter((w) => KNOWN.test(w))

/** Lo que va detrás de cada etiqueta del mensaje: «la contraseña es X», «api key: Y», «OPENAI_KEY=Z». */
function labels(text: string, box = ''): Array<{ value: string }> {
  const out: Array<{ value: string }> = []
  for (const m of text.matchAll(ENV_LINE)) {
    const name = m[1]!
    // En minúsculas y con «:» es una frase («clave: …»): de eso se ocupan las etiquetas de abajo.
    if (m[2] === ':' && !/^[A-Z][A-Z0-9_]+$|_|[a-z][A-Z]/.test(name)) continue
    const value = valueAfter(text.slice(m.index + m[0].length), ':', box, true)
    // «MAX_ITEMS=25» o «DB_USER=ana» no son claves: el nombre o el valor tienen que decirlo.
    const says = CREDENTIAL_NAME.test(name) && !NOT_CREDENTIAL_NAME.test(name)
    if (value && (says || KNOWN.test(value) || URL_WITH_KEY.test(value))) out.push({ value })
  }
  if (out.length) return out
  for (const m of text.matchAll(LABELED)) {
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 9000)
    const sep = m[2]!.trim()
    if (/^(?:c[oó]d|pin)/i.test(m[0]) && !isCode(box)) continue
    // «La contraseña es perrogrande»: una palabra corriente, si con ella acaba el mensaje.
    const value = valueAfter(after, sep, box, PLAIN_OK.test(m[0]) && (sep === ':' || sep === '=' || /^\S+\s*(?:$|(?:y|e|and)\s)/.test(after)))
    if (value && !/\(\)$/.test(value)) out.push({ value })
  }
  return out
}

/** El nombre de un cuadro, escrito tal cual o con espacios («db password»). */
const nameRe = (name: string, flags = 'iu'): RegExp => new RegExp(`(?<![\\p{L}\\d_])\\$?${name.split('_').join('[ _.-]?')}(?![\\p{L}\\d_])`, flags)

/**
 * ¿Este mensaje trae la clave que espera alguno de los cuadros abiertos? null si no lo parece. Con varios cuadros y sin
 * decir cuál, `fills` va vacío: no se adivina, pero el valor tampoco se queda en el chat.
 */
export function pastedKeys(text: string, boxes: string[], mask: (name?: string) => string, opts: PasteOptions = {}): PastedKeys | null {
  const names = [...new Set(boxes)]
  const t = text.trim()
  // Las órdenes («/secreto …», «/directo …») tienen su camino.
  if (!names.length || !t || t.length > 16_000 || /^\/[a-záéíóúñ][\p{Ll}\d-]*(?:\s|$)/u.test(t)) return null
  const done = (fills: PastedKeys['fills'], found = fills.map((f) => f.value)): PastedKeys => {
    // Ninguna otra clave del mensaje se queda a la vista, aunque no se sepa de qué cuadro es.
    let left = t
    for (const v of found) left = left.split(v).join(' \u0001 ')
    for (const n of names) left = left.replace(new RegExp(`${nameRe(n).source}["'\`*]*[ \\t]*[=:]?`, 'giu'), ' ')
    // Con varios cuadros, lo que tenga forma de clave es seguramente la del otro.
    const several = names.length > 1
    const others = [...labels(left).map((l) => l.value).filter((v) => several || keyShaped(v, '')), ...left.split(/\s+/).map(bareToken).filter((w) => clearlyKey(w, left) || (several && !/^[\w-]+[=:]/.test(w) && keyShaped(w, ''))), ...(several ? [...left.matchAll(/(?<![\w?&])[a-z]\w*[=:](?!\/\/)(\S+)/gi)].map((p) => bareToken(p[1]!)).filter((w) => keyShaped(w, '')) : []), ...left.split('\n').map((l) => l.trim()).filter((l) => !/\s|^[\w-]+=/.test(l) && keyShaped(l, '')), ...known(left)]
    const values = [...new Set([...found, ...others.filter((v) => !v.includes('\u0001') && !/^[\w-]+=$/.test(v))])]
    let shown = t
    // Los largos primero: uno puede ir dentro de otro.
    for (const v of [...new Set(values)].sort((a, b) => b.length - a.length)) shown = shown.split(v).join(mask(fills.find((f) => f.value === v)?.name))
    return { fills, shown, more: saysMore(t, values, names), unsaved: values.length > new Set(fills.map((f) => f.value)).size }
  }
  // Los cuadros que nombra, en orden (el nombre más largo gana: DB_PASSWORD_OLD no es DB_PASSWORD).
  const spots = names.flatMap((name) => [...t.matchAll(nameRe(name, 'giu'))].map((m) => ({ name, at: m.index, end: m.index + m[0].length })))
    .sort((a, b) => a.at - b.at || b.end - a.end)
    .filter((s, i, all) => !all.slice(0, i).some((p) => p.end > s.at))
  const said = [...new Set(spots.map((s) => s.name))]
  const target = said.length === 1 ? said[0] : names.length === 1 ? names[0] : undefined

  const json = t.includes('{') ? t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1) : ''
  const block = JSON_KEY.test(json) ? json : PEM.exec(t)?.[0].trim()
  if (block) return target ? done([{ name: target, value: block }]) : done([], [block])

  // «NOMBRE=valor», «NOMBRE: valor», «NOMBRE valor»: uno o varios, en una línea o en varias.
  const named = new Map<string, string>()
  spots.forEach((s, i) => {
    const seg = t.slice(s.end, spots[i + 1]?.at ?? t.length)
    const m = /^["'`*]*[ \t]*(=|:|->|→|(?:es|is)(?=[ \t]))?/u.exec(seg)!
    const after = seg.slice(m[0].length)
    const body = m[1] ? after : after.replace(/^\s+/, '')
    // Sin «=» ni «:», solo lo que tiene forma de clave («DB_PASSWORD ya está» no la trae).
    const value = valueAfter(body, m[1] ?? '', s.name, m[1] === '=' || m[1] === ':')
    if (value && (m[1] || keyShaped(value, s.name) || GROUPS.test(value)) && !(NOT_GIVING.test(seg.replace(value, '')) && !clearlyKey(value, t) && m[1] !== '=')) named.set(s.name, value)
  })
  if (named.size) return done([...named].map(([name, value]) => ({ name, value })))

  const box = target ?? ''
  const one = (value: string): PastedKeys => (target ? done([{ name: target, value }]) : done([], [value]))
  const given = [...new Set(labels(t, box).map((l) => l.value))].filter((v) => clearlyKey(v, t) || !NOT_GIVING.test(t.replace(v, '')))
  if (given.length) return given.length === 1 ? one(given[0]!) : done([], given)

  const quoted = /^(["'`«“])([^\n]+)(["'`»”])$/u.exec(t)
  const tokens = t.split(/\s+/)
  // «base=Perro2024!»: nunca se guarda con el nombre; si lo de detrás no parece una clave («debug=true»), no se adivina.
  const pair = tokens.length === 1 ? /^[A-Za-z]\w*=(?!=*$)(\S+)$/.exec(t) : null
  if (pair) return !opts.strict && keyShaped(bareToken(pair[1]!), box) ? one(bareToken(pair[1]!)) : null
  // Una clave por línea.
  const lines = t.split('\n').map((l) => l.trim().replace(/^(?:\d+[.)]|[-•*])\s+/, '')).filter(Boolean)
  if (lines.length > 1 && lines.length <= 6 && !opts.strict && lines.every((l) => !/\s/.test(l) && keyShaped(l, ''))) return done([], lines)
  if ((tokens.length === 1 && !/^[{[]/.test(t)) || quoted) {
    const value = quoted ? quoted[2]! : /^["'`«“(*]/u.test(t) ? bareToken(t) : t
    const fits = opts.strict ? clearlyKey(value, t) : (target ? [target] : names).some((n) => keyShaped(value, n)) || UUID.test(value)
    return fits ? one(KNOWN.test(value.replace(/[.,;]+$/, '')) ? value.replace(/[.,;]+$/, '') : value) : null
  }
  const pass = GROUPS.exec(t)
  if (pass && pass[0].length === t.length && !isMostlyWords(t) && names.some(isCredential)) return one(t)
  if (!opts.strict && /^\d{3}[ -]\d{3}$/.test(t) && isCode(box)) return one(t)

  const words = [...new Set(tokens.map(bareToken))].filter((w) => w.length >= 4 && !names.includes(w) && !/^[\p{L}_\d]+=/u.test(w))
  let values = [...new Set([...words.filter((w) => clearlyKey(w, t)), ...known(t)])]
  // «ok, Perro2024!», «Perro2024! gracias»: con la clave solo van palabras de cortesía.
  if (!values.length && !opts.strict && tokens.length <= 8 && !/¿|\?$/.test(t) && (isCode(box) || !OTHER_THING.test(t))) {
    const maybe = words.filter((w) => keyShaped(w, box))
    if (maybe.length === 1 && !saysMore(t, maybe, names)) values = maybe
  }
  // «Te paso la clave Perro2024!», «Perro2024! es la contraseña»: entrega una, y solo una palabra puede serlo.
  if (!values.length && tokens.length <= 14 && !/¿|\?$/.test(t) && !NOT_GIVING.test(t.replace(/\S*\d\S*/g, '')) && (isCode(box) || !OTHER_THING.test(t) || PLAIN_OK.test(ABOUT_KEY.exec(t)?.[0] ?? '')) && (ABOUT_KEY.test(t) || HANDS_OVER.test(t))) {
    const maybe = words.filter((w) => keyShaped(w, box) && !(w.length >= 16 && ABOUT_ID.test(t)))
    if (maybe.length === 1) values = maybe
  }
  if (!values.length) return null
  return values.length === 1 ? one(values[0]!) : done([], values)
}
