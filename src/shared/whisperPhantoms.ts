// Frases fantasma de Whisper: con silencio, un zumbido o un audio muy corto, Whisper no devuelve nada sino los
// créditos de subtítulos con los que se entrenó («Subtítulos realizados por la comunidad de Amara.org», «Gracias por
// ver el vídeo»…). Nunca son lo que dijo el usuario: se quitan antes de que lleguen al chat o a un agente.

const PHANTOMS: RegExp[] = [
  // Créditos de subtítulos, en cualquier idioma (Amara.org es la fuente más típica).
  /amara\.?\s?org/,
  /^(los )?subtitulos? (realizados |hechos |creados |traducidos )?por /,
  /^subtitulos? de la comunidad/,
  /^subtitulado por /,
  /^subtitles? (made |created )?by /,
  /^sous-titrage (st|societe radio)/,
  /^sous-titres (realises )?(par|pour) /,
  /^untertitel (im auftrag|von|der|by) /,
  /^legendas? (pela|por) /,
  /字幕(由|提供|志愿者|制作)/,
  // Despedidas de vídeo de YouTube.
  /^(muchas )?gracias por (ver|vernos|mirar|su atencion|tu atencion)( el video| este video)?$/,
  /^(no olvides |no te olvides de )?suscribete( al canal| a mi canal)?$/,
  /^(thanks|thank you) (so much )?for watching$/,
  /^(please )?(like and )?subscribe( to (my|the|our) channel)?$/,
  /^merci d'avoir regarde( cette video)?$/,
  /^obrigad[oa] por assistir$/,
  /^vielen dank (fur's|furs|fur das) zuschauen$/,
  /^请不吝点赞/,
  // Solo marcas de sonido o puntos: «[Música]», «(aplausos)», «...».
  /^[[(].*[\])]$/,
  /^[.…\s]*$/
]

/** Para comparar: minúsculas, sin acentos ni signos al principio o al final. */
function bare(sentence: string): string {
  return sentence
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^[\s¡¿"«'-]+|[\s.,;:!?"»'…-]+$/g, '')
}

/** ¿Esta frase es un fantasma de Whisper y no habla del usuario? */
export function isWhisperPhantom(sentence: string): boolean {
  const s = bare(sentence)
  return PHANTOMS.some((re) => re.test(s))
}

/**
 * Quita de una transcripción las frases fantasma. Si no queda nada (solo había silencio o ruido), devuelve '' y quien
 * llama trata la nota como «no se entendió nada».
 */
export function dropWhisperPhantoms(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (!flat) return ''
  // Frase a frase: lo que dijo el usuario se queda aunque Whisper añada un fantasma al final.
  // Se corta tras un punto seguido de espacio: así «Amara.org» o «kywai.app» no se parten.
  return flat
    .split(/(?<=[.!?…])\s+/)
    .filter((s) => !isWhisperPhantom(s))
    .join(' ')
    .trim()
}
