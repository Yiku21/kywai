import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getPath: () => '/tmp/kywai-pruebas-no-existe', getVersion: () => '0.0.0' }, clipboard: {}, shell: {},  }))

import { ACTION_SUMMARY, ADVANCED_TOOLS, BASIC_TOOLS, COMPUTER_TOOL_NAMES, actionLabel, computerSummary, computerTool, computerTools, isRisky, noteMessageOrigin, macKeyScript, macNeeds, parseKey, stepTools, stringsOf, winSendKeys, xdoKey } from './computerControl'
import { CUA_ASSETS, CUA_TOOLS, cuaEnv, cuaResult } from './cuaDriver'
import { deviceBridge } from './deviceBridge'

describe('«Tu ordenador»: pantalla, ratón y teclado', () => {
  it('tiene las herramientas sencillas y las del control avanzado', () => {
    expect(BASIC_TOOLS.map((t) => t.name)).toEqual(['ordenador_captura', 'ordenador_clic', 'ordenador_escribir', 'ordenador_tecla', 'ordenador_abrir'])
    expect(ADVANCED_TOOLS.map((t) => t.name)).toEqual(['ordenador_usar', 'ordenador_ayuda', 'ordenador_abrir'])
    expect(COMPUTER_TOOL_NAMES).toHaveLength(10)
    expect(COMPUTER_TOOL_NAMES).toContain('ordenador_senalar')
    // Cada acción permitida tiene su explicación corta en la herramienta.
    for (const t of CUA_TOOLS) expect(ACTION_SUMMARY[t as keyof typeof ACTION_SUMMARY]).toBeTruthy()
    expect(CUA_TOOLS).not.toContain('run_script')
    expect(CUA_TOOLS).not.toContain('clipboard_read')
    expect(CUA_TOOLS).not.toContain('kill_app')
  })

  it('el driver se baja de una versión fija y con su huella para los tres sistemas', () => {
    for (const k of ['darwin-arm64', 'darwin-x64', 'win32-x64', 'win32-arm64', 'linux-x64', 'linux-arm64']) expect(CUA_ASSETS[k].sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('al driver no le llegan claves y va sin telemetría ni run_script', () => {
    const env = cuaEnv({ PATH: '/usr/bin', OPENAI_API_KEY: 'x', GITHUB_TOKEN: 'y', KYWAI_ACCESS: 'z', HOME: '/h' })
    expect(env.PATH).toBe('/usr/bin')
    expect(env.OPENAI_API_KEY).toBeUndefined()
    expect(env.GITHUB_TOKEN).toBeUndefined()
    expect(env.KYWAI_ACCESS).toBeUndefined()
    expect(env.CUA_DRIVER_DISABLE_RUN_SCRIPT).toBe('1')
    expect(env.CUA_TELEMETRY_ENABLED).toBe('0')
  })

  it('convierte la respuesta del driver y lanza si es un error', () => {
    expect(cuaResult({ content: [{ type: 'text', text: 'hola' }, { type: 'image', data: 'AAA', mimeType: 'image/jpeg' }] })).toEqual({ text: 'hola', image: { data: 'AAA', mimeType: 'image/jpeg' } })
    expect(cuaResult({ content: [] })).toEqual({ text: 'Hecho.' })
    expect(() => cuaResult({ isError: true, content: [{ type: 'text', text: 'stale token' }] })).toThrow(/stale token/)
  })

  it('run_steps solo con acciones permitidas', () => {
    expect(stepTools({ steps: [{ tool: 'click', args: {} }, { type_text: { text: 'a' } }, { expect: { text: 'x' } }] })).toEqual(['click', 'type_text', 'check'])
    expect(() => stepTools({ steps: [{ tool: 'run_script', args: {} }] })).toThrow(/no permite/)
    expect(() => stepTools({ steps: [{ tool: 'run_steps', args: {} }] })).toThrow(/no permite/)
    expect(() => stepTools({})).toThrow(/steps/)
  })

  it('cuenta la acción al usuario y mira los textos que lleva', () => {
    expect(actionLabel('click', { element_token: 's0000002a:11' })).toBe('Clic en el elemento s0000002a:11')
    expect(actionLabel('hotkey', { keys: ['cmd', 's'] })).toBe('Pulsar cmd+s')
    expect(actionLabel('invoke_menu', { path: ['Archivo', 'Guardar'] })).toBe('Menú Archivo › Guardar')
    expect(isRisky(...stringsOf({ steps: [{ click: { role: 'button', name: 'Enviar' } }], element_token: 'borrar' }))).toBe(true)
    expect(stringsOf({ element_token: 'borrar', text: 'hola' })).toEqual(['hola'])
  })

  it('en Mac pide solo el permiso que hace falta', () => {
    expect(macNeeds('ordenador_usar', 'list_apps')).toEqual([])
    expect(macNeeds('ordenador_usar', 'click')).toEqual(['accessibility'])
    expect(macNeeds('ordenador_usar', 'get_window_state')).toEqual(['accessibility', 'screen'])
    expect(macNeeds('ordenador_captura')).toEqual(['screen'])
    expect(macNeeds('ordenador_abrir')).toEqual([])
  })

  it('entiende teclas y atajos en español e inglés', () => {
    expect(parseKey('cmd+shift+t')).toEqual({ mods: ['cmd', 'shift'], key: 't' })
    expect(parseKey('Intro')).toEqual({ mods: [], key: 'enter' })
    expect(parseKey('ctrl + avpag')).toEqual({ mods: ['ctrl'], key: 'pagedown' })
    expect(parseKey('F5')).toEqual({ mods: [], key: 'f5' })
    expect(() => parseKey('hyper+x')).toThrow(/Modificador/)
    expect(() => parseKey('ctrl+"; rm')).toThrow(/Tecla no válida/)
  })

  it('traduce el atajo a cada sistema', () => {
    expect(macKeyScript(parseKey('cmd+c'))).toBe('tell application "System Events" to keystroke "c" using {command down}')
    expect(macKeyScript(parseKey('enter'))).toBe('tell application "System Events" to key code 36')
    expect(winSendKeys(parseKey('cmd+v'))).toBe('^v')
    expect(winSendKeys(parseKey('alt+f4'))).toBe('%{F4}')
    expect(winSendKeys(parseKey('ctrl+shift+escape'))).toBe('^+{ESC}')
    expect(xdoKey(parseKey('cmd+enter'))).toBe('ctrl+Return')
  })

  it('borrar, pagar, publicar o enviar se confirma siempre', () => {
    expect(isRisky('Borrar los duplicados de Descargas')).toBe(true)
    expect(isRisky('pagar la factura')).toBe(true)
    expect(isRisky('Enviar el correo')).toBe(true)
    expect(isRisky('escribir contraseña')).toBe(true)
    expect(isRisky('my password')).toBe(true)
    expect(isRisky('Publicar el post')).toBe(true)
    expect(isRisky('abrir Spotify y poner música')).toBe(false)
  })

  it('en kywai Cloud usa el PC conectado con «Ratón y teclado», y sin él lo dice', async () => {
    process.env.KYWAI_CLOUD = '1'
    const caller = { agentName: 'Codex', access: 'full' as const, ask: async () => 'once' as const, note: () => {}, runId: 'run-9' }
    try {
      await expect(computerTool(caller, 'ordenador_usar', { accion: 'list_windows' })).rejects.toThrow(/Ratón y teclado/)
      deviceBridge.poll('pc-nube', 'Mac de Noa', [], 10).cancel()
      deviceBridge.setComputer('pc-nube', true)
      expect(computerTools().some((t) => t.name === 'ordenador_usar')).toBe(true)
      const out = computerTool(caller, 'ordenador_usar', { accion: 'list_windows', args: {} })
      const job = await deviceBridge.poll('pc-nube', 'Mac de Noa', [], 10).job
      expect(job).toMatchObject({ kind: 'computer' })
      expect(JSON.parse((job as { call: string }).call)).toEqual({ name: 'ordenador_usar', args: { accion: 'list_windows', args: {} }, agentName: 'Codex', runId: 'run-9' })
      deviceBridge.reply('pc-nube', job!.id, { status: 200, chunk: '{"result":"Finder, Safari"}\n', done: true })
      expect(await out).toBe('Finder, Safari')
      // La persona pulsó «Parar» en su PC: el error llega a la tarea.
      const stopped = computerTool(caller, 'ordenador_usar', { accion: 'list_windows', args: {} })
      const job2 = await deviceBridge.poll('pc-nube', 'Mac de Noa', [], 10).job
      deviceBridge.reply('pc-nube', job2!.id, { status: 200, chunk: '{"error":"KYWAI_PARADO: el usuario pulsó «Parar»"}\n', done: true })
      await expect(stopped).rejects.toThrow(/KYWAI_PARADO/)
    } finally {
      deviceBridge.forget('pc-nube')
      delete process.env.KYWAI_CLOUD
    }
  })

  it('en kywai Cloud actúa en el equipo desde el que escribes, o en el que nombras', async () => {
    process.env.KYWAI_CLOUD = '1'
    const win = { platform: 'win32', arch: 'x64', cpu: 'x', cores: 8, ramGB: 32 }
    const mac = { platform: 'darwin', arch: 'arm64', cpu: 'm', cores: 8, ramGB: 16 }
    const caller = { agentName: 'Claude', access: 'full' as const, ask: async () => 'once' as const, note: () => {}, runId: 'run-7', projectId: 'p-equipos' }
    const answer = async (id: string, text: string): Promise<void> => {
      const job = await deviceBridge.poll(id, id, [], 10).job
      deviceBridge.reply(id, job!.id, { status: 200, chunk: `{"result":"${text}"}\n`, done: true })
    }
    try {
      deviceBridge.poll('pc-win', 'DESKTOP-NOA', [], 10, win, 5).cancel()
      deviceBridge.poll('pc-mac', 'MacBook-Pro', [], 10, mac, 1).cancel()
      deviceBridge.setComputer('pc-win', true)
      deviceBridge.setComputer('pc-mac', true)
      // Escribe desde el Windows: lo hace en el Windows aunque el Mac se usara hace menos.
      noteMessageOrigin('p-equipos', 'pc-win')
      expect(computerSummary('p-equipos')).toMatchObject({ here: 'DESKTOP-NOA (Windows)' })
      let out = computerTool(caller, 'ordenador_usar', { accion: 'list_windows', args: {}, motivo: 'ver' })
      await answer('pc-win', 'en windows')
      expect(await out).toBe('en windows')
      // «En mi Mac haz…»: el agente lo nombra.
      out = computerTool(caller, 'ordenador_abrir', { que: 'Calculadora', motivo: 'sumar', equipo: 'mi Mac' })
      await answer('pc-mac', 'en mac')
      expect(await out).toBe('en mac')
      await expect(computerTool(caller, 'ordenador_usar', { accion: 'list_windows', equipo: 'el portátil de Ana' })).rejects.toThrow(/No encuentro/)
      // Escribe desde un equipo con «Ratón y teclado» apagado: no se va a otro sin decirlo.
      noteMessageOrigin('p-equipos', 'pc-otro')
      await expect(computerTool(caller, 'ordenador_usar', { accion: 'list_windows' })).rejects.toThrow(/no tiene «Ratón y teclado» encendido/)
      // Desde el navegador o el móvil: el que se usó hace menos.
      noteMessageOrigin('p-equipos', undefined)
      out = computerTool(caller, 'ordenador_usar', { accion: 'list_windows', args: {} })
      await answer('pc-mac', 'el de delante')
      expect(await out).toBe('el de delante')
    } finally {
      deviceBridge.forget('pc-win')
      deviceBridge.forget('pc-mac')
      delete process.env.KYWAI_CLOUD
    }
  })
})

