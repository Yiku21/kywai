// «/juego»: un juego pequeño que se juega de verdad en el navegador, hecho por un agente y probado jugando antes de
// entregarlo. Se abre en la vista previa del chat, como los diseños de «/diseno».
//
// Sale de un reel de OhMyGame (github.com/WhiteTowerAI/ohmygame, Apache-2.0), un estudio para hacer juegos con IA: chat
// a un lado, el juego corriendo al otro, y el agente lo juega para comprobar que funciona antes de darlo por bueno.
// kywai no lo instala ni copia su código: toma la idea de «probarlo jugando» y la hace con los agentes que ya tiene.
// La orden va directa a un agente (sendDirect en orchestrator.ts) con el encargo que arma gamePrompt.

export interface GameRequest {
  /** Qué juego (puede estar vacío si se adjunta un boceto o una descripción). */
  what: string
  /** «móvil»: pensado primero para jugar en el teléfono (táctil y vertical). */
  mobile: boolean
}

/** «/juego [móvil] qué juego» (también «/game», «/videojuego» o «/minijuego»). */
export function parseGameRequest(text: string): GameRequest | null {
  const m = /^\/(?:juego|game|videojuego|minijuego)(?=\s|$)([\s\S]*)$/i.exec(text.trim())
  if (!m) return null
  let what = m[1].trim().slice(0, 4000)
  let mobile = false
  const mob = /(^|\s)(m[oó]vil|mobile|para\s+m[oó]vil)(?=\s|$|[,.:])/i
  if (mob.test(what)) {
    mobile = true
    what = what.replace(mob, ' ')
  }
  what = what.replace(/\s+/g, ' ').replace(/^[\s,.:—–-]+/, '').trim()
  return { what, mobile }
}

/** Carpeta del juego a partir de lo pedido («Un plataformas con un zorro» → un-plataformas-con-un-zorro). */
export function gameSlug(what: string): string {
  const s = what
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .slice(0, 6)
    .join('-')
  return s || 'juego'
}

/** El encargo para el agente. */
export function gamePrompt(req: GameRequest, input: { attachments: string[]; lang: string; stamp: string }): string {
  const name = gameSlug(req.what || input.attachments[0]?.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || '')
  const dir = `juego/${name}-${input.stamp}`
  const shot = req.mobile ? '390×844' : '1280×720'
  return [
    'Haz un juego pequeño que se pueda jugar de verdad en el navegador, terminado y divertido, no una demo a medias.',
    '',
    req.what ? `Qué juego: ${req.what}` : 'Qué juego: lo que hay en los archivos adjuntos.',
    ...(input.attachments.length ? [`Archivos adjuntos (bocetos, referencias o la idea escrita): ${input.attachments.join(', ')}`] : []),
    `Pantalla: ${req.mobile ? 'primero el móvil (vertical, con controles táctiles), que también se juegue con teclado' : 'ordenador (teclado y ratón), que también se pueda jugar tocando la pantalla'}.`,
    '',
    'Reglas:',
    '   - Original: nombre, personajes, arte, música y niveles inventados para este encargo. Aunque se parezca a un género (plataformas, puzles, naves…), nada copiado ni imitado de un juego que existe, ni sus personajes ni su aspecto.',
    '   - Un solo index.html que se abre sin servidor: JavaScript y CSS dentro, canvas 2D (o three.js desde un CDN solo si es 3D de verdad). El arte hecho en código (formas, SVG, pixel art dibujado) y los sonidos con WebAudio; nada enlazado a webs de otros salvo esa librería.',
    '   - Pantalla de inicio con el nombre y cómo se juega, partida de 1 a 3 minutos, puntuación, pausa, fin de partida y «jugar otra vez». Se adapta al tamaño de la ventana y va fluido.',
    '   - Si tienes la habilidad de videojuegos del paquete de kywai, síguela; para efectos de luz o 3D, la de «vgpu» si encaja.',
    '',
    'Pasos:',
    `1. En ${dir}/DISENO.md, antes de programar: la idea en una frase, los controles, el objetivo, cómo se gana y cómo se pierde, y qué hace que apetezca jugar otra vez.`,
    `2. Hazlo en ${dir}/index.html.`,
    '3. Pruébalo jugando, como haría una persona: ábrelo con el navegador sin ventana que tengas (agent-browser, Playwright o Chrome), pulsa empezar y juega unos 30 segundos con teclas, clics o toques automatizados. Comprueba que la consola no da errores, que la puntuación cambia, que se puede perder y que «jugar otra vez» funciona. Arregla lo que falle y vuelve a probar hasta que salga bien.',
    `4. Apunta en ${dir}/PRUEBA.md qué probaste y qué pasó, y guarda ${dir}/portada.png, una captura en plena partida a ${shot}.`,
    '',
    `Responde en ${input.lang}, corto: de qué va el juego, sus controles, qué probaste jugando y la ruta del index.html. No lo publiques ni lo mandes a nadie.`
  ].join('\n')
}
