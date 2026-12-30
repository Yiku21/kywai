/**
 * «Supuse: …» (v1.29.12, reglas de Karpathy): al terminar una tarea, el agente dice en una línea aparte lo que dio por
 * hecho. El chat la saca del texto y la enseña aparte, con «No era eso» para corregirle sin leer todo el resultado.
 */

/** La línea del supuesto: «Supuse: …», también en negrita, en viñeta o en los otros idiomas de la app. */
const LINE = /^[ \t]*(?:[-*•>][ \t]+)?(?:\*\*|__)?[ \t]*(?:supuse|he supuesto|i assumed|assumed|assumptions?|supus|presumi|j['’]ai supposé|hypothèses?|我假设|假设|मैंने माना|मान लिया)[ \t]*(?:\*\*|__)?[ \t]*[:：][ \t]*(?:\*\*|__)?[ \t]*(\S.*)$/gim

const MAX = 400

/** Lo que el agente supuso (las líneas «Supuse:» juntas), o null si no dijo nada. */
export function assumptionOf(text: string | undefined | null): string | null {
  const s = text ?? ''
  const found: string[] = []
  for (const m of s.matchAll(LINE)) {
    const v = m[1].replace(/(?:\*\*|__)\s*$/, '').trim()
    if (v && !/^(nada|ninguno|ninguna|nothing|none|n\/a)\.?$/i.test(v)) found.push(v)
  }
  if (!found.length) return null
  const all = found.join(' ')
  return all.length > MAX ? `${all.slice(0, MAX - 1).trimEnd()}…` : all
}

/** El texto sin las líneas «Supuse:» (salen aparte). */
export function withoutAssumption(text: string): string {
  return text.replace(LINE, '').replace(/\n{3,}/g, '\n\n').trim()
}
