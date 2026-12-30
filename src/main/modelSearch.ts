import type { FoundModel } from '@shared/modelSearch'
import { parseFoundModels } from '@shared/modelSearch'
import { tr } from '@shared/i18n'

/** Busca modelos GGUF en Hugging Face (público, sin cuenta), los más descargados primero. */
export async function searchLocalModels(query: unknown, fetcher: typeof fetch = fetch): Promise<FoundModel[]> {
  const q = typeof query === 'string' ? query.trim().slice(0, 80) : ''
  if (!q) return []
  const url = new URL('https://huggingface.co/api/models')
  url.search = new URLSearchParams([['search', q], ['filter', 'gguf'], ['sort', 'downloads'], ['direction', '-1'], ['limit', '20'], ['expand[]', 'gguf'], ['expand[]', 'downloads'], ['expand[]', 'gated']]).toString()
  let res: Response
  try {
    res = await fetcher(url, { signal: AbortSignal.timeout(12_000) })
  } catch {
    throw new Error(tr('No se pudo buscar en Hugging Face: comprueba la conexión.'))
  }
  if (!res.ok) throw new Error(tr('Hugging Face no respondió bien ({status}). Prueba en un rato.', { status: res.status }))
  return parseFoundModels(await res.json().catch(() => null))
}
