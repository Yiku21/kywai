import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))

// Un equipo sin Edge ni Chrome: el navegador de kywai no abre nada durante las pruebas.
vi.mock('playwright-core', () => ({ chromium: { launchPersistentContext: async () => { throw new Error('sin navegador') } } }))

import { loadConfig } from './config'
import { actInbox, initInbox, listInbox } from './inbox'
import { memoryOf } from './memory'
import * as store from './projects'
import { confirmLearnedSkill, fullSkillSections, initSkills, learnedSkills, parseTaskSkill, readSkill, relevantSkills, removeLearnedSkill, saveTaskSkill, skillPromptLines } from './skills'
import { repoInstructionLines } from './repoInstructions'
import { BROWSER_TOOLS, COLAB_TOOLS, browserMcpForTask, callTool, pageDiff, mcpExtrasOnly, mcpForTask, releaseBrowserMcp, releaseMcp, setAdvisor, setTaskChatHooks, startCoworkMcp, stopCoworkMcp, toolsFor } from './coworkMcp'
import { setSecretStore } from './pedirSecreto'
import { advicePrompt, adviceAnswer, ADVICE_ANSWER_MAX } from './advisor'
import { claudeArgs } from './agents/claude'
import { buildCommandLine } from './agents/spawn'

let projectId = ''

beforeAll(async () => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-mcp-'))
  const cfg = loadConfig()
  store.initProjects(cfg.workspaceRoot)
  projectId = store.createProject('Con herramientas').id
  initInbox(cfg.workspaceRoot)
  initSkills(cfg.workspaceRoot)
  mkdirSync(join(cfg.workspaceRoot, 'habilidades', 'publicar'), { recursive: true })
  writeFileSync(join(cfg.workspaceRoot, 'habilidades', 'publicar', 'SKILL.md'), '---\nname: publicar-version\ndescription: Cómo publicamos una versión\n---\n\n1. Subir el número.\n')
  writeFileSync(join(cfg.workspaceRoot, 'habilidades', 'informe.md'), '# Informes en tres niveles\n\nResumen, detalle y anexos.\n')
  await startCoworkMcp(cfg.workspaceRoot)
})

afterAll(() => stopCoworkMcp())

/** Habla con el servidor MCP como lo haría un CLI: un JSON por línea por stdin/stdout. */
async function talk(envVars: Record<string, string>, msgs: object[]): Promise<Record<number, { result?: any; error?: any }>> {
  const launch = mcpForTask({ projectId, runId: 'r1', taskId: 't1', taskTitle: 'Tarea', agentId: 'codex', agentName: 'Codex' })!
  const child = spawn(process.execPath, launch.args, { env: { ...process.env, ...launch.env, ...envVars }, stdio: ['pipe', 'pipe', 'inherit'] })
  const out: Record<number, { result?: any; error?: any }> = {}
  const rl = createInterface({ input: child.stdout })
  const done = new Promise<void>((ok) => {
    rl.on('line', (l) => {
      const m = JSON.parse(l)
      out[m.id] = m
      if (Object.keys(out).length === msgs.filter((x) => 'id' in x).length) ok()
    })
  })
  for (const m of msgs) child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n')
  await done
  child.kill()
  releaseMcp(launch)
  return out
}

describe('navegador_pasos: solo lo que cambió', () => {
  it('da las líneas nuevas y las que ya no están, sin repetir', () => {
    expect(pageDiff('Inicio\n[e1] Buscar\nSin resultados\n', 'Inicio\n[e1] Buscar\n3 resultados\n3 resultados\n')).toEqual({ added: ['3 resultados'], removed: ['Sin resultados'] })
    expect(pageDiff('a\nb', 'a\nb')).toEqual({ added: [], removed: [] })
  })
})

describe('servidor MCP de kywai', () => {
  it('el navegador: lectura sin preguntar, cambios con permiso, y para Hermes solo el navegador', async () => {
    expect(BROWSER_TOOLS.map((t) => t.name)).toEqual(['navegador_estado', 'navegador_leer', 'navegador_captura', 'navegador_ir', 'navegador_atras', 'navegador_desplazar', 'navegador_clic', 'navegador_escribir', 'navegador_tecla', 'navegador_pasos'])
    const ctx = { projectId, runId: 'r1', taskId: 't-nav', taskTitle: 'Documentar', agentId: 'hermes', agentName: 'Hermes' }
    expect(toolsFor({ ...ctx, browserOnly: true }).map((t) => t.name)).toEqual([...BROWSER_TOOLS.map((t) => t.name), 'leer_pagina'])
    // El coordinador, al responder: solo leer (abrir una web que su descarga normal no lee), nunca clic ni escribir.
    expect(toolsFor({ ...ctx, browserOnly: true, browserReadOnly: true }).map((t) => t.name)).toEqual(['navegador_estado', 'navegador_leer', 'navegador_captura', 'navegador_ir', 'navegador_atras', 'navegador_desplazar', 'leer_pagina'])
    await expect(callTool({ ...ctx, browserOnly: true, browserReadOnly: true }, 'navegador_clic', { ref: 'e1', motivo: 'x' })).rejects.toThrow(/solo puedes leer/)
    // Sin Edge ni Chrome en el equipo (simulado arriba) el navegador lo dice claro, sin colgarse.
    await expect(callTool(ctx, 'navegador_leer', {})).rejects.toThrow(/Chrome/)
    await expect(callTool(ctx, 'navegador_tecla', { tecla: 'F12', motivo: 'x' })).rejects.toThrow(/Tecla no admitida/)
    // Varios pasos en una llamada: lo que no se puede hacer se dice antes de empezar.
    await expect(callTool(ctx, 'navegador_pasos', { pasos: [], motivo: 'x' })).rejects.toThrow(/Falta «pasos»/)
    await expect(callTool(ctx, 'navegador_pasos', { pasos: Array.from({ length: 11 }, () => ({ accion: 'atras' })), motivo: 'x' })).rejects.toThrow(/Como mucho 10/)
    await expect(callTool({ ...ctx, browserOnly: true, browserReadOnly: true }, 'navegador_pasos', { pasos: [{ accion: 'atras' }], motivo: 'x' })).rejects.toThrow(/solo puedes leer/)
    expect(await callTool(ctx, 'navegador_pasos', { pasos: [{ accion: 'volar' }], motivo: 'x' })).toMatch(/Paso 1: acción no admitida/)
    // Hermes: un servidor más de su configuración, con su propio token, que solo sirve para el navegador.
    const b = browserMcpForTask(ctx)!
    expect(b.server).toMatchObject({ id: 'kywai-navegador', args: [expect.stringMatching(/ai-cowork-mcp\.cjs$/)] })
    const child = spawn(process.execPath, b.server.args, { env: { ...process.env, ...b.server.env }, stdio: ['pipe', 'pipe', 'inherit'] })
    const rl = createInterface({ input: child.stdout })
    const got = new Map<number, any>()
    const done = new Promise<void>((ok) => rl.on('line', (l) => { const m = JSON.parse(l); got.set(m.id, m); if (got.size === 2) ok() }))
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) + '\n')
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'memoria_proyecto', arguments: {} } }) + '\n')
    await done
    child.kill()
    releaseBrowserMcp(b.token)
    expect(got.get(1).result.tools.map((t: { name: string }) => t.name)).toEqual([...BROWSER_TOOLS.map((t) => t.name), 'leer_pagina'])
    expect(got.get(2).result).toMatchObject({ isError: true, content: [{ text: 'Herramienta desconocida: memoria_proyecto' }] })
  })

  it('se presenta, lista sus herramientas y las ejecuta para su proyecto y su tarea', async () => {
    const r = await talk({}, [
      { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } } },
      { method: 'notifications/initialized' },
      { id: 2, method: 'tools/list' },
      { id: 3, method: 'tools/call', params: { name: 'anotar_memoria', arguments: { tipo: 'hecho', texto: 'El servidor usa Node 22' } } },
      { id: 4, method: 'tools/call', params: { name: 'leer_habilidad', arguments: { nombre: 'Publicar-Version' } } },
      { id: 5, method: 'tools/call', params: { name: 'preguntar_usuario', arguments: { pregunta: '¿Lo publico en la tienda o solo en GitHub?' } } },
      { id: 6, method: 'tools/call', params: { name: 'nada', arguments: {} } },
      { id: 7, method: 'otra/cosa' }
    ])
    expect(r[1].result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'ai-cowork' }, capabilities: { tools: {} } })
    expect(r[2].result.tools.map((t: { name: string }) => t.name)).toEqual(['memoria_proyecto', 'anotar_memoria', 'quitar_memoria', 'estado_equipo', 'preguntar_usuario', 'confirmar_con_usuario', 'pedir_secreto', 'revisar_pantalla', 'comparar_con_original', 'leer_habilidad', 'buscar_chats', 'pizarra_escribir', 'pizarra_leer', 'pizarra_objetar', 'equipo_tareas_listar', 'equipo_tarea_tomar', 'equipo_tarea_terminar', 'equipo_contexto_leer', 'equipo_contexto_proponer', 'calendario_leer', 'calendario_apuntar', 'calendario_borrar', ...COLAB_TOOLS.map((t) => t.name), 'consultar_agente', 'conectar_app', 'conectar_mcp', 'te_necesito_aqui', 'proponer_rutina', 'mi_memoria', 'recordar_para_mi', 'olvidar_de_mi_memoria', ...BROWSER_TOOLS.map((t) => t.name), 'leer_pagina'])
    expect(r[3].result.content[0].text).toMatch(/^Anotado como m\d+/)
    expect(memoryOf(projectId).find((m) => m.text === 'El servidor usa Node 22')).toMatchObject({ kind: 'fact', status: 'provisional', by: 'codex', taskId: 't1' })
    expect(r[4].result.content[0].text).toContain('1. Subir el número.')
    expect(r[5].result.isError).toBe(false)
    expect(listInbox().find((i) => i.kind === 'question' && i.projectId === projectId)).toMatchObject({ title: 'Codex te pregunta («Tarea»)', taskId: 't1' })
    expect(r[6].result).toMatchObject({ isError: true })
    expect(r[7].error.code).toBe(-32601)
  })

  it('un token que no es de una tarea en marcha no sirve', async () => {
    const r = await talk({ AICW_MCP_TOKEN: 'f'.repeat(48) }, [{ id: 1, method: 'tools/list' }, { id: 2, method: 'tools/call', params: { name: 'memoria_proyecto' } }])
    expect(r[1].error.message).toMatch(/terminó|token/)
    expect(r[2].result.isError).toBe(true)
  })
})

describe('«Preguntarme antes»: Claude pide permiso y espera', () => {
  it('pedir_permiso espera tu respuesta en «Te necesita» y «Permitir siempre en esta sesión» no vuelve a preguntar', async () => {
    const launch = mcpForTask({ projectId, runId: 'r2', taskId: 't-perm', taskTitle: 'Instalar', agentId: 'claude', agentName: 'Claude', askPermission: true })!
    const child = spawn(process.execPath, launch.args, { env: { ...process.env, ...launch.env }, stdio: ['pipe', 'pipe', 'inherit'] })
    const out = new Map<number, any>()
    const waiters = new Map<number, (m: any) => void>()
    createInterface({ input: child.stdout }).on('line', (l) => {
      const m = JSON.parse(l)
      out.set(m.id, m)
      waiters.get(m.id)?.(m)
    })
    const call = (id: number, method: string, params?: object): Promise<any> =>
      new Promise((ok) => {
        waiters.set(id, ok)
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
      })
    const tools = await call(1, 'tools/list')
    expect(tools.result.tools.map((t: { name: string }) => t.name)).toContain('pedir_permiso')

    const asked = call(2, 'tools/call', { name: 'pedir_permiso', arguments: { tool_name: 'Bash', input: { command: 'npm install ffmpeg-static' } } })
    let item = undefined as ReturnType<typeof listInbox>[number] | undefined
    for (let i = 0; i < 100 && !item; i++) {
      await new Promise((r) => setTimeout(r, 20))
      item = listInbox().find((x) => x.kind === 'permission' && x.taskId === 't-perm' && !x.resolvedAt)
    }
    expect(item?.actions.map((a) => a.id)).toEqual(['perm-deny', 'perm-once', 'perm-session', 'perm-always'])
    expect(item?.detail).toContain('npm install ffmpeg-static')
    expect(out.has(2)).toBe(false)
    await actInbox(item!.id, 'perm-session')
    expect(JSON.parse((await asked).result.content[0].text)).toEqual({ behavior: 'allow', updatedInput: { command: 'npm install ffmpeg-static' } })

    // El mismo comando ya está permitido en esta sesión: no se pregunta otra vez.
    const again = await call(3, 'tools/call', { name: 'pedir_permiso', arguments: { tool_name: 'Bash', input: { command: 'npm install ffmpeg-static' } } })
    expect(JSON.parse(again.result.content[0].text).behavior).toBe('allow')

    // Un comando de solo lectura pasa sin preguntar.
    const read = await call(5, 'tools/call', { name: 'pedir_permiso', arguments: { tool_name: 'Bash', input: { command: 'git status && ls -la' } } })
    expect(JSON.parse(read.result.content[0].text).behavior).toBe('allow')

    // Un límite fijo se pregunta siempre y solo con Denegar y Permitir una vez; «Denegar» le dice que no lo haga.
    const other = call(4, 'tools/call', { name: 'pedir_permiso', arguments: { tool_name: 'Bash', input: { command: 'rm -rf build' } } })
    let second = undefined as ReturnType<typeof listInbox>[number] | undefined
    for (let i = 0; i < 100 && !second; i++) {
      await new Promise((r) => setTimeout(r, 20))
      second = listInbox().find((x) => x.kind === 'permission' && x.taskId === 't-perm' && !x.resolvedAt)
    }
    expect(second?.actions.map((a) => a.id)).toEqual(['perm-deny', 'perm-once'])
    await actInbox(second!.id, 'perm-deny')
    expect(JSON.parse((await other).result.content[0].text)).toMatchObject({ behavior: 'deny' })
    child.kill()
    releaseMcp(launch)
  })

  it('sin «Preguntarme antes» la herramienta no existe y Claude no recibe --permission-prompt-tool', () => {
    const launch = mcpForTask({ projectId, runId: 'r1', taskId: 't1', taskTitle: 'Tarea', agentId: 'claude', agentName: 'Claude' })!
    expect(claudeArgs('', 'work', 'project', undefined, undefined, { name: 'ai-cowork', ...launch })).not.toContain('--permission-prompt-tool')
    const a = claudeArgs('', 'work', 'ask', undefined, undefined, { name: 'ai-cowork', ...launch })
    expect(a[a.indexOf('--permission-prompt-tool') + 1]).toBe('mcp__ai-cowork__pedir_permiso')
    expect(a[a.indexOf('--permission-mode') + 1]).toBe('acceptEdits')
    expect(() => buildCommandLine('claude', a)).not.toThrow()
    releaseMcp(launch)
  })
})

describe('solo las apps conectadas (mensaje directo y respuesta rápida con Claude)', () => {
  const apps = { composio: { type: 'http', url: 'https://cuenta.kywai.app/mcp/apps', headers: { Authorization: 'Bearer x' } } }

  it('el archivo lleva solo los servidores del usuario, sin el de kywai, y Claude los puede usar', () => {
    const launch = mcpExtrasOnly(apps)!
    expect(launch.name).toBe('composio')
    const file = JSON.parse(readFileSync(launch.configFile, 'utf8')) as { mcpServers: Record<string, unknown> }
    expect(Object.keys(file.mcpServers)).toEqual(['composio'])
    const a = claudeArgs('', 'work', 'project', undefined, undefined, launch)
    expect(a).toContain('--strict-mcp-config')
    expect(a[a.indexOf('--allowedTools') + 1]).toBe('mcp__composio')
    expect(a).not.toContain('--permission-prompt-tool')
    expect(() => buildCommandLine('claude', a)).not.toThrow()
    releaseMcp(launch)
    expect(existsSync(launch.configFile)).toBe(false)
  })

  it('sin servidores no hay archivo', () => {
    expect(mcpExtrasOnly({})).toBeNull()
  })
})

describe('buscar_chats', () => {
  it('busca en lo hablado antes en su proyecto, dice quién y cuándo, y no enseña claves ni otros proyectos', async () => {
    const other = store.createProject('Otro').id
    const say = (pid: string, id: string, text: string): void => void store.getProject(pid).messages.push({ id, projectId: pid, author: { type: 'user' }, text, createdAt: Date.UTC(2026, 10, 3) })
    say(projectId, 'bc1', 'Al final cobraremos las suscripciones con Stripe, clave \u0073k-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789')
    say(other, 'bc2', 'Aquí las suscripciones se cobran por transferencia')
    process.env.KYWAI_SEMANTIC = '0'
    try {
      const ctx = { projectId, runId: 'r', taskId: 't', taskTitle: 'T', agentId: 'codex', agentName: 'Codex' }
      const r = (await callTool(ctx, 'buscar_chats', { texto: '¿cómo se cobra la suscripción?' })) as string
      expect(r).toContain('con Stripe')
      expect(r).toContain('2026-11-03')
      expect(r).toContain('el usuario')
      expect(r).not.toContain('sk-ant-api03')
      expect(r).not.toContain('transferencia')
      expect(await callTool(ctx, 'buscar_chats', { texto: 'volcanes submarinos' })).toContain('Nada parecido')
      await expect(callTool(ctx, 'buscar_chats', {})).rejects.toThrow('Falta «texto»')
      expect(toolsFor({ ...ctx, browserOnly: true, dir: env.root }).map((t) => t.name)).toContain('buscar_chats')
    } finally {
      delete process.env.KYWAI_SEMANTIC
    }
  })
})

describe('habilidades e instrucciones del repositorio', () => {
  it('lista las habilidades (carpeta con SKILL.md o .md suelto) y las lee por nombre', () => {
    const lines = skillPromptLines(true).join('\n')
    expect(lines).toContain('- publicar-version: Cómo publicamos una versión')
    expect(lines).toContain('- informe: Informes en tres niveles')
    expect(lines).not.toContain('LEEME')
    expect(skillPromptLines(false).join('\n')).toMatch(/publicar[/\\]SKILL\.md/)
    expect(readSkill('no-existe')).toBeNull()
  })

  it('las habilidades que encajan con la tarea van enteras en el encargo, para todos los CLI', () => {
    const root = join(env.root, 'hab-relevantes')
    mkdirSync(join(root, 'suscripcion-botanica'), { recursive: true })
    writeFileSync(
      join(root, 'suscripcion-botanica', 'SKILL.md'),
      '---\nname: suscripcion-botanica\ndescription: Usar en cualquier tarea de la Suscripción Botánica (precios, contrato, envíos, regalos, bonos).\n---\n\nPrecio: $20 + 3 x $15.\n'
    )
    mkdirSync(join(root, 'publicar'), { recursive: true })
    writeFileSync(join(root, 'publicar', 'SKILL.md'), '---\nname: publicar-version\ndescription: Cómo publicamos una versión nueva de la app\n---\n\n1. Subir el número.\n')
    // Nombrada tal cual (con tildes o con guiones) o por sus palabras.
    expect(relevantSkills('Revisa los precios de la suscripción botánica', undefined, root).map((s) => s.name)).toEqual(['suscripcion-botanica'])
    expect(relevantSkills('usa suscripcion-botanica', undefined, root).map((s) => s.name)).toEqual(['suscripcion-botanica'])
    expect(relevantSkills('Publica la versión 2.0 de la app', undefined, root).map((s) => s.name)).toEqual(['publicar-version'])
    expect(relevantSkills('Arregla el botón de enviar', undefined, root)).toEqual([])
    const full = fullSkillSections('Calcula los bonos de la suscripción botánica', undefined, root)
    expect(full.names).toEqual(['suscripcion-botanica'])
    expect(full.lines.join('\n')).toContain('Precio: $20 + 3 x $15.')
    // La lista de las demás no repite la que ya va entera.
    const rest = skillPromptLines(false, root, undefined, full.names).join('\n')
    expect(rest).toContain('publicar-version')
    expect(rest).not.toContain('suscripcion-botanica')
  })

  it('una habilidad provisional solo la ven los agentes de su proyecto', () => {
    const root = join(env.root, 'hab-provisional')
    mkdirSync(join(root, 'despliegue'), { recursive: true })
    writeFileSync(
      join(root, 'despliegue', 'SKILL.md'),
      '---\nname: despliegue-staging\ndescription: Cómo desplegar en staging con el script deploy\nestado: provisional\nproyecto: p1\norigen: Codex, «Desplegar»\n---\n\n1. npm run deploy\n'
    )
    expect(skillPromptLines(true, root, 'p1').join('\n')).toContain('despliegue-staging (provisional)')
    expect(skillPromptLines(true, root, 'p2')).toEqual([])
    expect(fullSkillSections('despliega en staging con deploy', 'p2', root).names).toEqual([])
    const mine = fullSkillSections('despliega en staging con deploy', 'p1', root)
    expect(mine.names).toEqual(['despliegue-staging'])
    expect(mine.lines.join('\n')).toMatch(/provisional/)
  })

  it('la «Habilidad nueva» de una tarea se guarda provisional, sin pisar otra, y se confirma o se borra', () => {
    const root = join(env.root, 'hab-aprendidas')
    mkdirSync(join(root, 'desplegar'), { recursive: true })
    writeFileSync(join(root, 'desplegar', 'SKILL.md'), '---\nname: desplegar\ndescription: La que ya había\n---\n\nPasos viejos.\n')
    const pasos = '1. Ejecuta npm run build.\n2. Sube dist/ con el script deploy.sh y comprueba que la página responde 200.'
    const text = `Desplegué.\n\n## Habilidad nueva\n\`\`\`markdown\n---\nname: Desplegar\ndescription: Cómo desplegar la web\n---\n\n${pasos}\n\`\`\`\n\n## Para la memoria\n- hecho: Hecho en «Web»: desplegada.`
    const { skill, rest } = parseTaskSkill(text)
    expect(skill).toEqual({ name: 'desplegar', description: 'Cómo desplegar la web', body: pasos })
    expect(rest).toBe('Desplegué.\n\n## Para la memoria\n- hecho: Hecho en «Web»: desplegada.')
    expect(parseTaskSkill('Sin habilidad.').skill).toBeNull()
    expect(parseTaskSkill('## Habilidad nueva\n---\nname: x\ndescription: y\n---\n\ncorta').skill).toBeNull()

    const saved = saveTaskSkill(skill!, { projectId: 'p1', origin: 'Codex, «Web»' }, root)!
    expect(saved).toMatchObject({ name: 'desplegar-mejora', improves: 'desplegar' })
    expect(readFileSync(join(root, 'desplegar', 'SKILL.md'), 'utf8')).toContain('Pasos viejos.')
    const list = learnedSkills('p1', root)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'desplegar-mejora', provisional: true, origin: 'Codex, «Web»', text: pasos })
    expect(list[0].description).toBe('Propuesta de mejora de «desplegar»: Cómo desplegar la web')
    expect(learnedSkills('p2', root)).toEqual([])
    // Solo se borran las aprendidas.
    expect(() => removeLearnedSkill('desplegar', root)).toThrow()
    removeLearnedSkill('desplegar-mejora', root)
    expect(existsSync(join(root, 'desplegar-mejora'))).toBe(false)
    expect(existsSync(join(root, 'desplegar', 'SKILL.md'))).toBe(true)
    // Una habilidad nueva confirmada la ven todos los proyectos.
    const fresh = saveTaskSkill({ name: 'publicar', description: 'Cómo publicar', body: pasos }, { projectId: 'p1', origin: 'Codex' }, root)!
    confirmLearnedSkill(fresh.name, root)
    expect(learnedSkills('p1', root)[0]).toMatchObject({ name: 'publicar', provisional: false })
    expect(skillPromptLines(true, root, 'p2').join('\n')).toContain('publicar')
    // Una propuesta de mejora confirmada sustituye a la que mejora (la anterior queda en SKILL.anterior.md).
    const again = saveTaskSkill(skill!, { projectId: 'p1', origin: 'Repaso' }, root)!
    confirmLearnedSkill(again.name, root)
    expect(existsSync(join(root, again.name))).toBe(false)
    const now = readFileSync(join(root, 'desplegar', 'SKILL.md'), 'utf8')
    expect(now).toContain('name: desplegar\ndescription: Cómo desplegar la web\n')
    expect(now).toContain(pasos)
    expect(readFileSync(join(root, 'desplegar', 'SKILL.anterior.md'), 'utf8')).toContain('Pasos viejos.')
  })

  it('cada CLI recibe los archivos de instrucciones que no lee por su cuenta, sin repetir', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aicw-repo-'))
    writeFileSync(join(dir, 'AGENTS.md'), 'Usa pnpm.')
    writeFileSync(join(dir, 'CLAUDE.md'), '@AGENTS.md\n')
    expect(repoInstructionLines(dir, 'claude')).toEqual(['', '## Instrucciones del repositorio (AGENTS.md)', 'Usa pnpm.'])
    expect(repoInstructionLines(dir, 'codex')).toEqual([])
    expect(repoInstructionLines(dir, 'gemini').join('\n')).toContain('Usa pnpm.')
    writeFileSync(join(dir, 'CLAUDE.md'), 'Usa pnpm.')
    expect(repoInstructionLines(dir, 'gemini').filter((l) => l === 'Usa pnpm.')).toHaveLength(1)
    // Hasta 20 000 caracteres; si es más largo, dice dónde está el archivo entero.
    writeFileSync(join(dir, 'CLAUDE.md'), '@AGENTS.md\n')
    writeFileSync(join(dir, 'AGENTS.md'), 'x'.repeat(15_000))
    expect(repoInstructionLines(dir, 'claude')[2]).toHaveLength(15_000)
    writeFileSync(join(dir, 'AGENTS.md'), 'y'.repeat(25_000))
    expect(repoInstructionLines(dir, 'claude')[2]).toContain(`está en ${join(dir, 'AGENTS.md')}`)
  })
})

describe('el servidor MCP en la línea de comandos', () => {
  it('Claude: la configuración va en un archivo y la línea de comandos se puede lanzar por la consola', () => {
    const launch = mcpForTask({ projectId, runId: 'r1', taskId: 't1', taskTitle: 'Tarea', agentId: 'claude', agentName: 'Claude' })!
    const a = claudeArgs('', 'work', 'project', 'high', undefined, { name: 'ai-cowork', ...launch })
    expect(a[a.indexOf('--mcp-config') + 1]).toBe(launch.configFile.replace(/\\/g, '/'))
    expect(a[a.indexOf('--allowedTools') + 1]).toBe('mcp__ai-cowork')
    expect(a).toContain('--strict-mcp-config')
    // Lo que rompió las tareas el 13 oct: un argumento con JSON no pasa por la consola y el CLI ni arranca.
    expect(() => buildCommandLine('claude', a)).not.toThrow()
    const cfg = JSON.parse(readFileSync(launch.configFile, 'utf8'))
    expect(cfg.mcpServers['ai-cowork']).toMatchObject({ type: 'stdio', command: process.execPath, env: { AICW_MCP_TOKEN: launch.token } })
    releaseMcp(launch)
    expect(existsSync(launch.configFile)).toBe(false)
    expect(claudeArgs('', 'work', 'project', undefined, undefined, { name: 'x y', ...launch })).not.toContain('--mcp-config')
  })

  it('una ruta de Windows con espacios llega a Claude sin relajar los argumentos permitidos', () => {
    const a = claudeArgs('', 'work', 'project', undefined, undefined, { name: 'ai-cowork', command: 'node', args: [], env: {}, configFile: 'C:\\Program Files\\kywai\\mcp\\tarea.json' })
    expect(a[a.indexOf('--mcp-config') + 1]).toBe('C:/Program Files/kywai/mcp/tarea.json')
    expect(buildCommandLine('claude', a)).toContain('"C:/Program Files/kywai/mcp/tarea.json"')
    expect(() => buildCommandLine('claude', [...a, 'x&echo otro'])).toThrow()
  })

  it('una ruta con espacios (la app en /Applications/AI Cowork.app) también pasa', () => {
    const a = claudeArgs('', 'work', 'project', undefined, undefined, { name: 'ai-cowork', command: '/x', args: [], env: {}, configFile: '/Users/usuario/Library/Application Support/AI Cowork/mcp/tarea-ab12.json' })
    expect(buildCommandLine('claude', a)).toContain('"/Users/usuario/Library/Application Support/AI Cowork/mcp/tarea-ab12.json"')
  })
})

describe('revisar_pantalla', () => {
  it('solo abre páginas de la carpeta o de este equipo, y sin carpeta no está', async () => {
    const { __setUiCapturerForChecks } = await import('./uiShots')
    const dir = mkdtempSync(join(tmpdir(), 'aicw-pantalla-'))
    mkdirSync(join(dir, 'dist'))
    writeFileSync(join(dir, 'dist', 'index.html'), '<h1>Hola</h1>')
    const ctx = { projectId, runId: 'r1', taskId: 't-pantalla', taskTitle: 'Web', agentId: 'codex', agentName: 'Codex', dir }
    // Codex y Gemini la tienen junto al navegador; sin carpeta de trabajo, no.
    expect(toolsFor({ ...ctx, browserOnly: true }).map((t) => t.name)).toContain('revisar_pantalla')
    expect(toolsFor({ ...ctx, dir: undefined, browserOnly: true }).map((t) => t.name)).not.toContain('revisar_pantalla')
    await expect(callTool(ctx, 'revisar_pantalla', { pagina: 'https://kywai.app/' })).rejects.toThrow(/localhost/)
    await expect(callTool(ctx, 'revisar_pantalla', { pagina: '../fuera.html' })).rejects.toThrow(/dentro de tu carpeta/)
    await expect(callTool(ctx, 'revisar_pantalla', { guion: [{ volar: 1 }] })).rejects.toThrow(/Paso 1 no válido/)
    let asked: { pages: string[]; opts: unknown } | null = null
    __setUiCapturerForChecks(async (_d, pages, outDir, tag, opts) => {
      asked = { pages, opts }
      writeFileSync(join(outDir, `${tag}.png`), 'png')
      return { shots: [{ path: `.ai-cowork/verificacion/${tag}.png`, page: pages[0], view: 'escritorio' }], errors: [], problems: ['[móvil] Texto cortado (no cabe en su caja): <div.precio>'], outline: '- encabezado 1 «Hola»' }
    })
    try {
      const out = (await callTool(ctx, 'revisar_pantalla', { guion: [{ clic: 'Comprar' }] })) as { text: string; image: { data: string } }
      expect(asked).toEqual({ pages: ['dist/index.html'], opts: { steps: [{ clic: 'Comprar' }] } })
      expect(out.text).toContain('Texto cortado')
      expect(out.text).toContain('encabezado 1 «Hola»')
      expect(Buffer.from(out.image.data, 'base64').toString()).toBe('png')
    } finally {
      __setUiCapturerForChecks(null)
    }
  })
})

describe('comparar_con_original', () => {
  it('solo abre como original una web pública o una captura de la carpeta y devuelve el parecido con las dos lado a lado', async () => {
    const { __setComparerForChecks } = await import('./uiShots')
    const dir = mkdtempSync(join(tmpdir(), 'aicw-parecido-'))
    mkdirSync(join(dir, 'dist'))
    mkdirSync(join(dir, '.ai-cowork', 'verificacion'), { recursive: true })
    writeFileSync(join(dir, 'dist', 'index.html'), '<h1>Hola</h1>')
    writeFileSync(join(dir, 'antes.png'), 'png')
    const ctx = { projectId, runId: 'r1', taskId: 't-parecido', taskTitle: 'Rehacer la web', agentId: 'codex', agentName: 'Codex', dir }
    expect(toolsFor({ ...ctx, browserOnly: true }).map((t) => t.name)).toContain('comparar_con_original')
    await expect(callTool(ctx, 'comparar_con_original', {})).rejects.toThrow(/Falta «original»/)
    await expect(callTool(ctx, 'comparar_con_original', { original: 'http://192.168.1.1/' })).rejects.toThrow(/web pública/)
    await expect(callTool(ctx, 'comparar_con_original', { original: '../fuera.png' })).rejects.toThrow(/dentro de tu carpeta/)
    await expect(callTool(ctx, 'comparar_con_original', { original: 'https://ejemplo.com', pagina: 'https://otra.com' })).rejects.toThrow(/localhost/)
    let asked: string[] = []
    __setComparerForChecks(async (_d, original, copy) => {
      asked = [original, copy]
      writeFileSync(join(dir, '.ai-cowork', 'verificacion', 'lado.png'), 'png')
      return { views: [{ view: 'escritorio', score: 72.5, image: '.ai-cowork/verificacion/lado.png' }, { view: 'móvil', score: 91, image: '.ai-cowork/verificacion/lado.png' }], problems: [], errors: [] }
    })
    try {
      const out = (await callTool(ctx, 'comparar_con_original', { original: 'https://www.ejemplo.com/' })) as { text: string; image: { data: string } }
      expect(asked).toEqual(['https://www.ejemplo.com/', 'dist/index.html'])
      expect(out.text).toContain('escritorio: 72.5 de 100 (se parece en la estructura, pero falta bastante)')
      expect(out.text).toContain('móvil: 91 de 100 (muy parecida)')
      expect(Buffer.from(out.image.data, 'base64').toString()).toBe('png')
      await callTool(ctx, 'comparar_con_original', { original: 'antes.png', pagina: 'dist/index.html' })
      expect(asked).toEqual(['antes.png', 'dist/index.html'])
      __setComparerForChecks(async () => null)
      await expect(callTool(ctx, 'comparar_con_original', { original: 'https://www.ejemplo.com/' })).rejects.toThrow(/No se pudieron abrir/)
    } finally {
      __setComparerForChecks(null)
    }
  })
})

describe('pizarra del equipo', () => {
  it('la llevan Claude y las tareas de Codex o Gemini, se ve en el chat y cada uno lee solo lo nuevo de los demás', async () => {
    const { clearBoard } = await import('./teamBoard')
    const dir = mkdtempSync(join(tmpdir(), 'aicw-pizarra-'))
    const claude = { projectId, runId: 'r-piz', taskId: 't-api', taskTitle: 'API', agentId: 'claude', agentName: 'Claude' }
    const codex = { projectId, runId: 'r-piz', taskId: 't-web', taskTitle: 'Web', agentId: 'codex', agentName: 'Codex', dir, browserOnly: true }
    expect(toolsFor(claude).map((t) => t.name)).toEqual(expect.arrayContaining(['pizarra_escribir', 'pizarra_leer']))
    expect(toolsFor(codex).map((t) => t.name)).toEqual(expect.arrayContaining(['pizarra_escribir', 'pizarra_leer']))
    // El coordinador (sin carpeta de tarea) no la lleva.
    expect(toolsFor({ ...codex, dir: undefined }).map((t) => t.name)).not.toContain('pizarra_escribir')
    expect(await callTool(codex, 'pizarra_leer', {})).toMatch(/vacía/)
    expect(await callTool(claude, 'pizarra_escribir', { texto: 'La ruta nueva es /v2/pagos' })).toMatch(/Apuntado/)
    expect(await callTool(claude, 'pizarra_escribir', { texto: 'La ruta nueva es /v2/pagos' })).toMatch(/No se apuntó/)
    await expect(callTool(claude, 'pizarra_escribir', { texto: '' })).rejects.toThrow(/Falta el texto/)
    expect(await callTool(claude, 'pizarra_leer', {})).toMatch(/vacía/)
    const read = await callTool(codex, 'pizarra_leer', {})
    expect(read).toMatch(/Claude \(«API»\): La ruta nueva es \/v2\/pagos/)
    expect(await callTool(codex, 'pizarra_leer', {})).toMatch(/Nada nuevo/)
    clearBoard('r-piz')
  })

  it('un agente objeta a lo de un compañero: él lo ve y queda para que quien coordina lo resuelva', async () => {
    const { clearBoard, runObjections } = await import('./teamBoard')
    const dir = mkdtempSync(join(tmpdir(), 'aicw-objetar-'))
    const claude = { projectId, runId: 'r-obj', taskId: 't-ing', taskTitle: 'Ingresos', agentId: 'claude', agentName: 'Claude' }
    const gemini = { projectId, runId: 'r-obj', taskId: 't-val', taskTitle: 'Valoración', agentId: 'gemini', agentName: 'Gemini', dir, browserOnly: true }
    expect(toolsFor(gemini).map((t) => t.name)).toContain('pizarra_objetar')
    expect(await callTool(claude, 'pizarra_escribir', { texto: 'Crecimiento del 40 % anual' })).toMatch(/nota (\d+)/)
    const n = runObjections('r-obj').length
    expect(n).toBe(0)
    expect(await callTool(gemini, 'pizarra_objetar', { texto: 'El informe anual dice 14 %, no 40 %', nota: 1 })).toMatch(/Objeción apuntada/)
    await expect(callTool(gemini, 'pizarra_objetar', { texto: '' })).rejects.toThrow(/Falta el texto/)
    expect(await callTool(claude, 'pizarra_leer', {})).toMatch(/Gemini \(«Valoración»\) OBJETA a la nota 1: El informe anual dice 14 %/)
    expect(runObjections('r-obj').map((x) => x.text)).toEqual(['El informe anual dice 14 %, no 40 %'])
    clearBoard('r-obj')
    expect(runObjections('r-obj')).toEqual([])
  })
})

describe('consultar a otro agente', () => {
  const ctx = { projectId: 'p', runId: 'r', taskId: 't', taskTitle: 'Migrar la base', agentId: 'codex', agentName: 'Codex' }
  it('la llevan todas las tareas con herramientas, y Hermes solo si trabaja en una carpeta', () => {
    expect(toolsFor(ctx).some((t) => t.name === 'consultar_agente')).toBe(true)
    expect(toolsFor({ ...ctx, browserOnly: true, dir: '/tmp' }).some((t) => t.name === 'consultar_agente')).toBe(true)
    expect(toolsFor({ ...ctx, browserOnly: true }).some((t) => t.name === 'consultar_agente')).toBe(false)
  })
  it('pasa la pregunta al consejero, y como mucho dos veces por tarea', async () => {
    const asked: string[] = []
    setAdvisor(async (c, q, x) => {
      asked.push(`${c.taskId}|${q}|${x}`)
      return adviceAnswer('Claude', 'Haz la B.')
    })
    const s = { ...ctx }
    await expect(callTool(s, 'consultar_agente', { pregunta: 'corto' })).rejects.toThrow()
    expect(await callTool(s, 'consultar_agente', { pregunta: '¿Migro con A o con B?', contexto: 'tabla grande' })).toContain('Consejo de Claude')
    await callTool(s, 'consultar_agente', { pregunta: '¿Y los índices, antes o después?' })
    await expect(callTool(s, 'consultar_agente', { pregunta: '¿Una tercera vez se puede?' })).rejects.toThrow(/bastante/)
    expect(asked).toEqual(['t|¿Migro con A o con B?|tabla grande', 't|¿Y los índices, antes o después?|'])
    setAdvisor(null)
    expect(await callTool({ ...ctx }, 'consultar_agente', { pregunta: '¿Migro con A o con B?' })).toContain('decide tú')
  })
  it('el encargo dice que solo lea, y la respuesta se recorta', () => {
    const p = advicePrompt({ advisor: 'Claude', asker: 'Codex', taskTitle: 'Migrar la base', question: '¿A o B?', context: 'tabla grande', language: '' })
    expect(p).toContain('No hagas la tarea ni cambies nada')
    expect(p).toContain('tabla grande')
    expect(adviceAnswer('Claude', 'x'.repeat(ADVICE_ANSWER_MAX + 50)).length).toBeLessThan(ADVICE_ANSWER_MAX + 60)
  })
})

describe('leer_grande (Modo contexto)', () => {
  it('lee por partes lo grande, entero lo pequeño y nada fuera de la carpeta', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'aicw-grande-'))
    const ctx = { projectId, runId: 'r1', taskId: 't-grande', taskTitle: 'Pruebas', agentId: 'claude', agentName: 'Claude', dir }
    expect(toolsFor(ctx).map((t) => t.name)).toContain('leer_grande')
    expect(toolsFor({ ...ctx, dir: undefined }).map((t) => t.name)).not.toContain('leer_grande')
    writeFileSync(join(dir, 'corto.log'), 'todo bien')
    expect(await callTool(ctx, 'leer_grande', { ruta: 'corto.log' })).toBe('todo bien')
    const lines = Array.from({ length: 2000 }, (_, i) => `ok prueba ${i}`)
    lines[900] = 'TypeError: no se puede leer «precio» de undefined'
    writeFileSync(join(dir, 'pruebas.log'), lines.join('\n'))
    const view = (await callTool(ctx, 'leer_grande', { ruta: 'pruebas.log', buscar: 'precio' })) as string
    expect(view).toContain('901: TypeError')
    expect(view.length).toBeLessThan(lines.join('\n').length / 4)
    expect(await callTool(ctx, 'leer_grande', { ruta: 'pruebas.log', desde: 901, hasta: 901 })).toContain('901: TypeError')
    await expect(callTool(ctx, 'leer_grande', { ruta: '../fuera.log' })).rejects.toThrow(/No existe|fuera/)
    await expect(callTool(ctx, 'leer_grande', { ruta: '/etc/hosts' })).rejects.toThrow(/fuera de tu carpeta/)
  })
})

describe('ver_video', () => {
  const ctx = { projectId: '', runId: 'r1', taskId: 't-video', taskTitle: 'Ver un vídeo', agentId: 'claude', agentName: 'Claude', dir: '' }
  const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0

  it('la llevan las tareas con carpeta (no el coordinador ni el navegador solo) y pide la fuente', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'aicw-video-'))
    const c = { ...ctx, projectId, dir }
    expect(toolsFor(c).map((t) => t.name)).toContain('ver_video')
    expect(toolsFor({ ...c, dir: undefined }).map((t) => t.name)).not.toContain('ver_video')
    expect(toolsFor({ ...c, browserOnly: true, dir: undefined }).map((t) => t.name)).not.toContain('ver_video')
    const tool = toolsFor(c).find((t) => t.name === 'ver_video')!
    expect(tool.inputSchema.required).toEqual(['fuente'])
    expect(JSON.stringify(tool.inputSchema)).toContain('a fondo')
    await expect(callTool(c, 'ver_video', {})).rejects.toThrow(/Falta «fuente»/)
    await expect(callTool({ ...c, dir: undefined }, 'ver_video', { fuente: 'x.mp4' })).rejects.toThrow(/carpeta de trabajo/)
    // Nada de la propia máquina ni de la red de casa.
    await expect(callTool(c, 'ver_video', { fuente: 'http://192.168.1.10/v.mp4' })).rejects.toThrow(/no vale/)
    await expect(callTool(c, 'ver_video', { fuente: 'file:///etc/passwd' })).rejects.toThrow(/no vale/)
    await expect(callTool(c, 'ver_video', { fuente: 'no-existe.mp4' })).rejects.toThrow(/No existe/)
  })

  it.skipIf(!hasFfmpeg)('con un archivo de la carpeta devuelve el informe con rutas relativas y la hoja de contacto como imagen', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'aicw-video-'))
    const make = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=10:duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(dir, 'reel.mp4')])
    expect(make.status).toBe(0)
    const c = { ...ctx, projectId, dir }
    const r = (await callTool(c, 'ver_video', { fuente: 'reel.mp4', pregunta: '¿qué sale?', detalle: 'rapido', transcribir: false })) as { text: string; image: { data: string; mimeType: string } }
    expect(r.image.mimeType).toBe('image/jpeg')
    expect(Buffer.from(r.image.data, 'base64').subarray(0, 2).toString('hex')).toBe('ffd8')
    expect(r.text).toContain('Vídeo «reel»')
    expect(r.text).toContain('¿qué sale?')
    expect(r.text).toMatch(/- 0:00 → \.ai-cowork\/video-visto\/[a-z0-9-]+\/fotograma-01\.jpg/)
    expect(r.text).not.toContain(dir)
    const folder = join(dir, '.ai-cowork', 'video-visto')
    const made = join(folder, readdirSync(folder)[0])
    expect(readdirSync(made)).toEqual(expect.arrayContaining(['fotograma-01.jpg', 'hoja.jpg']))
    // «solo texto» sin transcribir: sin imagen, solo el informe.
    const t = await callTool(c, 'ver_video', { fuente: join(dir, 'reel.mp4'), detalle: 'solo texto', transcribir: false })
    expect(typeof t).toBe('string')
  })
})

describe('habilidades por MCP y protocolo nuevo', () => {
  it('peticion_api sin la clave: error para el agente y el cuadro para escribirla en «Te necesita» (uno por nombre)', async () => {
    const saved: Array<{ name: string; value: string }> = []
    setSecretStore({ has: () => false, save: (_p, i) => void saved.push(i), remove: () => {} })
    const ctx = { projectId, runId: 'r1', taskId: 't-clave', taskTitle: 'Correo', agentId: 'codex', agentName: 'Codex' }
    const call = (): Promise<unknown> => callTool(ctx, 'peticion_api', { url: 'https://api.ejemplo.com/v1', cabeceras: { Authorization: 'Bearer {{secreto:RESEND_KEY}}' } })
    await expect(call()).rejects.toThrow(/No hay ningún secreto RESEND_KEY/)
    await expect(call()).rejects.toThrow(/RESEND_KEY/)
    const avisos = listInbox().filter((i) => i.key === `secreto:${projectId}:RESEND_KEY` && !i.resolvedAt)
    expect(avisos).toHaveLength(1)
    expect(avisos[0]).toMatchObject({ kind: 'secret', taskId: 't-clave', title: 'Codex necesita la clave RESEND_KEY («Correo»)' })
    expect(avisos[0].actions.find((a) => a.id === 'secret-save')?.reply).toMatchObject({ secret: true })
    // Lo escrito en el cuadro se guarda como secreto y nunca queda en el aviso.
    const r = await actInbox(avisos[0].id, 'secret-save', { text: 're_valor_de_prueba_123' })
    expect(saved).toEqual([{ name: 'RESEND_KEY', value: 're_valor_de_prueba_123', note: '' }])
    expect(JSON.stringify(r)).not.toContain('re_valor_de_prueba_123')
    setSecretStore(null)
  })

  it('pedir_secreto: enseña el cuadro, espera y le dice al agente cómo usarla (sin el valor)', async () => {
    let has = false
    setSecretStore({ has: () => has, save: () => void (has = true), remove: () => void (has = false) })
    const ctx = { projectId, runId: 'r1', taskId: 't-pide', taskTitle: 'Correo', agentId: 'claude', agentName: 'Claude' }
    const pending = callTool(ctx, 'pedir_secreto', { nombre: 'openai api key', para_que: 'Generar los textos con OpenAI' })
    await new Promise((r) => setTimeout(r, 0))
    const aviso = listInbox().find((i) => i.key === `secreto:${projectId}:OPENAI_API_KEY` && !i.resolvedAt)!
    expect(aviso.detail).toContain('Generar los textos con OpenAI')
    await actInbox(aviso.id, 'secret-save', { text: 'sk-valor-secreto-123' })
    const text = (await pending) as string
    expect(text).toContain('{{secreto:OPENAI_API_KEY}}')
    expect(text).toContain('SECRETO: OPENAI_API_KEY')
    expect(text).not.toContain('sk-valor-secreto-123')
    // Ya guardada: no vuelve a preguntar.
    expect(await callTool(ctx, 'pedir_secreto', { nombre: 'OPENAI_API_KEY', para_que: 'Otra vez lo mismo' })).toContain('está guardada')
    setSecretStore(null)
  })

  it('contesta server/discover (Claude Code 2.1.332) y sirve las habilidades del equipo', async () => {
    const r = await talk({}, [
      { id: 1, method: 'server/discover', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } },
      { id: 2, method: 'skills/list', params: {} },
      { id: 3, method: 'skills/get', params: { uri: 'skill://publicar-version/SKILL.md' } },
      { id: 4, method: 'resources/read', params: { uri: 'skill://publicar-version/SKILL.md' } },
      { id: 5, method: 'skills/get', params: { uri: 'skill://no-existe/SKILL.md' } },
      { id: 6, method: 'tools/list' }
    ])
    expect(r[1].result).toMatchObject({ resultType: 'complete', supportedVersions: ['2026-07-28'], capabilities: { tools: {}, resources: {}, extensions: { 'io.modelcontextprotocol/skills': {} } } })
    expect(r[2].result.resultType).toBe('complete')
    expect(r[2].result.skills.map((s: { uri: string }) => s.uri)).toEqual(expect.arrayContaining(['skill://publicar-version/SKILL.md', 'skill://informe/SKILL.md']))
    expect(r[3].result.skill.frontmatter).toMatchObject({ name: 'publicar-version' })
    expect(r[4].result.contents[0]).toMatchObject({ uri: 'skill://publicar-version/SKILL.md', mimeType: 'text/markdown' })
    expect(r[4].result.contents[0].text).toContain('Subir el número')
    expect(r[5].error.code).toBe(-32602)
    expect(r[6].result).toMatchObject({ resultType: 'complete' })
  })
})

describe('ideas de SuperBot: te necesito aquí, proponer rutina, preguntar a uno concreto y memoria propia', () => {
  const ctx = { projectId: 'p', runId: 'r-sb', taskId: 't-sb', taskTitle: 'Cobros', agentId: 'codex', agentName: 'Codex' }
  it('las llevan Claude y los demás agentes en una tarea, pero no el coordinador', () => {
    const names = ['te_necesito_aqui', 'proponer_rutina', 'mi_memoria', 'recordar_para_mi', 'olvidar_de_mi_memoria']
    expect(toolsFor(ctx).map((t) => t.name)).toEqual(expect.arrayContaining(names))
    expect(toolsFor({ ...ctx, browserOnly: true, dir: '/tmp' }).map((t) => t.name)).toEqual(expect.arrayContaining(names))
    expect(toolsFor({ ...ctx, browserOnly: true }).map((t) => t.name)).not.toContain('te_necesito_aqui')
  })
  it('te_necesito_aqui avisa en «Te necesita» y el agente sigue al pulsar «Listo»', async () => {
    const s = { ...ctx }
    const answer = callTool(s, 'te_necesito_aqui', { que_necesitas: 'aprueba el inicio de sesión en tu móvil', donde: 'equipo' })
    await new Promise((r) => setTimeout(r, 20))
    const item = listInbox().find((i) => i.taskId === 't-sb' && i.kind === 'blocked' && !i.resolvedAt)!
    expect(item.title).toContain('Codex te necesita un momento')
    await actInbox(item.id, 'handoff-done')
    expect(await answer).toMatch(/ya está/)
    await expect(callTool(s, 'te_necesito_aqui', { que_necesitas: '' })).rejects.toThrow(/que_necesitas/)
  })
  it('proponer_rutina pasa la orden a la tarjeta del chat, como mucho dos veces', async () => {
    const got: string[] = []
    setTaskChatHooks({ proposeRoutine: (_c, cmd) => (got.push(cmd), 'Propuesta enviada') })
    const s = { ...ctx }
    expect(await callTool(s, 'proponer_rutina', { cuando: 'cada lunes a las 9:00:', que: 'Revisa los cobros fallidos y avísame' })).toBe('Propuesta enviada')
    expect(got).toEqual(['/rutina cada lunes a las 9:00: Revisa los cobros fallidos y avísame'])
    await callTool(s, 'proponer_rutina', { cuando: 'cada día a las 8:00', que: 'Resume las ventas de ayer' })
    await expect(callTool(s, 'proponer_rutina', { cuando: 'cada hora', que: 'Mira la web' })).rejects.toThrow(/bastantes/)
    setTaskChatHooks(null)
  })
  it('consultar_agente pasa a quién quiere preguntar', async () => {
    const asked: Array<string | undefined> = []
    setAdvisor(async (_c, _q, _x, wanted) => (asked.push(wanted), 'Consejo de Gemini'))
    await callTool({ ...ctx }, 'consultar_agente', { pregunta: '¿Qué API de cobros usamos?', agente: 'Gemini' })
    await callTool({ ...ctx }, 'consultar_agente', { pregunta: '¿Qué API de cobros usamos?' })
    expect(asked).toEqual(['Gemini', undefined])
    setAdvisor(null)
  })
  it('recordar_para_mi y mi_memoria: la memoria del agente, en todos los proyectos', async () => {
    expect(await callTool(ctx, 'recordar_para_mi', { texto: 'El usuario prefiere respuestas cortas' })).toMatch(/Guardado/)
    expect(await callTool({ ...ctx, projectId: 'otro' }, 'mi_memoria', {})).toMatch(/El usuario prefiere respuestas cortas/)
    expect(await callTool({ ...ctx, agentId: 'claude', agentName: 'Claude' }, 'mi_memoria', {})).toMatch(/vacía/)
    expect(await callTool(ctx, 'olvidar_de_mi_memoria', { id: 'a1' })).toBe('Olvidada a1.')
  })
})
