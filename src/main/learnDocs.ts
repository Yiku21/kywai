// «/aprende» con documentos: saca el texto de lo que el usuario adjunta (Markdown, texto, CSV, JSON, HTML, subtítulos,
// Word, PowerPoint y PDF) para que un agente lo convierta en habilidad o en notas de memoria. Todo es DATOS: aquí solo
// se lee texto; nada del documento se ejecuta ni se abre (los .docx y .pptx se leen entrando a un único XML, sin sacar
// el ZIP a disco).
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { runJobTold } from './longJob'

/** Documentos de los que se puede sacar texto. */
export const DOC_RE = /\.(md|markdown|txt|text|csv|tsv|json|jsonl|ya?ml|toml|ini|xml|html?|log|srt|vtt|rst|tex|docx|pptx|pdf)$/i
export const IMAGE_RE = /\.(png|jpe?g|webp|gif|bmp)$/i

export const isDocumentFile = (name: string): boolean => DOC_RE.test(name)
export const isImageFile = (name: string): boolean => IMAGE_RE.test(name)

/** Lo más grande que se lee de un archivo (el resto, si es texto, se corta; un Word o un PDF mayor se rechaza). */
export const MAX_DOC_BYTES = 25 * 1024 * 1024
const MAX_TEXT_BYTES = 3 * 1024 * 1024
/** Lo más que se guarda del texto de un documento. */
export const MAX_DOC_CHARS = 400_000

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decodeXml = (s: string): string =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => XML_ENTITIES[e])

const tidy = (s: string): string =>
  s
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

/** El texto de un Word (.docx): lo de `word/document.xml`, con un salto por párrafo. */
export function docxText(bytes: Uint8Array): string {
  let xml: Uint8Array | undefined
  try {
    xml = unzipSync(bytes, { filter: (f) => f.name === 'word/document.xml' && f.originalSize <= 80_000_000 })['word/document.xml']
  } catch {
    throw new Error('No pude abrir ese .docx (¿está estropeado o protegido con contraseña?)')
  }
  if (!xml) throw new Error('Ese .docx no tiene texto que leer')
  return tidy(
    decodeXml(
      strFromU8(xml)
        .replace(/<w:tab\s*\/>/g, '\t')
        .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n')
        .replace(/<\/w:p>/g, '\n')
        .replace(/<[^>]+>/g, '')
    )
  )
}

/** El texto de un PowerPoint (.pptx): cada diapositiva con su número. */
export function pptxText(bytes: Uint8Array): string {
  let total = 0
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (!/^ppt\/(?:slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(f.name)) return false
        total += f.originalSize
        return total <= 80_000_000
      }
    })
  } catch {
    throw new Error('No pude abrir ese .pptx (¿está estropeado o protegido con contraseña?)')
  }
  const num = (name: string): number => Number(/(\d+)\.xml$/.exec(name)?.[1] ?? 0)
  const read = (name: string): string =>
    tidy(
      decodeXml(
        strFromU8(files[name])
          .replace(/<\/a:p>/g, '\n')
          .replace(/<[^>]+>/g, '')
      )
    )
  const slides = Object.keys(files)
    .filter((n) => n.startsWith('ppt/slides/'))
    .sort((a, b) => num(a) - num(b))
  const out = slides.map((n) => {
    const notes = files[`ppt/notesSlides/notesSlide${num(n)}.xml`] ? read(`ppt/notesSlides/notesSlide${num(n)}.xml`) : ''
    return [`### Diapositiva ${num(n)}`, read(n), ...(notes ? [`Notas del orador: ${notes}`] : [])].join('\n')
  })
  if (!out.length) throw new Error('Ese .pptx no tiene texto que leer')
  return out.join('\n\n')
}

/** Lee como mucho `max` bytes del principio de un archivo. */
function readHead(file: string, max: number): Buffer {
  const fd = openSync(file, 'r')
  try {
    const buf = Buffer.alloc(Math.min(max, statSync(file).size))
    const n = readSync(fd, buf, 0, buf.length, 0)
    return buf.subarray(0, n)
  } finally {
    closeSync(fd)
  }
}

/** Un HTML (de un archivo) en texto limpio: con Defuddle si hay artículo, y si no quitando etiquetas. */
async function htmlText(html: string): Promise<string> {
  try {
    const { cleanHtml } = await import('./cleanPage')
    const page = await cleanHtml(html, 'https://documento.local/')
    if (page?.markdown) return page.markdown
  } catch {
    /* sin Defuddle: se quitan las etiquetas */
  }
  return tidy(decodeXml(html.replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')))
}

const SCRIPT_PDF = ['import sys', 'from pdfminer.high_level import extract_text', 'text = extract_text(sys.argv[1]) or ""', 'open(sys.argv[2], "w", encoding="utf-8").write(text)', ''].join('\n')

/** El texto de un PDF con pdfminer.six (con uv, como el dictado). Sin texto (un escaneo): lo dice. */
async function pdfText(file: string, dir: string, signal?: AbortSignal): Promise<string> {
  mkdirSync(dir, { recursive: true })
  const script = join(dir, 'leer_pdf.py')
  const out = join(dir, `pdf-${Date.now().toString(36)}.txt`)
  writeFileSync(script, SCRIPT_PDF)
  const r = await runJobTold('uv', ['run', '--no-project', '--quiet', '--with', 'pdfminer.six', 'python', '-I', script, file, out], { timeoutMs: 10 * 60_000, signal, keep: 4000, env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' } })
  if (!existsSync(out)) {
    const why = r.out.split('\n').filter((l) => l.trim()).pop()?.slice(0, 160)
    throw new Error(`No pude leer ese PDF${why ? `: ${why}` : ''}`)
  }
  const text = tidy(readFileSync(out, 'utf8').replace(/\f/g, '\n\n'))
  if (text.length < 40) throw new Error('Ese PDF no trae texto (parece un escaneo): adjunta sus páginas como imágenes')
  return text
}

/**
 * El texto de un documento adjunto. `dir` es la carpeta de trabajo (solo la usa el PDF). Falla con un motivo corto
 * que se enseña al usuario.
 */
export async function readDocument(file: string, name: string, dir: string, signal?: AbortSignal): Promise<string> {
  const size = statSync(file).size
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? ''
  let text: string
  if (ext === 'pdf' || ext === 'docx' || ext === 'pptx') {
    if (size > MAX_DOC_BYTES) throw new Error(`«${name}» pesa más de 25 MB`)
    text = ext === 'pdf' ? await pdfText(file, dir, signal) : ext === 'docx' ? docxText(readFileSync(file)) : pptxText(readFileSync(file))
  } else {
    const buf = readHead(file, MAX_TEXT_BYTES)
    if (buf.subarray(0, 4000).includes(0)) throw new Error(`«${name}» parece un archivo binario, no un texto`)
    text = buf.toString('utf8').replace(/^﻿/, '')
    if (ext === 'htm' || ext === 'html') text = await htmlText(text)
    else text = text.replace(/\r\n?/g, '\n').trim()
  }
  if (text.length < 3) throw new Error(`«${name}» está vacío`)
  return text.length > MAX_DOC_CHARS ? text.slice(0, MAX_DOC_CHARS) : text
}
