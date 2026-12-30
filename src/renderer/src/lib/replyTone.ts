/**
 * El tono de una respuesta, para que la cara de la cotorra vaya con lo que dice: no celebra un «No, todavía no te
 * entregué el reporte». Sin modelo ni red: busca frases de mala noticia o disculpa y de buena noticia en los idiomas de
 * la app (es, en, pt, fr, hi, zh) al principio del texto, que es donde se dice si salió bien o mal.
 */
export type ReplyTone = 'negativa' | 'neutra'

/** Lo que se mira: el principio de la respuesta (un informe largo puede decir «no» en mitad sin ser una mala noticia). */
const HEAD = 500

/** «No, …» al empezar: la respuesta es un no. Pesa doble. */
const LEADING_NO = /^\s*(no|nope|non|nao|todavia no|aun no|not yet|pas encore|ainda nao)\b[\s,.!;:—-]/

const NEGATIVE: RegExp[] = [
  // Español
  /\b(no (he|hemos) podido|no (pude|pudimos|se pudo|puedo|podemos|es posible|consegui|logre|encontre|funciono|funciona|termine|acabe))\b/,
  /\b(todavia no|aun no|sigue pendiente|siguen pendientes|quedo pendiente|quedaron pendientes|queda pendiente|esta pendiente)\b/,
  /\bno te (he )?(entregue|entregado|mande|mandado|envie|enviado|pase|pasado)\b/,
  /\b(lo siento|lo lamento|perdon|disculpa|disculpas|lamentablemente|desafortunadamente|por desgracia|fallo|fallaron|ha fallado|me equivoque)\b/,
  // English
  /\b(couldn'?t|could not|wasn'?t able|weren'?t able|unable to|can'?t|cannot|didn'?t (work|finish|manage|find|deliver|send)|haven'?t (finished|delivered|sent|done))\b/,
  /\b(not yet|still pending|is pending|sorry|apolog\w*|unfortunately|failed|went wrong)\b/,
  // Português
  /\b(nao consegui|nao conseguimos|nao foi possivel|ainda nao|ficou pendente|desculp\w*|infelizmente|falhou|lamento)\b/,
  // Français
  /\b(je n'ai pas pu|je ne peux pas|impossible de|pas encore|desole\w*|malheureusement|a echoue|echec)\b/,
  // हिन्दी
  /(माफ़|माफ|क्षमा|अभी तक नहीं|नहीं कर (पाया|पाई|सका|सकी)|विफल|दुर्भाग्य)/,
  // 中文
  /(抱歉|对不起|對不起|还没|還沒|尚未|未能|无法|無法|失败|失敗|遗憾|遺憾|没能|沒能)/
]

const POSITIVE: RegExp[] = [
  /\b(listo|lista|hecho|terminado|terminada|termine|entregado|ya esta|aqui (tienes|esta)|completado|todo bien)\b/,
  /\b(done|ready|finished|completed|here (is|are|you go)|all set|works now)\b/,
  /\b(pronto|feito|concluido|aqui esta)\b/,
  /\b(c'est fait|termine|voici|pret)\b/,
  /(पूरा|तैयार|हो गया)/,
  /(完成|好了|搞定|已交付)/,
  /✅|🎉/
]

/** Minúsculas y sin tildes latinas (para que «falló» y «fallo» cuenten igual), sin tocar el hindi ni el chino. */
function normalize(text: string): string {
  return text
    .slice(0, HEAD)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’`´]/g, "'")
    .toLowerCase()
}

export function replyTone(text: string | undefined): ReplyTone {
  if (!text?.trim()) return 'neutra'
  const head = normalize(text)
  let bad = LEADING_NO.test(head) ? 2 : 0
  for (const re of NEGATIVE) if (re.test(head)) bad++
  if (bad === 0) return 'neutra'
  // «no terminé» no es «terminé»: lo negado no cuenta como buena noticia.
  const affirmed = head.replace(/\b(no|not|nao|pas|ne)\s+\S+/g, ' ').replace(/(还没|還沒|没有|沒有|没|沒|未|不)\S{0,2}/g, ' ')
  let good = 0
  for (const re of POSITIVE) if (re.test(affirmed)) good++
  return bad > good ? 'negativa' : 'neutra'
}
