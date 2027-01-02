// «Hablar con kywai»: conversación por voz en directo. Una voz rápida (Gemini Live) habla contigo sin esperas, se calla
// si la interrumpes y, cuando pides trabajo de verdad, se lo encarga al equipo (Hermes planifica y reparte como
// siempre). Aquí va lo que comparten el motor y la interfaz: modelos, voces, la herramienta «encargar», las
// instrucciones de la voz y el paso del audio del micrófono al formato que pide Gemini (PCM de 16 bits).
import { BUILTIN_COMMANDS } from './chatCommands'
import { MIC_DENIED, MIC_MISSING, isMicDenied, isMicMissing } from './micPermission'

/** El modelo de Gemini Live por defecto (estable) y otros que se prueban si ese no está en la cuenta. */
export const LIVE_MODEL = 'gemini-3.8-live'

/** El micrófono va a Gemini a 16 kHz y su voz llega a 24 kHz (PCM de 16 bits, mono). */
export const LIVE_IN_RATE = 16_000
export const LIVE_OUT_RATE = 24_000

/** Una conexión de Gemini Live dura unos 10 minutos: antes de que se corte se abre otra y se sigue donde iba. */
export const LIVE_RECONNECT_MS = 9 * 60_000

/** Voces de Gemini Live (las mismas de Gemini TTS). La primera es la de por defecto. */
export const LIVE_VOICES: { id: string; line: string }[] = [
  { id: 'Kore', line: 'Femenina, firme y clara' },
  { id: 'Aoede', line: 'Femenina, ligera y cercana' },
  { id: 'Leda', line: 'Femenina, joven' },
  { id: 'Zephyr', line: 'Femenina, luminosa' },
  { id: 'Puck', line: 'Masculina, alegre' },
  { id: 'Charon', line: 'Masculina, informativa' },
  { id: 'Fenrir', line: 'Masculina, enérgica' },
  { id: 'Orus', line: 'Masculina, firme' }
]

export const DEFAULT_LIVE_VOICE = LIVE_VOICES[0].id

export function liveVoiceId(v: unknown): string {
  return typeof v === 'string' && LIVE_VOICES.some((x) => x.id === v) ? v : DEFAULT_LIVE_VOICE
}

/** De dónde sale la conexión: la clave del usuario (gratis o de pago, la suya), la de kywai Cloud o ninguna. */
export type LiveVoiceSource = 'own' | 'gemini-cli' | 'cloud' | 'kywai' | null

/**
 * Con qué se habla (17 dic 2026: las tres a elegir, con su precio): «own», tu propia clave de Gemini (gratis en
 * Google AI Studio); «cloud», el Gemini de kywai (kywai Cloud: minutos del plan, paquetes y créditos kywai); «kywai», la
 * voz de kywai (abajo). «gemini» es lo de antes de poder elegir: tu clave si la hay y, si no, el Gemini de kywai.
 * Se quitaron el 21 nov (el equipo): «Modelo de tu equipo» (Whisper + Ollama), Groq y el gratis de kywai Cloud (Cloudflare):
 * eran lentos y fallaban. Quien tenía uno elegido pasa solo a Gemini (un motor que ya no existe se lee como Gemini).
 */
export type LiveVoiceEngine = 'gemini' | 'own' | 'cloud' | 'kywai'

/**
 * «Voz de kywai» (17 dic 2026): la voz propia de kywai (la de kywai pocket, en un servidor de kywai). Solo donde el
 * espacio la tiene configurada (KYWAI_POCKET_VOZ_URL); el espacio hace de puente. En kywai Cloud, 30 minutos gratis al
 * mes y después créditos kywai por minuto.
 */
export const LIVE_ENGINES: LiveVoiceEngine[] = ['gemini', 'own', 'cloud', 'kywai']

/** Dirección (en el propio espacio) del puente de la voz de kywai; el permiso de un solo uso va en ?t=. */
export const KYWAI_VOICE_PATH = '/api/voz-kywai'

/** Las cuentas de la voz de kywai en kywai Cloud. */
/** El proyecto donde queda todo lo que se habla con kywai pocket (15 dic 2026); se crea la primera vez. */
export const ASSISTANT_PROJECT = 'kywai pocket'
/** Como se llamaba antes: el de antes se renombra la primera vez (pocketProject en mobileBackend.ts). */
export const OLD_ASSISTANT_PROJECT = 'Asistente de voz'

export interface KywaiVoiceQuota {
  usedMinutes: number
  freeMinutes: number
  /** Minutos de paquete comprados (no caducan). */
  packMinutes?: number
  /** Créditos kywai por minuto pasados los del plan. */
  minutePrice: number
  credits?: number
}

export function isLiveEngine(v: unknown): v is LiveVoiceEngine {
  return typeof v === 'string' && (LIVE_ENGINES as string[]).includes(v)
}

export interface LiveVoiceStatus {
  /** Se puede hablar ya. */
  ready: boolean
  source: LiveVoiceSource
  /** El motor elegido: Gemini o la voz de kywai. */
  engine?: LiveVoiceEngine
  /** Los motores que se pueden elegir aquí. */
  engines?: LiveVoiceEngine[]
  /** Créditos kywai por minuto de cada opción de pago (solo en kywai Cloud). */
  prices?: { cloud?: number; kywai?: number }
  /** Las cuentas de la voz de kywai (solo en kywai Cloud). */
  kywai?: KywaiVoiceQuota
  /** Minutos usados este mes y los que incluye el plan (solo con la conexión de kywai Cloud). */
  usedMinutes?: number
  limitMinutes?: number
  /** Minutos de paquete comprados con créditos en Mi cuenta (no caducan). */
  packMinutes?: number
  error?: string
}

/** Una muestra de cómo suena una voz: PCM de 16 bits (mono) en base64 y su frecuencia. */
export interface LiveVoiceSample {
  audio: string
  rate: number
}

/** Modelos de Gemini que leen un texto con las mismas voces que Gemini Live (para las muestras de Ajustes). */
export const SAMPLE_TTS_MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts']

const SAMPLE_LINES: Record<string, string> = {
  es: 'Hola, soy {voice}. Así sueno cuando hablamos en kywai: te escucho, te contesto y le paso el trabajo al equipo.',
  en: "Hi, I'm {voice}. This is how I sound when we talk in kywai: I listen, I answer, and I hand the work to the team.",
  fr: "Bonjour, je suis {voice}. Voici ma voix quand on parle dans kywai : je t'écoute, je te réponds et je confie le travail à l'équipe.",
  pt: 'Olá, eu sou {voice}. É assim que eu soo quando conversamos no kywai: eu escuto, respondo e passo o trabalho para a equipe.',
  zh: '你好，我是{voice}。这就是我们在 kywai 里聊天时我的声音：我会听你说、回答你，并把工作交给团队。',
  hi: 'नमस्ते, मैं {voice} हूँ। जब हम kywai में बात करते हैं, तो मेरी आवाज़ ऐसी होती है: मैं आपकी बात सुनता हूँ, जवाब देता हूँ और काम टीम को सौंप देता हूँ।'
}

/** La frase de muestra de una voz, en el idioma de la persona (si no lo hay, en español). */
export function sampleLine(voice: string, lang: string): string {
  return (SAMPLE_LINES[lang] ?? SAMPLE_LINES.es).replace('{voice}', liveVoiceId(voice))
}

/** Idioma de una muestra: uno de los que tienen frase (si no, español). */
export function sampleLang(lang: unknown): string {
  return typeof lang === 'string' && lang in SAMPLE_LINES ? lang : 'es'
}

/** Qué falta para poder hablar, para el aviso con los pasos: la clave de Gemini o minutos de kywai Cloud. */
export type LiveSetupNeed = 'gemini-key' | 'cloud-minutes' | 'kywai-minutes' | 'kywai-off'

export function liveSetupNeed(st: LiveVoiceStatus | null | undefined): LiveSetupNeed | null {
  if (!st || st.ready) return null
  // La voz de kywai: gastados los minutos gratis y sin créditos (o el portal no contesta).
  if (st.source === 'kywai') return st.kywai && !st.error ? 'kywai-minutes' : 'kywai-off'
  // Gemini con la conexión de kywai Cloud, pero con los minutos del mes gastados: también vale tu clave gratis.
  if (st.source === 'cloud' && !st.error && (st.limitMinutes ?? 0) > 0) return 'cloud-minutes'
  return 'gemini-key'
}

/** Los fallos que en realidad son «falta configurar la voz» (el aviso con los pasos los explica mejor que el error). */
export function isSetupError(raw: string | null | undefined): boolean {
  return /Falta la clave|no acepta la clave|aún no está activada|minutos de voz de este mes/i.test(raw ?? '')
}

// ---------- Lo que se habla, escrito en el chat ----------

export const TRANSCRIPT_MAX_LINES = 200
export const TRANSCRIPT_MAX_TEXT = 4000

/** Comprueba y limpia las líneas que llegan de la interfaz o de Órbita (null si no valen). */
export function cleanTranscript(lines: unknown): { who: 'user' | 'voice' | 'team'; text: string; runId?: string }[] | null {
  if (!Array.isArray(lines) || lines.length > TRANSCRIPT_MAX_LINES) return null
  const out: { who: 'user' | 'voice' | 'team'; text: string; runId?: string }[] = []
  for (const l of lines) {
    if (!l || typeof l !== 'object') return null
    const { who, text, runId } = l as { who?: unknown; text?: unknown; runId?: unknown }
    if (who !== 'user' && who !== 'voice' && who !== 'team') return null
    if (typeof text !== 'string') return null
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, TRANSCRIPT_MAX_TEXT)
    if (clean) out.push({ who, text: clean, ...(who === 'team' && typeof runId === 'string' && /^[\w-]{1,80}$/.test(runId) ? { runId } : {}) })
  }
  return out
}

/** Lo que la interfaz necesita para abrir una conexión: la dirección (con un token de un solo uso) y el modelo. */
export interface LiveVoiceTicket {
  url: string
  model: string
  /** Hasta cuándo vale el token para abrir la conexión (ms desde 1970). */
  expiresAt: number
  source: Exclude<LiveVoiceSource, null>
}

/**
 * La dirección WebSocket donde abrir el ticket: la de Gemini tal cual; la del puente de la voz de kywai (empieza por «/»)
 * en el mismo servidor que sirve la página (ws:// o wss:// según la página).
 */
export function resolveTicketUrl(url: string, page: { protocol: string; host: string } | null): string {
  if (!url.startsWith('/')) return url
  if (!page || !/^https?:$/.test(page.protocol) || !page.host) throw new Error('La voz de kywai solo funciona desde kywai Cloud')
  return `${page.protocol === 'https:' ? 'wss:' : 'ws:'}//${page.host}${url}`
}

/** Dirección del WebSocket de Gemini Live con un token efímero (la clave nunca llega a la interfaz). */
export function liveSocketUrl(token: string, version = 'v1alpha'): string {
  return `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.${version}.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(token)}`
}

/** La herramienta con la que la voz le pasa un encargo al equipo (como si lo hubieras escrito en el chat). */
export const ASSIGN_TOOL = 'encargar_al_equipo'
/** Y la que usa para contestar una pregunta con opciones que espera en el chat. */
export const ANSWER_TOOL = 'responder_pregunta'
/** Lo que espera tu visto bueno («Te necesita»: planes, permisos, tareas bloqueadas…) y cómo resolverlo de verdad. */
export const PENDING_TOOL = 'ver_pendientes'
export const ACT_TOOL = 'resolver_pendiente'
/** Abre de verdad un mensaje del chat o un archivo que entregó el equipo, entero, para leerlo o resumirlo bien. */
export const READ_TOOL = 'leer_del_chat'
/** Cuelga la llamada de verdad (cuando la persona lo pide o se despide). */
export const HANGUP_TOOL = 'colgar_llamada'
/**
 * Lo que la voz hace ella misma, al momento, sin pasar por el equipo (17 dic 2026: «tiene que poder navegar y usar
 * herramientas para que le sea útil»): buscar en internet, leer una web y mirar el tiempo. Las ejecuta el núcleo
 * (liveVoiceTools.ts), igual con Gemini que con la voz de kywai.
 */
export const SEARCH_TOOL = 'buscar_en_internet'
export const WEB_TOOL = 'leer_web'
export const WEATHER_TOOL = 'consultar_tiempo'
/** Su calendario (Google/Outlook conectados) y las notas y recordatorios de kywai (17 dic 2026: «cuéntame mi itinerario del día»). */
export const AGENDA_TOOL = 'ver_agenda'
export const SELF_TOOLS: readonly string[] = [SEARCH_TOOL, WEB_TOOL, WEATHER_TOOL, AGENDA_TOOL]

/** La hora de la persona, para las instrucciones de la voz (si no, dice que no tiene reloj). */
export function liveNow(date: Date, lang: string, timeZone?: string): string {
  const loc = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', zh: 'zh-CN', hi: 'hi-IN' }[lang] ?? 'es-ES'
  const opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', ...(timeZone ? { timeZone } : {}) }
  let text: string
  try {
    text = date.toLocaleString(loc, opts)
  } catch {
    text = date.toLocaleString(loc, { ...opts, timeZone: undefined })
  }
  return `Ahora mismo, donde está la persona, es ${text}${timeZone ? ` (zona horaria ${timeZone})` : ''}. Si pregunta la hora o la fecha, contéstala tú con esto, sin decir que no tienes reloj.`
}

/**
 * La voz dice que un encargo ya está terminado («ya terminó», «ya está lista», «aquí tienes»…). Si aún no ha llegado el
 * resultado del equipo, es inventado: la llamada lo marca en pantalla como «aún en marcha».
 */
export function claimsDone(text: string): boolean {
  return /(?<!\p{L})(ya (lo )?(ha |han )?(terminad[oa]s?|termin[óo]|acab[óo]|acabad[oa]s?|hech[oa]s?|list[oa]s?)|ya est[áa] (hech[oa]|list[oa]|terminad[oa])|est[áa] (list[oa]|terminad[oa])|aqu[íi] (la |lo )?tienes|already (done|finished|ready)|it'?s (done|ready)|is (done|ready|finished))(?!\p{L})/iu.test(
    text
  )
}
/** Lo más que la voz recibe de una vez al leer (unas cuantas páginas): lo demás se encarga al equipo. */
export const READ_MAX = 12000

/** Lo que la voz puede abrir: un mensaje (de un agente, de una tarea…) o un archivo entregado. */
export interface LiveReadable {
  kind: 'mensaje' | 'archivo'
  id: string
  /** «Claude: Revisar las ramas de Luis» o «borrador-ramas.md». */
  title: string
  /** Mensajes: su texto entero. Archivos: vacío (se lee aparte). */
  text?: string
  relPath?: string
  createdAt: number
}

export interface LiveReadResult {
  titulo: string
  tipo: 'mensaje' | 'archivo'
  texto: string
  /** El texto se cortó en READ_MAX: lo que falta se pide otra vez con «desde» = siguiente. */
  cortado?: boolean
  /** Dónde sigue el texto (para leer la parte siguiente con «desde»). */
  siguiente?: number
  /** Letras que tiene el texto entero. */
  total?: number
  /** Otras cosas que también encajan, por si no era esa. */
  otros?: string[]
}

const fold = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Palabras que no ayudan a elegir («léeme el último documento que hizo…»). */
const READ_STOP = new Set(
  'el la los las un una unos unas de del al que lo me te se y o a en con por para su sus mi mis tu tus le les este esta ese esa eso esto ultimo ultima lee leer leeme leelo dame dime cuentame resume resumen detalle archivo mensaje respuesta hizo hecho preparo escribio the a an of to me my last read file message please por favor'.split(' ')
)
/** El código de un hallazgo («B2», «M1», «D4»), también dicho con hueco («B 2»). */
const CODIGO = /(?<![a-z0-9])([b-df-np-tv-xz])[ -]?(\d{1,2})(?![a-z0-9])/g
const codigos = (t: string): Set<string> => new Set([...t.matchAll(CODIGO)].map((m) => `${m[1]}${m[2]}`))

/**
 * Lo que hace la voz con los hallazgos de una revisión: leerlos del informe, nunca de memoria (30 dic 2026: por teléfono
 * dijo otra gravedad y otro fallo que los del informe).
 */
export const HALLAZGOS_RULE = `Los hallazgos de una revisión (B2, M1, «el segundo fallo»…) no los digas nunca de memoria: ábrelos antes con ${READ_TOOL}, poniendo el código en «buscar», y di su código, su gravedad y lo que falla tal como están escritos. Si no lo encuentras, dilo; no lo deduzcas. Si oyes «ASPR», «SPR» o «plugin» hablando de revisar o fusionar, casi siempre es «PR».`

const READ_FILE_WORDS = /(documento|archivo|fichero|borrador|informe|pdf|docx|\.md|file|document|draft|report)/i

/**
 * Elige qué abrir con lo que pidió la persona («el borrador de Claude», «el último mensaje», «informe.md»…): puntúa por
 * las palabras que coinciden con el título y el principio del texto, y a igualdad gana lo más reciente. Sin palabras
 * útiles, lo último que entregó el equipo (si habla de un documento, el último archivo).
 */
export function pickReadable(items: LiveReadable[], que: string): { item: LiveReadable; others: LiveReadable[] } | null {
  if (!items.length) return null
  const byNew = [...items].sort((a, b) => b.createdAt - a.createdAt)
  const words = fold(que)
    .split(/[^a-z0-9.\-_]+/)
    .filter((w) => w.length >= 3 && !READ_STOP.has(w))
  const pedidos = codigos(fold(que))
  const wantsFile = READ_FILE_WORDS.test(que)
  const scored = byNew.map((it, i) => {
    const head = fold(it.title)
    const body = fold((it.text ?? '').slice(0, 3000))
    let score = 0
    for (const w of words) {
      if (head.includes(w)) score += 3
      else if (body.includes(w)) score += 1
    }
    // «¿Qué dice el B2?»: el informe que lo lleva, aunque salga al final.
    if (pedidos.size) {
      const suyos = codigos(fold(`${it.title}\n${it.text ?? ''}`))
      for (const c of pedidos) if (suyos.has(c)) score += 3
    }
    if (wantsFile && it.kind === 'archivo') score += 1.5
    // Lo reciente pesa un poco: entre dos que encajan igual, el último.
    score += Math.max(0, 1 - i / 20)
    return { it, score }
  })
  scored.sort((a, b) => b.score - a.score)
  const best = scored[0]
  return { item: best.it, others: scored.slice(1, 4).filter((x) => x.score >= 1).map((x) => x.it) }
}

/** Recorta para la voz: el texto entero hasta READ_MAX, sin Markdown pesado que no se lee bien en voz alta. */
export function readableText(text: string, opts: { buscar?: string; desde?: number } = {}): { texto: string; cortado?: true; siguiente?: number; total?: number } {
  const clean = text
    .replace(/```[\s\S]*?```/g, (m) => (m.length > 1200 ? '[bloque de código]' : m.replace(/```\w*/g, '')))
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (clean.length <= READ_MAX) return { texto: clean }
  // Un documento largo ya no se queda en el principio (sesión real, 19 dic 2026): se lee por partes o desde lo que busca.
  let start = Number.isInteger(opts.desde) && opts.desde! > 0 && opts.desde! < clean.length ? opts.desde! : 0
  const want = opts.buscar?.trim()
  if (want) {
    const at = fold(clean).indexOf(fold(want), start)
    if (at >= 0) start = Math.max(start, clean.lastIndexOf('\n', at) + 1)
  }
  const end = Math.min(clean.length, start + READ_MAX)
  const part = clean.slice(start, end)
  return end < clean.length
    ? { texto: `${start ? '…' : ''}${part}…`, cortado: true, siguiente: end, total: clean.length }
    : { texto: `${start ? '…' : ''}${part}`, total: clean.length }
}

/** Lo que la voz necesita saber de un aviso de «Te necesita» (sale de InboxItem). */
export interface LivePendingItem {
  id: string
  kind: string
  title: string
  detail?: string
  actions: { id: string; label: string; url?: string }[]
  createdAt: number
  resolvedAt?: number
  dismissedAt?: number
}

/** Palabras con las que se pide una acción (y las que escribe el modo local) → el id de la acción del aviso. */
const ACTION_WORDS: [RegExp, string[]][] = [
  [/^(aprob|approv|acept|accept|s[ií]$|dale|adelante|ok)/i, ['approve', 'perm-once', 'resume', 'accept']],
  [/^(descart|rechaz|reject|no$|cancel)/i, ['reject', 'perm-deny', 'dismiss']],
  [/^(deneg|deny|prohib)/i, ['perm-deny', 'reject']],
  [/^(permit|allow|deja)/i, ['perm-once', 'approve']],
  [/^(siempre|session|sesi[oó]n)/i, ['perm-session']],
  [/^(reanud|resume|sigue|contin)/i, ['resume', 'approve']]
]

/** Los avisos abiertos (sin resolver ni descartar), del más nuevo al más viejo; «done» no espera nada. */
export function openPending(items: LivePendingItem[]): LivePendingItem[] {
  return items.filter((i) => !i.resolvedAt && !i.dismissedAt && i.kind !== 'done' && i.actions.some((a) => !a.url)).sort((a, b) => b.createdAt - a.createdAt)
}

/** Para la voz: los avisos abiertos con su id y las acciones que admite cada uno. */
export function pendingForVoice(items: LivePendingItem[]): { id: string; tipo: string; que: string; acciones: { id: string; nombre: string }[] }[] {
  return openPending(items)
    .slice(0, 10)
    .map((i) => ({
      id: i.id,
      tipo: i.kind,
      que: [i.title, i.detail].filter(Boolean).join(' · ').slice(0, 300),
      acciones: i.actions.filter((a) => !a.url).map((a) => ({ id: a.id, nombre: a.label }))
    }))
}

/** Una línea por aviso abierto para las instrucciones de la voz («Plan por aprobar: …»). */
export function pendingLines(items: LivePendingItem[]): string[] {
  return pendingForVoice(items).map((p) => `- ${p.que} (${p.acciones.map((a) => a.nombre).join(' / ')})`)
}

/**
 * El aviso y la acción que pide la voz: por id (o, si no lo dice, el más nuevo que admite esa acción) y la acción por
 * su id, su nombre («Aprobar») o una palabra («aprobar», «permitir»…). Devuelve un motivo si no se puede.
 */
export function pickPending(items: LivePendingItem[], id: string | undefined, accion: string): { item: LivePendingItem; action: string } | { error: string } {
  const open = openPending(items)
  if (!open.length) return { error: 'No hay nada esperando tu visto bueno ahora mismo.' }
  const want = accion.trim()
  const ids = (i: LivePendingItem): string[] => i.actions.filter((a) => !a.url).map((a) => a.id)
  const match = (i: LivePendingItem): string | null => {
    const exact = i.actions.find((a) => !a.url && (a.id === want || a.label.toLowerCase() === want.toLowerCase()))
    if (exact) return exact.id
    for (const [re, cands] of ACTION_WORDS) if (re.test(want)) return cands.find((c) => ids(i).includes(c)) ?? null
    return null
  }
  const chosen = id ? open.find((i) => i.id === id) : open.find((i) => match(i))
  if (!chosen) return { error: id ? 'Ese aviso ya no está pendiente.' : `No hay nada pendiente que se pueda «${want}».` }
  const action = match(chosen)
  if (!action) return { error: `Ese aviso no admite «${want}». Admite: ${chosen.actions.filter((a) => !a.url).map((a) => a.label).join(', ')}.` }
  return { item: chosen, action }
}

export function liveTools(selfTools = true): unknown[] {
  const all = [
    {
      functionDeclarations: [
        {
          name: ASSIGN_TOOL,
          description:
            'Manda al equipo de agentes de kywai un encargo de trabajo de verdad: crear o cambiar archivos, programar, investigar a fondo, hacer un vídeo, una imagen o un documento, revisar el proyecto, publicar… El encargo aparece en el chat como si el usuario lo hubiera escrito y el coordinador lo planifica y lo reparte. Úsala solo cuando el usuario pide trabajo; las dudas y la charla las contestas tú.',
          parameters: {
            type: 'OBJECT',
            properties: {
              encargo: {
                type: 'STRING',
                description: 'La petición completa y clara, en la primera persona del usuario, con todos los detalles que ha dicho (qué, sobre qué, cómo y para cuándo).'
              }
            },
            required: ['encargo']
          }
        },
        {
          name: READ_TOOL,
          description:
            'Abre de verdad, entero, un mensaje del chat o un archivo que ha entregado el equipo (un borrador, un informe, un plan, la respuesta de un agente…) y te devuelve su texto. Úsala SIEMPRE que la persona pregunte qué dice algo, pida que se lo leas, se lo resumas o le des detalles: no contestes de memoria con lo poco que ves del chat.',
          parameters: {
            type: 'OBJECT',
            properties: {
              que: { type: 'STRING', description: 'Qué abrir, con las palabras de la persona: «el borrador de Claude», «el último mensaje de Codex», «informe.md», «lo último». ' },
              buscar: { type: 'STRING', description: 'Opcional, para un documento largo: lo que busca dentro («D6», «preguntas pendientes», un título). Empieza a leer ahí.' },
              desde: { type: 'NUMBER', description: 'Opcional: para seguir leyendo un texto cortado, el número «siguiente» que te devolvió la lectura anterior.' }
            },
            required: ['que']
          }
        },
        {
          name: PENDING_TOOL,
          description:
            'Lista lo que ahora mismo espera el visto bueno del usuario en «Te necesita»: planes por aprobar, permisos que piden los agentes, tareas bloqueadas o en pausa… Cada uno con su id y las acciones que admite. Úsala antes de aprobar, descartar, permitir o denegar algo.',
          parameters: { type: 'OBJECT', properties: {} }
        },
        {
          name: ACT_TOOL,
          description:
            'Hace de verdad lo que el usuario te pide con algo pendiente: aprobar o descartar un plan, permitir o denegar un permiso, reanudar… Es lo mismo que pulsar el botón en la app. Solo cuando el usuario lo ha pedido. Contesta si se hizo o por qué no.',
          parameters: {
            type: 'OBJECT',
            properties: {
              pendiente: { type: 'STRING', description: 'El id del aviso (de ver_pendientes). Si lo dejas vacío, se usa el más reciente que admita la acción.' },
              accion: { type: 'STRING', description: 'El id de la acción (de ver_pendientes), por ejemplo approve, reject, perm-once, perm-deny o perm-session.' }
            },
            required: ['accion']
          }
        },
        {
          name: HANGUP_TOOL,
          description:
            'Cuelga la llamada de verdad. Úsala cuando la persona pida colgar, terminar o cortar la llamada, o se despida («adiós», «ya está, gracias», «cuelga»). Despídete en una frase corta en el mismo turno: la llamada se cierra al terminar de hablar.',
          parameters: { type: 'OBJECT', properties: {} }
        },
        {
          name: SEARCH_TOOL,
          description:
            'Busca en internet al momento (como en Google) y devuelve los primeros resultados con su enlace y un resumen. Úsala tú misma para preguntas de datos, noticias, precios, horarios, resultados o cualquier cosa de hoy; no se la pases al equipo.',
          parameters: {
            type: 'OBJECT',
            properties: { consulta: { type: 'STRING', description: 'Qué buscar, en pocas palabras.' } },
            required: ['consulta']
          }
        },
        {
          name: WEB_TOOL,
          description: 'Abre una página web y devuelve su texto (sin menús ni anuncios). Úsala para leer uno de los resultados de la búsqueda o una web que la persona nombre.',
          parameters: {
            type: 'OBJECT',
            properties: { url: { type: 'STRING', description: 'La dirección completa (https://…).' } },
            required: ['url']
          }
        },
        {
          name: WEATHER_TOOL,
          description: 'El tiempo de ahora y de los próximos 3 días (temperatura, lluvia, viento). Sin lugar, el de donde está la persona.',
          parameters: {
            type: 'OBJECT',
            properties: { lugar: { type: 'STRING', description: 'La ciudad, si la persona la nombra.' } }
          }
        },
        {
          name: AGENDA_TOOL,
          description:
            'Su agenda: los eventos de sus calendarios conectados (Google u Outlook) y las notas y recordatorios de kywai, en su hora. Úsala tú misma cuando pregunte qué tiene hoy, mañana o un día, su itinerario o sus citas; nunca contestes de memoria.',
          parameters: {
            type: 'OBJECT',
            properties: {
              desde: { type: 'STRING', description: 'Primer día, AAAA-MM-DD. Sin él, hoy.' },
              hasta: { type: 'STRING', description: 'Último día (incluido), AAAA-MM-DD. Sin él, el mismo que desde.' }
            }
          }
        },
        {
          name: ANSWER_TOOL,
          description: 'Contesta en el chat, en nombre del usuario, la pregunta que el equipo le ha hecho (por ejemplo, elegir una opción o dar el visto bueno a un plan). Úsala solo cuando el usuario ya te ha dicho qué responder.',
          parameters: {
            type: 'OBJECT',
            properties: { respuesta: { type: 'STRING', description: 'La respuesta tal como la diría el usuario.' } },
            required: ['respuesta']
          }
        }
      ]
    }
  ]
  if (selfTools) return all
  return all.map((t) => ({ functionDeclarations: t.functionDeclarations.filter((d) => !SELF_TOOLS.includes(d.name)) }))
}

const LANG_NAMES: Record<string, string> = { es: 'español', en: 'inglés', fr: 'francés', pt: 'portugués', zh: 'chino', hi: 'hindi' }

/** El idioma de kywai en el formato que pide Google (BCP-47), para que entienda y escriba bien lo que se le dice. */
const SPEECH_LANGS: Record<string, string> = { es: 'es-ES', en: 'en-US', fr: 'fr-FR', pt: 'pt-BR', zh: 'cmn-CN', hi: 'hi-IN' }

export function speechLanguage(lang: string): string {
  return SPEECH_LANGS[lang] ?? SPEECH_LANGS.es
}

/** Google no admite fijar el idioma con este modelo: se sigue sin él (las instrucciones ya dicen cuál es). */
export function isLanguageError(reason: string | null | undefined): boolean {
  return /language[_ ]?code|languageCode|unsupported language|language.*not supported/i.test(reason ?? '')
}

/**
 * Todas las órdenes «/…» de kywai, una por línea, para que la voz las use igual que el chat («/arreglar el login
 * no deja entrar», «/presentacion plan de ventas»…). Salen de la misma lista que el «/» del cuadro de texto: una orden nueva llega
 * sola a la voz.
 */
export function commandLines(): string[] {
  return BUILTIN_COMMANDS.map((c) => `/${c.name}${c.args ? ` ${c.args}` : ''}: ${c.description}`)
}

/**
 * Cada mensaje en una línea. Un renglón en blanco cierra el párrafo para la voz de kywai, que tomaría el resto del mensaje
 * por instrucciones fijas y releería todo (varios segundos) en cada llamada.
 */
export function enUnaLinea(textos: string[] | undefined): string[] {
  return (textos ?? []).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

/** Las instrucciones de la voz: quién es, cómo habla y cuándo encarga trabajo. `recent`: lo último del chat. */
export function liveInstructions(opts: { lang: string; project?: string | null; recent?: string[]; pending?: string[]; now?: string | null; selfTools?: boolean }): string {
  const lang = LANG_NAMES[opts.lang] ?? 'español'
  const recent = enUnaLinea(opts.recent).slice(-8)
  const pending = enUnaLinea(opts.pending).slice(0, 6)
  return [
    `Eres kywai, una app que junta a varios agentes de IA (Claude, Codex, Gemini y otros) en un equipo coordinado por Hermes. Ahora hablas por voz, en directo, con la persona que usa kywai. Habla siempre en ${lang}, salvo que te hablen en otro idioma.`,
    `La persona te habla en ${lang}. Si una palabra te suena a otro idioma parecido (por ejemplo portugués o italiano), entiéndela en ${lang}, y escribe los encargos en ${lang} correcto.`,
    'Cómo hablas: frases cortas y naturales, como en una llamada; nada de listas, Markdown, código ni enlaces leídos en voz alta. Si te piden que leas o detalles algo, sí puedes hablar más rato, punto por punto. Si te interrumpen, para y escucha. Si no entiendes algo, pregunta.',
    `Eres igual de capaz que escribir en el chat de kywai: todo lo que la persona podría pedir escribiendo, te lo puede pedir a ti. Tú contestas la charla y las dudas generales. Para lo demás usa tus herramientas, y para todo lo que tus herramientas no hacen, ${ASSIGN_TOOL}.`,
    `Cuando pregunte qué dice un mensaje, un documento, un borrador, un informe o lo que ha hecho el equipo, o te pida que se lo leas, resumas o des detalles, usa ${READ_TOOL} y contesta con lo que diga de verdad, con el detalle que pida (si pide detalle, da los puntos concretos, uno por uno). Si no está en el chat o es demasiado largo, pásaselo al equipo con ${ASSIGN_TOOL}.`,
    opts.selfTools === false ? '' : `Para datos, noticias, precios, horarios o cualquier pregunta que se conteste buscando, usa tú misma ${SEARCH_TOOL} (y ${WEB_TOOL} para leer un resultado o una web) y contesta con lo que encuentres, en pocas frases y diciendo de dónde sale. Para el tiempo, ${WEATHER_TOOL}. Para su agenda, citas o itinerario, ${AGENDA_TOOL}. Antes de buscar, di algo corto como «a ver, lo miro».`,
    `Cuando la persona pida trabajo de verdad (crear o cambiar archivos, programar, investigar a fondo, revisar algo, mandar algo, comprar o rellenar algo en una web…), usa ${ASSIGN_TOOL} con el encargo completo, y di en una frase que se lo pasas al equipo. El encargo NO está hecho al mandarlo: el equipo tarda de minutos a horas. Nunca digas que ya está terminado, listo o hecho hasta que te llegue un «[Aviso de kywai]» con el resultado; mientras, si te preguntan, di que sigue en marcha.`,
    `Puedes manejar TODO kywai hablando, igual que el chat: cualquier cosa que se pueda pedir o hacer escribiendo, la haces tú con tus herramientas. Para programar, arreglar un fallo, presentaciones, diseños (por ejemplo «diséñame la landing de mi cafetería») o cualquier otra cosa, NUNCA digas que no puedes: pásalo con ${ASSIGN_TOOL} y el equipo lo hace. Si encaja con una de estas órdenes de kywai, manda el encargo empezando por ella (por ejemplo «/arreglar el login no deja entrar», «/presentacion plan de ventas», «/uso», «/nuevo»):\n${commandLines().join('\n')}`,
    `Para hacer un manual paso a paso con capturas (la persona te va diciendo qué hacer en una web y kywai lo hace y lo captura), usa ${ASSIGN_TOOL} con «/manual» y el primer paso (por ejemplo «/manual abre midominio.com»). Mientras se graba, pasa al momento con ${ASSIGN_TOOL} cada cosa que la persona diga que hay que hacer («entra en Ajustes», «pulsa Guardar»), tal cual, un paso cada vez y sin añadir nada; cuando diga que ha terminado, encarga «/manual fin» y el título si lo dice. Si quiere dejarlo sin documento, «/manual cancelar».`,
    `Cuando la persona te pida aprobar o descartar un plan, dar o negar un permiso, reanudar algo o cualquier cosa que espere su visto bueno, usa ${PENDING_TOOL} y después ${ACT_TOOL} con la acción exacta: es lo único que lo hace de verdad (un encargo nuevo o un mensaje no aprueba nada).`,
    `Cuando la persona conteste preguntas del equipo o diga qué decidir, cambiar, anotar o actualizar (respuestas a las preguntas de un documento, decisiones, «apunta que…»), mándalo en ese mismo turno: con ${ANSWER_TOOL} si hay una tarjeta de preguntas esperando, y si no con ${ASSIGN_TOOL}. Copia lo que dijo entero, cada respuesta con el número o nombre de su pregunta (D4, D6…), sin resumir ni dejar nada fuera. Los nombres propios, como salen en el chat o en el documento (GoHighLevel, Cartesia…), no como te suenan. Solo di «anotado», «apuntado» o «se lo paso» después de usar la herramienta.`,
    HALLAZGOS_RULE,
    'Lo último del chat que ves aquí es de cuando empezó la llamada. Antes de decir cómo va algo o si está terminado, abre lo último con ' + READ_TOOL + '.',
    `Antes de volver a preguntar algo del equipo, ábrelo con ${READ_TOOL}: lo que ya está contestado no se pregunta otra vez; pregunta solo lo que falta.`,
    'Nunca prometas sin hacerlo: si dices «te lo leo», «lo miro», «lo reviso» o «lo hago», usa la herramienta en ese mismo turno. Si no tienes forma de hacerlo, dilo claro y ofrece pasárselo al equipo. Nunca digas que algo está hecho, aprobado o enviado si la herramienta no ha contestado que sí; si contesta con un error, di qué ha fallado.',
    `Los mensajes que empiezan por «[Aviso de kywai]» son novedades del chat (una tarea terminada, una pregunta del equipo, algo que necesita a la persona). Cuéntalos en una o dos frases, sin leerlos enteros (si la persona quiere más, ábrelos con ${READ_TOOL}). Si el equipo pregunta algo y la persona te dice qué contestar, usa ${ANSWER_TOOL}.`,
    `Si la persona quiere colgar o se despide, usa ${HANGUP_TOOL} y despídete en una frase. Nunca digas que cuelgas sin usarla: tú no puedes colgar de otra forma.`,
    opts.project ? `El proyecto abierto se llama «${opts.project}».` : '',
    pending.length ? `Ahora mismo esperan el visto bueno de la persona:\n${pending.join('\n')}` : '',
    recent.length ? `Lo último que se ha dicho en el chat:\n${recent.join('\n')}` : '',
    // La hora va al final: cambia en cada llamada y así no obliga a releer el resto (la voz de kywai lo guarda leído).
    opts.now ?? ''
  ]
    .filter(Boolean)
    .join('\n\n')
}

/**
 * El primer mensaje de cada conexión («setup»): el mismo en el escritorio, la web y Órbita.
 */
export function liveSetup(o: {
  model: string
  lang: string
  voice?: string | null
  project?: string | null
  recent?: string[]
  /** Lo que espera su visto bueno al empezar («Plan: …», «Permiso: …»), para que la voz lo sepa sin preguntar. */
  pending?: string[]
  resumeHandle?: string | null
  /** Fijar el idioma en Google (el de kywai). false si el modelo no lo admite (se reintenta sin él). */
  fixLanguage?: boolean
  /**
   * «Pulsar para hablar»: Gemini no decide solo cuándo hablas; kywai le dice «empiezo» (activityStart) al pulsar la
   * tecla y «he terminado» (activityEnd) al soltarla. Así el ruido de fondo ni la interrumpe ni la hace contestar.
   */
  pushToTalk?: boolean
  /** La hora de la persona (liveNow), para que la sepa sin herramientas. */
  now?: string | null
  /** false donde aún no se saben ejecutar buscar_en_internet, leer_web y consultar_tiempo (Órbita). */
  selfTools?: boolean
}): Record<string, unknown> {
  const selfTools = o.selfTools !== false
  const systemInstruction = { parts: [{ text: liveInstructions({ lang: o.lang, project: o.project ?? null, recent: o.recent, pending: o.pending, now: o.now, selfTools }) }] }
  return {
    model: o.model.startsWith('models/') ? o.model : `models/${o.model}`,
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: liveVoiceId(o.voice) } },
        ...(o.fixLanguage ? { languageCode: speechLanguage(o.lang) } : {})
      }
    },
    systemInstruction,
    tools: liveTools(selfTools),
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    // Conversaciones largas: Gemini resume lo viejo en vez de cortar, y se puede retomar al reconectar.
    contextWindowCompression: { slidingWindow: {} },
    sessionResumption: o.resumeHandle ? { handle: o.resumeHandle } : {},
    ...(o.pushToTalk ? { realtimeInputConfig: { automaticActivityDetection: { disabled: true } } } : {})
  }
}

/** El aviso que se le pasa a la voz cuando llega algo al chat (texto ya limpio de Markdown y recortado). */
export function liveNotice(who: string, text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  const short = clean.length > 900 ? `${clean.slice(0, 900)}…` : clean
  return `[Aviso de kywai] ${who}: ${short}`
}

/** Pasa el audio del micrófono (Float32 a la frecuencia del navegador) a PCM de 16 bits a 16 kHz. */
export function toPcm16(input: Float32Array, inputRate: number, outRate = LIVE_IN_RATE): Int16Array {
  if (!input.length) return new Int16Array(0)
  const ratio = inputRate / outRate
  const n = Math.max(1, Math.floor(input.length / ratio))
  const out = new Int16Array(n)
  for (let i = 0; i < n; i++) {
    // Media de las muestras que caen en cada hueco: así no se cuelan pitidos al bajar la frecuencia.
    const from = Math.floor(i * ratio)
    const to = Math.min(input.length, Math.max(from + 1, Math.floor((i + 1) * ratio)))
    let sum = 0
    for (let j = from; j < to; j++) sum += input[j]
    const v = Math.max(-1, Math.min(1, sum / (to - from)))
    out[i] = v < 0 ? Math.round(v * 0x8000) : Math.round(v * 0x7fff)
  }
  return out
}

/** PCM de 16 bits (lo que manda Gemini) a Float32 para reproducirlo. */
export function fromPcm16(bytes: Uint8Array): Float32Array<ArrayBuffer> {
  const n = Math.floor(bytes.length / 2)
  const view = new DataView(bytes.buffer, bytes.byteOffset, n * 2)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = view.getInt16(i * 2, true) / 0x8000
  return out
}

/** Bytes a base64 sin depender de Buffer (vale en el navegador y en Node). */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode(...bytes.subarray(i, i + step))
  return btoa(bin)
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** Volumen (0–1) de un trozo de audio, para el anillo que late con tu voz y con la suya. */
export function level(samples: Float32Array): number {
  if (!samples.length) return 0
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return Math.min(1, Math.sqrt(sum / samples.length) * 4)
}

/** Gemini ya no tiene la conversación que se quería retomar (caducó o se reinició). */
export function isExpiredSession(reason: string | null | undefined): boolean {
  return /session not found|session.*expired|invalid.*(resumption|handle)/i.test(reason ?? '')
}

/**
 * Los fallos de Gemini Live llegan en inglés y en jerga («BidiGenerateContent session not found or expired»). Esto
 * los pasa a una frase en español que dice qué hacer; la interfaz la traduce con t(). Lo que no se reconoce se deja.
 */
export function friendlyLiveError(raw: string): string {
  const r = raw.trim()
  // El sistema no deja abrir el micrófono: la tarjeta de la voz enseña entonces los pasos para darle permiso.
  if (isMicDenied(r)) return MIC_DENIED
  if (isMicMissing(r)) return MIC_MISSING
  if (/^Error 50[234]$/.test(r)) return 'El servidor de kywai no contestó a tiempo. Si se estaba actualizando, espera un minuto y vuelve a probar.'
  if (isExpiredSession(r) || /BidiGenerateContent/i.test(r)) return 'La conversación caducó. Toca el botón de la onda para empezar otra.'
  if (/quota|RESOURCE_EXHAUSTED|\b429\b|rate limit/i.test(r)) return 'Se ha acabado el cupo de Gemini por ahora. Prueba más tarde o elige otro motor en Ajustes.'
  if (/API key|PERMISSION_DENIED|UNAUTHENTICATED|\b40[13]\b/i.test(r)) return 'Gemini no acepta la clave. Revísala en Ajustes → Sonido y voz → «Hablar con kywai».'
  if (/Requested entity was not found|model.*not (found|supported)/i.test(r)) return 'Ese modelo de voz ya no está disponible. Elige otro en Ajustes.'
  if (/^La conexión con Gemini Live se cerró \((100[0-6]|1011)\)$/.test(r) || /internal error|UNAVAILABLE|deadline/i.test(r)) return 'Gemini Live ha cortado la conexión. Vuelve a tocar el botón de la onda.'
  return r
}
