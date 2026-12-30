// Ver trabajar a los agentes de catálogo (22 dic 2026: «no puedo ver en vivo lo que está haciendo, solo me pone que
// está trabajando»). Se lanzaban pidiéndoles solo la respuesta final, así que «En vivo» no tenía nada que enseñar hasta
// que acababan. Los que saben contar sus pasos (un evento JSON por línea) dicen cómo en su ficha del catálogo
// (`CliAgentSpec.live`): aquí esos eventos se pasan a los que ya entienden los analizadores de Claude y de Gemini, y la
// respuesta final sigue pasando por el analizador de siempre (generic.ts), con sus mismos avisos de sesión y de cuota.
import type { CliAgentSpec } from '@shared/types'
import { createClaudeParser } from './claude'
import { createGeminiParser } from './gemini'
import { num, obj, str } from './spawn'
import type { JsonlParser, ParserCallbacks, RunAgentResult } from './types'

type Json = Record<string, unknown>
export type LiveFormat = NonNullable<CliAgentSpec['live']>['format']

/** Lo que se va sabiendo de la respuesta mientras llegan los pasos. */
export interface LiveReply {
  text: string
  /** Por qué no pudo (lo dice el propio programa), o ''. */
  error: string
  /** Lo que ha gastado y la conversación que se puede retomar, si el programa lo dice. */
  usage?: RunAgentResult['usage']
  sessionId?: string
}

export interface LiveSteps {
  /** Un evento del programa. Devuelve false si no es de los suyos (una línea JSON cualquiera). */
  event(o: Json): boolean
  /** Ya contó su final (JsonlParser.ended). */
  ended?(): boolean
  reply(): LiveReply
}

const first = (a: Json, ...names: string[]): string => {
  for (const n of names) if (str(a[n])) return str(a[n])
  return ''
}

/** Las herramientas de Antigravity con los nombres de Gemini CLI, para que se vean igual. */
export function agyTool(name: string, p: Json): { name: string; params: Json } {
  const file = first(p, 'TargetFile', 'AbsolutePath', 'FilePath', 'Path', 'file_path', 'path')
  switch (name) {
    case 'run_command':
      return { name: 'run_shell_command', params: { command: first(p, 'CommandLine', 'command') } }
    case 'view_file':
    case 'read_file':
      return { name: 'read_file', params: { file_path: file } }
    case 'write_to_file':
    case 'write_file':
      return { name: 'write_file', params: { file_path: file, content: first(p, 'CodeContent', 'Content', 'content') } }
    case 'replace_file_content':
      return { name: 'replace', params: { file_path: file, old_string: first(p, 'TargetContent'), new_string: first(p, 'ReplacementContent') } }
    case 'multi_replace_file_content': {
      const chunks = (Array.isArray(p.ReplacementChunks) ? p.ReplacementChunks : []).map(obj).filter((c): c is Json => !!c)
      return {
        name: 'replace',
        params: { file_path: file, old_string: chunks.map((c) => str(c.TargetContent)).join('\n'), new_string: chunks.map((c) => str(c.ReplacementContent)).join('\n') }
      }
    }
    case 'list_dir':
      return { name: 'list_directory', params: { path: first(p, 'DirectoryPath') || file } }
    case 'find_by_name':
      return { name: 'glob', params: { pattern: first(p, 'Pattern'), path: first(p, 'SearchDirectory') } }
    case 'grep_search':
      return { name: 'grep_search', params: { pattern: first(p, 'Query', 'pattern'), path: first(p, 'SearchPath') } }
    case 'search_web':
      return { name: 'web_search', params: { query: first(p, 'query', 'Query') } }
    case 'read_url_content':
      return { name: 'web_fetch', params: { url: first(p, 'Url', 'url') } }
    default:
      return { name, params: p }
  }
}

/** Las de OpenCode (y NVIDIA y Kilo, que son OpenCode por dentro). */
export function openCodeTool(name: string, p: Json): { name: string; params: Json } {
  const file = first(p, 'filePath', 'path')
  switch (name) {
    case 'bash':
      return { name: 'run_shell_command', params: { command: str(p.command) } }
    case 'read':
      return { name: 'read_file', params: { file_path: file } }
    case 'write':
      return { name: 'write_file', params: { file_path: file, content: str(p.content) } }
    case 'edit':
      return { name: 'replace', params: { file_path: file, old_string: str(p.oldString), new_string: str(p.newString) } }
    case 'list':
      return { name: 'list_directory', params: { path: file } }
    case 'grep':
      return { name: 'grep_search', params: p }
    case 'webfetch':
      return { name: 'web_fetch', params: p }
    case 'websearch':
      return { name: 'web_search', params: p }
    case 'todowrite':
      return { name: 'write_todos', params: p }
    default:
      return { name, params: p }
  }
}

function errorText(e: unknown): string {
  if (typeof e === 'string') return e
  const o = obj(e)
  if (!o) return ''
  const inner = str(obj(o.data)?.message) || str(o.message)
  return [str(o.name) || str(o.type), inner].filter(Boolean).join(': ')
}

/** Antigravity CLI: `agy -p … --output-format stream-json` (antigravity.google/docs/cli/headless). */
function agySteps(cb: ParserCallbacks): LiveSteps {
  const tools = createGeminiParser(cb)
  // Texto de cada respuesta, por conversación y paso: sus subagentes repiten los números de paso.
  const texts = new Map<string, string>()
  const called = new Map<string, string>()
  let last = ''
  let shown = ''
  let result: Json | null = null
  return {
    event(o) {
      const type = str(o.event)
      if (type === 'init') return true
      if (type === 'result') {
        result = obj(o.result)
        const text = str(result?.response).trim()
        if (text && text !== shown.trim()) cb.onTrace?.({ type: 'text', id: 'agy:final', text })
        return true
      }
      if (type !== 'step_update') return false
      const s = obj(o.step_update)
      if (!s) return true
      const id = `agy:${str(s.conversation_id)}:${String(s.step_index ?? '')}`
      const kind = str(s.step_type)
      if (kind === 'agent_response') {
        const delta = str(s.text_delta)
        if (!delta) {
          // Un paso de respuesta abierto y sin texto: está razonando.
          if (str(s.state) === 'ACTIVE' && !texts.has(id)) cb.onThinking?.('')
          return true
        }
        const before = texts.get(id) ?? ''
        // El cierre puede traer el texto entero en vez del trozo que falta.
        const text = str(s.state) === 'DONE' && before && delta.startsWith(before) ? delta : before + delta
        texts.set(id, text)
        last = id
        shown = text
        cb.onTrace?.({ type: 'text', id, text })
        cb.onActivity?.('Redactando', 'text')
      } else if (kind === 'tool') {
        const info = obj(s.tool_info) ?? {}
        const t = agyTool(str(info.name) || str(s.tool_name), obj(info.parameters) ?? {})
        // El primer aviso puede llegar sin los datos (qué archivo, qué comando): se completa cuando los trae.
        const seen = JSON.stringify(t)
        if (called.get(id) === undefined || (obj(info.parameters) && called.get(id) !== seen)) {
          called.set(id, seen)
          tools.line({ type: 'tool_use', tool_id: id, tool_name: t.name, parameters: t.params })
        }
        const failed = errorText(info.error)
        if (str(s.state) === 'DONE' || failed) {
          tools.line({ type: 'tool_result', tool_id: id, status: failed ? 'error' : 'success', output: str(info.output), ...(failed ? { error: failed } : {}) })
        }
      }
      return true
    },
    ended: () => !!result,
    reply() {
      const status = str(result?.status)
      const failed = !!result && status !== 'SUCCESS'
      return {
        text: str(result?.response).trim() || (texts.get(last) ?? '').trim(),
        error: failed ? errorText(result?.error) || status || 'error' : ''
      }
    }
  }
}

/** OpenCode, NVIDIA y Kilo: `run … --format json` (comprobado con OpenCode 1.19.6). */
function openCodeSteps(cb: ParserCallbacks): LiveSteps {
  const tools = createGeminiParser(cb)
  const texts: string[] = []
  let error = ''
  return {
    event(o) {
      const part = obj(o.part)
      switch (str(o.type)) {
        case 'step_start':
          cb.onThinking?.('')
          return true
        case 'step_finish':
          return true
        case 'reasoning':
          if (str(part?.text).trim()) cb.onTrace?.({ type: 'thinking', text: str(part?.text) })
          cb.onThinking?.(str(part?.text))
          return true
        case 'text': {
          const text = str(part?.text).trim()
          if (!text) return true
          texts.push(text)
          cb.onTrace?.({ type: 'text', text })
          cb.onActivity?.('Redactando', 'text')
          return true
        }
        case 'tool_use': {
          const state = obj(part?.state) ?? {}
          const id = str(part?.callID) || str(part?.id)
          const t = openCodeTool(str(part?.tool), obj(state.input) ?? {})
          tools.line({ type: 'tool_use', tool_id: id, tool_name: t.name, parameters: t.params })
          const failed = str(state.status) === 'error'
          if (failed || str(state.status) === 'completed') {
            tools.line({ type: 'tool_result', tool_id: id, status: failed ? 'error' : 'success', output: str(state.output), ...(failed ? { error: errorText(state.error) || 'error' } : {}) })
          }
          return true
        }
        case 'error':
          error = errorText(o.error) || 'error'
          return true
        default:
          return false
      }
    },
    reply: () => ({ text: texts.join('\n\n'), error })
  }
}

/** Claude Code con otro modelo (DeepSeek, Kimi, GLM, Strata) y Qwen Code, que habla igual: `--output-format stream-json`. */
function claudeSteps(cb: ParserCallbacks): LiveSteps {
  // Sin los límites de uso: son los de la cuenta de Claude y aquí paga otro.
  const inner: JsonlParser = createClaudeParser({ ...cb, onRateLimit: undefined })
  let result: Json | null = null
  let last = ''
  return {
    event(o) {
      const type = str(o.type)
      if (!type) return false
      inner.line(o)
      if (type === 'result') result = o
      else if (type === 'assistant' && !o.parent_tool_use_id) {
        const content = obj(o.message)?.content
        for (const b of Array.isArray(content) ? content : []) if (str(obj(b)?.type) === 'text' && str(obj(b)?.text).trim()) last = str(obj(b)?.text)
      }
      return true
    },
    reply() {
      const said = str(result?.result).trim()
      const failed = result?.is_error === true || (!!result && str(result.subtype) !== 'success')
      return { text: failed ? last.trim() : said || last.trim(), error: failed ? said || str(result?.subtype) || 'error' : '' }
    }
  }
}

/** Alter Zero: `-p --output-format stream-json` (comprobado con 0.23.0). */
function alterZeroSteps(cb: ParserCallbacks): LiveSteps {
  const tools = createGeminiParser(cb)
  let last = ''
  let sessionId = ''
  let result: Json | null = null
  return {
    event(o) {
      const type = str(o.type)
      if (type === 'session.started') {
        sessionId = str(o.session_id)
        return true
      }
      if (type === 'result') {
        result = o
        sessionId = str(o.session_id) || sessionId
        return true
      }
      if (type !== 'item.started' && type !== 'item.completed') return /^(turn|item|session)\./.test(type)
      const item = obj(o.item) ?? {}
      const id = `az:${str(item.id)}`
      if (str(item.type) === 'agent_message') {
        const text = str(item.text).trim()
        if (text && type === 'item.completed') {
          last = text
          cb.onTrace?.({ type: 'text', id, text })
          cb.onActivity?.('Redactando', 'text')
        }
      } else if (str(item.type) === 'tool_call') {
        const args = obj(item.arguments) ?? {}
        const t = openCodeTool(str(item.name).replace(/^mcp__[\w-]+?__/, ''), { ...args, filePath: args.file_path, oldString: args.old_string, newString: args.new_string })
        if (type === 'item.started') tools.line({ type: 'tool_use', tool_id: id, tool_name: t.name, parameters: t.params })
        else {
          const failed = str(item.status) !== 'completed'
          tools.line({ type: 'tool_result', tool_id: id, status: failed ? 'error' : 'success', output: str(item.output), ...(failed ? { error: str(item.output) || 'error' } : {}) })
        }
      }
      return true
    },
    reply() {
      const failed = result?.is_error === true
      const u = obj(result?.usage)
      return {
        text: str(result?.result).trim() || last,
        error: failed ? str(result?.error) || str(result?.subtype) || 'error' : '',
        ...(u ? { usage: { input: num(u.input_tokens), output: num(u.output_tokens) } } : {}),
        ...(sessionId ? { sessionId } : {})
      }
    }
  }
}

export function liveSteps(format: LiveFormat, cb: ParserCallbacks): LiveSteps {
  return format === 'agy' ? agySteps(cb) : format === 'opencode' ? openCodeSteps(cb) : format === 'alter-zero' ? alterZeroSteps(cb) : claudeSteps(cb)
}

/** Una versión antigua del programa que aún no conoce la opción de contar los pasos (o la del razonamiento). */
export const UNKNOWN_OPTION_RE =
  /flags? provided but not defined|(?:unknown|unrecognized|unexpected|invalid) (?:option|flag|argument|arguments)|(?:invalid|unsupported|unknown) (?:output[ -]?format|value)[^\n]{0,60}(?:json|format)/i
