import { promises as fsp } from 'fs'
import { extname } from 'path'
import { unzipSync, strFromU8 } from 'fflate'
import type { Artifact, ChatMessage } from '@shared/types'
import { pickReadable, readableText, type LiveReadable, type LiveReadResult } from '@shared/liveVoice'
import { questionsReadable } from '@shared/agentQuestions'

/**
 * «Hablar con kywai» → herramienta leer_del_chat: abre de verdad un mensaje del chat o un archivo que entregó el
 * equipo, para que la voz lo lea o lo resuma con lo que dice de verdad (antes solo veía 300 letras de cada mensaje).
 */

/** Lo que se lee de un archivo como mucho antes de pasarlo a texto (los .docx van comprimidos). */
const FILE_CAP = 4 * 1024 * 1024
const TEXT_EXT = /^(md|markdown|txt|log|csv|json|ya?ml|toml|xml|html?|svg|ts|tsx|js|jsx|mjs|cjs|py|css|scss|sh|sql|ini|kt|java|go|rs|rb|php|swift|c|h|cpp|cs|vue|svelte)$/

export interface LiveReadDeps {
  /** Ruta absoluta de un archivo del proyecto (null si no existe o se sale del proyecto). */
  resolve(relPath: string): string | null
  /** Tapa los secretos que un agente pudiera haber dejado en el texto. */
  redact(text: string): string
  /** Nombre del agente por su id. */
  agentName(id: string): string | undefined
}

/** Lo que se puede abrir: las respuestas del equipo (y resultados de tareas) y los archivos entregados, sin imágenes. */
export function readables(messages: ChatMessage[], artifacts: Artifact[], agentName: (id: string) => string | undefined): LiveReadable[] {
  const out: LiveReadable[] = []
  for (const m of messages.slice(-80)) {
    const cards = m.questions?.items.length ? questionsReadable(m.questions.items, m.questions.answered?.answers) : ''
    if (m.liveTranscript || m.streaming || m.author.type === 'user' || (!m.text.trim() && !cards)) continue
    if (m.work && m.work.status === 'running') continue
    const who = m.author.type === 'agent' ? (agentName(m.author.agentId) ?? 'Agente') : 'kywai'
    const first = (m.text.trim() || 'Preguntas').split('\n')[0].replace(/^#+\s*/, '').slice(0, 80)
    // Las tarjetas de preguntas van con el mensaje: la voz no las ve en pantalla (sesión real, 19 dic 2026).
    const text = cards ? `${m.text.trim()}\n\nPreguntas de la tarjeta:\n${cards}`.trim() : m.text
    out.push({ kind: 'mensaje', id: m.id, title: `${who}: ${m.work?.title ?? first}${cards ? ' (con preguntas)' : ''}`, text, createdAt: m.createdAt })
  }
  for (const a of artifacts.slice(-40)) {
    if (a.kind === 'image') continue
    const who = a.agentId ? agentName(a.agentId) : undefined
    out.push({ kind: 'archivo', id: a.id, title: who ? `${a.name} (de ${who})` : a.name, relPath: a.relPath, createdAt: a.createdAt })
  }
  return out
}

const decode = (t: string): string =>
  t
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')

/** HTML → texto: fuera scripts y estilos, un salto por párrafo. */
export function htmlText(html: string): string {
  return decode(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*/g, '\n\n')
    .trim()
}

/** Word y PowerPoint (.docx, .pptx): el texto de sus párrafos, sacado del XML de dentro. */
export function officeText(buf: Uint8Array, ext: string): string {
  const files = unzipSync(buf, { filter: (f) => (ext === 'docx' ? f.name === 'word/document.xml' : /^ppt\/slides\/slide\d+\.xml$/.test(f.name)) })
  const names = Object.keys(files).sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 0) - Number(b.match(/\d+/)?.[0] ?? 0))
  return names
    .map((n) => decode(strFromU8(files[n]).replace(/<\/(w|a):p>/g, '\n').replace(/<[^>]+>/g, '')))
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function fileText(abs: string, rel: string): Promise<string> {
  const ext = extname(rel).toLowerCase().slice(1)
  const st = await fsp.stat(abs)
  if (!st.isFile()) throw new Error('No es un archivo')
  if (ext === 'pdf') throw new Error('Es un PDF y no lo puedo abrir por voz: pídeselo al equipo')
  const fh = await fsp.open(abs, 'r')
  let buf: Buffer
  try {
    buf = Buffer.alloc(Math.min(st.size, FILE_CAP))
    await fh.read(buf, 0, buf.length, 0)
  } finally {
    await fh.close()
  }
  if (ext === 'docx' || ext === 'pptx') return officeText(buf, ext)
  if (!TEXT_EXT.test(ext) && buf.includes(0)) throw new Error('Ese archivo no es de texto y no lo puedo leer por voz')
  const text = buf.toString('utf8')
  return ext === 'html' || ext === 'htm' ? htmlText(text) : text
}

/** Abre lo que pidió la voz. Error con un motivo que la voz puede decir tal cual si no hay nada o no se puede leer. */
export async function liveRead(messages: ChatMessage[], artifacts: Artifact[], que: string, deps: LiveReadDeps, opts: { buscar?: string; desde?: number } = {}): Promise<LiveReadResult> {
  const picked = pickReadable(readables(messages, artifacts, deps.agentName), que)
  if (!picked) throw new Error('En este chat aún no hay nada del equipo que leer')
  const { item, others } = picked
  const safeTitle = deps.redact(item.title)
  let raw = item.text ?? ''
  if (item.kind === 'archivo') {
    const abs = item.relPath ? deps.resolve(item.relPath) : null
    if (!abs) throw new Error(`No encuentro el archivo «${safeTitle}» en el proyecto`)
    raw = await fileText(abs, item.relPath ?? '')
    if (!raw.trim()) throw new Error(`«${safeTitle}» está vacío o no tiene texto que leer`)
  }
  const { texto, cortado, siguiente, total } = readableText(deps.redact(raw), opts)
  return {
    titulo: safeTitle,
    tipo: item.kind,
    texto,
    ...(cortado ? { cortado, siguiente } : {}),
    ...(total ? { total } : {}),
    ...(others.length ? { otros: others.map((o) => deps.redact(o.title)) } : {})
  }
}
