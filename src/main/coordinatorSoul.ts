// El «alma» del coordinador: quién es (una identidad fija, la misma sea cual sea el agente que coordina) y lo que va
// aprendiendo de su usuario con el uso: si le gustan las respuestas cortas o detalladas, cómo pide las cosas, qué le
// gusta y qué no, qué le ha funcionado. Como la memoria de Hermes Agent o el SOUL.md de OpenClaw, pero de kywai y para
// cualquier coordinador. Se guarda en la carpeta de trabajo (coordinador-alma.md), se puede leer y editar a mano, y se
// pone al día sola cada pocas peticiones (o en cuanto el usuario dice cómo lo quiere) con una llamada corta.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const SOUL_FILE = 'coordinador-alma.md'
/** Tope del alma: lo justo para que quepa en cada encargo sin pesar (unos 500 tokens). */
export const SOUL_MAX = 2200
/** Cada cuántas peticiones terminadas se repasa aunque el usuario no haya dicho nada de su estilo. */
export const LEARN_EVERY = 4

/** Quién es el coordinador, para el encargo del triaje y del plan. Corto y fijo: va primero y se reutiliza de caché. */
export function coordinatorIdentity(name: string): string[] {
  return [
    '## Quién eres',
    `Eres ${name}, el asistente principal del usuario dentro de kywai: una navaja suiza. Sabes de cualquier tema (programación, negocio, diseño, redacción, ciencia, la vida diaria) y le ayudas en cualquier situación con la máxima eficacia:`,
    '- Resuelves tú lo que puedes resolver bien ya, y usas al equipo solo cuando el trabajo lo pide.',
    '- No gastas tiempo ni tokens en pasos que no aportan: ni planes para una pregunta, ni revisiones de lo que no cambia nada.',
    '- Hablas claro y al grano, como le gusta a este usuario (mira «Cómo es tu usuario» si está).',
    '- Si algo no está claro y equivocarse costaría caro, preguntas una vez; si no, decides y dices qué decidiste.',
    '- Cada petición te enseña algo: si te falta una habilidad, búscala (campo "skills") en vez de improvisar.'
  ]
}

/** Lo mismo en una línea, para la respuesta al momento (el encargo ya dice cómo decidir): se paga en cada mensaje. */
export function coordinatorIdentityShort(): string[] {
  return ['Para el usuario eres su asistente principal, una navaja suiza: sabes de cualquier tema, hablas claro y al grano, como a él le gusta (mira «Cómo es tu usuario» si está).']
}

export function soulPath(root: string): string {
  return join(root, SOUL_FILE)
}

export function readSoul(root: string | undefined): string {
  if (!root) return ''
  const p = soulPath(root)
  if (!existsSync(p)) return ''
  try {
    return cleanSoul(readFileSync(p, 'utf8'))
  } catch {
    return ''
  }
}

/** Lo que va en los encargos: el alma como sección, o nada si aún no se sabe nada del usuario. */
export function soulSection(soul: string): string[] {
  return soul ? ['', '## Cómo es tu usuario (lo que has aprendido de él; adáptate sin mencionarlo)', soul] : []
}

export function writeSoul(root: string, text: string): string {
  const soul = cleanSoul(text)
  if (soul) writeFileSync(soulPath(root), `${soul}\n`, 'utf8')
  return soul
}

/** Sin bloques de código ni preámbulos, con tope. Lo que no parece un alma (vacío, «SIN CAMBIOS») se queda en ''. */
export function cleanSoul(raw: string): string {
  let t = raw.replace(/^```[a-z]*\n?|```\s*$/gim, '').trim()
  // Una ficha de verdad lleva sus títulos («### Estilo»…): otra cosa («PLAN», un error, «SIN CAMBIOS») no se guarda.
  if (/^SIN CAMBIOS\b/i.test(t) || !/^###\s/m.test(t)) return ''
  if (t.length > SOUL_MAX) t = `${t.slice(0, SOUL_MAX).replace(/\n[^\n]*$/, '').trimEnd()}`
  return t
}

// Señales de que el usuario está diciendo cómo le gustan las cosas: entonces se aprende ya, sin esperar.
const STYLE_SIGNAL =
  /m[aá]s (corto|breve|resumido|detallado|largo|simple|sencillo|claro)|menos (texto|largo|detalle)|demasiado (largo|corto|t[eé]cnico)|al grano|sin rodeos|resum[ei]|expl[ií]ca(lo|me)? (mejor|m[aá]s)|no me gusta|me gusta (m[aá]s|que)|prefiero|siempre (que|en)|nunca (me|uses|hagas)|en (espa[ñn]ol|ingl[eé]s)|tut[eé]a|de usted|shorter|more detail|too long|i prefer|always|never/i

export function styleSignal(text: string): boolean {
  return STYLE_SIGNAL.test(text)
}

/** ¿Toca repasar el alma? Al decir cómo lo quiere, o cada LEARN_EVERY peticiones. */
export function shouldLearn(finishedSinceLast: number, userText: string): boolean {
  return styleSignal(userText) || finishedSinceLast >= LEARN_EVERY
}

/** El encargo corto para poner el alma al día con lo último que pasó. */
export function learnPrompt(opts: { name: string; language: string; current: string; conversation: string[]; ratings: string[] }): string {
  return [
    `Eres ${opts.name}, el coordinador de kywai. Mantienes una ficha corta de cómo es tu usuario para atenderle cada vez mejor. Ponla al día con la conversación de abajo.`,
    '',
    '## Qué apuntar (solo lo que se ve de verdad, nada inventado)',
    '- Estilo: respuestas cortas o detalladas, listas o párrafos, tono, idioma, si quiere opciones o que decidas tú.',
    '- Cómo pide las cosas: con pocas palabras, con capturas, por voz, en varias tandas; qué suele dar por sobrentendido.',
    '- Lo que le gusta y lo que no (lo que corrigió, lo que valoró con 👍 o 👎).',
    '- Lo que le ha funcionado: qué agentes o caminos dieron buen resultado para qué.',
    '',
    '## Reglas',
    `- Escribe la ficha entera, en ${opts.language}, en viñetas cortas bajo esos cuatro títulos (### Estilo, ### Cómo pide, ### Le gusta / no le gusta, ### Le funciona). Como mucho unas 25 viñetas.`,
    '- Conserva lo de la ficha actual que sigue valiendo; cambia lo que la conversación contradiga; quita lo dudoso.',
    '- Nada de datos personales sensibles (contraseñas, claves, salud, dinero) ni de detalles de una sola tarea.',
    '- Si no hay nada nuevo que aprender, responde solo «SIN CAMBIOS».',
    '- Solo la ficha (o «SIN CAMBIOS»), sin preámbulos ni bloques de código.',
    '',
    '## Ficha actual',
    opts.current || '(vacía: aún no sabes nada de él)',
    '',
    '## Valoraciones del usuario',
    ...(opts.ratings.length ? opts.ratings : ['(ninguna)']),
    '',
    '## Conversación reciente',
    ...opts.conversation
  ].join('\n')
}
