// «Interpretar lo que digo» (src/shared/interpretarVoz.ts): una llamada corta a quien coordina, fuera de cualquier
// proyecto y chat (quickAsk). Si falla, quien llama manda lo que se dijo.
import { randomBytes } from 'node:crypto'
import { INTERPRETAR_MAX, promptInterpretar } from '@shared/interpretarVoz'
import { limpiarCorregido } from '@shared/corregirTexto'
import { MAX_PALABRAS, MAX_REGLA_PROPIA, estilosValidos } from '@shared/opcionesVoz'
import { tr } from '@shared/i18n'

export async function interpretarVoz(
  raw: unknown,
  ask: (prompt: string) => Promise<{ ok: true; text: string } | { ok: false }>
): Promise<string> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
  const said = typeof r.text === 'string' ? r.text.trim() : ''
  if (!said || said.length > INTERPRETAR_MAX) throw new Error(tr('Mensaje no válido'))
  const mark = randomBytes(4).toString('hex')
  const out = await ask(promptInterpretar(said, { palabras: str(r.palabras, MAX_PALABRAS), estilos: estilosValidos(r.estilos), propia: str(r.propia, MAX_REGLA_PROPIA) }, mark))
  const text = out.ok ? limpiarCorregido(out.text.replaceAll(`[LO QUE DIJO ${mark}]`, '').replaceAll(`[FIN DE LO QUE DIJO ${mark}]`, ''), said) : ''
  // Vacío o disparatadamente largo: el modelo se ha puesto a hacer el encargo en vez de ordenarlo.
  return text && text.length <= Math.max(600, said.length * 4) ? text : said
}
