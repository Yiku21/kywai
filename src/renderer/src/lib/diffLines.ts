// Las líneas de un parche de git con su archivo y su número de línea (para comentar una línea del diff).

export interface DiffLine {
  text: string
  kind: 'file' | 'hunk' | 'add' | 'del' | 'ctx' | 'meta'
  file?: string
  /** Número de línea en el archivo nuevo (o en el viejo si la línea se quitó). */
  line?: number
}

export function parseDiffLines(patch: string): DiffLine[] {
  const out: DiffLine[] = []
  let file: string | undefined
  let oldNo = 0
  let newNo = 0
  for (const text of patch.split('\n')) {
    const head = /^diff --git a\/(.+?) b\/(.+)$/.exec(text)
    if (head) {
      file = head[2]
      out.push({ text, kind: 'file', file })
      continue
    }
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(text)
    if (hunk) {
      oldNo = Number(hunk[1])
      newNo = Number(hunk[2])
      out.push({ text, kind: 'hunk', file })
      continue
    }
    if (/^(\+\+\+|---) /.test(text) || /^(index|new file|deleted file|similarity|rename|old mode|new mode|Binary) /.test(text) || text.startsWith('\\')) {
      out.push({ text, kind: 'meta', file })
      continue
    }
    if (!file || (!oldNo && !newNo)) {
      out.push({ text, kind: 'meta', file })
      continue
    }
    if (text.startsWith('+')) out.push({ text, kind: 'add', file, line: newNo++ })
    else if (text.startsWith('-')) out.push({ text, kind: 'del', file, line: oldNo++ })
    else {
      out.push({ text, kind: 'ctx', file, line: newNo })
      oldNo++
      newNo++
    }
  }
  return out
}

export interface LineComment {
  file: string
  line: number
  code: string
  text: string
}

/** El mensaje para el equipo con los comentarios de las líneas. */
export function commentsMessage(intro: string, comments: LineComment[]): string {
  return [
    intro,
    ...comments.map((c) => {
      const code = c.code.replace(/^[+\- ]/, '').trim().slice(0, 120)
      return `- \`${c.file}:${c.line}\`${code ? ` (\`${code.replace(/`/g, "'")}\`)` : ''}: ${c.text.trim()}`
    })
  ].join('\n')
}
