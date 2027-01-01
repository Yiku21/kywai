// Búsqueda de lo parecido en el historial: cuando buscar las palabras tal cual encuentra poco, kywai busca también
// lo que lleva parte de ellas en otra forma (siempre, sin modelo: ver shared/rankHistory.ts) y lo que se parece en significado («cómo vamos a cobrar» encuentra «usaremos Stripe en modo prueba»). Va todo en el
// equipo que hace de motor (también en kywai Cloud): multilingual-e5-small (MIT) en formato ONNX de 8 bits,
// en un proceso de Python con uv que se queda cargado mientras se usa (unos 250 MB de memoria). La primera vez baja el
// modelo (~135 MB).
//
// Medido el 27 dic 2026 con el modelo real (scripts/prueba-busqueda/velocidad.mjs): meter varios textos en una sola
// pasada, rellenando los cortos, tarda el doble y además mueve los vectores; varios textos a la vez con un hilo cada uno
// tarda la mitad, gasta la mitad de procesador y da los mismos vectores. Y más de la mitad de la memoria era la librería
// «tokenizers» (la misma que se usaría desde Rust): sentencepiece da los mismos trozos con una quinta parte.
//
// Cada trozo de mensaje, tarea y nota de memoria se convierte una vez en un vector de 384 bytes (ver shared/semantic.ts) y se
// guarda en <carpeta de trabajo>/indice-semantico/, así que solo se calcula lo nuevo. Lo que falta se indexa por
// detrás y la búsqueda usa lo que ya está. KYWAI_SEMANTIC=0 lo apaga; con menos de 4 GB (la nube) no se usa salvo KYWAI_SEMANTIC=1.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { PASSAGE_PREFIX, QUERY_PREFIX, SEMANTIC_DIMS, pickSemantic, quantize, similarity, wantsSemantic } from '@shared/semantic'
import type { SearchHit, SearchOptions, SearchResult } from '@shared/types'
import { CHUNK_CHARS, chunkText, countStem, fuseRanks, wordScores, wordsOf } from '@shared/rankHistory'
import { getConfig } from './config'
import { foldedText, historyDocuments, parseQuery, snippetOf, type HistoryDocument } from './conversations'
import { tr } from '@shared/i18n'
import { ensureUv } from './voice'
import { usableMemory } from './usableMemory'
import { HASH_CHARS, VectorStore } from './vectorStore'

const REPO = 'Xenova/multilingual-e5-small'
const INDEX_FILE = 'multilingual-e5-small.bin'
/** El mismo índice en el formato de antes: se pasa al nuevo la primera vez. */
const JSONL_FILE = 'multilingual-e5-small.jsonl'
/** El índice del modelo de antes: ya no sirve y se quita. */
const OLD_INDEX_FILE = 'qwen3-embedding-0.6b.jsonl'
const MAX_VECTORS = 120_000
/** Lo que se indexa en el momento antes de contestar (lo más reciente); el resto, por detrás. */
const INLINE = 48
const BATCH = 16
const IDLE_MS = 10 * 60_000
/** Si el proceso no arranca, no se vuelve a intentar con cada tecla: solo pasado este rato. */
const RETRY_MS = 5 * 60_000
/**
 * Lo que necesita el proceso, sin saltar de versión mayor: tokenizers 1.0 cambió su API y la búsqueda por significado se
 * quedó apagada sin avisar.
 */
export const WORKER_PACKAGES = ['onnxruntime<2', 'sentencepiece<1', 'protobuf<8', 'huggingface_hub<2', 'numpy<3']

export const WORKER = `
import base64, json, os, subprocess, sys
def vocabulary(source, target):
    # El vocabulario del modelo (tokenizer.json) en el formato de sentencepiece. Solo se hace la primera vez.
    from sentencepiece import sentencepiece_model_pb2 as pb
    with open(source, encoding="utf-8") as f:
        t = json.load(f)
    steps = t["normalizer"].get("normalizers", [t["normalizer"]])
    m = pb.ModelProto()
    m.trainer_spec.model_type = 1
    m.trainer_spec.bos_id, m.trainer_spec.pad_id, m.trainer_spec.eos_id, m.trainer_spec.unk_id = 0, 1, 2, 3
    special = {a["content"] for a in t["added_tokens"]}
    for i, (piece, score) in enumerate(t["model"]["vocab"]):
        p = m.pieces.add()
        p.piece, p.score, p.type = piece, score, 2 if i == t["model"]["unk_id"] else 3 if piece in special else 1
    m.normalizer_spec.precompiled_charsmap = base64.b64decode(next(n for n in steps if n["type"] == "Precompiled")["precompiled_charsmap"])
    m.normalizer_spec.add_dummy_prefix = m.normalizer_spec.remove_extra_whitespaces = m.normalizer_spec.escape_whitespaces = True
    with open(target + ".tmp", "wb") as f:
        f.write(m.SerializeToString())
    os.replace(target + ".tmp", target)
if sys.argv[1] == "vocabulario":
    vocabulary(sys.argv[2], sys.argv[3])
    sys.exit()
import numpy as np, onnxruntime as ort
from concurrent.futures import ThreadPoolExecutor
from huggingface_hub import hf_hub_download
from sentencepiece import SentencePieceProcessor
REPO = sys.argv[1]
DIMS = int(sys.argv[2])
model = hf_hub_download(REPO, "onnx/model_quantized.onnx")
vocab = os.path.join(os.path.dirname(os.path.abspath(__file__)), "multilingual-e5-small.vocab.model")
if not os.path.exists(vocab):
    # En otro proceso: leer el tokenizer.json entero gasta memoria que este ya no devolvería.
    subprocess.run([sys.executable, os.path.abspath(__file__), "vocabulario", hf_hub_download(REPO, "tokenizer.json"), vocab], check=True)
tok = SentencePieceProcessor(model_file=vocab)
opts = ort.SessionOptions()
opts.intra_op_num_threads = 1
sess = ort.InferenceSession(model, opts, providers=["CPUExecutionProvider"])
names = [i.name for i in sess.get_inputs()]
pool = ThreadPoolExecutor(max(2, min(4, (os.cpu_count() or 2) // 2)))
def embed(text):
    ids = [0] + tok.encode(text.strip())[:510] + [2]
    n = len(ids)
    feed = {"input_ids": np.array([ids], dtype=np.int64), "attention_mask": np.ones((1, n), dtype=np.int64)}
    if "token_type_ids" in names:
        feed["token_type_ids"] = np.zeros((1, n), dtype=np.int64)
    h = sess.run(["last_hidden_state"], feed)[0][0].mean(0)[:DIMS]
    return (h / (np.linalg.norm(h) + 1e-9)).round(4).tolist()
print(json.dumps({"ready": True}), flush=True)
for line in sys.stdin:
    req = None
    try:
        req = json.loads(line)
        print(json.dumps({"id": req["id"], "vectors": list(pool.map(embed, req["texts"]))}), flush=True)
    except Exception as e:
        print(json.dumps({"id": req.get("id") if isinstance(req, dict) else None, "error": str(e)[:300]}), flush=True)
`

type Reply = { vectors?: number[][]; error?: string }

let worker: {
  child: ChildProcessWithoutNullStreams
  ready: Promise<void>
  isReady: boolean
  waiting: Map<string, (r: Reply) => void>
} | null = null
let failed: string | null = null
let failedAt = 0

function fail(why: string): void {
  failed = why
  failedAt = Date.now()
  console.warn('[cowork] la búsqueda por significado no arrancó:', why)
}
let idle: NodeJS.Timeout | null = null

function touch(): void {
  if (idle) clearTimeout(idle)
  idle = setTimeout(() => {
    worker?.child.kill()
    worker = null
  }, IDLE_MS)
  idle.unref?.()
}

function start(): NonNullable<typeof worker> {
  if (worker && worker.child.exitCode === null) return worker
  const dir = join(tmpdir(), 'kywai-significado')
  mkdirSync(dir, { recursive: true })
  const script = join(dir, 'embed-worker.py')
  writeFileSync(script, WORKER)
  const waiting = new Map<string, (r: Reply) => void>()
  let resolveReady: () => void = () => undefined
  let rejectReady: (e: Error) => void = () => undefined
  const ready = new Promise<void>((res, rej) => {
    resolveReady = res
    rejectReady = rej
  })
  ready.catch(() => undefined)
  const child = spawn(
    'uv',
    ['run', '--no-project', ...WORKER_PACKAGES.flatMap((p) => ['--with', p]), 'python', '-u', script, REPO, String(SEMANTIC_DIMS)],
    { windowsHide: true, env: { ...process.env, PYTHONUTF8: '1', HF_HUB_DISABLE_TELEMETRY: '1', HF_HUB_DISABLE_PROGRESS_BARS: '1' } }
  )
  let tail = ''
  child.stderr.on('data', (d: Buffer) => (tail = (tail + d.toString()).slice(-600)))
  createInterface({ input: child.stdout }).on('line', (line) => {
    try {
      const j = JSON.parse(line) as Reply & { ready?: boolean; id?: string }
      if (j.ready) {
        w.isReady = true
        failed = null
        resolveReady()
      } else if (j.id) {
        w.waiting.get(j.id)?.(j)
        w.waiting.delete(j.id)
      }
    } catch {
      /* línea que no es nuestra */
    }
  })
  child.on('error', () => undefined)
  child.on('close', () => {
    const why = tail.split('\n').filter((l) => l.trim() && !/warn/i.test(l)).pop() ?? ''
    if (!w.isReady) fail(why || 'se cerró sin decir por qué')
    rejectReady(new Error(failed ?? 'cerrado'))
    for (const fn of waiting.values()) fn({ error: 'cerrado' })
    waiting.clear()
    if (worker?.child === child) worker = null
  })
  const w = { child, ready, isReady: false, waiting }
  worker = w
  touch()
  return w
}

/** Arranca el proceso (instalando uv si hace falta) sin esperar a que cargue el modelo. */
let starting: Promise<void> | null = null
function warmUp(): void {
  if ((worker && worker.child.exitCode === null) || starting) return
  starting = ensureUv()
    .then(() => void start())
    .catch((e) => {
      fail(e instanceof Error ? e.message : String(e))
    })
    .finally(() => (starting = null))
}

async function embed(texts: string[], timeoutMs: number): Promise<Int8Array[]> {
  const w = worker
  if (!w?.isReady) throw new Error('no está listo')
  touch()
  const id = randomUUID()
  const r = await new Promise<Reply>((resolve) => {
    w.waiting.set(id, resolve)
    w.child.stdin.write(`${JSON.stringify({ id, texts })}\n`)
    setTimeout(() => resolve({ error: 'tarda demasiado' }), timeoutMs).unref?.()
  })
  w.waiting.delete(id)
  if (r.error || !r.vectors || r.vectors.length !== texts.length) throw new Error(r.error ?? 'respuesta rara')
  return r.vectors.map((v) => quantize(v))
}

// ---------- El índice en disco ----------

let vectors: Promise<VectorStore> | null = null

function loadIndex(): Promise<VectorStore> {
  if (!vectors) {
    const dir = join(getConfig().workspaceRoot, 'indice-semantico')
    rmSync(join(dir, OLD_INDEX_FILE), { force: true })
    vectors = VectorStore.open(join(dir, INDEX_FILE), MAX_VECTORS, join(dir, JSONL_FILE))
    vectors.catch(() => (vectors = null))
  }
  return vectors
}

const hashOf = (text: string): string => createHash('sha1').update(text).digest('base64url').slice(0, HASH_CHARS)

async function indexTexts(texts: string[], timeoutMs: number): Promise<void> {
  const idx = await loadIndex()
  const todo = [...new Set(texts.filter((t) => !idx.has(hashOf(t))))]
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH)
    const vs = await embed(batch.map((t) => PASSAGE_PREFIX + t), timeoutMs)
    idx.add(batch.map((t, j) => [hashOf(t), vs[j]]))
  }
}

let background: Promise<void> | null = null
let queued: HistoryDocument[] = []

/** Indexa por detrás lo que falta (de lo más reciente a lo más antiguo), un trozo cada vez. */
function indexInBackground(docs: HistoryDocument[]): void {
  queued = docs
  if (background) return
  background = (async () => {
    try {
      await starting
      await (worker?.ready ?? Promise.reject(new Error('sin proceso')))
      while (queued.length) {
        const batch = queued.slice(0, BATCH * 2)
        queued = queued.slice(batch.length)
        await indexTexts(batch.flatMap((d) => chunkText(d.text)), 5 * 60_000)
      }
    } catch {
      /* se reintenta en la próxima búsqueda */
    } finally {
      background = null
    }
  })()
}

// ---------- La búsqueda ----------

function sameHit(a: SearchHit, b: SearchHit): boolean {
  if (a.kind !== b.kind || a.projectId !== b.projectId) return false
  if (a.kind === 'conversation') return (a.conversationId ?? '') === (b.conversationId ?? '')
  return (a.ref ?? a.title) === (b.ref ?? b.title)
}

/** Junta los mensajes de una misma conversación en un resultado (con sus coincidencias), en orden de puntuación. */
function mergeHits(found: Related[], q: string): SearchHit[] {
  const terms = wordsOf(q)
  const out: SearchHit[] = []
  for (const { doc, text } of found) {
    const snippet = snippetOf(text, terms)
    const matches = doc.hit.matches?.map((m) => ({ ...m, snippet }))
    const prev = doc.hit.kind === 'conversation' ? out.find((h) => sameHit(h, doc.hit)) : undefined
    if (prev) {
      prev.matchCount = (prev.matchCount ?? 1) + 1
      if ((prev.matches?.length ?? 0) < 5 && matches) prev.matches = [...(prev.matches ?? []), ...matches]
      continue
    }
    out.push({ ...doc.hit, snippet: doc.hit.kind === 'memory' ? doc.hit.snippet : snippet, matches, semantic: true })
  }
  return out
}

/** Con menos memoria que esta (los espacios de kywai cloud tienen 2 GB) el modelo no se carga, salvo KYWAI_SEMANTIC=1. */
export const SEMANTIC_MIN_MEMORY = 4 * 1024 ** 3

/** KYWAI_SEMANTIC=0 lo apaga y =1 lo enciende aunque haya poca memoria; si no, depende de la memoria. */
export function semanticAllowed(env: NodeJS.ProcessEnv = process.env, memory: () => number = usableMemory): boolean {
  if (env.KYWAI_SEMANTIC === '0') return false
  if (env.KYWAI_SEMANTIC === '1') return true
  return memory() >= SEMANTIC_MIN_MEMORY
}

// Los trozos de cada mensaje y su huella, para no volver a calcularlos en cada búsqueda.
const prepared = new WeakMap<object, { text: string; hashes: string[] }>()

function hashesOf(d: HistoryDocument): string[] {
  const hit = prepared.get(d.owner)
  if (hit && hit.text === d.text) return hit.hashes
  const hashes = chunkText(d.text).map(hashOf)
  prepared.set(d.owner, { text: d.text, hashes })
  return hashes
}

/** Deja respirar al proceso principal en mitad de un repaso largo. */
function breather(): () => Promise<void> {
  let last = Date.now()
  return async () => {
    if (Date.now() - last < 12) return
    await new Promise<void>((r) => setImmediate(r))
    last = Date.now()
  }
}

/** Algo parecido a lo buscado: de dónde sale y el trozo que más se parece. */
interface Related {
  doc: HistoryDocument
  text: string
}

/** De la puntuación de cada trozo, el mejor de cada documento, ordenados. */
function bestOf(owners: number[], pieces: number[], scores: number[]): { order: number[]; piece: Map<number, number> } {
  const top = new Map<number, number>()
  const piece = new Map<number, number>()
  scores.forEach((s, k) => {
    if (s <= 0 || s <= (top.get(owners[k]) ?? 0)) return
    top.set(owners[k], s)
    piece.set(owners[k], pieces[k])
  })
  return { order: [...top].sort((a, b) => b[1] - a[1]).map(([i]) => i), piece }
}

type Ranked = ReturnType<typeof bestOf>

/** Por palabras: las que comparten raíz con las de la pregunta, primero lo que lleva las más raras. No usa modelo. */
async function byWords(q: string, docs: HistoryDocument[]): Promise<Ranked> {
  const terms = [...new Set(wordsOf(q))]
  const pause = breather()
  const owners: number[] = []
  const pieces: number[] = []
  const chunks: string[] = []
  let chars = 0
  let total = 0
  for (let i = 0; i < docs.length; i++) {
    chars += docs[i].text.length
    total += Math.max(1, Math.ceil(docs[i].text.length / CHUNK_CHARS))
    const plain = foldedText(docs[i])
    if (terms.some((t) => countStem(plain, t, 1))) {
      chunkText(docs[i].text).forEach((c, k) => {
        owners.push(i)
        pieces.push(k)
        chunks.push(c)
      })
    }
    await pause()
  }
  return bestOf(owners, pieces, wordScores(terms, chunks, total, chars / Math.max(1, total)))
}

/** Por significado, si el modelo está listo; si no, lo pone en marcha y lo dice en la nota. */
async function byMeaning(q: string, docs: HistoryDocument[]): Promise<{ ranked?: Ranked; note?: string; noteStays?: boolean }> {
  if (!semanticAllowed()) return {}
  const broken = { note: tr('La búsqueda por significado no ha arrancado en este equipo: salen solo los parecidos por palabras.'), noteStays: true }
  try {
    if (!worker?.isReady) {
      if (failed && Date.now() - failedAt < RETRY_MS) return broken
      failed = null
      warmUp()
      indexInBackground(docs)
      return { note: tr('Preparando la búsqueda por significado (la primera vez baja el modelo, unos 135 MB)…') }
    }
    const pause = breather()
    const idx = await loadIndex()
    const missing: HistoryDocument[] = []
    for (const d of docs) {
      if (hashesOf(d).some((h) => !idx.has(h))) missing.push(d)
      await pause()
    }
    await indexTexts(missing.slice(0, INLINE).flatMap((d) => chunkText(d.text)).slice(0, INLINE), 20_000)
    const later = missing.filter((d) => hashesOf(d).some((h) => !idx.has(h)))
    if (later.length) indexInBackground(later)
    const [qv] = await embed([QUERY_PREFIX + q], 15_000)
    const owners: number[] = []
    const pieces: number[] = []
    const scores: number[] = []
    for (let i = 0; i < docs.length; i++) {
      hashesOf(docs[i]).forEach((h, k) => {
        const v = idx.get(h)
        if (!v) return
        owners.push(i)
        pieces.push(k)
        scores.push(similarity(qv, v))
      })
      await pause()
    }
    const picked = new Set(pickSemantic(scores, MAX_RELATED))
    const ranked = bestOf(owners, pieces, scores.map((s, k) => (picked.has(k) ? s : 0)))
    return later.length ? { ranked, note: tr('Por significado: buscado en {n} de {m} mensajes; el resto se está preparando.', { n: docs.length - later.length, m: docs.length }) } : { ranked }
  } catch (e) {
    console.warn('[cowork] la búsqueda por significado falló:', e instanceof Error ? e.message : e)
    return broken
  }
}

/** Los candidatos que se miran por significado antes de juntarlos con los de palabras. */
const MAX_RELATED = 200

/** Lo del historial que más se parece a la pregunta, juntando palabras y significado, de mejor a peor. */
async function related(q: string, docs: HistoryDocument[], first: number[] = []): Promise<{ found: Related[]; note?: string; noteStays?: boolean }> {
  const [words, meaning] = await Promise.all([byWords(q, docs), byMeaning(q, docs)])
  const lists = [first, words.order, meaning.ranked?.order ?? []]
  const found = fuseRanks(lists).map((i) => {
    const chunks = chunkText(docs[i].text)
    return { doc: docs[i], text: chunks[words.piece.get(i) ?? meaning.ranked?.piece.get(i) ?? 0] ?? docs[i].text }
  })
  return { found, note: meaning.note, noteStays: meaning.noteStays }
}

/**
 * Añade a lo que encontró la búsqueda exacta lo que se parece (por palabras y por significado). Nunca falla: si el
 * modelo no está o algo va mal, sale lo que haya con una nota que lo dice.
 */
export async function withSemantic(query: unknown, options: SearchOptions, exact: SearchResult): Promise<SearchResult> {
  const q = typeof query === 'string' ? query.trim().slice(0, 300) : ''
  if (!wantsSemantic(q, exact.total)) return exact
  try {
    const docs = historyDocuments(options)
    if (!docs.length) return exact
    const r = await related(q, docs)
    const limit = Math.max(5, (options.limit ?? 40) - exact.hits.length)
    const extra = mergeHits(r.found, q)
      .filter((h) => !exact.hits.some((e) => sameHit(e, h)))
      .slice(0, limit)
    return { hits: [...exact.hits, ...extra], total: exact.total + extra.length, ...(r.note ? { note: r.note } : {}), ...(r.noteStays ? { noteStays: true } : {}) }
  } catch (e) {
    console.warn('[cowork] la búsqueda de lo parecido falló:', e instanceof Error ? e.message : e)
    return exact
  }
}

/** Un trozo del historial para un agente: el resultado y el texto que mejor contesta. */
export interface AgentFinding {
  hit: SearchHit
  text: string
}

/**
 * La búsqueda para los agentes (herramienta buscar_chats): siempre por relevancia, con lo que lleva todas las palabras
 * tal cual por delante. Lo que va entre comillas se busca solo tal cual.
 */
export async function searchForAgent(query: string, options: SearchOptions & { limit: number; agent?: string }): Promise<{ found: AgentFinding[]; note?: string }> {
  const q = query.trim().slice(0, 300)
  const docs = historyDocuments(options)
  const terms = parseQuery(q)
  if (!docs.length || !terms.length) return { found: [] }
  const exact = docs.flatMap((d, i) => (terms.every((t) => foldedText(d).includes(t)) ? [i] : []))
  if (/^["“«].*["”»]$/.test(q)) {
    return { found: exact.slice(0, options.limit).map((i) => ({ hit: docs[i].hit, text: snippetOf(docs[i].text, terms, 600) })) }
  }
  const r = await related(q, docs, exact)
  return { found: r.found.slice(0, options.limit).map(({ doc, text }) => ({ hit: doc.hit, text })), note: r.note }
}
