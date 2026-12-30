// «/extension <frase>»: una extensión nueva de kywai con una sola frase («un muro de notas», «un contador de horas
// por proyecto»). Un agente hace el mod (manifiesto kywai-mod.json + un panel HTML) en la carpeta del proyecto y, al
// terminar, kywai lo instala y abre su panel en la pestaña «Mods». Sale de la idea de «Creator Mode» de DeepSeek
// Harness (MIT), vista en un reel; nada de su código está copiado aquí.
//
// Lo que hace el agente es un mod normal (mods.ts): sonidos de kywai cambiados (7 dic: «cuando me llegue un
// mensaje, que diga ajajajaj»), un panel en una caja aislada sin acceso a la app ni a internet, órdenes «/…» o colores,
// lo que pida la frase. Los hooks (órdenes del sistema) no se le piden y, si aparecen, no se ejecutan
// hasta que des permiso viéndolos, como en cualquier mod.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tapEvents } from './events'
import { MOD_SOUND_EVENTS, MOD_SOUND_MAX_SAY, type ModSoundEvent } from '@shared/extensions'
import { MANIFEST, installModFolder, listMods } from './mods'

/** Dónde deja el agente las extensiones que hace, dentro del proyecto. */
export const MOD_BUILD_DIR = 'extensiones'

export interface ModCreateRequest {
  /** Qué extensión (la frase tal cual). */
  what: string
}

/**
 * «/extension qué quieres» (también «/extensión», «/crea-extension», «/crear-extension», «/crea-mod», «/nuevo-mod»), o
 * pedido con palabras: «créame un mod para que…», «hazme un mod que…», «make me a mod that…», «crie um mod…». Con
 * palabras solo vale si dice «mod» (o «extensión de kywai»): «hazme una extensión de Chrome» es otra cosa.
 */
export function parseModCreateRequest(text: string): ModCreateRequest | null {
  const t = text.trim()
  const m = /^\/(?:extensi[oó]n|crea-?extensi[oó]n|crear-?extensi[oó]n|crea-?mod|crear-?mod|nuevo-?mod)(?=[\s:]|$)([\s\S]*)$/i.exec(t)
  const said = m ? null : /^(?:(?:oye|porfa|por favor|please)[\s,]+)?(?:cr[eé]a(?:me|nos)?|crear|haz(?:me|nos)?|hacer|quiero|necesito|me haces|programa(?:me)?|make(?: me)?|create|build(?: me)?|i want|crie|cria|fa[cç]a|quero)\s+(?:un|una|a|an|um|uma)\s+(?:nuevo\s+|nueva\s+|new\s+|novo\s+)?(?:mod|extensi[oó]n (?:de|para) kywai|kywai mod|kywai extension)\b([\s\S]*)$/i.exec(t)
  const rest = m?.[1] ?? said?.[1]
  if (rest === undefined) return null
  return { what: rest.replace(/\s+/g, ' ').replace(/^[\s,.:—–-]+/, '').trim().slice(0, 2000) }
}

/** Nombre del mod a partir de la frase, único entre los instalados («Un muro de notas» → muro-de-notas). */
export function modSlug(what: string, taken: string[] = []): string {
  const stop = new Set(['un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'a', 'an', 'the', 'quiero', 'hazme', 'haz', 'crea', 'me', 'para', 'que', 'de', 'to', 'that', 'so', 'for', 'which'])
  const words = what
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
  while (words.length > 1 && stop.has(words[0])) words.shift()
  const base = words.slice(0, 5).join('-').slice(0, 48).replace(/-+$/, '') || 'extension'
  let name = base
  for (let i = 2; taken.includes(name); i++) name = `${base}-${i}`
  return name
}

/** El encargo para el agente. */
export function modCreatePrompt(req: ModCreateRequest, input: { name: string; dir: string; lang: string; attachments: string[] }): string {
  return [
    'Crea una extensión de kywai (un «mod») a partir de esta frase, lista para usar en cuanto termines. Un mod cambia kywai en sí (la app), no a los agentes.',
    '',
    `Qué quiere el usuario: ${req.what}`,
    ...(input.attachments.length ? [`Archivos adjuntos (ideas, bocetos, audios o datos de partida): ${input.attachments.join(', ')}`] : []),
    '',
    'Un mod puede traer estas cosas. Usa solo las que pide la frase (lo normal es una o dos) y prefiere la más sencilla que lo consiga (sonido, tema o estilo antes que código):',
    `- "sounds": cambia un sonido de kywai. Cada uno es {"on": "<cuándo>", "say": "<frase que se dice en voz alta>"} o {"on": "<cuándo>", "file": "<audio del mod>"}. Cuándo: ${MOD_SOUND_EVENTS.map((e) => `"${e}" (${SOUND_HINT[e]})`).join(', ')}. "say" hasta ${MOD_SOUND_MAX_SAY} letras, escrito como se pronuncia. "file": un .mp3, .wav u .ogg de hasta 1 MB dentro de la carpeta (si el usuario adjuntó un audio, cópialo ahí; si no, mejor "say").`,
    '- "panels": una página que se abre junto al chat (pestaña «Mods»): [{"id": "principal", "title": "<título>", "file": "panel.html"}]. Solo si la frase pide algo que se ve o se usa (un muro de notas, un contador, una lista…).',
    '- "commands": órdenes del chat. Cada una es {"name": "minúsculas-con-guiones", "description": "…", "prompt": "texto que se envía, con {args} donde va lo que escribes detrás"}. No uses nombres de órdenes de kywai (video, diseno, extension, rutina, directo…).',
    '- "themes": colores de la interfaz: [{"id": "minusculas", "title": "…", "dark": true, "colors": {"bg-app": "#hex", "bg-panel": "#hex", "bg-surface": "#hex", "text-1": "#hex", "text-2": "#hex", "cyan": "#hex"}}].',
    '- "style": "estilo.css", una hoja CSS que se pone encima de toda la interfaz de kywai mientras el mod está encendido: letras, tamaños, bordes, fondos, animaciones, esconder o mover cosas. Sin internet: url() solo con data:, nada de @import. Usa selectores amplios y estables (body, button, [role=…], las variables --bg-app, --text-1, --cyan…), no nombres de clase con sufijos raros.',
    '- "script": "mod.js", código JavaScript que corre dentro de la interfaz de kywai con acceso a toda la app. Úsalo solo si lo que pide no se consigue con lo anterior (reaccionar a lo que pasa, añadir botones, cambiar textos, automatizar). El usuario tiene que darle permiso viéndolo antes de que corra. Recibe window.kywai: kywai.on(evento => …) para cada evento del motor (evento.kind: "message.upsert" con evento.message.text y evento.message.author, "task.upsert" con evento.task, "artifact.created"…; devuelve cómo dejar de escuchar), kywai.api con las funciones de la app (por ejemplo kywai.api.sendMessage({ text })), kywai.sonar("message"), kywai.decir("texto") y kywai.estilo(css) (devuelve cómo quitarlo). Un solo archivo, sin import ni dependencias, sin fetch fuera de kywai, envuelto en (() => { … })() y que no rompa nada si algo falla (try/catch).',
    '- "hooks" vacío siempre: no hagas órdenes del sistema.',
    '',
    `Hazlo en la carpeta ${input.dir}/ del proyecto:`,
    `1. ${MANIFEST}, un JSON con esta forma (quita lo que no uses, pero deja "hooks": [] y "permissions"):`,
    `   {"name": "${input.name}", "title": "<nombre corto y claro, en ${input.lang}>", "description": "<qué hace, una frase>", "version": "1.0.0",`,
    '    "sounds": [], "panels": [], "commands": [], "themes": [], "style": "estilo.css", "script": "mod.js", "hooks": [], "permissions": []}',
    `   - "name" tiene que ser "${input.name}" tal cual.`,
    '   - "permissions": vacío. Pon "chat" solo si el panel tiene que proponer un mensaje al chat. Nunca "network".',
    '2. Si lleva panel, panel.html: la extensión en sí, una sola página que funciona sola:',
    '   - Todo dentro (CSS y JS en la misma página): sin internet, sin CDN, sin fuentes de fuera, sin fetch a ningún sitio. Corre en una caja aislada de kywai sin red.',
    '   - El panel NO tiene localStorage ni cookies (corre en una caja sin origen). Para guardar (notas, listas, contadores…) usa kywai: al arrancar, window.parent.postMessage({kywai: "load"}, "*") y escucha el mensaje {kywai: "data", data} (data es lo último que guardaste, o null la primera vez); para guardar, window.parent.postMessage({kywai: "save", data: <cualquier valor JSON, hasta 2 MB>}, "*"). Guarda en cada cambio.',
    '   - Se ve en una columna estrecha (unos 360 a 480 px de ancho) y se adapta si es más ancha. Claro y oscuro con prefers-color-scheme.',
    '   - Que parezca un producto terminado, con contenido de ejemplo útil la primera vez (que se note que es de ejemplo) y botones claros. Nada de emojis como iconos.',
    '   - Si quieres el proyecto, el panel puede pedirlo con window.parent.postMessage({kywai: "context"}, "*") y escuchar {kywai: "context", project, tasks, messages}. Con el permiso "chat", window.parent.postMessage({kywai: "send", text: "…"}, "*") propone un mensaje al chat que el usuario confirma.',
    '   - Para probarlo fuera de kywai (en el navegador), si window.parent === window guarda en memoria y sigue funcionando.',
    '   - Antes de terminar, ábrelo con el navegador que tengas (agent-browser, Playwright o Chrome sin ventana) a 420 px de ancho, mira que todo funciona y que nada se corta, y arregla lo que falle.',
    '3. LEEME.md: qué hace y cómo se usa, en pocas líneas.',
    '',
    'Antes de terminar comprueba que el JSON es válido y que cada archivo que nombra está en la carpeta. Si hay mod.js, compruébalo con node --check mod.js.',
    'No instales nada en kywai tú: al terminar, kywai lo instala y lo enciende solo (si trae panel, lo abre en la pestaña «Mods»).',
    '',
    `Responde en ${input.lang}, corto: qué hace el mod y cómo se nota o se usa.`
  ].join('\n')
}

/** Qué es cada aviso, para el agente. */
const SOUND_HINT: Record<ModSoundEvent, string> = {
  message: 'llega un mensaje de un agente al chat',
  taskStart: 'empieza una tarea',
  taskComplete: 'acaba bien una tarea',
  error: 'algo falla',
  needsYou: 'hay algo nuevo en «Te necesita»',
  friendMessage: 'llega un mensaje de un amigo o de soporte',
  fileCreated: 'un agente crea un archivo',
  projectCreated: 'llega un plan con tareas',
  transfer: 'una tarea pasa a otro agente',
  callRing: 'suena una llamada entrante'
}

/** Las extensiones en marcha: id de la petición → dónde la está haciendo el agente. */
const pending = new Map<string, { projectId: string; dir: string; name: string }>()
let untap: (() => void) | null = null
let notify: (info: { projectId: string; runId: string; name?: string; title?: string; panel?: string; needsPermission?: boolean; error?: string }) => void = () => undefined

/** Apunta una extensión recién encargada: al terminar se instala. */
export function trackModBuild(runId: string, info: { projectId: string; dir: string; name: string }): void {
  pending.set(runId, info)
  if (pending.size > 100) pending.delete(pending.keys().next().value!)
}

/**
 * Al terminar la petición: instala el mod que dejó el agente (con el nombre que se le dio) y dice cuál es su panel.
 * Devuelve qué pasó (aparte para las pruebas).
 */
export function modBuildFinished(runId: string): { name: string; title: string; panel?: string; needsPermission?: boolean } | { error: string } | null {
  const info = pending.get(runId)
  if (!info) return null
  pending.delete(runId)
  const file = join(info.dir, MANIFEST)
  if (!existsSync(file)) return { error: 'missing' }
  try {
    // El nombre lo pone kywai: si el agente lo cambió, se corrige para no pisar otro mod instalado.
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
    if (raw.name !== info.name) {
      raw.name = info.name
      writeFileSync(file, JSON.stringify(raw, null, 2), 'utf8')
    }
    installModFolder(info.dir)
    const mod = listMods().find((m) => m.name === info.name)
    if (!mod) return { error: 'install' }
    return { name: mod.name, title: mod.title, ...(mod.panels[0] ? { panel: mod.panels[0].id } : {}), ...(mod.script ? { needsPermission: true } : {}) }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

/** Escucha el final de las peticiones de «/extension» (lo enciende el motor al arrancar). */
export function initModCreator(onDone: typeof notify): void {
  untap?.()
  notify = onDone
  untap = tapEvents((e) => {
    if (e.kind !== 'run.finished' || !pending.has(e.runId)) return
    const projectId = pending.get(e.runId)!.projectId
    const r = modBuildFinished(e.runId)
    if (!r) return
    notify({ projectId, runId: e.runId, ...r })
  })
}
