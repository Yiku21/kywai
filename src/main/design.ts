// «/diseno»: un diseño de verdad (una web, una landing, una pantalla de app, un panel de datos) como página HTML que se
// abre en la vista previa del chat, a partir de lo que pides o de lo que adjuntas (un boceto, una captura, un texto).
//
// Sale de un reel con Open Design (github.com/nexu-io/open-design, Apache-2.0): un estudio de diseño local que usa los
// mismos agentes que kywai (Claude, Codex, OpenCode, Hermes…) con sistemas de diseño y plugins, y les da un servidor
// MCP. kywai no lo instala (es una app de escritorio o un Docker con su propio servidor en 127.0.0.1:7456): si el
// agente lo encuentra en el equipo, se conecta a él con «od mcp install <programa>» y lo usa; si no, hace el diseño
// él mismo con las mismas reglas. Nada del código de Open Design está copiado aquí.
// La orden va directa a un agente (sendDirect en orchestrator.ts) con el encargo que arma designPrompt.

/** Donde escucha Open Design (su Docker y su app de escritorio). */
export const OPEN_DESIGN_DAEMON = 'http://127.0.0.1:7456'

export interface DesignRequest {
  /** Qué diseño (puede estar vacío si se adjunta un boceto o una captura). */
  what: string
  /** «móvil»: pensado primero para el teléfono (390 px de ancho). */
  mobile: boolean
}

/** «/diseno [móvil] qué quieres» (también «/diseño», «/disena», «/design», «/prototipo», «/maqueta», «/landing»). */
export function parseDesignRequest(text: string): DesignRequest | null {
  const m = /^\/(?:dise[nñ]o|dise[nñ]a|design|prototipo|maqueta|landing)(?=\s|$)([\s\S]*)$/i.exec(text.trim())
  if (!m) return null
  let what = m[1].trim().slice(0, 4000)
  let mobile = false
  const mob = /(^|\s)(m[oó]vil|mobile|para\s+m[oó]vil|app\s+m[oó]vil)(?=\s|$|[,.:])/i
  if (mob.test(what)) {
    mobile = true
    what = what.replace(mob, ' ')
  }
  what = what.replace(/\s+/g, ' ').replace(/^[\s,.:—–-]+/, '').trim()
  return { what, mobile }
}

/** Carpeta del diseño a partir de lo pedido («Landing de mi cafetería» → landing-de-mi-cafeteria). */
export function designSlug(what: string): string {
  const s = what
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .slice(0, 6)
    .join('-')
  return s || 'diseno'
}

/** El encargo para el agente. */
export function designPrompt(req: DesignRequest, input: { attachments: string[]; lang: string; stamp: string }): string {
  const name = designSlug(req.what || input.attachments[0]?.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || '')
  const dir = `diseno/${name}-${input.stamp}`
  return [
    'Haz un diseño de verdad, listo para enseñar: una página HTML que se vea como el producto terminado, no un boceto.',
    '',
    req.what ? `Qué diseño: ${req.what}` : 'Qué diseño: lo que hay en los archivos adjuntos.',
    ...(input.attachments.length
      ? [`Archivos adjuntos (bocetos, capturas, textos o marca de partida; si es una captura de otra web, úsala para entender la estructura, no para copiar su marca): ${input.attachments.join(', ')}`]
      : []),
    `Pantalla: ${req.mobile ? 'primero el móvil (390 px de ancho), que también se vea bien en ordenador' : 'ordenador (1440 px de ancho), que también se vea bien en el móvil'}.`,
    '',
    '1. Open Design, si está en este equipo (estudio de diseño local, Apache-2.0):',
    `   - Mira si responde: curl -s -o /dev/null -w "%{http_code}" ${OPEN_DESIGN_DAEMON}/ (o si su programa «od» contesta a «od project list --json»; ojo, en Mac «od» también es una orden del sistema que no tiene nada que ver).`,
    '   - Si está y aún no tienes sus herramientas MCP, conéctate una vez con «od mcp install <tu programa>» (claude, codex, opencode, hermes, kimi, cursor…; con --print enseña antes qué va a tocar). Si pide reiniciar tu programa para cargarlas, sigue con su CLI.',
    '   - Elige con «od skills list --json» y «od plugin list --json» el sistema de diseño o el plugin que mejor encaje con el encargo, úsalo, y copia el resultado (od files read <proyecto> <archivo>) a la carpeta de abajo.',
    '   - Si no está, no lo instales ni lo pidas: hazlo tú con las reglas de abajo y, al final, menciona en una línea que con Open Design (open-design.ai) salen diseños con sistemas de diseño completos.',
    '',
    '2. El diseño:',
    '   - Un solo index.html que se abre sin servidor: CSS y JS dentro; fuera solo fuentes de Google Fonts. Imágenes como archivos al lado o SVG; nada enlazado a webs de otros.',
    '   - Contenido real y concreto para el tema (nunca «lorem ipsum»). Si un dato es de ejemplo, que se note.',
    '   - Una dirección visual propia para este tema (paleta, letra y composición elegidas a propósito, no la plantilla de siempre).',
    '   - Que no tenga «cara de IA». Fuera: degradados morados, brillos radiales de fondo, texto con degradado, insignias y etiquetas de adorno, emojis como iconos y más de 2 botones de acción por pantalla.',
    '   - Dentro: letra legible (16 px o más en el texto), primero lo que gana quien lo usa y luego cómo funciona, textos concretos con datos reales (nada de «potencia tu negocio»), un solo color de acento, espaciado en múltiplos de 4 px, jerarquía clara (un titular, un subtítulo, el resto en calma), una cosa principal por pantalla, el mismo radio de esquinas en todo, cristal o transparencias solo donde ayudan, tarjetas que se leen de un vistazo, señales claras de lo que se puede pulsar (cursor, hover, foco) e imágenes o ilustraciones de calidad, nunca de relleno.',
    '   - Claro y oscuro (prefers-color-scheme), adaptable al ancho, foco visible al usar el teclado, contraste legible y respeto a «reducir movimiento». Si tienes las habilidades «principios-ux-animacion», «animaciones-que-se-sienten-bien» o «Impeccable», síguelas; para que cargue rápido, «rendimiento-apps».',
    '   - Si lo que piden es una presentación de diapositivas, no la hagas aquí: di que use «/presentacion». Si es un vídeo, di que kywai ya no los crea.',
    `   - Todo en ${dir}/ dentro del proyecto: index.html, NOTAS.md (las decisiones de diseño y qué es de ejemplo) y portada.png, una captura del diseño a ${req.mobile ? '390×844' : '1440×900'} hecha con el navegador que tengas (agent-browser, Playwright o Chrome sin ventana).`,
    '   - Antes de terminar, mira esa captura: nada cortado, nada que se salga, texto legible en los dos modos. Repasa también las dos listas de arriba («fuera» y «dentro») punto por punto. Arregla lo que falle.',
    '',
    `Responde en ${input.lang}, corto: qué hiciste, las 3 decisiones de diseño más importantes, si usaste Open Design y la ruta del index.html. No lo publiques ni lo mandes a nadie.`
  ].join('\n')
}
