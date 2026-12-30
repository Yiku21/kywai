// Agente kywai: el modelo propio de kywai por el portal de Mi cuenta. Aquí no se llama a ningún servidor: el portal y
// el modelo son de mentira.
import { describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { buildAgent, catalogEntry } from '@shared/agentCatalog'
import { DEFAULT_AGENTS, DEFAULT_STATIONS } from '@shared/defaults'
import { __forgetKywaiState, checkKywai, KYWAI_EXPERT_SYSTEM, kywaiStrongModel, stripKywaiNotes, explainKywaiError, KYWAI_SYSTEM, kywaiAgentInfo, kywaiHasTerminal, kywaiReadsImages, kywaiModelState, kywaiPortal, kywaiProblem, kywaiVisionProblem, KYWAI_NO_VISION, KYWAI_NO_CREDITS, KYWAI_OFFLINE, KYWAI_TOO_FAST, linkedKywaiPortal, runKywai, type KywaiModelState } from './kywai'
import type { PostResult } from './lmstudio'
import { KYWAI_CLAUDE_TOOLS, kywaiClaudeSpec } from './kywaiClaude'
import type { RunAgentOptions, RunAgentResult } from './types'
import { alterZeroMcpJson, kywaiAlterZeroSpec, kywaiProvidersToml } from './kywaiAlterZero'
import { existsSync, readFileSync } from 'node:fs'
import { tr } from '@shared/i18n'
import type { LocalExtraTools } from './localTools'
import { isOpenModel, isTextOnly } from './index'

const portal = { base: 'https://cuenta.example', token: 'u1.abc' }
const ESTADO = { enabled: true, online: true, model: 'ornith', perCredit: 20, perMinute: 30, credits: 7, used: 3, leftInBlock: 17 }
const ok: KywaiModelState = { status: 'ok', online: true, model: 'ornith', perCredit: 20, perMinute: 30, credits: 7, leftInBlock: 17, context: 16_384, messages: false, vision: null, dexter: false, expert: null }

const fetchOf = (status: number, body: unknown) => async (url: string, init?: { headers?: Record<string, string> }) => {
  expect(url).toBe('https://cuenta.example/api/modelo/estado')
  expect(init?.headers?.Authorization).toBe('Bearer u1.abc')
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

const agent = { id: 'kywai', name: 'Agente kywai', provider: 'kywai', model: 'ornith' } as AgentConfig
const reply = (content: string, status = 200): PostResult => ({
  ok: status === 200,
  status,
  statusText: '',
  text: status === 200 ? JSON.stringify({ choices: [{ message: { role: 'assistant', content, reasoning_content: 'pienso…' } }], usage: { prompt_tokens: 9, completion_tokens: 4 } }) : content
})

function run(replies: PostResult[], opts: { direct?: boolean; quick?: boolean; state?: KywaiModelState } = {}) {
  const got: { path: string; body: Record<string, unknown> }[] = []
  const post = async (path: string, body: string): Promise<PostResult> => {
    got.push({ path, body: JSON.parse(body) })
    return replies.shift() ?? reply('')
  }
  const thinking: string[] = []
  const res = runKywai(
    { agent, model: 'ornith', prompt: 'hola', cwd: process.cwd(), mode: 'work', signal: new AbortController().signal, direct: opts.direct ?? true, quick: opts.quick, onThinking: (t) => thinking.push(t) },
    portal,
    { post, state: async () => opts.state ?? ok }
  )
  return { res, got, thinking }
}

describe('Agente kywai', () => {
  it('en kywai Cloud llega con el secreto del espacio', () => {
    expect(kywaiPortal({})).toBeNull()
    expect(kywaiPortal({ KYWAI_VOZ_URL: 'https://cuenta.example/api/voz', KYWAI_VOZ_SECRETO: 'u1.abc' })).toBeNull()
    expect(kywaiPortal({ KYWAI_CLOUD: '1', KYWAI_VOZ_URL: 'http://cuenta.example/api/voz', KYWAI_VOZ_SECRETO: 'u1.abc' })).toBeNull()
    expect(kywaiPortal({ KYWAI_CLOUD: '1', KYWAI_VOZ_URL: 'https://cuenta.example/api/voz/', KYWAI_VOZ_SECRETO: 'u1.abc' })).toEqual(portal)
  })

  it('en la app del equipo llega con la cuenta kywai enlazada (token kyl_), y sin ella no hay por dónde', () => {
    const cuenta = { base: 'https://cuenta.example', headers: { authorization: 'Bearer kyl_u1.secreto' } }
    expect(kywaiPortal({}, () => cuenta)).toEqual({ base: 'https://cuenta.example', token: 'kyl_u1.secreto' })
    expect(kywaiPortal({}, () => null)).toBeNull()
    // Solo vale un token de enlace y por https: otra extensión con otra cabecera no sirve para llegar al modelo.
    expect(linkedKywaiPortal({ base: 'https://cuenta.example', headers: { Authorization: 'Bearer otra-cosa' } })).toBeNull()
    expect(linkedKywaiPortal({ base: 'http://cuenta.example', headers: { Authorization: 'Bearer kyl_u1.secreto' } })).toBeNull()
    expect(linkedKywaiPortal({ base: 'https://cuenta.example', headers: {} })).toBeNull()
    // En kywai Cloud manda el espacio: la cuenta enlazada no se mira.
    expect(kywaiPortal({ KYWAI_CLOUD: '1', KYWAI_VOZ_URL: 'https://cuenta.example/api/voz', KYWAI_VOZ_SECRETO: 'u1.abc' }, () => cuenta)).toEqual(portal)
    expect(kywaiPortal({ KYWAI_CLOUD: '1' }, () => cuenta)).toBeNull()
  })

  it('lee del portal si responde, cuánto cuesta y lo que queda', async () => {
    expect(await kywaiModelState(portal, fetchOf(200, ESTADO))).toEqual(ok)
    expect(await kywaiModelState(portal, fetchOf(200, { ...ESTADO, context: 32_768 }))).toMatchObject({ context: 32_768 })
    expect(await kywaiModelState(portal, fetchOf(200, { ...ESTADO, dexter: { enabled: true, slots: 2 } }))).toMatchObject({ dexter: true })
    // El portal aún no tiene el modelo configurado, es un portal antiguo o no contesta: no se puede usar, y se dice por qué.
    expect((await kywaiModelState(portal, fetchOf(200, { ...ESTADO, enabled: false }))).status).toBe('unavailable')
    expect((await kywaiModelState(portal, fetchOf(404, {}))).status).toBe('old')
    expect((await kywaiModelState(portal, fetchOf(403, {}))).status).toBe('auth')
    expect((await kywaiModelState(portal, fetchOf(500, {}))).status).toBe('down')
    expect((await kywaiModelState(portal, async () => Promise.reject(new Error('sin red')))).status).toBe('down')
  })

  it('dice por qué no puede trabajar', async () => {
    expect(kywaiProblem(ok)).toBeNull()
    expect(kywaiProblem({ ...ok, online: false })).toMatch(/no está disponible ahora mismo/)
    expect(kywaiProblem({ ...ok, status: 'old' })).toMatch(/aún no está disponible/)
    // Sin por dónde llegar (la app del equipo sin la cuenta enlazada): dice que hay que enlazarla.
    expect(await checkKywai(false, null)).toEqual({ ok: false, reason: 'El agente de kywai necesita tu cuenta kywai: enlázala en ⚙ → Ajustes → Conectores' })
    // En la app del equipo, un «no» a la cuenta es que el enlace ya no vale; en la nube, que no está disponible ahora.
    expect(kywaiProblem({ ...ok, status: 'auth' }, false)).toMatch(/necesita tu cuenta kywai/)
    expect(kywaiProblem({ ...ok, status: 'auth' }, true)).toMatch(/no está disponible ahora mismo/)
  })

  it('«Añadir un agente» sabe si es la nube, si falta enlazar la cuenta y cuánto cuesta', async () => {
    // La app del equipo sin cuenta enlazada: se enseña igual, para enlazarla desde ahí.
    expect(await kywaiAgentInfo(null, false)).toMatchObject({ available: false, online: false, cloud: false, needsLink: true })
    // Un espacio de la nube sin su secreto no pide enlazar nada.
    expect(await kywaiAgentInfo(null, true)).toMatchObject({ available: false, cloud: true, needsLink: false })
    const real = globalThis.fetch
    const answer = (status: number, body: unknown) => {
      globalThis.fetch = (async () => ({ ok: status >= 200 && status < 300, status, json: async () => body })) as unknown as typeof fetch
    }
    try {
      __forgetKywaiState()
      answer(200, ESTADO)
      const enlazada = { base: 'https://cuenta.example', token: 'kyl_u1.secreto' }
      expect(await kywaiAgentInfo(enlazada, false)).toEqual({ available: true, online: true, perCredit: 20, perMinute: 30, credits: 7, leftInBlock: 17, cloud: false, needsLink: false })
      // Otra cuenta enlazada no reutiliza lo guardado de la anterior; y un enlace que el portal ya no acepta pide enlazar de nuevo.
      answer(401, {})
      expect(await kywaiAgentInfo({ ...enlazada, token: 'kyl_u2.otro' }, false)).toMatchObject({ available: false, needsLink: true })
      // `fresh` (recién enlazada) pregunta otra vez aunque haya algo guardado.
      answer(200, { ...ESTADO, credits: 300 })
      expect(await kywaiAgentInfo({ ...enlazada, token: 'kyl_u2.otro' }, false)).toMatchObject({ available: false })
      expect(await kywaiAgentInfo({ ...enlazada, token: 'kyl_u2.otro' }, false, true)).toMatchObject({ available: true, credits: 300, needsLink: false })
    } finally {
      globalThis.fetch = real
      __forgetKywaiState()
    }
  })

  it('cada «no» del portal tiene su trato: sin créditos, tope por minuto y fuera de línea', () => {
    expect(explainKywaiError(402, 'x', 20)).toMatchObject({ errorKind: 'quota', errorMessage: expect.stringContaining('cada 20 respuestas') })
    // El tope por minuto es pasajero: lleva «429» para que el orquestador lo repita al rato en cualquier idioma.
    expect(explainKywaiError(429, 'x')).toMatchObject({ errorKind: 'failed', errorMessage: expect.stringContaining('(429)') })
    for (const status of [502, 503, 504]) expect(explainKywaiError(status, '<html>')).toMatchObject({ errorKind: 'offline' })
    expect(explainKywaiError(500, 'x')).toBeNull()
    expect(explainKywaiError(400, 'x')).toBeNull()
  })

  it('un mensaje directo va con el modelo de kywai y la instrucción del idioma; el razonamiento no sale en la respuesta', async () => {
    const { res, got, thinking } = run([reply('¡Hola! ¿En qué te ayudo?')])
    expect(await res).toMatchObject({ ok: true, text: '¡Hola! ¿En qué te ayudo?', usage: { input: 9, output: 4 }, model: 'ornith' })
    expect(got[0].path).toBe('/v1/chat/completions')
    expect(got[0].body.model).toBe('ornith')
    expect(got[0].body.messages).toEqual([
      { role: 'system', content: KYWAI_SYSTEM },
      { role: 'user', content: 'hola' }
    ])
    expect(got[0].body.tools).toBeUndefined()
    expect(thinking).toEqual(['pienso…'])
  })

  it('en una tarea lleva las herramientas de kywai y las dos instrucciones', async () => {
    const { res, got } = run([reply('Hecho.')], { direct: false })
    expect(await res).toMatchObject({ ok: true, text: 'Hecho.' })
    const messages = got[0].body.messages as { role: string; content: string }[]
    expect(messages[0].role).toBe('system')
    expect(messages[0].content).toMatch(/^Eres un agente de IA.*Eres el Agente kywai.*modelo Ornith.*Responde siempre en el idioma en que te escribe el usuario\.$/)
    expect((got[0].body.tools as unknown[]).length).toBeGreaterThan(0)
  })

  it('la respuesta rápida ⚡ va sin herramientas y sin el mensaje que dice que las tiene: una sola respuesta, un solo cobro', async () => {
    const { res, got } = run([reply('París.')], { direct: false, quick: true })
    expect(await res).toMatchObject({ ok: true, text: 'París.' })
    expect(got).toHaveLength(1)
    expect(got[0].body.tools).toBeUndefined()
    const messages = got[0].body.messages as { role: string; content: string }[]
    expect(messages[0]).toMatchObject({ role: 'system', content: expect.stringMatching(/^Eres el Agente kywai/) })
    expect(messages[0].content).not.toContain('Tienes herramientas')
  })

  it('sin créditos queda como sin cuota (la tarea pasa a otro agente) y no insiste', async () => {
    const { res, got } = run([reply('{"error":{"message":"sin créditos","type":"kywai_creditos"}}', 402)])
    expect(await res).toMatchObject({ ok: false, errorKind: 'quota', errorMessage: expect.stringContaining('no te quedan créditos') })
    expect(got).toHaveLength(1)
  })

  it('con el túnel caído (502 de Caddy) o el modelo apagado dice «no disponible» sin gastar nada', async () => {
    const caido = run([reply('<html>Bad Gateway</html>', 502)])
    expect(await caido.res).toMatchObject({ ok: false, errorKind: 'offline', errorMessage: expect.stringContaining('no está disponible') })
    const apagado = run([], { state: { ...ok, online: false } })
    expect(await apagado.res).toMatchObject({ ok: false, errorKind: 'offline' })
    expect(apagado.got).toHaveLength(0)
  })

  it('se añade desde el catálogo, no viene de fábrica, y se reparte como un modelo abierto sin terminal', () => {
    expect(DEFAULT_AGENTS.some((a) => a.provider === 'kywai')).toBe(false)
    expect(catalogEntry('kywai')).toMatchObject({ kind: 'builtin', needsKywai: true })
    const built = buildAgent({ presetId: 'kywai' }, [], DEFAULT_STATIONS)
    expect(built.agent).toMatchObject({ id: 'kywai', provider: 'kywai', model: 'ornith', stationId: 'st-kywai', enabled: true })
    expect(built.station).toMatchObject({ id: 'st-kywai' })
    expect(() => buildAgent({ presetId: 'kywai' }, [built.agent], DEFAULT_STATIONS)).toThrow(/ya está en tu equipo/)
    expect(isOpenModel('kywai')).toBe(true)
    expect(isTextOnly('kywai')).toBe(false)
  })
})

describe('Agente kywai: que la tarea quepa en su memoria', () => {
  const tool = (id: string, name: string, args: Record<string, unknown>): PostResult => ({
    ok: true,
    status: 200,
    statusText: '',
    text: JSON.stringify({ choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }], usage: { prompt_tokens: 100, completion_tokens: 10 } })
  })
  const chars = (body: Record<string, unknown>): number => JSON.stringify(body.messages).length + JSON.stringify(body.tools ?? []).length
  const task = (prompt: string, replies: PostResult[], state: KywaiModelState = ok) => {
    const got: Record<string, unknown>[] = []
    const post = async (_path: string, body: string): Promise<PostResult> => {
      got.push(JSON.parse(body))
      return replies.shift() ?? reply('Hecho.')
    }
    const res = runKywai({ agent, model: 'ornith', prompt, cwd: process.cwd(), mode: 'plan', signal: new AbortController().signal }, portal, { post, state: async () => state })
    return { res, got }
  }

  it('una tarea más larga que el contexto se recorta por el medio antes de mandarla: conserva el principio y el final', async () => {
    const prompt = `PRINCIPIO de la tarea. ${'código y más código. '.repeat(6000)} FINAL: di «hecho».`
    expect(prompt.length).toBeGreaterThan(100_000)
    const { res, got } = task(prompt, [reply('Hecho.')])
    expect(await res).toMatchObject({ ok: true, text: 'Hecho.' })
    expect(got).toHaveLength(1)
    // 16.384 tokens menos el sitio de la respuesta, a ~3 caracteres por token.
    expect(chars(got[0])).toBeLessThan((16_384 - 2048) * 3 + 2000)
    const user = (got[0].messages as { role: string; content: string }[]).find((m) => m.role === 'user')!.content
    expect(user.startsWith('PRINCIPIO de la tarea.')).toBe(true)
    expect(user.endsWith('FINAL: di «hecho».')).toBe(true)
    expect(user).toContain('[recortado para que quepa en la memoria del modelo]')
    // El mensaje de sistema no se toca.
    expect((got[0].messages as { role: string; content: string }[])[0].content).toContain(KYWAI_SYSTEM)
  })

  it('con más contexto en el equipo de kywai cabe más: el tope lo dice el portal', async () => {
    const prompt = `PRINCIPIO. ${'código y más código. '.repeat(6000)} FINAL.`
    const { res, got } = task(prompt, [reply('Hecho.')], { ...ok, context: 65_536 })
    expect(await res).toMatchObject({ ok: true })
    expect((got[0].messages as { role: string; content: string }[]).find((m) => m.role === 'user')!.content).toBe(prompt)
  })

  it('una tarea corta no se toca', async () => {
    const { got, res } = task('Lee el README y dime de qué va.', [reply('Va de kywai.')])
    await res
    expect((got[0].messages as { role: string; content: string }[]).find((m) => m.role === 'user')!.content).toBe('Lee el README y dime de qué va.')
  })

  it('si el servidor dice que no cabe, afina la cuenta, recorta más y lo repite en vez de fallar', async () => {
    // Texto que gasta muchos más tokens de los que se calculan (símbolos sueltos): el servidor lo rechaza la primera vez.
    const prompt = `PRINCIPIO. ${'{}[]();'.repeat(5000)} FINAL.`
    const noCabe: PostResult = { ok: false, status: 400, statusText: '', text: JSON.stringify({ error: { code: 400, message: 'request (16664 tokens) exceeds the available context size (16384 tokens), try increasing it', type: 'exceed_context_size_error' } }) }
    const { res, got } = task(prompt, [noCabe, reply('Hecho.')])
    expect(await res).toMatchObject({ ok: true, text: 'Hecho.' })
    expect(got).toHaveLength(2)
    expect(chars(got[1])).toBeLessThan(chars(got[0]) * 0.95)
  })

  it('si ni recortando cabe, lo explica en claro y no insiste sin fin', async () => {
    const noCabe = (): PostResult => ({ ok: false, status: 400, statusText: '', text: JSON.stringify({ error: { message: 'request (99999 tokens) exceeds the available context size (16384 tokens), try increasing it' } }) })
    const { res, got } = task('hola', [noCabe(), noCabe(), noCabe(), noCabe(), noCabe()])
    expect(await res).toMatchObject({ ok: false, errorKind: 'failed', errorMessage: expect.stringContaining('no cabe en la memoria del agente de kywai') })
    expect(got).toHaveLength(4)
  })

  it('tras leer varios archivos, los resultados antiguos se recortan y el último se conserva', async () => {
    const { res, got } = task('Lee package.json tres veces y resume.', [tool('a', 'read_file', { path: 'package-lock.json' }), tool('b', 'read_file', { path: 'package-lock.json' }), tool('c', 'read_file', { path: 'package-lock.json' }), tool('d', 'read_file', { path: 'package-lock.json' }), tool('e', 'read_file', { path: 'package-lock.json' }), reply('Resumen.')])
    expect(await res).toMatchObject({ ok: true, text: 'Resumen.' })
    const last = got[got.length - 1]
    expect(chars(last)).toBeLessThan((16_384 - 2048) * 3 + 2000)
    const tools = (last.messages as { role: string; content: string }[]).filter((m) => m.role === 'tool')
    expect(tools).toHaveLength(5)
    expect(tools[0].content).toContain('recortado para ahorrar memoria')
    expect(tools[4].content).not.toContain('recortado para ahorrar memoria')
  })
})

describe('Agente kywai con la pizarra (2 dic 2026: «no puedo acceder a la pizarra»)', () => {
  it('en un mensaje directo lleva las colab_*, las usa y kywai las ejecuta', async () => {
    const got: Record<string, unknown>[] = []
    const calls: { name: string; args: Record<string, unknown> }[] = []
    const call = { ok: true, status: 200, statusText: '', text: JSON.stringify({ choices: [{ message: { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'colab_pizarras', arguments: '{}' } }] } }] }) }
    const replies = [call, reply('Listo: la pizarra «kywai» está ordenada.')]
    const res = await runKywai(
      {
        agent,
        model: 'ornith',
        prompt: 'arregla la pizarra kywai',
        cwd: process.cwd(),
        mode: 'work',
        signal: new AbortController().signal,
        direct: true,
        localTools: {
          defs: [{ name: 'colab_pizarras', description: 'Lista tus pizarras', inputSchema: { type: 'object', properties: {} } }],
          run: async (name, args) => {
            calls.push({ name, args })
            return '- kywai [abcdefabcdef] · la tuya'
          },
          note: 'Usa colab_* para la pizarra.'
        }
      },
      portal,
      {
        state: async () => ok,
        post: async (_path, body) => {
          got.push(JSON.parse(body))
          return replies.shift() ?? reply('')
        }
      }
    )
    expect(res.text).toContain('ordenada')
    expect(calls).toEqual([{ name: 'colab_pizarras', args: {} }])
    const tools = got[0].tools as { function: { name: string } }[]
    // Solo las de la pizarra: un mensaje directo no lleva las de la carpeta.
    expect(tools.map((t) => t.function.name)).toEqual(['colab_pizarras'])
    const system = (got[0].messages as { role: string; content: string }[]).find((m) => m.role === 'system')!.content
    expect(system).toContain('Usa colab_* para la pizarra.')
    expect(JSON.stringify(got[1].messages)).toContain('abcdefabcdef')
  })
})

describe('Agente kywai con terminal (Claude Code con el modelo de kywai detrás)', () => {
  const conTerminal: KywaiModelState = { ...ok, messages: true }
  function launch(opts: { quick?: boolean; state?: KywaiModelState; hasClaude?: boolean; hasAlterZero?: boolean; localTools?: LocalExtraTools; result?: RunAgentResult } = {}) {
    const launched: RunAgentOptions[] = []
    const posts: string[] = []
    const res = runKywai(
      { agent, model: 'ornith', prompt: 'ejecuta npm test', cwd: process.cwd(), mode: 'work', signal: new AbortController().signal, quick: opts.quick, localTools: opts.localTools },
      portal,
      {
        state: async () => opts.state ?? conTerminal,
        hasClaude: async () => opts.hasClaude ?? true,
        hasAlterZero: async () => opts.hasAlterZero ?? false,
        runCli: async (o) => {
          launched.push(o)
          return opts.result ?? { ok: true, text: 'hecho', usage: { input: 0, output: 0 } }
        },
        post: async (path) => {
          posts.push(path)
          return reply('sin terminal')
        }
      }
    )
    return { res, launched, posts }
  }

  it('si el portal deja pasar /v1/messages y está claude, la tarea va a Claude Code por el portal', async () => {
    const { res, launched, posts } = launch()
    expect((await res).text).toBe('hecho')
    expect(posts).toEqual([])
    const spec = launched[0].agent.cli!
    expect(spec.command).toBe('claude')
    expect(spec.env).toMatchObject({ ANTHROPIC_BASE_URL: 'https://cuenta.example/api/modelo', ANTHROPIC_AUTH_TOKEN: 'u1.abc', ANTHROPIC_API_KEY: '', ANTHROPIC_MODEL: 'ornith' })
    // Solo las seis herramientas (con todas no cabe en la memoria del modelo) y sin los ajustes ni los MCP del usuario.
    expect(spec.args).toEqual(expect.arrayContaining(['--tools', KYWAI_CLAUDE_TOOLS, '--strict-mcp-config', '--setting-sources', 'project,local']))
    expect(KYWAI_CLAUDE_TOOLS.split(',')).toContain('Bash')
    expect(spec.args).toContain(KYWAI_SYSTEM)
  })

  it('sin permiso del portal, sin claude o en la respuesta rápida ⚡ sigue con su bucle de siempre', async () => {
    for (const o of [{ state: ok }, { hasClaude: false }, { quick: true }]) {
      const { res, launched, posts } = launch(o)
      expect((await res).text).toBe('sin terminal')
      expect(launched).toEqual([])
      expect(posts).toEqual(['/v1/chat/completions'])
    }
  })

  it('con alter-zero trabaja con Alter Zero por la ruta de siempre, con o sin Claude Code y /v1/messages', async () => {
    for (const o of [{ hasClaude: false, hasAlterZero: true }, { state: ok, hasAlterZero: true }]) {
      const { res, launched, posts } = launch(o)
      expect((await res).text).toBe('hecho')
      expect(posts).toEqual([])
      const spec = launched[0].agent.cli!
      expect(spec.command).toBe('alter-zero')
      expect(launched[0].model).toBe('ornith')
      expect(spec.modelEnv).toBe('ALTER_ZERO_MODEL')
      expect(spec.env).toMatchObject({
        ALTER_ZERO_PROVIDER: 'kywai',
        ALTER_ZERO_TOOL_SEARCH: '1',
        ALTER_ZERO_CONTEXT_WINDOW: String(ok.context),
        // Nada que gaste respuestas de más: sin título del hilo y sin el revisor de «auto».
        ALTER_ZERO_THREAD_TITLE: '0',
        DO_NOT_TRACK: '1'
      })
      expect(spec.workArgs).toEqual(['--permission-mode', 'edit'])
      // La clave de la cuenta la pone el relevo: no llega al programa, ni quedan sus archivos al terminar.
      expect(JSON.stringify(spec)).not.toContain('u1.abc')
      expect(existsSync(spec.env!.ALTER_ZERO_PROVIDERS_FILE)).toBe(false)
      expect(spec.args).toContain(KYWAI_SYSTEM)
    }
    // Con los dos, primero Alter Zero (18 dic 2026).
    const both = launch({ hasAlterZero: true })
    await both.res
    expect(both.launched[0].agent.cli!.command).toBe('alter-zero')
  })

  it('el archivo de proveedores de Alter Zero lleva solo el relevo de esta ejecución', () => {
    const toml = kywaiProvidersToml('http://127.0.0.1:9/x')
    expect(toml).toContain('api_base = "http://127.0.0.1:9/x/v1"')
    expect(toml).toContain('api_key_env = "KYWAI_MODELO_TOKEN"')
  })

  it('los «no» del portal por Alter Zero o Claude Code dicen lo mismo que el bucle (créditos, tope por minuto)', async () => {
    const fail = (errorKind: RunAgentResult['errorKind'], errorMessage: string): RunAgentResult => ({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind, errorMessage })
    const sinCreditos = await launch({ hasClaude: false, hasAlterZero: true, result: fail('quota', 'Agente kywai alcanzó su límite de uso') }).res
    expect(sinCreditos).toMatchObject({ errorKind: 'quota', errorMessage: tr(KYWAI_NO_CREDITS, { n: ok.perCredit }) })
    const tope = await launch({ hasClaude: false, hasAlterZero: true, result: fail('failed', 'Agente kywai: alter-zero: HTTP 429: {"error":{"type":"kywai_limite"}}') }).res
    expect(tope).toMatchObject({ errorKind: 'failed', errorMessage: tr(KYWAI_TOO_FAST) })
    const apagado = await launch({ hasClaude: false, hasAlterZero: true, result: fail('failed', 'Agente kywai: alter-zero: HTTP 503: {}') }).res
    expect(apagado).toMatchObject({ errorKind: 'offline', errorMessage: tr(KYWAI_OFFLINE) })
    // Los «no» se reconocen en lo que escribe Alter Zero.
    const spec = kywaiAlterZeroSpec({ model: 'ornith', context: 16384, files: { providers: '/tmp/x/p', mcp: '/tmp/x/m' } })
    expect(new RegExp(spec.quotaPattern!, 'i').test('alter-zero: HTTP 402: {"error":{"type":"kywai_creditos"}}')).toBe(true)
    expect(new RegExp(spec.authPattern!, 'i').test('alter-zero: HTTP 401: {}')).toBe(true)
  })

  it('con la pizarra (colab_*) sigue con su bucle, que las lleva: Claude Code va sin servidores MCP', async () => {
    const pizarra: LocalExtraTools = { defs: [{ name: 'colab_pizarras', description: 'x', inputSchema: { type: 'object', properties: {} } }], run: async () => 'ok' }
    const { res, launched, posts } = launch({ localTools: pizarra })
    expect((await res).text).toBe('sin terminal')
    expect(launched).toEqual([])
    expect(posts).toEqual(['/v1/chat/completions'])
  })

  it('los «no» del portal se reconocen en lo que escribe Claude Code', () => {
    const spec = kywaiClaudeSpec(portal, 'ornith')
    expect(new RegExp(spec.quotaPattern!, 'i').test('API Error: 402 {"error":{"type":"kywai_creditos"}}')).toBe(true)
    expect(new RegExp(spec.authPattern!, 'i').test('API Error: 401 Unauthorized')).toBe(true)
    expect(new RegExp(spec.quotaPattern!, 'i').test('API Error: 500 x')).toBe(false)
  })

  it('lee del portal si deja pasar la API de Anthropic', async () => {
    expect((await kywaiModelState(portal, fetchOf(200, { ...ESTADO, messages: true }))).messages).toBe(true)
    expect((await kywaiModelState(portal, fetchOf(200, ESTADO))).messages).toBe(false)
  })
})

describe('kywaiChat (asistente de kywai pocket)', () => {
  const portal = { base: 'https://cuenta.example', token: 'kyl_x' }
  it('una vuelta sin razonar: texto y herramientas pedidas', async () => {
    const { kywaiChat } = await import('./kywai')
    let body: Record<string, unknown> = {}
    const post = async (path: string, b: string) => {
      expect(path).toBe('/v1/chat/completions')
      body = JSON.parse(b)
      return { ok: true, status: 200, statusText: 'OK', text: JSON.stringify({ choices: [{ message: { content: '<think>a ver</think>Vale', tool_calls: [{ id: 't1', type: 'function', function: { name: 'apuntar', arguments: '{"titulo":"pan"}' } }] } }] }) }
    }
    const r = await kywaiChat([{ role: 'user', content: 'apunta pan' }], { portal, post, tools: [{ type: 'function', function: { name: 'apuntar' } }] })
    expect(r.content).toBe('Vale')
    expect(r.calls).toEqual([{ id: 't1', name: 'apuntar', args: { titulo: 'pan' } }])
    expect(body.enable_thinking).toBe(false)
    expect(body.tool_choice).toBe('auto')
  })

  it('sin créditos: el error ya explicado', async () => {
    const { kywaiChat } = await import('./kywai')
    const post = async () => ({ ok: false, status: 402, statusText: 'Payment Required', text: '{"error":{"message":"sin creditos"}}' })
    await expect(kywaiChat([{ role: 'user', content: 'hola' }], { portal, post })).rejects.toThrow(/créditos/)
  })

  it('sin cuenta enlazada no llama a nada', async () => {
    const { kywaiChat } = await import('./kywai')
    await expect(kywaiChat([{ role: 'user', content: 'hola' }], { portal: null })).rejects.toThrow(/cuenta kywai/)
  })
})

describe('Agente kywai que ve la pantalla (16 dic 2026, lo de Freefall en kywai)', () => {
  const conVision: KywaiModelState = { ...ok, vision: { online: true, model: 'qwen4', context: 32_768 } }
  const pantalla = { data: 'iVBORw0KGgo=', mimeType: 'image/png' }

  it('lee del portal el modelo con visión, y sin él dice que aún no puede ver', async () => {
    __forgetKywaiState()
    const st = await kywaiModelState(portal, fetchOf(200, { ...ESTADO, vision: { enabled: true, online: true, model: 'qwen4', context: 32768 } }))
    expect(st.vision).toEqual({ online: true, model: 'qwen4', context: 32_768 })
    expect((await kywaiModelState(portal, fetchOf(200, ESTADO))).vision).toBeNull()
    expect(kywaiVisionProblem(conVision)).toBeNull()
    expect(kywaiVisionProblem(ok)).toBe(KYWAI_NO_VISION)
    expect(kywaiVisionProblem({ ...conVision, vision: { online: false, model: 'qwen4', context: 16_384 } })).toBe(KYWAI_NO_VISION)
    // El modelo de texto apagado no le impide ver.
    expect(kywaiVisionProblem({ ...conVision, online: false })).toBeNull()
  })

  it('con las ordenador_* va por /vision con su modelo y le enseña la captura después del resultado', async () => {
    const got: { path: string; body: Record<string, unknown> }[] = []
    const call = { ok: true, status: 200, statusText: '', text: JSON.stringify({ choices: [{ message: { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'ordenador_captura', arguments: '{}' } }] } }] }) }
    const replies = [call, reply('Ya está abierta la Calculadora.')]
    const res = await runKywai(
      {
        agent,
        model: 'ornith',
        prompt: 'abre la calculadora en mi ordenador',
        cwd: process.cwd(),
        mode: 'work',
        signal: new AbortController().signal,
        localTools: {
          defs: [{ name: 'ordenador_captura', description: 'Mira la pantalla', inputSchema: { type: 'object', properties: {} } }],
          run: async () => ({ text: 'Captura de 1280×800.', image: pantalla }),
          note: 'Usa ordenador_*.',
          vision: true
        }
      },
      portal,
      {
        state: async () => conVision,
        post: async (path, body) => {
          got.push({ path, body: JSON.parse(body) })
          return replies.shift() ?? reply('')
        }
      }
    )
    expect(res.text).toContain('Calculadora')
    expect(got.map((g) => g.path)).toEqual(['/vision/v1/chat/completions', '/vision/v1/chat/completions'])
    expect(got[0].body.model).toBe('qwen4')
    const msgs = got[1].body.messages as { role: string; content: unknown }[]
    expect(msgs.at(-2)).toMatchObject({ role: 'tool', content: 'Captura de 1280×800.' })
    const last = msgs.at(-1) as { role: string; content: { type: string; image_url?: { url: string } }[] }
    expect(last.role).toBe('user')
    expect(last.content[1].image_url?.url).toBe('data:image/png;base64,iVBORw0KGgo=')
  })

  it('sin modelo con visión no empieza y lo explica', async () => {
    const res = await runKywai(
      {
        agent,
        model: 'ornith',
        prompt: 'abre la calculadora',
        cwd: process.cwd(),
        mode: 'work',
        signal: new AbortController().signal,
        localTools: { defs: [], run: async () => '', vision: true }
      },
      portal,
      { state: async () => ok, post: async () => reply('no debería llamar') }
    )
    expect(res.ok).toBe(false)
    expect(res.errorMessage).toBe(KYWAI_NO_VISION)
  })
})

describe('Agente kywai: sus notas internas no salen en la respuesta', () => {
  it('quita «<human_state>…</human_state>» que Ornith deja al final (16 dic 2026)', async () => {
    const texto = '¡Hola! 👋 Soy kywai, el agente de AI Cowork.\n\n¿En qué te ayudo hoy?\n\n<human_state> El usuario solo saludó ("hola]"). No hay tarea pendiente. Saludar de vuelta. </human_state>'
    const { res } = run([reply(texto)])
    expect((await res).text).toBe('¡Hola! 👋 Soy kywai, el agente de AI Cowork.\n\n¿En qué te ayudo hoy?')
  })

  it('también en varias líneas, al principio, o abierta sin cerrar', () => {
    expect(stripKywaiNotes('<scratchpad>\nplan\n</scratchpad>\nHecho.')).toBe('Hecho.')
    expect(stripKywaiNotes('Hecho.\n<user_state>\nquiere más')).toBe('Hecho.')
    expect(stripKywaiNotes('Listo.\n\n<Human_State>x</Human_State>\n\nAdiós.')).toBe('Listo.\n\nAdiós.')
  })

  it('no toca HTML, XML ni código que el agente escribe a propósito', () => {
    for (const t of ['Usa <div>hola</div> aquí.', '```xml\n<human_state>ejemplo</human_state>\n```', 'Pon `<think>` en la plantilla.', 'a < b y c > d'])
      expect(stripKywaiNotes(t)).toBe(t)
  })
})

describe('Agente kywai con el modelo experto para lo difícil (19 dic 2026, Muse Glimmer 1.5)', () => {
  const expertOn: KywaiModelState = { ...ok, expert: { online: true, model: 'glimmer', context: 32_768 } }

  function runWith(model: string, state: KywaiModelState) {
    const got: { path: string; body: Record<string, unknown> }[] = []
    const post = async (path: string, body: string): Promise<PostResult> => {
      got.push({ path, body: JSON.parse(body) })
      return reply('hecho')
    }
    const res = runKywai(
      { agent, model, prompt: 'hazlo', cwd: process.cwd(), mode: 'work', signal: new AbortController().signal, direct: true },
      portal,
      { post, state: async () => state, hasClaude: async () => false }
    )
    return { res, got }
  }

  it('lee del portal el experto; solo es «modelo potente» si está encendido y responde', async () => {
    const st = await kywaiModelState(portal, fetchOf(200, { ...ESTADO, expert: { enabled: true, online: true, model: 'glimmer', context: 32_768 } }))
    expect(st.expert).toEqual({ online: true, model: 'glimmer', context: 32_768 })
    expect(kywaiStrongModel(st)).toBe('glimmer')
    expect(kywaiStrongModel({ ...st, expert: { ...st.expert!, online: false } })).toBeNull()
    expect(kywaiStrongModel(ok)).toBeNull()
    expect((await kywaiModelState(portal, fetchOf(200, { ...ESTADO, expert: { enabled: false } }))).expert).toBeNull()
  })

  it('lo difícil (con el experto) va por /experto, con su contexto y su instrucción', async () => {
    const { res, got } = runWith('glimmer', expertOn)
    expect((await res).ok).toBe(true)
    expect(got[0].path).toBe('/experto/v1/chat/completions')
    expect(got[0].body.model).toBe('glimmer')
    expect(JSON.stringify(got[0].body.messages)).toContain(KYWAI_EXPERT_SYSTEM.slice(0, 60))
  })

  it('lo normal sigue con Ornith por la ruta de siempre', async () => {
    const { res, got } = runWith('ornith', expertOn)
    await res
    expect(got[0].path).toBe('/v1/chat/completions')
    expect(got[0].body.model).toBe('ornith')
  })

  it('si el experto se apagó, lo difícil lo hace Ornith en vez de fallar', async () => {
    const { res, got } = runWith('glimmer', { ...expertOn, expert: { online: false, model: 'glimmer', context: 32_768 } })
    expect((await res).ok).toBe(true)
    expect(got[0].path).toBe('/v1/chat/completions')
    expect(got[0].body.model).toBe('ornith')
  })

  it('con terminal, Claude Code va al experto por /api/modelo/experto', () => {
    const spec = kywaiClaudeSpec(portal, 'glimmer', true)
    expect(spec.env?.ANTHROPIC_BASE_URL).toBe('https://cuenta.example/api/modelo/experto')
    expect(kywaiClaudeSpec(portal, 'ornith').env?.ANTHROPIC_BASE_URL).toBe('https://cuenta.example/api/modelo')
  })
})

describe('kywaiHasTerminal: lo que se le dice a quien coordina', () => {
  const si = { alterZero: true, claude: true }
  it('con Alter Zero, o con Claude Code si el portal lo deja', () => {
    expect(kywaiHasTerminal(ok, { alterZero: true, claude: false })).toBe(true)
    expect(kywaiHasTerminal(ok, { alterZero: false, claude: true })).toBe(false)
    expect(kywaiHasTerminal({ ...ok, messages: true }, { alterZero: false, claude: true })).toBe(true)
    expect(kywaiHasTerminal(ok, { alterZero: false, claude: false })).toBe(false)
  })
  it('las capturas, solo con Alter Zero y el modelo con visión encendido', () => {
    const ve = { ...ok, vision: { online: true, model: 'qwen4', context: 16384 } }
    expect(kywaiReadsImages(ve, si)).toBe(true)
    expect(kywaiReadsImages({ ...ve, vision: null }, si)).toBe(false)
    expect(kywaiReadsImages(ve, { alterZero: false, claude: true })).toBe(false)
  })
  it('sin haberlo mirado o sin portal, no se promete', () => {
    expect(kywaiHasTerminal(ok, null)).toBe(false)
    expect(kywaiHasTerminal({ ...ok, status: 'down' }, si)).toBe(false)
  })
})

describe('el Agente kywai con Alter Zero: herramientas, imágenes, sesión y experto', () => {
  const bien: RunAgentResult = { ok: true, text: 'hecho', usage: { input: 0, output: 0 } }
  const estado: KywaiModelState = { ...ok, vision: { online: true, model: 'qwen4', context: 16384 }, expert: { online: true, model: 'glimmer', context: 32768 } }
  const base = { agent, prompt: 'haz', cwd: process.cwd(), mode: 'work' as const, signal: new AbortController().signal }

  it('lleva sus servidores MCP y retoma su conversación', async () => {
    const servers = { 'kywai-navegador': { command: 'node', args: ['x.js'], env: { T: '1' } }, composio: { type: 'http' as const, url: 'https://x.y/mcp', headers: { A: 'b' } } }
    let mcp = ''
    await runKywai({ ...base, model: 'ornith', alterZeroMcp: servers, resume: '18f5d74b3eaf87cf-634e' }, portal, {
      state: async () => estado,
      hasAlterZero: async () => true,
      runCli: async (o) => {
        mcp = readFileSync(o.agent.cli!.env!.ALTER_ZERO_MCP_FILE, 'utf8')
        expect(o.agent.cli!.args.slice(0, 3)).toEqual(['-p', '--resume', '18f5d74b3eaf87cf-634e'])
        return bien
      }
    })
    expect(mcp).toBe(alterZeroMcpJson(servers))
    expect(JSON.parse(mcp).mcpServers.composio.url).toBe('https://x.y/mcp')
  })

  it('el relevo cambia cada imagen por lo que ve el modelo con visión, una sola vez, y lleva al experto lo suyo', async () => {
    const sent: { path: string; body: string }[] = []
    const looked: string[] = []
    const body = JSON.stringify({ messages: [{ role: 'user', content: [{ type: 'text', text: 'mira' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } }] }] })
    const res = await runKywai({ ...base, model: 'glimmer' }, portal, {
      state: async () => estado,
      hasAlterZero: async () => true,
      post: async (path, b) => {
        looked.push(path)
        expect(b).toContain('data:image/png;base64,AAA')
        return { ok: true, status: 200, statusText: 'OK', text: JSON.stringify({ choices: [{ message: { content: 'Un botón rojo que pone «Pagar»' } }] }) }
      },
      relay: async (path, init) => {
        sent.push({ path, body: init.body ?? '' })
        return new Response('{}', { status: 200 })
      },
      runCli: async (o) => {
        const env = o.agent.cli!.env!
        expect(env.ALTER_ZERO_CONTEXT_WINDOW).toBe('32768')
        const url = /api_base = "(.+)"/.exec(readFileSync(env.ALTER_ZERO_PROVIDERS_FILE, 'utf8'))![1]
        for (let i = 0; i < 2; i++) await fetch(`${url}/chat/completions`, { method: 'POST', body })
        expect((await fetch(url.replace(/v1$/, 'dexter/pase'), { method: 'POST', body: '{}' })).status).toBe(404)
        return bien
      }
    })
    expect(res.text).toBe('hecho')
    expect(looked).toEqual(['/vision/v1/chat/completions'])
    expect(sent.map((x) => x.path)).toEqual(['/experto/v1/chat/completions', '/experto/v1/chat/completions'])
    expect(sent[1].body).toContain('Un botón rojo que pone «Pagar»')
    expect(sent[1].body).not.toContain('base64')
  })
})
