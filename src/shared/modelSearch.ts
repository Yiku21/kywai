// Un modelo encontrado en Hugging Face desde «Modelos» → «Modelos locales»: siempre en GGUF, que es lo que baja Ollama.

export interface FoundModel {
  /** Lo que se le pide a Ollama: «hf.co/dueño/repo:Q4_K_M». */
  id: string
  name: string
  owner: string
  downloads: number
  /** Lo que ocupa más o menos (Q4_K_M), por sus parámetros; sin dato, no se dice. */
  sizeGB?: number
  /** Memoria que necesita, más o menos. */
  needGB?: number
}

/** GB por cada mil millones de parámetros con la cuantización habitual (Q4_K_M), como en modelAdvisor.ts. */
const GB_PER_B = 0.6
const round1 = (n: number): number => Math.round(n * 10) / 10

/** Lee la respuesta de huggingface.co/api/models; lo que no encaja se descarta. */
export function parseFoundModels(body: unknown): FoundModel[] {
  if (!Array.isArray(body)) return []
  const out: FoundModel[] = []
  for (const raw of body) {
    const m = raw as { id?: unknown; downloads?: unknown; gated?: unknown; gguf?: { total?: unknown } } | null
    // Los que piden aceptar condiciones en su web no los puede bajar Ollama.
    if (!m || typeof m.id !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(m.id) || (m.gated && m.gated !== 'false')) continue
    const [owner, repo] = m.id.split('/')
    const total = typeof m.gguf?.total === 'number' && m.gguf.total > 0 ? m.gguf.total / 1e9 : undefined
    out.push({
      id: `hf.co/${m.id}:Q4_K_M`,
      name: repo.replace(/[-_.]gguf$/i, '').replace(/[-_]+/g, ' '),
      owner,
      downloads: typeof m.downloads === 'number' && m.downloads > 0 ? m.downloads : 0,
      ...(total ? { sizeGB: round1(total * GB_PER_B), needGB: round1(total * GB_PER_B + 1.5) } : {})
    })
  }
  return out
}
