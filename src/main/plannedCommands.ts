/**
 * Rutas fijas: las órdenes de kywai que quien coordina puede lanzar él desde su plan cuando el usuario las pide con
 * sus palabras («hazme una portada», «pásalo al inglés», «¿de qué hago vídeos?»), en vez de decirle que la escriba.
 *
 * Solo las que crean algo dentro del proyecto: ninguna que publique fuera, cambie código, deje algo programado, gaste
 * una clave de pago o necesite ir paso a paso con el usuario. El vídeo tiene su acción propia ("video").
 *
 * Cada orden lleva aquí todo lo que quien coordina tiene que saber de ella: cuándo viene a cuento, cómo se escribe y
 * qué le hace falta para poder lanzarse. Para añadir una: su ficha aquí y cuándo está completa en
 * `plannedCommandReady` (orchestrator.ts), que usa las mismas reglas con las que luego se lanza.
 */
export interface PlannedCommand {
  /** El nombre de la orden en BUILTIN_COMMANDS (chatCommands.ts). */
  name: string
  /** En pocas palabras, para la lista corta del encargo cuando no se está hablando de ella. */
  short: string
  /** De qué se tiene que estar hablando para explicársela entera (se mira en los últimos mensajes y los adjuntos). */
  about: RegExp
  /** Cómo se escribe y qué hace: su frase en el encargo del plan. */
  usage: string
  /** Lo que tiene que llevar para poder lanzarse; '' si vale siempre. Se le dice cuando llega incompleta. */
  needs: string
}


export const PLANNED: readonly PlannedCommand[] = [
  {
    name: 'presentacion',
    short: 'una presentación',
    about: /presentaci|diapositiva|power ?point|pptx|slides|\bdeck\b/i,
    usage: '«/presentacion [rápida] [N diapositivas] [vertical] <tema>»: un PowerPoint editable de un tema o del documento adjunto.',
    needs: 'el tema o un documento adjunto'
  },
  {
    name: 'diseno',
    short: 'un diseño de web o de pantalla',
    about: /dise[ñn]|prototipo|maqueta|landing|mockup|pantalla/i,
    usage: '«/diseno [móvil] <qué quiere>»: un diseño de verdad en HTML (una web, una landing, una pantalla de app, un panel) de lo que pide o del boceto o la captura adjunta. Es para diseñar algo nuevo: cambiar una web o una app que ya existe en el proyecto sigue siendo una tarea.',
    needs: 'qué diseñar, o un boceto o una captura adjunta'
  },
  {
    name: 'juego',
    short: 'un juego',
    about: /\bjuego|videojuego|minijuego|\bgame\b|jugable/i,
    usage: '«/juego [móvil] <de qué va>»: un juego pequeño y original que se juega en el navegador (un solo index.html con su diseño, sonidos y portada), que el agente prueba jugando antes de entregarlo y que se abre en la vista previa. Para un personaje en pixel art suelto es «/sprite».',
    needs: 'de qué va el juego, o un boceto adjunto'
  },
  {
    name: 'sprite',
    short: 'un personaje en pixel art',
    about: /sprite|pixel|videojuego|juego/i,
    usage: '«/sprite [64px] [8 direcciones] [caminar, correr, atacar…] <personaje>»: un personaje en pixel art para un videojuego (hoja de sprites animada, fotogramas y GIF), de una descripción o de una imagen o un modelo 3D adjunto.',
    needs: 'qué personaje, o una imagen o un modelo 3D adjunto'
  },
  {
    name: 'imprimir3d',
    short: 'una pieza para imprimir en 3D',
    about: /imprim|impresora|\bstl\b|pieza.*3d|3d.*pieza/i,
    usage: '«/imprimir3d [80 mm] [PETG] <qué pieza>»: una pieza para imprimir en 3D (modelo CAD con medidas, STEP, STL y 3MF) de una descripción o de una foto o un boceto adjunto.',
    needs: 'qué pieza, o una foto o un boceto adjunto'
  },
  {
    name: 'probar',
    short: 'probar a cada agente',
    about: /prueb|probar|responde|funciona|ping|agentes? (est|van)/i,
    usage: '«/probar»: prueba a la vez a cada agente del equipo y dice cuáles responden, cuánto tardan y qué falla. Cuando el usuario quiere saber si sus agentes están bien, funcionan o responden, lo diga como lo diga.',
    needs: ''
  },
  {
    name: 'puedo',
    short: 'decir qué se puede hacer aquí',
    about: /puedo|puedes|se puede|capaz|capacidad/i,
    usage: '«/puedo»: la tabla de lo que este equipo puede hacer ahora mismo (voz, manejar apps, modelos locales y lo que falta instalar). Cuando el usuario pregunta qué puede hacer kywai aquí en general; si pregunta por una sola cosa, contéstala tú con «¿Se puede aquí?».',
    needs: ''
  },
  {
    name: 'equipos',
    short: 'ver sus equipos',
    about: /\bequipos?\b|mi pc|mi mac|conectad|potencia/i,
    usage: '«/equipos»: los equipos conectados a su kywai cloud, qué hace cada uno, qué programas tiene y cuánto tarda.',
    needs: ''
  },
  {
    name: 'instalar',
    short: 'instalar un programa',
    about: /instal|programa|blender|krita|gimp|audacity|comfy|ffmpeg/i,
    usage: '«/instalar <programa> [en <equipo>]»: instala en su equipo un programa del catálogo de kywai (o «winget:Id», «cask:nombre», «brew:nombre», «flatpak:id») para usarlo en sus tareas. SOLO cuando el usuario ya dijo que sí en esta conversación (a tu tarjeta de preguntas o con sus palabras).',
    needs: 'el programa, y que el usuario haya dicho que sí'
  },
  {
    name: 'seguridad',
    short: 'una auditoría de seguridad',
    about: /seguridad|vulnerab|auditor|security|audit|hack|ataque|anti-?clon|clon(ar|en) (mi|nuestra)|copi(ar|en) (mi|nuestra) (app|web)/i,
    usage: '«/seguridad [qué mirar]»: auditoría de seguridad de su proyecto: un agente busca fallos en dos pasadas con una lista de 33 ataques, otro de otra familia intenta desmontar cada uno y queda un informe. «/seguridad rápida» pasa solo la lista. «/seguridad clonar <web>» mira qué se lleva una IA que intente copiar su app publicada desde fuera y qué cambiar para que solo se quede con la fachada. Nadie cambia código.',
    needs: ''
  }
]

export const PLANNED_COMMANDS: readonly string[] = PLANNED.map((c) => c.name)

/** Lo que le falta a esa orden cuando llega incompleta, dicho a quien coordina. */
export function commandNeeds(name: string | null): string {
  return PLANNED.find((c) => c.name === name)?.needs || 'algo'
}

/**
 * La regla de "command" en el encargo del plan. Solo explica enteras las órdenes de las que se está hablando (`about`
 * mira el tema de la conversación): con todas a la vez el encargo crecería con cada orden nueva.
 */
export function commandRule(about: (re: RegExp) => boolean): string {
  const fit = PLANNED.filter((c) => about(c.about))
  if (!fit.length) return `- "command": [] (solo si pide algo que hace una de las órdenes de kywai que lanzas tú: ${PLANNED.map((c) => c.short).join(', ')}).`
  const rest = PLANNED.filter((c) => !fit.includes(c))
  return [
    '- "command": si el usuario pide con sus palabras algo que hace una de las órdenes de kywai que lanzas tú, escribe aquí la orden completa y kywai la lanza en el acto, como si la hubiera escrito él (no crees "tasks" para eso ni le digas que la escriba; en "reply", una frase diciendo que está en marcha, nunca que ya está).',
    ...fit.map((c) => c.usage),
    ...(rest.length ? [`También lanzas tú, si las pide: ${rest.map((c) => `/${c.name}`).join(', ')}.`] : []),
    'kywai comprueba cada una antes de lanzarla y te la devuelve si le falta algo. Las demás órdenes (rutinas, arreglar código, extensiones…) las lanza el usuario: díselas en "reply" entre comillas invertidas. Si no, [].'
  ].join(' ')
}
