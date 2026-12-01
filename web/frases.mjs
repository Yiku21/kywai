// Punto final para textos que se muestran como lista o tabla sin él (auditoría SEO de heycatch, g_sentence_length, 1 dic 2026).
// La auditoría cuenta las frases por sus signos de cierre: una lista de 40 líneas sin punto es «una sola frase» de 300 palabras.
// En chino y en hindi no se añade nada: sus signos (。 y ।) son los correctos y no deben cambiarse por un punto latino.
export const terminar = (lang, texto) => {
  const t = String(texto ?? '')
  if (lang === 'zh' || lang === 'hi' || !t.trim() || /[.!?…:;。！？।]\s*$/.test(t)) return t
  return t.trimEnd() + '.'
}
