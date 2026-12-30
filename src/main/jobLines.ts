// Lee la respuesta de un trabajo hecho en otro equipo (instalar un programa, mover el ratón, abrir una web…): llega
// como JSON, una línea por paso. Las líneas rotas se saltan.

/** Una línea de la respuesta del equipo: un paso, el resultado o el error. */
export type JobLine = { step?: string; p?: number; result?: unknown; error?: string; [k: string]: unknown }

/** Lee la respuesta del equipo línea a línea. */
export async function readJobLines(body: ReadableStream<Uint8Array> | null, onLine: (line: JobLine) => void): Promise<void> {
  if (!body) return
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  const take = (raw: string): void => {
    const text = raw.trim()
    if (!text) return
    try {
      const j = JSON.parse(text) as JobLine
      if (j && typeof j === 'object') onLine(j)
    } catch {
      /* una línea rota no para el trabajo */
    }
  }
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      take(buf.slice(0, nl))
      buf = buf.slice(nl + 1)
    }
  }
  take(buf + decoder.decode())
}
