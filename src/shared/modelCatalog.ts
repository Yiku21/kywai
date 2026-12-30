// Datos de cada modelo según la investigación del 11-10-2026 (fuentes en docs/GUIA-MODELOS.md): velocidad,
// coste relativo y para qué conviene. El coordinador los ve en la ficha de cada agente al repartir.
import type { CliAgentSpec, Difficulty, Effort, ProviderKind } from './types'

export interface ModelFacts {
  label: string
  speed: string
  cost: string
  note?: string
}

const FACTS: Record<string, ModelFacts> = {
  // Claude (Anthropic, Artificial Analysis)
  haiku: { label: 'Haiku 5.5', speed: 'muy rápido (~170–230 t/s)', cost: 'el más barato', note: 'flojo programando como agente (Terminal-Bench 39 %)' },
  sonnet: { label: 'Sonnet 5.6', speed: 'rápido (~100 t/s)', cost: 'medio (la mitad que Opus)', note: 'casi tan bueno como Opus; en terminal incluso mejor (70,6 % frente a 66,4 %)' },
  opus: { label: 'Opus 5.6', speed: 'moderado (~80 t/s)', cost: 'alto (varias veces la cuota de Sonnet)', note: 'el mejor en interfaces (1.º en WebDev Arena) y en backend difícil' },
  fable: { label: 'Fable 5.2', speed: 'lento', cost: 'muy alto (8 $ / 40 $ por millón): en Pro se cobra aparte con créditos', note: 'el más capaz de Claude, pero Opus 5.5 rinde casi igual por mucho menos' },
  // Codex (OpenAI, Artificial Analysis)
  'gpt-6-luna': { label: 'GPT-6 Luna', speed: 'muy rápido (~140 t/s)', cost: 'muy bajo (1/20 de Sol)', note: 'flojo en terminal (13 %): solo tareas cortas y concretas' },
  // GPT-6.2 (17-11-2026; FrontierCode 2.0 en esfuerzo máximo: Astra 44,2 % a 5,97 $ por tarea, Sol 43,8 % a 1,29 $).
  'gpt-6.2-sol': { label: 'GPT-6.2 Sol', speed: 'sin medir aún en kywai', cost: 'medio (2 $ / 10 $ por millón)', note: 'casi como Astra en código por una quinta parte; primeras opiniones flojas en autonomía' },
  'gpt-6.2-astra': { label: 'GPT-6.2 Astra', speed: 'sin medir aún en kywai', cost: 'alto (8 $ / 40 $ por millón)', note: 'apenas mejora a 6.2 Sol en código y cuesta 4-5 veces más' },
  'gpt-6.1-sol': { label: 'GPT-6.1 Sol', speed: 'rápido como agente (~11 min por tarea de código)', cost: 'medio', note: 'el mejor en calidad por minuto; en xhigh iguala a Astra' },
  'gpt-6-sol': { label: 'GPT-6 Sol', speed: 'rápido', cost: 'medio', note: 'superado por GPT-6.1 Sol' },
  'gpt-6-astra': { label: 'GPT-6 Astra', speed: 'lento (~50 t/s, ~29 min por tarea)', cost: 'muy alto (5 veces la cuota de Sol)', note: 'no mejora a GPT-6.1 Sol en xhigh' },
  // Gemini (Google, Artificial Analysis)
  // Gemini 4 (datos de Google, 10-18 nov 2026; sin medir en kywai).
  'gemini-4-hydrogen': { label: 'Gemini 4 Hydrogen', speed: 'rápido (Google: 2,5 veces más que 3.8 Flash)', cost: 'bajo-medio (1,5 $ / 7,5 $ por millón); en todos los niveles de AI Studio', note: 'pensado para código diario y agentes; Terminal-Bench 4.1: 57 %' },
  'gemini-4-neon': { label: 'Gemini 4 Neon', speed: 'rápido', cost: 'medio (3 $ / 15 $ por millón); solo con clave de pago', note: 'el mejor Gemini en agentes de código (Terminal-Bench 4.1: 65 %)' },
  'gemini-4-carbon': { label: 'Gemini 4 Carbon', speed: 'sin medir', cost: 'medio hasta el 30 nov (2 $ / 10 $), luego alto (4 $ / 20 $); solo de pago', note: 'superado por Neon, que cuesta un 32 % menos por tarea' },
  'gemini-3.8-flash': { label: 'Gemini 3.8 Flash', speed: 'rápido (~128 t/s), pero muy verboso', cost: 'bajo; tiene nivel gratuito', note: 'el mejor Gemini para código y terminal' },
  'gemini-3.5-flash-lite': { label: 'Gemini 3.5 Flash-Lite', speed: 'muy rápido (~430 t/s)', cost: 'muy bajo', note: 'bueno para resúmenes, traducciones y tareas sencillas' },
  'gemini-3.1-flash-lite': { label: 'Gemini 3.1 Flash-Lite', speed: 'muy rápido (~345 t/s)', cost: 'muy bajo', note: 'flojo programando: mejor 3.5 Flash-Lite' },
  'gemini-3.1-pro-preview': { label: 'Gemini 3.1 Pro', speed: 'tarda en empezar (~24 s)', cost: 'medio; solo con clave de pago', note: 'el mejor leyendo documentos larguísimos e investigando' },
  // Muse Code (Meta): sin mediciones propias todavía; datos de su documentación.
  'muse-spark-1.3': { label: 'Muse Spark 1.3', speed: 'sin medir aún', cost: 'suscripción de Muse Code (límites cada 5 h); gasta menos tokens que 1.2', note: 'contexto de 1 millón de tokens; lee imágenes, PDFs y vídeo; trabajo largo de código y varios pasos' },
  'muse-spark-1.2': { label: 'Muse Spark 1.2', speed: 'sin medir aún', cost: 'suscripción de Muse Code', note: 'pensado para código; superado por Spark 1.3' },
  'muse-spark-1.1': { label: 'Muse Spark 1.1', speed: 'sin medir aún', cost: 'suscripción de Muse Code', note: 'el más antiguo: mejor Spark 1.3' },
  // DeepSeek por API (datos de su documentación, 19-11-2026): «deepseek-flash» es DeepSeek-V4.1-Flash (MIT).
  'deepseek-flash': { label: 'DeepSeek-V4.1-Flash', speed: 'rápido; contexto de 1 millón de tokens', cost: 'muy bajo (0,15–0,30 $ por millón de tokens de entrada; la mitad fuera de hora punta)', note: 'piensa por defecto y lee imágenes; bueno para tareas concretas de código a poco coste' },
  // Locales (medidos en un Mac mini M4 de 16 GB)
  'google/gemma-4-e4b': { label: 'Gemma 4 E4B', speed: '~34 t/s en un Mac mini M4', cost: 'gratis', note: 'solo formatear, extraer y resúmenes cortos' },
  'google/gemma-4-12b-qat': { label: 'Gemma 4 12B', speed: '~12–18 t/s en un Mac mini M4', cost: 'gratis', note: 'algo más capaz que E4B, pero lento' },
  'qwen3:14b': { label: 'Qwen3 14B', speed: '~12 t/s en un Mac mini M4', cost: 'gratis', note: 'lento: solo tareas cortas' },
  // Qwen3.8 27B (Alibaba, Apache 2.0, 7-11-2026): sin medir; en q4 ocupa ~17 GB, así que no cabe en un Mac de 16 GB.
  'qwen3.8': { label: 'Qwen3.8 27B', speed: 'sin medir aún; necesita un equipo con 32 GB o más', cost: 'gratis', note: 'el modelo local más capaz que cabe en un equipo de casa: código y tareas de varios pasos' },
  // LFM3 de Liquid AI (licencia LFM Open 1.0): sin medir en el Mac mini todavía; datos de su ficha.
  lfm3: { label: 'LFM3 1.7B', speed: 'muy rápido (1,1 GB, pensado para el portátil); sin medir aún', cost: 'gratis', note: 'para hablar (modo local de la voz), resúmenes y respuestas cortas; no para programar' }
}

/** Datos conocidos de un modelo (por su nombre o alias en el CLI). */
export function modelFacts(model: string | undefined): ModelFacts | undefined {
  if (!model) return undefined
  const m = model.toLowerCase()
  // Una versión fijada («claude-opus-5-6») se comporta como su familia, pero se nombra con su número.
  const claude = /^claude-(haiku|sonnet|opus|fable)-(5)(?:[-.](\d{1,2}))?$/.exec(m)
  if (claude) {
    const family = FACTS[claude[1]]
    return { ...family, label: `${claude[1][0].toUpperCase()}${claude[1].slice(1)} ${claude[2]}${claude[3] ? `.${claude[3]}` : ''}` }
  }
  return FACTS[m] ?? Object.entries(FACTS).find(([k]) => m.startsWith(k) || m.includes(`/${k}`))?.[1]
}

/** Hasta cuántos caracteres un mensaje directo sin adjuntos cuenta como charla corta (un saludo, una pregunta suelta). */
export const SHORT_CHAT_CHARS = 80

/** ¿Es un mensaje directo corto y sin adjuntos? Va con esfuerzo bajo y sin las apps conectadas salvo que las nombre. */
export function isShortChat(text: string, attachments = 0): boolean {
  const n = text.trim().length
  return attachments === 0 && n > 0 && n <= SHORT_CHAT_CHARS
}

/**
 * Coordinadores lentos: Hermes con un modelo grande (Opus) tardaba 18 s de mediana en planificar y hasta 35 s en los
 * últimos días (CSV de consumo, 28 nov 2026); el Agente kywai, Haiku o Codex, de 3 a 6 s.
 */
export const isSlowCoordinator = (a: { provider: ProviderKind }): boolean => a.provider === 'hermes'

/** De los coordinadores posibles, el primero que no es lento; si todos lo son, el primero. */
export function pickFastCoordinator<T extends { provider: ProviderKind }>(list: T[]): T | undefined {
  return list.find((a) => !isSlowCoordinator(a)) ?? list[0]
}

/**
 * Esfuerzo de razonamiento por dificultad (Claude Code, Codex y Muse Code; Gemini no lo deja cambiar por tarea).
 * La calidad manda sobre la velocidad: lo normal va con esfuerzo alto, lo fácil con medio y lo difícil con alto
 * (Claude) o muy alto (Codex). También se planifica con «high» (es la decisión que condiciona todo lo demás).
 * Medido: el mismo encargo con Opus tardó 16/22/33/79 min en low/medium/high/max; «max» sigue sin compensar
 * (minutos solo para empezar y poca mejora), así que nunca se usa.
 */
export function effortFor(
  who: ProviderKind | { provider: ProviderKind; cli?: Pick<CliAgentSpec, 'effortArgs'> },
  difficulty: Difficulty,
  opts: { visual?: boolean; shortChat?: boolean; /** Programar (shared/programar.ts): lo fácil no baja a «medium» en Gemini ni en el catálogo. */ programming?: boolean } = {}
): Effort | undefined {
  const provider = typeof who === 'string' ? who : who.provider
  // Un mensaje directo corto («hola», una pregunta suelta) no pide razonar a fondo: con «high» Codex tardaba 5 s en
  // saludar (28 nov 2026). Lo largo, con adjuntos o encargado a otro agente sigue como siempre.
  if (opts.shortChat && (provider === 'claude' || provider === 'codex' || provider === 'muse')) return 'low'
  // Gemini CLI razona al máximo («thinkingLevel: HIGH») con todos los Gemini 3, también el Flash: un «hola» tardaba
  // hasta 20 s (3 dic 2026). La charla corta va con poco razonamiento; lo fácil o visual, con el medio; el resto
  // como siempre (sin indicar = alto). gemini.ts lo pasa con un alias de modelo en sus ajustes.
  // Hermes trae «medium» en su configuración: en la charla corta, «--reasoning low» (con Haiku eran 7 s por un saludo).
  if (provider === 'hermes') return opts.shortChat ? 'low' : undefined
  // Programar razona como antes de 1.210.0 (sin indicar = alto), aunque sea fácil (3 dic 2026).
  if (provider === 'gemini') return opts.shortChat ? 'low' : opts.visual || (difficulty === 'easy' && !opts.programming) ? 'medium' : undefined
  // Agentes de catálogo que dicen cómo recibir el esfuerzo (OpenClaw con --thinking): como Claude.
  if (provider === 'cli') {
    if (typeof who === 'string' || !who.cli?.effortArgs?.length) return undefined
    if (opts.shortChat) return 'low'
    return opts.visual || (difficulty === 'easy' && !opts.programming) ? 'medium' : 'high'
  }
  // Imágenes y piezas visuales (un mapa, un póster, un logo): medido el 8 nov, Opus con «high» pasó 4,4 min pensando
  // en silencio para un mapa que fuera de kywai salía en 3,5 min. Ahí manda el ojo, no el razonamiento: «medium».
  if (opts.visual && (provider === 'claude' || provider === 'codex' || provider === 'muse')) return 'medium'
  if (provider === 'claude') return difficulty === 'easy' ? 'medium' : 'high'
  if (provider === 'codex') return difficulty === 'easy' ? 'medium' : difficulty === 'hard' ? 'xhigh' : 'high'
  // Muse Code usa «high» por defecto; lo fácil con «medium» ahorra su pequeña cuota.
  if (provider === 'muse') return difficulty === 'easy' ? 'medium' : 'high'
  return undefined
}

/**
 * Tarea cuyo entregable es una pieza visual (imagen, ilustración, póster, logo, icono, mapa visual, infografía,
 * diagrama, portada, banner…), no una web, una app o código. Manda el título; la descripción solo si el título no
 * dice nada (en ella suelen salir «script» o «SVG» como forma de hacerlo).
 */
export function isVisualTask(title: string, description = ''): boolean {
  const code = /\b(web|landing|app|aplicaci[oó]n|interfaz|p[aá]gina|componente|pantalla|api|servidor|juego)\b/
  const visual =
    /\b(imagen|im[aá]genes|ilustraci[oó]n|p[oó]ster|cartel|logo|logotipo|icono|iconos|mapa visual|infograf[ií]a|diagrama|portada|banner|miniatura|fondo de pantalla|image|illustration|poster|icon|infographic|diagram|cover)\b/
  const t = title.toLowerCase()
  if (code.test(t)) return false
  if (visual.test(t)) return true
  const d = description.toLowerCase()
  return !code.test(d) && visual.test(d)
}

/** Esfuerzo con el que se planifica: el plan decide quién hace qué y cómo se reparte, así que va con el alto. */
export function planEffortFor(who: Parameters<typeof effortFor>[0]): Effort | undefined {
  return effortFor(who, 'medium')
}

export const EFFORT_LABEL: Record<Effort, string> = { low: 'esfuerzo bajo', medium: 'esfuerzo medio', high: 'esfuerzo alto', xhigh: 'esfuerzo muy alto' }
