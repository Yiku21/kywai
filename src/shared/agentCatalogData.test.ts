import { describe, expect, it } from 'vitest'
import { AGENT_CATALOG, catalogEntry } from './agentCatalog'
import { DEFAULT_AGENTS, KYWAI_AGENT } from './defaults'

/** Lo único que puede ir como argumento de un programa (la línea de órdenes nunca lleva texto del usuario). */
const SAFE_ARG = /^[\p{L}\p{N}_.:\-/=,@ ]*$/u

describe('catálogo de agentes', () => {
  it('los identificadores son únicos', () => {
    const ids = AGENT_CATALOG.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('los de fábrica apuntan a un agente que existe', () => {
    for (const e of AGENT_CATALOG.filter((x) => x.kind === 'builtin')) {
      // El Agente kywai tiene adaptador propio pero no es de fábrica: su plantilla va aparte (KYWAI_AGENT).
      expect([...DEFAULT_AGENTS, KYWAI_AGENT].some((a) => a.id === e.template), e.id).toBe(true)
    }
  })

  it('cada agente de terminal dice cómo se lanza, con argumentos que una consola no puede interpretar', () => {
    for (const e of AGENT_CATALOG.filter((x) => x.kind === 'cli')) {
      const spec = e.cli!
      expect(spec, e.id).toBeTruthy()
      expect(spec.command, e.id).toMatch(/^[\w.-]+$/)
      expect(['stdin', 'file', 'arg'], e.id).toContain(spec.promptVia)
      const all = [...spec.args, ...(spec.workArgs ?? []), ...(spec.fullAccessArgs ?? []), ...(spec.planArgs ?? []), ...(spec.modelArgs ?? []), ...spec.versionArgs]
      for (const a of all) {
        const expanded = a.replace(/\{(prompt|promptFile|model)\}/g, 'x')
        expect(expanded, `${e.id}: ${a}`).toMatch(SAFE_ARG)
        // Los únicos marcadores que se entienden.
        expect(a.replace(/\{(prompt|promptFile|model)\}/g, ''), `${e.id}: ${a}`).not.toMatch(/[{}]/)
      }
      // El marcador del encargo tiene que corresponder a cómo lo recibe.
      if (spec.promptVia === 'arg') expect(spec.args.some((a) => a.includes('{prompt}')), `${e.id} necesita {prompt}`).toBe(true)
      if (spec.promptVia === 'file') expect(all.some((a) => a.includes('{promptFile}')), `${e.id} necesita {promptFile}`).toBe(true)
      if (spec.promptVia === 'stdin') expect(all.some((a) => a.includes('{prompt}') || a.includes('{promptFile}')), `${e.id} no usa marcadores con stdin`).toBe(false)
      // Se puede instalar en algún sistema o se explica dónde.
      expect(spec.install || spec.url, e.id).toBeTruthy()
      // Sus expresiones de error son válidas.
      for (const p of [spec.authPattern, spec.quotaPattern]) if (p) expect(() => new RegExp(p, 'i'), `${e.id}: ${p}`).not.toThrow()
      // Y la ficha dice qué se le da bien.
      expect(e.strengths.length, e.id).toBeGreaterThan(0)
      expect(e.summary, e.id).toBeTruthy()
      expect(e.account, e.id).toBeTruthy()
    }
  })

  it('están los agentes de terminal con suscripción añadidos en octubre de 2026, y Qwen Code (no solo el Qwen local)', () => {
    for (const id of ['antigravity', 'rovodev', 'minimax', 'qoder', 'qwen-code', 'kiro']) expect(catalogEntry(id)?.kind, id).toBe('cli')
    expect(catalogEntry('qwen-code')!.cli!.command).toBe('qwen')
    // Qoder se lanza por su binario de la CLI: «qoder» puede abrir el editor.
    expect(catalogEntry('qoder')!.cli!.command).toBe('qodercli')
  })

  it('cada uno se lanza como dice su documentación, sin el texto del encargo en la línea de órdenes', () => {
    const vars = { prompt: 'Read the file /p/x.md and carry out exactly the instructions in it.', promptFile: '/p/x.md' }
    const args = (id: string, mode: 'plan' | 'work', access: 'full' | 'project' = 'project'): string[] => {
      const spec = catalogEntry(id)!.cli!
      const t = [...spec.args, ...(mode === 'plan' ? (spec.planArgs ?? []) : access === 'full' && spec.fullAccessArgs ? spec.fullAccessArgs : (spec.workArgs ?? []))]
      return t.map((a) => a.replace('{prompt}', vars.prompt).replace('{promptFile}', vars.promptFile))
    }
    expect(args('antigravity', 'work', 'full')).toEqual(['-p', vars.prompt, '--dangerously-skip-permissions'])
    expect(args('rovodev', 'work', 'full')).toEqual(['rovodev', 'run', vars.prompt, '--yolo'])
    expect(args('minimax', 'work', 'full')).toEqual(['exec', '--input', '-', '--permission', 'full'])
    expect(args('qoder', 'plan')).toEqual(['-p', '--permission-mode', 'plan'])
    expect(args('qoder', 'work')).toEqual(['-p', '--permission-mode', 'accept_edits'])
    expect(args('qwen-code', 'plan')).toEqual(['-p', 'Follow the instructions above.', '--approval-mode', 'plan'])
    expect(args('qwen-code', 'work', 'full')).toEqual(['-p', 'Follow the instructions above.', '--approval-mode', 'yolo'])
    expect(args('kiro', 'work')).toEqual(['chat', '--no-interactive', vars.prompt, '--trust-tools=read,grep,write'])
    expect(args('kiro', 'work', 'full')).toEqual(['chat', '--no-interactive', vars.prompt, '--trust-all-tools'])
    // Los que leen el encargo por stdin no llevan nada del usuario en sus argumentos.
    for (const id of ['minimax', 'qoder', 'qwen-code']) expect(catalogEntry(id)!.cli!.promptVia, id).toBe('stdin')
  })

  it('Kilo CLI se lanza con «kilo run» y empieza con su modelo gratuito (su modelo por defecto pide cuenta)', () => {
    const e = catalogEntry('kilo')!
    const spec = e.cli!
    expect(spec.command).toBe('kilo')
    expect(spec.args).toEqual(['run', '{prompt}'])
    expect(spec.planArgs).toEqual(['--agent', 'plan'])
    expect(spec.fullAccessArgs).toEqual(['--auto'])
    expect(spec.modelArgs).toEqual(['-m', '{model}'])
    expect(e.model).toBe('kilo/kilo-auto/free')
  })

  it('marca como «Gratis» los que se pueden usar sin pagar (comprobado en nov. de 2026), y no los que ya no', () => {
    const free = AGENT_CATALOG.filter((e) => e.free).map((e) => e.id)
    for (const id of ['hermes', 'gemini', 'kilo', 'opencode', 'copilot', 'cline', 'aider', 'mistral-vibe', 'antigravity']) expect(free, id).toContain(id)
    // Qwen Code cerró su acceso gratuito; Kiro gratis no tiene modo sin pantalla; Amp Free está en pausa.
    for (const id of ['qwen-code', 'kiro', 'amp', 'claude', 'codex']) expect(free, id).not.toContain(id)
    for (const e of AGENT_CATALOG.filter((x) => x.free)) expect(e.free!.startsWith('Gratis'), e.id).toBe(true)
  })

  it('Kiro vale con la sesión de kiro-cli login o con su clave', () => {
    const spec = catalogEntry('kiro')!.cli!
    expect(spec.login).toBe('kiro-cli login')
    expect(spec.authCheck).toBeTruthy()
    expect(spec.apiKey?.env).toBe('KIRO_API_KEY')
  })

  it('Claude Code con DeepSeek, Kimi o GLM: el programa claude con la API compatible de cada uno y sin tus ajustes', () => {
    const urls: Record<string, string> = {
      'claude-deepseek': 'https://api.deepseek.com/anthropic',
      'claude-kimi': 'https://api.moonshot.ai/anthropic',
      'claude-glm': 'https://api.z.ai/api/anthropic'
    }
    for (const [id, url] of Object.entries(urls)) {
      const spec = catalogEntry(id)!.cli!
      expect(spec.command, id).toBe('claude')
      expect(spec.promptVia, id).toBe('stdin')
      expect(spec.args, id).toEqual(['-p', '--output-format', 'text', '--setting-sources', 'project,local'])
      expect(spec.env?.ANTHROPIC_BASE_URL, id).toBe(url)
      // Una ANTHROPIC_API_KEY de Anthropic en el entorno no se cuela: la clave va en ANTHROPIC_AUTH_TOKEN.
      expect(spec.env?.ANTHROPIC_API_KEY, id).toBe('')
      expect(spec.apiKey?.env, id).toBe('ANTHROPIC_AUTH_TOKEN')
      expect(spec.planArgs, id).toEqual(['--permission-mode', 'plan'])
      expect(catalogEntry(id)!.model, id).toBeTruthy()
    }
  })

  it('Claude Code + Strata: el programa claude contra el Strata de este equipo, sin clave ni cuenta', () => {
    const e = catalogEntry('claude-strata')!
    const spec = e.cli!
    expect(spec.command).toBe('claude')
    expect(spec.env?.ANTHROPIC_BASE_URL).toBe('http://127.0.0.1:8080')
    expect(spec.env?.ANTHROPIC_API_KEY).toBe('')
    // Strata acepta cualquier clave; Claude Code necesita saber el contexto de Strata (32K de fábrica).
    expect(spec.env?.ANTHROPIC_AUTH_TOKEN).toBeTruthy()
    expect(spec.env?.CLAUDE_CODE_MAX_CONTEXT_TOKENS).toBe('32768')
    expect(spec.apiKey).toBeUndefined()
    expect(spec.login).toBeUndefined()
    expect(e.model).toBeUndefined()
    expect(e.free!.startsWith('Gratis')).toBe(true)
  })

  it('Alter Zero: sin pantalla, el encargo por stdin, el modelo por ALTER_ZERO_MODEL y sin telemetría', () => {
    for (const id of ['alter-zero-ollama', 'alter-zero']) {
      const cli = catalogEntry(id)!.cli!
      expect(cli, id).toMatchObject({ command: 'alter-zero', promptVia: 'stdin', args: ['-p', '--output-format', 'text'], modelEnv: 'ALTER_ZERO_MODEL' })
      // Planificando no cambia nada; con «Acceso completo», todo sin preguntar.
      expect(cli.planArgs, id).toEqual(['--permission-mode', 'manual'])
      expect(cli.fullAccessArgs, id).toEqual(['--permission-mode', 'master'])
      expect(cli.env, id).toMatchObject({ DO_NOT_TRACK: '1', ALTER_ZERO_UPDATE_CHECK: '0' })
      expect(cli.modelArgs, id).toBeUndefined()
    }
    expect(catalogEntry('alter-zero-ollama')!.cli!.env!.ALTER_ZERO_PROVIDER).toBe('ollama')
    expect(catalogEntry('alter-zero-ollama')!.model).toBe('qwen3:14b')
  })

  it('DeepSeek es una sola tarjeta con tres programas y Claude Code va primero (el recomendado)', () => {
    const deepseek = AGENT_CATALOG.filter((e) => e.family?.name === 'DeepSeek')
    expect(deepseek.map((e) => e.id)).toEqual(['claude-deepseek', 'deepseek', 'deepseek-harness'])
    expect(deepseek.map((e) => e.family!.option)).toEqual(['Claude Code', 'Aider', 'DeepSeek Harness'])
  })

  it('Kimi y Grok también son una sola tarjeta, y su recomendado es el que está probado', () => {
    const family = (name: string) => AGENT_CATALOG.filter((e) => e.family?.name === name)
    expect(family('Kimi').map((e) => e.id).sort()).toEqual(['claude-kimi', 'kimi'])
    expect(family('Grok').map((e) => e.id).sort()).toEqual(['grok', 'grok-api'])
    expect(catalogEntry('grok')!.verified).toBe(true)
  })

  it('los avisos técnicos van plegados (details) y la nota a la vista es corta', () => {
    for (const e of AGENT_CATALOG) {
      if (e.note) expect(e.note.length, e.id).toBeLessThanOrEqual(70)
    }
    expect(catalogEntry('deepseek-harness')!.note).toBeUndefined()
    expect(catalogEntry('deepseek-harness')!.details).toContain('Node.js 22.19')
  })

  it('cada familia tiene al menos dos programas, con nombres distintos', () => {
    const families = new Map<string, string[]>()
    for (const e of AGENT_CATALOG) if (e.family) families.set(e.family.name, [...(families.get(e.family.name) ?? []), e.family.option])
    for (const [name, options] of families) {
      expect(options.length, name).toBeGreaterThan(1)
      expect(new Set(options).size, name).toBe(options.length)
    }
  })

  // Lo que falló al probar cada programa real sin pantalla (Linux como el de la nube, 23 nov 2026): que no vuelva.
  it('se lanzan como sus versiones de hoy los aceptan', () => {
    const cli = (id: string) => catalogEntry(id)!.cli!
    // Crush solo lee la entrada estándar si es una tubería del sistema: el encargo va por argumento.
    expect(cli('crush')).toMatchObject({ promptVia: 'arg', args: ['run', '--quiet', '{prompt}'] })
    // Cline 3 sin el encargo como argumento abre su modo interactivo («requires a TTY»).
    expect(cli('cline')).toMatchObject({ promptVia: 'arg', args: ['{prompt}'], planArgs: ['--plan'] })
    // Auggie 1.2 ya no tiene «--quiet» ni «auggie login».
    expect(cli('auggie').args).not.toContain('--quiet')
    expect(cli('auggie').login).toBe('auggie auth login')
    // Vibe 3 quitó el agente «plan».
    expect(cli('mistral-vibe').planArgs).toEqual(['--agent', 'ask'])
    // El «agent» de Grok Build pisa al de Cursor: Cursor va con su nombre propio.
    expect(cli('cursor')).toMatchObject({ command: 'cursor-agent', login: 'cursor-agent login' })
    // Claude Code con otra API: pocos reintentos, para que una clave mala no acabe en «No respondió a tiempo».
    for (const id of ['claude-deepseek', 'claude-kimi', 'claude-glm']) expect(cli(id).env?.CLAUDE_CODE_MAX_RETRIES, id).toBe('4')
    // Instaladores web que ya no sirven (404, o cambian la versión de Node del equipo): su paquete de npm.
    for (const id of ['forge', 'openclaw']) {
      expect(cli(id).install!.mac, id).toMatch(/^npm install -g /)
      expect(cli(id).install!.linux, id).toMatch(/^npm install -g /)
    }
  })

  it('ningún agente usa un programa con el nombre de otro', () => {
    const owner = new Map<string, string>()
    for (const e of AGENT_CATALOG.filter((x) => x.kind === 'cli')) {
      // El mismo programa con otra configuración (Aider para DeepSeek, Claude Code para Kimi) sí vale: es el mismo.
      const prev = owner.get(e.cli!.command)
      if (!prev) owner.set(e.cli!.command, e.id)
    }
    expect(owner.get('agent')).toBeUndefined()
  })
})
