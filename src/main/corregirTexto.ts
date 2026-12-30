// Corregir por voz el texto del cuadro del chat: una llamada corta a quien coordina, fuera de cualquier proyecto y chat
// (quickAsk): no crea tareas ni toca archivos. Ver src/shared/corregirTexto.ts.
import { randomBytes } from 'node:crypto'
import { CORREGIR_MAX, limpiarCorregido, ORDEN_MAX, promptCorregir } from '@shared/corregirTexto'
import { tr } from '@shared/i18n'

export async function corregirTexto(
  raw: unknown,
  ask: (prompt: string) => Promise<{ ok: true; text: string } | { ok: false }>
): Promise<string> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const text = typeof r.text === 'string' ? r.text : ''
  const order = typeof r.order === 'string' ? r.order.trim().slice(0, ORDEN_MAX) : ''
  if (!text.trim() || !order) throw new Error(tr('Mensaje no válido'))
  if (text.length > CORREGIR_MAX) throw new Error(tr('El texto es demasiado largo para corregirlo por voz.'))
  const out = await ask(promptCorregir(text, order, randomBytes(4).toString('hex')))
  const fixed = out.ok ? limpiarCorregido(out.text, text) : ''
  if (!fixed) throw new Error(tr('Ningún agente pudo corregir el texto ahora. Se queda como estaba.'))
  return fixed
}
