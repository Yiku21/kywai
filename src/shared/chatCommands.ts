// Las órdenes «/…» del chat, para la lista que sale al escribir «/» (cada una con lo que hace a la derecha).
// La usan el cuadro de texto del escritorio y la web (Composer.tsx). Órbita tiene su copia en Kotlin
// (android/.../orbita/ChatCommands.kt): si se añade o cambia una orden, cambiarla en los dos sitios.
// Quien la ejecuta: «/nuevo», «/uso», «/model», «/recuerda», «/rutina» y «/secreto» el propio cuadro de texto (y el motor si llegan
// como mensaje: src/main/orchestrator.ts); «/directo» src/shared/directMessage.ts; las plantillas src/shared/templates.ts;
// las de los mods src/main/mods.ts.
import { t } from './i18n'
import type { MemoryInput, MemoryKind } from './types'

export interface ChatCommand {
  /** Lo que se escribe detrás de «/» (el nombre que se enseña). */
  name: string
  /** Otras formas que también valen («/usage» es «/uso»). */
  aliases: string[]
  /** Lo que va detrás, como pista («tema»). Sin él, la orden hace su trabajo nada más elegirla. */
  args?: string
  /** Una frase corta: lo que hace (en español; se traduce al enseñarla). */
  description: string
  /** Su icono en la lista (de línea, como los de la app): el escritorio y Órbita lo dibujan cada uno con el suyo. */
  icon: CommandIcon
}

/** Los iconos de la lista del «/». */
export type CommandIcon = 'video' | 'series' | 'learn' | 'publish' | 'routine' | 'direct' | 'memory' | 'model' | 'usage' | 'new' | 'template' | 'mod' | 'sprite' | 'radar' | 'council' | 'secret' | 'slides' | 'watch' | 'design' | 'manual' | 'sound' | 'print3d'

/** Las órdenes de kywai, en el orden en que salen. */
export const BUILTIN_COMMANDS: readonly ChatCommand[] = [
  { name: 'sprite', aliases: ['sprites', 'pixelart'], args: '[64px] [8 direcciones] personaje', description: 'Un personaje en pixel art para tu juego: hoja de sprites animada en 4 u 8 direcciones (de una descripción, una imagen o un modelo 3D)', icon: 'sprite' },
  { name: 'imprimir3d', aliases: ['imprimir-3d', 'pieza3d', 'print3d', 'stl'], args: '[80 mm] [PETG] pieza o foto adjunta', description: 'Una pieza para imprimir en 3D de una foto, un boceto o una descripción: modelo CAD con medidas exactas, STL y 3MF, vista previa y cómo imprimirla', icon: 'print3d' },
  { name: 'presentacion', aliases: ['presentación', 'presentaciones', 'ppt', 'pptx', 'diapositivas', 'slides', 'deck'], args: '[rápida] [10 diapositivas] tema o documento adjunto', description: 'Una presentación de PowerPoint de verdad, editable, con gráficos y notas, a partir de un tema, un documento o tu plantilla', icon: 'slides' },
  { name: 'diseno', aliases: ['diseño', 'disena', 'diseña', 'design', 'prototipo', 'maqueta', 'landing'], args: '[móvil] qué quieres', description: 'Un diseño de verdad (web, landing, pantalla de app o panel) en HTML que se abre en la vista previa; con Open Design si lo tienes', icon: 'design' },
  { name: 'juego', aliases: ['game', 'videojuego', 'minijuego'], args: '[móvil] de qué va', description: 'Un juego pequeño y original que se juega en el navegador; el agente lo prueba jugando antes de dártelo y se abre en la vista previa', icon: 'sprite' },
  { name: 'manual', aliases: ['manuales', 'tutorial', 'paso-a-paso', 'guia-paso-a-paso'], args: 'primer paso · fin', description: 'Graba un manual paso a paso: le dices qué hacer (escrito o por voz), kywai lo hace en su navegador, captura cada paso marcando dónde pulsar y al final te da el documento', icon: 'manual' },
  { name: 'extension', aliases: ['extensión', 'crea-extension', 'crear-extension', 'crea-mod', 'crear-mod', 'nuevo-mod'], args: 'qué quieres', description: 'Una extensión nueva para kywai con una sola frase («un muro de notas»): un agente la hace, se instala y se abre en la pestaña «Mods»', icon: 'mod' },
  { name: 'arreglar', aliases: ['arregla', 'arreglo', 'fix'], args: 'fallo o enlace · vigilar dueño/repo', description: 'Un agente reproduce el fallo con una prueba, lo arregla y abre un pull request en borrador; con «vigilar» arregla solo las incidencias nuevas de un repositorio', icon: 'watch' },
  { name: 'seguridad', aliases: ['auditoria', 'auditoría', 'security', 'audit'], args: 'qué mirar', description: 'Auditoría de seguridad del proyecto: un agente busca fallos y otro de otra familia intenta desmontar cada uno; te da confirmados, por validar y descartados', icon: 'watch' },
  { name: 'vigilar', aliases: ['vigila', 'vigilancia', 'watch'], args: 'web [cada 6 horas] avísame si…', description: 'Vigila una página y te avisa en «Te necesita» cuando cambia lo que te importa: un precio, el stock, una versión nueva', icon: 'watch' },
  { name: 'consejo', aliases: ['panel', 'mezcla', 'mixture'], args: '[3] pregunta', description: 'La misma pregunta a varios agentes a la vez; uno junta lo mejor y te dice en qué coinciden y en qué no', icon: 'council' },
  { name: 'explorar', aliases: ['explora', 'explore'], args: '[2-3] encargo difícil', description: 'Varios agentes hacen el mismo encargo a la vez, cada uno en su copia; kywai pasa las pruebas y solo se queda con el que gana', icon: 'council' },
  { name: 'plan', aliases: ['planea', 'planificar'], args: 'encargo', description: 'Enseña el plan y espera tu visto bueno antes de empezar, aunque tengas desactivado «Pedir mi visto bueno a cada plan»', icon: 'manual' },
  { name: 'meta', aliases: ['objetivo', 'goal'], args: 'objetivo', description: 'Fija un objetivo con criterios de aceptación y trabaja hasta que se cumplan, con revisión; la respuesta final los repasa uno a uno', icon: 'watch' },
  { name: 'permisos', aliases: ['permiso', 'permissions', 'access'], args: 'completo · preguntar · proyecto · general', description: 'Cambia los permisos de los agentes solo en este proyecto (completo, preguntar o solo la carpeta) o vuelve al ajuste general', icon: 'secret' },
  { name: 'paquete', aliases: ['paquetes', 'package', 'pack'], args: 'archivo.md o enlace de GitHub', description: 'Instala un equipo escrito en un archivo Markdown: cada rol como plantilla con su orden y cada rutina apagada, tras enseñarte lo que crea', icon: 'template' },
  { name: 'aprende', aliases: ['aprender', 'learn'], args: 'enlace, documento, imagen, vídeo o texto', description: 'Aprende de un enlace, un documento, una imagen, un vídeo o un texto y lo convierte en una habilidad o en notas de memoria', icon: 'learn' },
  { name: 'guardar-habilidad', aliases: ['guardar-como-habilidad', 'chat-a-habilidad', 'save-skill'], args: '[qué guardar]', description: 'Convierte este chat en una habilidad que el equipo puede repetir; la revisas en Memoria antes de que valga', icon: 'learn' },
  { name: 'repasar-habilidades', aliases: ['mejorar-habilidades', 'pulir-habilidades', 'repaso-habilidades'], args: '[nota]', description: 'Mejora las habilidades que dieron problemas esta semana (cada domingo de madrugada)', icon: 'learn' },
  { name: 'exportar-entrenamiento', aliases: ['datos-entrenamiento', 'entrenamiento'], description: 'Junta tus respuestas valoradas con 👍 y 👎, sin datos personales, para ajustar el Agente kywai en Colab (no sale nada del equipo)', icon: 'learn' },
  { name: 'rutina', aliases: ['rutinas', 'routine'], args: 'cuándo: qué', description: 'Programa una tarea a una hora o que se repita', icon: 'routine' },
  { name: 'directo', aliases: ['direct', 'dm'], args: 'Agente mensaje', description: 'Habla con un agente sin pasar por el coordinador', icon: 'direct' },
  { name: 'secreto', aliases: ['secretos', 'secret', 'secrets'], args: 'NOMBRE valor', description: 'Guarda una clave, token o contraseña en Secretos: los agentes la usan sin verla y el mensaje no llega a nadie', icon: 'secret' },
  { name: 'recuerda', aliases: ['recordar', 'memoria', 'remember'], args: 'texto', description: 'Guarda un dato en la memoria del proyecto', icon: 'memory' },
  { name: 'probar', aliases: ['prueba', 'probar-agentes', 'ping'], description: 'Prueba a la vez a cada agente y te dice cuáles responden, cuánto tardan y qué falla', icon: 'usage' },
  { name: 'puedo', aliases: ['puedes', 'se-puede', 'capacidades', 'can'], description: 'Te dice qué puede hacer kywai en este equipo ahora mismo: voz, manejar apps, modelos locales y lo que falta instalar', icon: 'usage' },
  { name: 'equipos', aliases: ['devices'], description: 'Los equipos conectados a kywai cloud: qué hace cada uno y cuánto tarda', icon: 'usage' },
  { name: 'instalar', aliases: ['install'], args: 'programa [en equipo]', description: 'Instala en tu equipo un programa que kywai sabe usar (Blender, Krita, Audacity…) para tus tareas', icon: 'usage' },
  { name: 'acelerar', aliases: ['acelera', 'acelerar-con-rust', 'speedup', 'faster'], args: 'programa o carpeta [cómo lo ejecutas]', description: 'Un agente acelera un programa tuyo con Rust: mide dónde se va el tiempo, porta solo las funciones lentas y las activa únicamente si dan las mismas respuestas; pide tu sí antes de instalar', icon: 'usage' },
  { name: 'ordenar-app', aliases: ['ordenar', 'ordenar-codigo', 'arquitectura', 'architecture', 'improve-codebase-architecture'], args: 'carpeta o módulo [qué te duele]', description: 'Un agente mira tu código y te da un informe con las 3 mejoras que más lo ordenarían, con el antes y el después de cada una; no cambia nada hasta que tú elijas', icon: 'usage' },
  { name: 'model', aliases: ['modelo', 'models', 'modelos'], description: 'Cambia el modelo de Hermes', icon: 'model' },
  { name: 'uso', aliases: ['usage', 'cuotas', 'cuota', 'quota', 'quotas', 'limits', 'limit'], description: 'Mira cuánta cuota le queda a cada agente', icon: 'usage' },
  { name: 'nuevo', aliases: ['new', 'clear', 'limpiar'], description: 'Empieza un chat nuevo en este proyecto', icon: 'new' }
]

/**
 * «/presentacion …», «/arreglar …»: el texto empieza con una orden de kywai (para que el chat la pueda dejar en el cuadro de
 * texto con un toque cuando un agente la sugiere entre comillas). «/rutina» y «/directo» también valen.
 */
export function isKywaiCommand(text: string): boolean {
  const m = /^\/([a-z][a-z-]*)(?=\s|$)/i.exec(text)
  if (!m || text.length > 2000) return false
  const name = m[1].toLowerCase()
  return BUILTIN_COMMANDS.some((c) => c.name === name || c.aliases.includes(name))
}

/**
 * «/presentacion», «/seguridad», «/juego»…: el texto es una orden de kywai que hace trabajar a un agente. Es lo que hace que sus
 * mensajes salgan firmados «kywai · con Claude» y no solo «Claude». «/directo» no cuenta: ahí tú eliges al agente.
 */
export function isKywaiOrder(text: string): boolean {
  const t = text.trim()
  if (!isKywaiCommand(t)) return false
  const name = /^\/([a-z][a-z-]*)/i.exec(t)![1].toLowerCase()
  const direct = BUILTIN_COMMANDS.find((c) => c.name === 'directo')
  return !direct || (direct.name !== name && !direct.aliases.includes(name))
}

/** Una fila de la lista del «/». */
export interface CommandSuggestion {
  /** Único en la lista (para React). */
  key: string
  kind: 'builtin' | 'template' | 'mod'
  /** Lo que se escribe detrás de «/». */
  command: string
  /** Pista de lo que va detrás («tema»). */
  args?: string
  /** Lo que hace, ya traducido. */
  description: string
  /** Su icono (de línea, el mismo estilo para todas). */
  icon: CommandIcon
  /** Hace su trabajo nada más elegirla (no lleva nada detrás). */
  runs: boolean
  /** La plantilla, si es una. */
  templateId?: string
}

export interface CommandSources {
  /** Las plantillas que valen en este proyecto (templatesFor). */
  templates?: Array<{ id: string; command: string; name: string; icon?: string }>
  /** Las órdenes de los mods encendidos. */
  mods?: Array<{ name: string; description: string; mod: string }>
}

/**
 * Lo primero de la lista del «/»: arreglar un fallo y la auditoría de seguridad, lo que más usa quien programa (kywai es
 * para desarrolladores). El resto sigue en el orden de BUILTIN_COMMANDS y nada se esconde: juegos, apps, código, 3D…
 * Órbita tiene la misma lista en ChatCommands.kt (PRIMER_PLANO).
 */
export const PRIMER_PLANO: readonly string[] = ['arreglar', 'seguridad']

const ORDERED: readonly ChatCommand[] = [
  ...PRIMER_PLANO.map((n) => BUILTIN_COMMANDS.find((c) => c.name === n)).filter((c): c is ChatCommand => !!c),
  ...BUILTIN_COMMANDS.filter((c) => !PRIMER_PLANO.includes(c.name))
]

/** Todas las órdenes de kywai en el orden en que se enseñan: primero arreglar y seguridad, luego el resto de BUILTIN_COMMANDS. */
export function visibleCommands(): readonly ChatCommand[] {
  return ORDERED
}

/** El nombre de la orden que encaja con lo escrito: el suyo, o el alias que se está escribiendo. */
function matchName(c: ChatCommand, q: string): string | null {
  if (c.name.startsWith(q)) return c.name
  return c.aliases.find((a) => a.startsWith(q)) ?? null
}

/**
 * Todas las órdenes que empiezan por lo escrito (sin la «/»): primero las de PRIMER_PLANO (arreglar y seguridad), luego tus plantillas
 * y luego las de los mods. Una plantilla o un mod con el nombre de una orden de kywai no sale (manda la de kywai).
 */
export function commandSuggestions(query: string, src: CommandSources = {}): CommandSuggestion[] {
  const q = query.toLowerCase()
  const out: CommandSuggestion[] = []
  const taken = new Set<string>()
  for (const c of ORDERED) {
    for (const k of [c.name, ...c.aliases]) taken.add(k)
    const name = matchName(c, q)
    if (!name) continue
    out.push({ key: `b:${c.name}`, kind: 'builtin', command: name, ...(c.args ? { args: t(c.args) } : {}), description: t(c.description), icon: c.icon, runs: !c.args })
  }
  for (const tpl of src.templates ?? []) {
    if (!tpl.command || taken.has(tpl.command) || !tpl.command.startsWith(q)) continue
    taken.add(tpl.command)
    out.push({ key: `t:${tpl.id}`, kind: 'template', command: tpl.command, description: tpl.name, icon: 'template', runs: false, templateId: tpl.id })
  }
  for (const m of src.mods ?? []) {
    if (taken.has(m.name) || !m.name.startsWith(q)) continue
    taken.add(m.name)
    out.push({ key: `m:${m.mod}:${m.name}`, kind: 'mod', command: m.name, description: m.description || t('Orden del mod «{mod}»', { mod: m.mod }), icon: 'mod', runs: false })
  }
  return out
}

/** «/recuerda texto»: va a la memoria del proyecto (confirmado), no a los agentes. */
export const REMEMBER_COMMAND = /^\/(recuerda|recordar|memoria|remember)\s+([\s\S]+)$/i

/** Lo que se anota con «/recuerda …». Admite «decisión: …», «pendiente: …», «preferencia: …», «hecho: …», «descartado: …». */
export function rememberInput(raw: string): MemoryInput {
  const m = /^(decisi[oó]n|hecho|dato|preferencia|pendiente|descartado)\s*:\s*([\s\S]+)$/i.exec(raw.trim())
  if (!m) return { kind: 'fact', text: raw.trim() }
  const w = m[1].toLowerCase()
  const kind: MemoryKind = w.startsWith('decisi') ? 'decision' : w.startsWith('pref') ? 'preference' : w === 'pendiente' ? 'pending' : w === 'descartado' ? 'ruled_out' : 'fact'
  return { kind, text: m[2].trim() }
}

/** «/secreto», «/secretos», «/secret»: la orden de guardar un secreto del proyecto. */
export const SECRET_COMMAND = /^\/(secreto|secretos|secret|secrets)(?=\s|$)/i

/**
 * «/secreto GHL_PIT pit-…», «/secreto GHL_PIT = pit-…» o «/secreto GHL_PIT: pit-…» → nombre y valor. Sola, null
 * (se abre la pestaña Secretos). El valor puede llevar espacios o varias líneas (un JSON de credenciales).
 */
export function parseSecretCommand(text: string): { name: string; value: string } | { error: string } | null {
  const m = SECRET_COMMAND.exec(text.trim())
  if (!m) return null
  const rest = text.trim().slice(m[0].length).trim()
  if (!rest) return null
  const parts = /^([A-Za-z][\w-]*)\s*(?:[:=]\s*|\s+)([\s\S]+)$/.exec(rest)
  if (!parts) return { error: t('Escribe el nombre y el valor: /secreto GHL_PIT pit-xxxx') }
  return { name: parts[1].toUpperCase().replace(/-/g, '_'), value: parts[2].trim() }
}
