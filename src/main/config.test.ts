import { describe, expect, it, vi } from 'vitest'
import { CONFIG_VERSION, DEFAULT_AGENTS, KYWAI_AGENT } from '@shared/defaults'

const ram = vi.hoisted(() => ({ gb: 32 }))
vi.mock('node:os', async (o) => {
  const os = await o<typeof import('node:os')>()
  const totalmem = (): number => ram.gb * 1024 ** 3
  return { ...os, totalmem, default: { ...os, totalmem } }
})
vi.mock('./sistema', () => ({ app: { getAppPath: () => '', getPath: () => '' } }))
const { mergeConfig, cleanAgentName, enabledAfterConnect } = await import('./config')

const museDefault = DEFAULT_AGENTS.find((a) => a.id === 'muse')!
const firstMuse = {
  ...museDefault,
  role: 'Investigar y entender imágenes, PDFs y vídeo; también programa con la terminal',
  strengths: [
    'buscar en internet (su suscripción incluye búsqueda web)',
    'entender imágenes, PDFs y vídeos: los lee directamente',
    'leer mucho de golpe: contexto de 1 millón de tokens',
    'programar con la terminal: edita archivos y ejecuta comandos, como Codex'
  ]
}

describe('agentes encendidos al conectar', () => {
  it('conectar uno no apaga a los demás (4 dic 2026: «no se quedaron activos»)', () => {
    const a = (id: string, enabled: boolean, extra = {}) => ({ ...DEFAULT_AGENTS[0], id, enabled, ...extra })
    const team = [a('kywai', true), a('claude', true), a('codex', true), a('hermes', true), a('aider', true), a('deepseek', false), a('becario', true, { isSubagent: true })]
    expect(enabledAfterConnect(team, 'deepseek', ['kywai'])).toEqual(['kywai', 'claude', 'codex', 'hermes', 'aider', 'deepseek'])
    expect(enabledAfterConnect([a('kywai', false), a('claude', false)], 'claude', ['kywai'])).toEqual(['claude', 'kywai'])
  })
})

describe('configuración guardada', () => {
  it('quita «(gratis)» o «(de pago)» del nombre guardado de un agente', () => {
    expect(cleanAgentName('NVIDIA (gratis)')).toBe('NVIDIA')
    expect(cleanAgentName('Grok (de pago) 2')).toBe('Grok 2')
    expect(cleanAgentName('Qwen (free)')).toBe('Qwen')
    expect(cleanAgentName('Claude Code')).toBe('Claude Code')
    const nvidia = { ...DEFAULT_AGENTS[0], id: 'opencode-nvidia', name: 'NVIDIA (gratis)' }
    const cfg = mergeConfig({ configVersion: 10, agents: [nvidia] }, '/tmp/aicw')
    expect(cfg.agents.find((a) => a.id === 'opencode-nvidia')?.name).toBe('NVIDIA')
  })

  it('conserva el tema y el nombre del ordenador al volver a abrir la app', () => {
    const cfg = mergeConfig({ configVersion: 10, uiTheme: 'mundo-bosque', serverName: '  Mac   mini  ' }, '/tmp/aicw')
    expect(cfg.uiTheme).toBe('mundo-bosque')
    expect(cfg.serverName).toBe('Mac mini')
    const bad = mergeConfig({ configVersion: 10, uiTheme: 'Tema <raro>', serverName: '   ' }, '/tmp/aicw')
    expect(bad.uiTheme).toBeUndefined()
    expect(bad.serverName).toBeUndefined()
  })

  it('el Agente kywai que seguía con su rol de antes («incluido en kywai Cloud») pasa al de ahora; uno cambiado a mano no se toca', () => {
    const kywai = { ...KYWAI_AGENT, role: 'Tareas cortas y acotadas con el modelo de kywai (incluido en kywai Cloud, con créditos kywai)' }
    const cfg = mergeConfig({ configVersion: 10, agents: [kywai] }, '/tmp/aicw')
    expect(cfg.agents.find((a) => a.id === 'kywai')?.role).toBe(KYWAI_AGENT.role)
    const mine = mergeConfig({ configVersion: 10, agents: [{ ...kywai, role: 'Mi ayudante para resúmenes' }] }, '/tmp/aicw')
    expect(mine.agents.find((a) => a.id === 'kywai')?.role).toBe('Mi ayudante para resúmenes')
  })

  it('versión 12: Claude deja de ser «el mejor en todo» y el Agente kywai va primero en lo simple (sin pisar lo editado)', () => {
    const v11Claude = {
      ...DEFAULT_AGENTS.find((a) => a.id === 'claude')!,
      role: 'Interfaces, textos en español y código complejo',
      strengths: [
        'interfaces y diseño visual cuidado',
        'textos y documentación en español con tono natural',
        'entender y cambiar código grande o desconocido',
        'backend y algoritmos difíciles',
        'apps completas en las que importa mucho el diseño'
      ]
    }
    const v11Kywai = {
      ...KYWAI_AGENT,
      role: 'Tareas cortas y acotadas con el modelo propio de kywai (se paga con créditos kywai)',
      strengths: ['resumir, ordenar, clasificar y reescribir textos', 'buscar y leer en los archivos del proyecto y hacer cambios pequeños', 'responder rápido: escribe unos 70 tokens por segundo']
    }
    const cfg = mergeConfig({ configVersion: 11, agents: [v11Claude, v11Kywai] }, '/tmp/aicw')
    const claude = cfg.agents.find((a) => a.id === 'claude')!
    expect(claude.role).toBe('Interfaces y textos cuidados')
    expect(claude.strengths.join(' ')).not.toMatch(/backend|apps completas/)
    expect(claude.avoid?.[0]).toMatch(/^tareas simples/)
    const kywai = cfg.agents.find((a) => a.id === 'kywai')!
    expect(kywai.role).toBe(KYWAI_AGENT.role)
    expect(kywai.strengths[0]).toMatch(/^tareas simples: va PRIMERO/)
    const mine = mergeConfig({ configVersion: 11, agents: [{ ...v11Claude, role: 'Mi diseñador', strengths: ['lo mío'] }] }, '/tmp/aicw')
    expect(mine.agents.find((a) => a.id === 'claude')!.role).toBe('Mi diseñador')
    expect(mine.agents.find((a) => a.id === 'claude')!.strengths).toEqual(['lo mío'])
  })

  it('conserva tu cara del chat y en kywai cloud empieza siendo la de tu correo', () => {
    expect(mergeConfig({ configVersion: 10, face: ' cara-1a2b ' }, '/tmp/aicw').face).toBe('cara-1a2b')
    expect(mergeConfig({ configVersion: 10 }, '/tmp/aicw').face).toBeUndefined()
    vi.stubEnv('KYWAI_CARA', 'noa@example.com')
    try {
      expect(mergeConfig({ configVersion: 10 }, '/tmp/aicw').face).toBe('noa@example.com')
      // La que elegiste con «Otra cara» gana a la del correo.
      expect(mergeConfig({ configVersion: 10, face: 'cara-9' }, '/tmp/aicw').face).toBe('cara-9')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('Muse con su primera ficha pasa a vídeo y refuerzo (su cuota es muy pequeña)', () => {
    const cfg = mergeConfig({ configVersion: 8, agents: [firstMuse] }, '/tmp/aicw')
    const muse = cfg.agents.find((a) => a.id === 'muse')!
    expect(muse.role).toBe('Vídeos y trabajo de refuerzo con cuota pequeña')
    expect(muse.strengths).toEqual(['entender vídeos: los ve directamente (Claude y Codex no pueden)'])
    expect(muse.avoid?.[0]).toMatch(/^imágenes, PDFs, capturas y búsquedas en internet: su cuota es muy pequeña/)
    expect(cfg.configVersion).toBe(CONFIG_VERSION)
  })

  it('versión 15: las reglas fijas de un programa entero se quitan una vez; las de un comando se quedan', () => {
    const fijas = ['p1|Bash:npm', 'p1|PowerShell:git', 'p1|WebFetch', 'p1|alma:publicar']
    expect(mergeConfig({ configVersion: 14, permisosFijos: fijas }, '/tmp/aicw').permisosFijos).toEqual(['p1|WebFetch', 'p1|alma:publicar'])
    expect(mergeConfig({ configVersion: 15, permisosFijos: ['p1|Bash:npm test'] }, '/tmp/aicw').permisosFijos).toEqual(['p1|Bash:npm test'])
  })

  it('versión 14: cinco agentes a la vez con memoria de sobra, una vez y sin pisar lo elegido', () => {
    expect(mergeConfig({}, '/tmp/aicw').maxParallel).toBe(5)
    expect(mergeConfig({ configVersion: 13, maxParallel: 3 }, '/tmp/aicw').maxParallel).toBe(5)
    expect(mergeConfig({ configVersion: 13, maxParallel: 2 }, '/tmp/aicw').maxParallel).toBe(2)
    expect(mergeConfig({ configVersion: 14, maxParallel: 3 }, '/tmp/aicw').maxParallel).toBe(3)
    ram.gb = 8
    expect(mergeConfig({}, '/tmp/aicw').maxParallel).toBe(3)
    ram.gb = 32
  })

  it('cuenta nueva: permisos limitados y visto bueno a cada plan; quien ya usaba kywai conserva lo suyo', () => {
    const nueva = mergeConfig(null, '/tmp/aicw')
    expect(nueva.agentAccess).toBe('ask')
    expect(nueva.planApproval).toBe(true)
    // También la app de escritorio recién instalada (sin equipo) y lo que quedó guardado al volver a abrir.
    expect(mergeConfig(null, '/tmp/aicw', { emptyTeam: true })).toMatchObject({ agentAccess: 'ask', planApproval: true })
    expect(mergeConfig(JSON.parse(JSON.stringify(nueva)), '/tmp/aicw', { emptyTeam: true })).toMatchObject({ agentAccess: 'ask', planApproval: true })
    // Cuentas de antes: ni se les quita el acceso completo ni se les enciende el visto bueno.
    expect(mergeConfig({ configVersion: 14, agentAccess: 'full', planApproval: false }, '/tmp/aicw')).toMatchObject({ agentAccess: 'full', planApproval: false })
    expect(mergeConfig({ configVersion: 9 }, '/tmp/aicw')).toMatchObject({ agentAccess: 'full', planApproval: false })
  })

  it('cuenta nueva de kywai Cloud: también pregunta antes de tocar el ordenador y enseña cada plan', () => {
    vi.stubEnv('AICOWORK_HEADLESS', '1')
    vi.stubEnv('KYWAI_CLOUD', '1')
    try {
      expect(mergeConfig(null, '/tmp/aicw')).toMatchObject({ agentAccess: 'ask', planApproval: true })
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('versión 13: empieza sin visto bueno y sin caja una vez; desde ahí manda lo que elija el usuario', () => {
    const old = mergeConfig({ configVersion: 12, planApproval: true }, '/tmp/aicw')
    expect(old.planApproval).toBe(false)
    expect(old.aislarComandos).toBeUndefined()
    const mine = mergeConfig({ configVersion: 13, planApproval: true, aislarComandos: true }, '/tmp/aicw')
    expect(mine.planApproval).toBe(true)
    expect(mine.aislarComandos).toBe(true)
    expect(mergeConfig({}, '/tmp/aicw').planApproval).toBe(false)
  })

  it('al subir de versión 10 a 11 se limpian las fichas pro-Claude ya guardadas (Claude, Codex, Gemini, Muse, Agente kywai y NVIDIA) sin pisar ediciones a mano', () => {
    const v10Claude = {
      ...DEFAULT_AGENTS.find((a) => a.id === 'claude')!,
      strengths: [
        'interfaces y diseño visual (Opus 5.5: 1.º en WebDev Arena)',
        'textos y documentación en español (los mejores de la clasificación en español de LMArena)',
        'entender y cambiar código grande o desconocido',
        'backend y algoritmos difíciles (Opus 5.5: 1.º en Terminal-Bench 4.0)',
        'apps completas en las que importa mucho el diseño'
      ]
    }
    const v10Codex = {
      ...DEFAULT_AGENTS.find((a) => a.id === 'codex')!,
      strengths: [
        'apps y scripts completos de principio a fin (el mejor en calidad por minuto: ~11 min por tarea)',
        'encontrar y arreglar errores, hacer pasar las pruebas (≈73–75 % en DeepSWE)',
        'trabajo con la terminal: instalar, ejecutar, automatizar',
        'servidores, APIs y procesar datos',
        'generar imágenes (ilustraciones, iconos, fotos, conceptos visuales): es el único del equipo que las hace con calidad'
      ],
      avoid: [
        'textos largos en español: queda muy por debajo de Claude en la clasificación en español',
        'diseño de interfaces muy cuidado: Claude es mejor (las imágenes sí las genera Codex)'
      ]
    }
    const v10Gemini = {
      ...DEFAULT_AGENTS.find((a) => a.id === 'gemini')!,
      avoid: [
        'construir apps o programas: Claude y Codex son claramente mejores',
        'investigar en internet con clave gratuita: la búsqueda de Google solo funciona con clave de pago',
        'generar imágenes: puede, pero no alcanzan la calidad necesaria; las genera Codex'
      ]
    }
    const v10Muse = {
      ...DEFAULT_AGENTS.find((a) => a.id === 'muse')!,
      role: 'Vídeos y refuerzo cuando Claude o Codex no tienen cuota',
      avoid: [
        'imágenes, PDFs, capturas y búsquedas en internet: Claude y Codex lo hacen igual y sin ese límite (Muse da unos 10–50 encargos cada 5 horas)',
        'programar o trabajo largo: su cuota no aguanta; guárdalo para lo que solo él puede hacer',
        'es nuevo en el equipo (septiembre de 2026): para lo crítico, mejor otro agente con cuota'
      ]
    }
    const v10Kywai = {
      ...KYWAI_AGENT,
      avoid: [
        'programar apps enteras o tareas largas: Claude o Codex lo hacen mejor',
        'tareas que necesiten la terminal: no la tiene',
        'ver imágenes o vídeos'
      ]
    }
    const v10Nvidia = {
      id: 'nvidia',
      name: 'NVIDIA',
      provider: 'cli',
      model: 'nvidia/nvidia/nemotron-3-ultra-550b-a55b',
      modelLabel: 'Nemotron 3 Ultra',
      color: '#76b900',
      stationId: 'st-nvidia',
      role: 'Agente conectado: programa en la terminal con los modelos gratis de NVIDIA, a través de OpenCode',
      strengths: [
        'seguir con la tarea cuando los agentes de suscripción se quedan sin cuota',
        'cambios concretos en archivos, scripts y tareas de terminal con un modelo gratis'
      ],
      avoid: [
        'imágenes, vídeo y audio: no se ha comprobado que pueda hacerlo',
        'el trabajo más delicado de diseño o de textos: sus modelos gratis rinden menos que GPT o Claude'
      ],
      enabled: true,
      cli: { presetId: 'nvidia', command: 'opencode', versionArgs: ['--version'], promptVia: 'arg', args: ['run', '{prompt}'] }
    }
    const cfg = mergeConfig({ configVersion: 10, agents: [v10Claude, v10Codex, v10Gemini, v10Muse, v10Kywai, v10Nvidia] }, '/tmp/aicw')
    expect(cfg.configVersion).toBe(CONFIG_VERSION)
    expect(cfg.agents.find((a) => a.id === 'claude')!.strengths.join(' ')).not.toMatch(/1\.º|los mejores|Opus 5\.5/)
    expect(cfg.agents.find((a) => a.id === 'codex')!.avoid?.join(' ')).not.toMatch(/Claude es mejor|por debajo de Claude/)
    expect(cfg.agents.find((a) => a.id === 'gemini')!.avoid?.join(' ')).not.toMatch(/Claude y Codex son claramente mejores/)
    expect(cfg.agents.find((a) => a.id === 'muse')!.role).toBe('Vídeos y trabajo de refuerzo con cuota pequeña')
    expect(cfg.agents.find((a) => a.id === 'muse')!.avoid?.[0]).not.toMatch(/Claude y Codex/)
    expect(cfg.agents.find((a) => a.id === 'kywai')!.avoid?.[0]).toBe('programar apps enteras o tareas largas (lo suyo son textos y cambios cortos)')
    expect(cfg.agents.find((a) => a.id === 'nvidia')!.strengths[0]).toMatch(/^cambios concretos/)
    expect(cfg.agents.find((a) => a.id === 'nvidia')!.avoid?.join(' ')).not.toMatch(/rinden menos que GPT o Claude/)
    // Una ficha personalizada a mano no se toca ni en v10 → v11.
    const custom = mergeConfig(
      {
        configVersion: 10,
        agents: [
          { ...v10Claude, strengths: ['mi fortaleza a mano'] },
          { ...v10Nvidia, strengths: ['mi nvidia'], avoid: ['mi evitar'] }
        ]
      },
      '/tmp/aicw'
    )
    expect(custom.agents.find((a) => a.id === 'claude')!.strengths).toEqual(['mi fortaleza a mano'])
    expect(custom.agents.find((a) => a.id === 'nvidia')!.strengths).toEqual(['mi nvidia'])
    expect(custom.agents.find((a) => a.id === 'nvidia')!.avoid).toEqual(['mi evitar'])
  })

  it('Codex pasa a ser el que genera imágenes y Gemini sabe que las suyas no alcanzan la calidad', () => {
    const v8 = (id: string, strengths: string[]) => ({ ...DEFAULT_AGENTS.find((a) => a.id === id)!, strengths, avoid: [] })
    const cfg = mergeConfig(
      {
        configVersion: 8,
        agents: [
          v8('codex', ['apps y scripts completos de principio a fin (el mejor en calidad por minuto: ~11 min por tarea)', 'encontrar y arreglar errores, hacer pasar las pruebas (≈73–75 % en DeepSWE)', 'trabajo con la terminal: instalar, ejecutar, automatizar', 'servidores, APIs y procesar datos']),
          v8('gemini', ['leer y resumir documentos o carpetas enormes (contexto de 1 millón de tokens)', 'resúmenes, traducciones e informes rápidos', 'extraer datos de PDFs y documentos'])
        ]
      },
      '/tmp/aicw'
    )
    expect(cfg.agents.find((a) => a.id === 'codex')!.strengths.at(-1)).toMatch(/^generar imágenes .*el único del equipo/)
    expect(cfg.agents.find((a) => a.id === 'gemini')!.avoid).toContain('generar imágenes: la calidad no alcanza para encargos de imagen')
  })

  it('el rol de Codex (el que se ve en su panel) dice que genera las imágenes; uno cambiado se respeta', () => {
    const codex = DEFAULT_AGENTS.find((a) => a.id === 'codex')!
    const old = { ...codex, role: 'Programación rápida: apps, scripts y terminal' }
    expect(mergeConfig({ configVersion: 9, agents: [old] }, '/tmp/aicw').agents.find((a) => a.id === 'codex')!.role).toBe(
      'Programación rápida (apps, scripts, terminal) y el único que genera imágenes'
    )
    const mine = { ...codex, role: 'Mi programador' }
    expect(mergeConfig({ configVersion: 9, agents: [mine] }, '/tmp/aicw').agents.find((a) => a.id === 'codex')!.role).toBe('Mi programador')
  })

  it('si el usuario cambió la ficha de Muse, se respeta', () => {
    const mine = { ...firstMuse, strengths: ['lo que yo diga'] }
    const muse = mergeConfig({ configVersion: 8, agents: [mine] }, '/tmp/aicw').agents.find((a) => a.id === 'muse')!
    expect(muse.strengths).toEqual(['lo que yo diga'])
  })

  it('un equipo sin Muse lo recibe ya con la ficha nueva', () => {
    const muse = mergeConfig({ configVersion: 8, agents: [] }, '/tmp/aicw').agents.find((a) => a.id === 'muse')!
    expect(muse.strengths).toEqual(museDefault.strengths)
    expect(muse.quotaGroupId).toBe('meta')
  })
})

describe('razonamiento del modelo local', () => {
  it('se guarda solo en el agente de LM Studio y solo si está encendido', () => {
    const qwen = DEFAULT_AGENTS.find((a) => a.id === 'qwen')!
    const cfg = mergeConfig(
      { agents: [{ ...qwen, provider: 'lmstudio', thinking: true }, { ...DEFAULT_AGENTS.find((a) => a.id === 'claude')!, thinking: true }] },
      '/tmp/aicw'
    )
    expect(cfg.agents.find((a) => a.id === 'qwen')?.thinking).toBe(true)
    expect(cfg.agents.find((a) => a.id === 'claude')?.thinking).toBeUndefined()
    expect(mergeConfig({ agents: [{ ...qwen, provider: 'lmstudio', thinking: 'sí' }] }, '/tmp/aicw').agents.find((a) => a.id === 'qwen')?.thinking).toBeUndefined()
  })
})

describe('agentes de catálogo al cargar', () => {
  it('toman cómo se lanzan del catálogo actual (OpenClaw añadido antes del tope y el esfuerzo)', () => {
    const viejo = {
      id: 'openclaw', name: 'OpenClaw', provider: 'cli', model: '', modelLabel: 'Auto', color: '#ff5b5b', stationId: 'st-openclaw',
      role: '', strengths: [], enabled: true,
      cli: { presetId: 'openclaw', command: 'openclaw', versionArgs: ['--version'], promptVia: 'stdin', args: ['agent', 'exec', '--message-file', '-'] }
    }
    const a = mergeConfig({ agents: [viejo] }, '/tmp').agents.find((x) => x.id === 'openclaw')!
    expect(a.cli?.args).toEqual(['agent', 'exec', '--message-file', '-', '--timeout', '7200'])
    expect(a.cli?.effortArgs).toEqual(['--thinking', '{effort}'])
    expect(a.cli?.presetId).toBe('openclaw')
  })

  // Goose y Qwen Code conectados con su clave (y cualquiera con «Otra dirección») dejaban de responder al volver a abrir
  // la app o el espacio: se perdía el entorno que les puso la conexión (23 nov 2026).
  const conClave = (id: string, cli: Record<string, unknown>) => ({
    id, name: id, provider: 'cli', model: 'x', modelLabel: 'x', color: '#123456', stationId: 'st-' + id, role: '', strengths: [], enabled: true,
    cli: { presetId: id, versionArgs: ['--version'], promptVia: 'stdin', args: [], ...cli }
  })
  it('conserva lo que puso su clave: Goose sigue con OpenRouter y Qwen Code con su dirección', () => {
    const goose = conClave('goose', {
      command: 'goose', apiKey: { env: 'OPENROUTER_API_KEY', label: 'x', url: 'https://x.test' },
      env: { GOOSE_MODE: 'auto', GOOSE_PROVIDER: 'openrouter', GOOSE_DISABLE_KEYRING: '1', OTRA: 'vieja' }
    })
    const qwen = conClave('qwen-code', {
      command: 'qwen', apiKey: { env: 'OPENAI_API_KEY', label: 'x', url: 'https://x.test' },
      env: { OPENAI_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_MODEL: 'qwen/qwen3-coder' }
    })
    const agents = mergeConfig({ agents: [goose, qwen] }, '/tmp').agents
    const g = agents.find((x) => x.id === 'goose')!.cli!
    expect(g.env).toMatchObject({ GOOSE_PROVIDER: 'openrouter', GOOSE_DISABLE_KEYRING: '1', GOOSE_DISABLE_SESSION_NAMING: '1' })
    // Lo que no es de su clave toma lo del catálogo.
    expect(g.env?.OTRA).toBeUndefined()
    expect(agents.find((x) => x.id === 'qwen-code')!.cli!.env).toEqual({ OPENAI_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_MODEL: 'qwen/qwen3-coder' })
  })

  it('sin su clave no se queda con el entorno de la clave', () => {
    const goose = conClave('goose', { command: 'goose', env: { GOOSE_PROVIDER: 'openrouter' } })
    expect(mergeConfig({ agents: [goose] }, '/tmp').agents.find((x) => x.id === 'goose')!.cli!.env?.GOOSE_PROVIDER).toBeUndefined()
  })

  it('conserva la «Otra dirección» (Aider con el Ollama del equipo)', () => {
    const aider = conClave('aider', {
      command: 'aider', endpoint: 'http://127.0.0.1:11434/v1', env: { NO_COLOR: '1', OPENAI_API_BASE: 'http://127.0.0.1:11434/v1', OPENAI_API_KEY: 'kywai-local' }
    })
    const a = mergeConfig({ agents: [aider] }, '/tmp').agents.find((x) => x.id === 'aider')!.cli!
    expect(a.env).toMatchObject({ OPENAI_API_BASE: 'http://127.0.0.1:11434/v1', OPENAI_API_KEY: 'kywai-local', AIDER_PRETTY: 'false' })
    expect(a.endpoint).toBe('http://127.0.0.1:11434/v1')
  })

  it('Cursor guardado con el programa «agent» pasa a «cursor-agent» (el «agent» de Grok lo pisaba)', () => {
    const cursor = conClave('cursor', { command: 'agent', promptVia: 'arg', args: ['-p', '{prompt}'] })
    const c = mergeConfig({ agents: [cursor] }, '/tmp').agents.find((x) => x.id === 'cursor')!.cli!
    expect(c.command).toBe('cursor-agent')
    expect(c.login).toBe('cursor-agent login')
  })

  it('los hechos a mano («Otro programa…») se quedan como están', () => {
    const propio = {
      id: 'mio', name: 'Mío', provider: 'cli', model: '', modelLabel: 'Auto', color: '#123456', stationId: 'st-mio',
      role: '', strengths: [], enabled: true,
      cli: { command: 'openclaw', versionArgs: ['--version'], promptVia: 'stdin', args: ['agent', 'exec', '-m', 'x'] }
    }
    const a = mergeConfig({ agents: [propio] }, '/tmp').agents.find((x) => x.id === 'mio')!
    expect(a.cli?.args).toEqual(['agent', 'exec', '-m', 'x'])
    expect(a.cli?.effortArgs).toBeUndefined()
  })

  it('OpenClaw con las fortalezas de antes toma las de asistente personal; las cambiadas a mano se quedan', () => {
    const base = {
      id: 'openclaw', name: 'OpenClaw', provider: 'cli', model: '', modelLabel: 'Auto', color: '#ff5b5b', stationId: 'st-openclaw',
      role: '', enabled: true,
      cli: { presetId: 'openclaw', command: 'openclaw', versionArgs: ['--version'], promptVia: 'stdin', args: ['agent', 'exec', '--message-file', '-'] }
    }
    const viejo = { ...base, strengths: ['tareas de asistente personal y automatización con herramientas'] }
    const a = mergeConfig({ agents: [viejo] }, '/tmp').agents.find((x) => x.id === 'openclaw')!
    expect(a.strengths[0]).toMatch(/^asistente personal:/)
    expect(a.strengths.some((s) => s.startsWith('correo y agenda'))).toBe(true)
    const suyo = { ...base, strengths: ['lo que yo diga'] }
    expect(mergeConfig({ agents: [suyo] }, '/tmp').agents.find((x) => x.id === 'openclaw')!.strengths).toEqual(['lo que yo diga'])
  })
})

describe('instalación nueva de escritorio', () => {
  it('empieza sin agentes y los de fábrica no vuelven solos al abrir otra vez', () => {
    const first = mergeConfig(null, '/tmp/aicw', { emptyTeam: true })
    expect(first.agents).toEqual([])
    expect(first.plannerOrder).toEqual([])
    expect(first.setupDone).toBe(false)
    expect(first.removedAgents).toEqual(DEFAULT_AGENTS.map((a) => a.id))
    // Lo guardado se vuelve a leer al abrir la app: sigue vacío.
    const again = mergeConfig(JSON.parse(JSON.stringify(first)), '/tmp/aicw')
    expect(again.agents).toEqual([])
  })

  it('una configuración que ya existía sigue con su equipo', () => {
    const cfg = mergeConfig({ configVersion: 10, setupDone: true }, '/tmp/aicw', { emptyTeam: true })
    expect(cfg.agents.map((a) => a.id)).toEqual(DEFAULT_AGENTS.map((a) => a.id))
    // Sin terminar el asistente pero con un agente propio: tampoco se toca.
    const mine = mergeConfig({ configVersion: 10, agents: [{ ...DEFAULT_AGENTS[0] }, { id: 'mio', name: 'Mío', provider: 'cli', stationId: 'st-mio', cli: { command: 'mio', promptVia: 'stdin', args: [], versionArgs: ['--version'] } }] }, '/tmp/aicw', { emptyTeam: true })
    expect(mine.agents.length).toBeGreaterThan(0)
  })

  it('con equipo y sin lista de coordinadores, coordina el primero que trabaja', () => {
    // Como en la nube: un agente dado de alta desde el catálogo que no está en la lista de fábrica.
    const mio = { id: 'mio', name: 'Mío', provider: 'cli', enabled: true, stationId: 'st-mio', cli: { command: 'mio', promptVia: 'stdin', args: [], versionArgs: ['--version'] } }
    const cfg = mergeConfig({ configVersion: 10, setupDone: true, agents: [mio], removedAgents: DEFAULT_AGENTS.map((a) => a.id), plannerOrder: [] }, '/tmp/aicw', { emptyTeam: true })
    expect(cfg.agents.map((a) => a.id)).toEqual(['mio'])
    expect(cfg.plannerOrder).toEqual(['mio'])
  })

  it('una que nunca terminó el asistente con los 6 de fábrica tal cual pasa a empezar sin equipo', () => {
    const antes = mergeConfig(null, '/tmp/aicw')
    const cfg = mergeConfig(JSON.parse(JSON.stringify(antes)), '/tmp/aicw', { emptyTeam: true })
    expect(cfg.agents).toEqual([])
    expect(cfg.plannerOrder).toEqual([])
  })
})
