import { describe, expect, it } from 'vitest'
import { BridgeOfflineError, matchComputer, DEVICE_TTL_MS, DeviceBridge, bridgeAllowed, bridgeBodyAllowed, parseEngineReports, type BridgeJob } from './deviceBridge'

const ollama = [{ engine: 'ollama' as const, running: true, models: [{ id: 'qwen3:14b', label: 'qwen3:14b' }] }]

describe('deviceBridge', () => {
  it('sin ningún equipo conectado, falla como «conexión rechazada»', async () => {
    const b = new DeviceBridge()
    await expect(b.fetch('ollama', '/api/tags')).rejects.toBeInstanceOf(BridgeOfflineError)
    await expect(b.fetch('ollama', '/api/tags')).rejects.toMatchObject({ code: 'ECONNREFUSED' })
    expect(b.engine('ollama')).toBeNull()
  })

  it('un equipo conectado solo por «Manos libres» no presta modelos ni tapa al que sí', () => {
    let now = 1000
    const b = new DeviceBridge(() => now)
    b.poll('manos', 'Portátil', [], 10)
    expect(b.engine('ollama')).toBeNull()
    b.poll('presta', 'PC de casa', ollama, 10)
    now += 1000
    b.poll('manos', 'Portátil', [], 10)
    expect(b.device()?.name).toBe('PC de casa')
    expect(b.engine('ollama')).toMatchObject({ device: 'PC de casa' })
  })

  it('solo deja pedir las rutas del modelo', async () => {
    expect(bridgeAllowed('ollama', 'POST', '/api/chat')).toBe(true)
    expect(bridgeAllowed('ollama', 'POST', '/api/pull')).toBe(true)
    expect(bridgeBodyAllowed('ollama', '/api/pull', '{"model":"qwen3:8b","stream":true}')).toBe(true)
    expect(bridgeBodyAllowed('ollama', '/api/pull', '{"model":"cualquiera:70b"}')).toBe(false)
    expect(bridgeBodyAllowed('ollama', '/api/pull', '{"model":"qwen3:8b","insecure":true}')).toBe(false)
    expect(bridgeBodyAllowed('ollama', '/api/pull', 'no es json')).toBe(false)
    expect(bridgeAllowed('ollama', 'DELETE', '/api/delete')).toBe(false)
    expect(bridgeAllowed('lmstudio', 'POST', '/v1/chat/completions')).toBe(true)
    expect(bridgeAllowed('lmstudio', 'GET', '/../etc/passwd')).toBe(false)
    expect(bridgeAllowed('otro', 'GET', '/v1/models')).toBe(false)
    const b = new DeviceBridge()
    b.poll('d1', 'PC', ollama, 10)
    await expect(b.fetch('ollama', '/api/pull', { method: 'POST', body: '{"model":"cualquiera"}' })).rejects.toThrow(/no permitida/)
    await expect(b.fetch('ollama', '/api/delete', { method: 'POST', body: '{}' })).rejects.toThrow(/no permitida/)
  })

  it('da el trabajo a la consulta que espera y devuelve la respuesta a trozos', async () => {
    const b = new DeviceBridge()
    const poll = b.poll('d1', 'PC de casa', ollama, 5_000)
    expect(b.engine('ollama')).toMatchObject({ running: true, device: 'PC de casa' })
    const pending = b.fetch('ollama', '/api/chat', { method: 'POST', body: '{"model":"qwen3:14b"}' })
    const job = (await poll.job) as BridgeJob
    expect(job).toMatchObject({ engine: 'ollama', method: 'POST', path: '/api/chat', body: '{"model":"qwen3:14b"}' })
    expect(b.reply('d1', job.id, { status: 200 })).toBe(true)
    const res = await pending
    expect(res.status).toBe(200)
    b.reply('d1', job.id, { chunk: '{"a":1}\n' })
    b.reply('d1', job.id, { chunk: '{"b":2}\n', done: true })
    expect(await res.text()).toBe('{"a":1}\n{"b":2}\n')
    // Terminada, ya no existe.
    expect(b.reply('d1', job.id, { chunk: 'x' })).toBe(false)
  })

  it('un trabajo pedido antes de la consulta queda en cola y sale en la siguiente', async () => {
    const b = new DeviceBridge()
    b.poll('d1', 'PC', ollama, 10).cancel()
    const pending = b.fetch('ollama', '/api/tags')
    const job = (await b.poll('d1', 'PC', ollama, 10).job) as BridgeJob
    expect(job.path).toBe('/api/tags')
    b.reply('d1', job.id, { chunk: '{"models":[]}', done: true })
    expect(await (await pending).text()).toBe('{"models":[]}')
  })

  it('otro equipo no puede contestar por él, y un error del equipo llega como error', async () => {
    const b = new DeviceBridge()
    const poll = b.poll('d1', 'PC', ollama, 5_000)
    const pending = b.fetch('ollama', '/api/tags')
    const job = (await poll.job) as BridgeJob
    expect(b.reply('d2', job.id, { status: 200 })).toBe(false)
    b.reply('d1', job.id, { error: 'Ollama no está encendido en este equipo' })
    await expect(pending).rejects.toThrow(/Ollama no está encendido/)
  })

  it('cancelar la tarea corta la petición', async () => {
    const b = new DeviceBridge()
    b.poll('d1', 'PC', ollama, 10)
    const ctl = new AbortController()
    const pending = b.fetch('ollama', '/api/chat', { method: 'POST', body: '{}', signal: ctl.signal })
    ctl.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('sin noticias del equipo en un rato, se da por desconectado', () => {
    let now = 1_000_000
    const b = new DeviceBridge(() => now)
    b.poll('d1', 'PC', ollama, 10)
    expect(b.device()?.name).toBe('PC')
    b.poll('d1', 'PC', ollama, 10, { platform: 'win32', arch: 'x64', cpu: 'x', cores: 8, ramGB: 32 })
    expect(b.device()?.hardware?.ramGB).toBe(32)
    now += DEVICE_TTL_MS + 1
    expect(b.device()).toBeNull()
  })

  it('al quitar el equipo, sus peticiones fallan', async () => {
    const b = new DeviceBridge()
    b.poll('d1', 'PC', ollama, 10)
    const pending = b.fetch('ollama', '/api/tags')
    b.forget('d1')
    await expect(pending).rejects.toBeInstanceOf(BridgeOfflineError)
    expect(b.device()).toBeNull()
  })

  it('descarta lo que no encaja en el informe de motores', () => {
    const r = parseEngineReports([
      { engine: 'ollama', running: true, models: [{ id: 'qwen3:14b' }, { id: 'mal; rm -rf' }, { id: '' }, 'x'] },
      { engine: 'ollama', running: true, models: [] },
      { engine: 'docker', running: true, models: [] },
      { engine: 'colibri', running: 'sí', models: null }
    ])
    expect(r).toEqual([
      { engine: 'ollama', running: true, models: [{ id: 'qwen3:14b', label: 'qwen3:14b' }] },
      { engine: 'colibri', running: false, models: [] }
    ])
    expect(parseEngineReports('nada')).toEqual([])
  })
})

describe('varios equipos a la vez', () => {
  const pc = { platform: 'win32', arch: 'x64', cpu: 'Ryzen', cores: 16, ramGB: 32, gpu: { kind: 'nvidia' as const, name: 'RTX 4070', vramGB: 12 } }

  it('aprende lo que tarda cada equipo', async () => {
    let now = 1_000_000
    const b = new DeviceBridge(() => now)
    b.poll('pc', 'PC', [], 10, pc).cancel()
    const res = b.install('blender', 'pc')
    const job = (await b.poll('pc', 'PC', [], 10, pc).job)!
    now += 12_000
    b.reply('pc', job.id, { status: 200, chunk: '{"result":{"ok":true}}\n', done: true })
    await res
    expect(b.overview()[0].seconds.instalar).toBe(12)
  })

  it('instalar solo con un nombre limpio y en un equipo conectado', async () => {
    const b = new DeviceBridge()
    await expect(b.install('blender; rm -rf /')).rejects.toThrow(/no válido/)
    await expect(b.install('blender')).rejects.toBeInstanceOf(BridgeOfflineError)
    b.poll('pc', 'PC', [], 10).cancel()
    void b.install('blender', 'pc').catch(() => undefined)
    const job = await b.poll('pc', 'PC', [], 10).job
    expect(job).toMatchObject({ kind: 'install', program: 'blender' })
    expect(b.findDevice('pc')?.name).toBe('PC')
    b.forget('pc')
  })

  it('«Ratón y teclado»: solo el equipo que lo encendió recibe las acciones del ordenador', async () => {
    const b = new DeviceBridge()
    b.poll('pc', 'PC', [], 10).cancel()
    expect(b.computerDevice()).toBeNull()
    await expect(b.computer('{"name":"ordenador_usar"}')).rejects.toBeInstanceOf(BridgeOfflineError)
    b.setComputer('pc', true)
    expect(b.computerDevice()).toEqual({ id: 'pc', name: 'PC' })
    await expect(b.computer('x'.repeat(70 * 1024))).rejects.toThrow(/demasiado grande/)
    const res = b.computer('{"name":"ordenador_usar","args":{"accion":"list_windows"}}')
    const job = await b.poll('pc', 'PC', [], 10).job
    expect(job).toMatchObject({ kind: 'computer', call: '{"name":"ordenador_usar","args":{"accion":"list_windows"}}' })
    b.reply('pc', job!.id, { status: 200, chunk: '{"result":"ok"}\n', done: true })
    expect(await (await res).text()).toBe('{"result":"ok"}\n')
    b.setComputer('pc', false)
    expect(b.computerDevice()).toBeNull()
    b.forget('pc')
  })

  it('reconoce el equipo que nombra la persona', () => {
    const list = [
      { id: 'a', name: 'DESKTOP-7Q2', platform: 'win32' },
      { id: 'b', name: 'MacBook-Pro', platform: 'darwin' },
      { id: 'c', name: 'Mac-mini', platform: 'darwin' }
    ]
    expect(matchComputer(list, 'mi Windows')?.id).toBe('a')
    expect(matchComputer(list, 'el pc')?.id).toBe('a')
    expect(matchComputer(list, 'macbook-pro')?.id).toBe('b')
    expect(matchComputer(list, 'el Mac mini')?.id).toBe('c')
    // «mi Mac» con dos Mac: el que se usa ahora (el primero de la lista).
    expect(matchComputer(list, 'mi Mac')?.id).toBe('b')
    expect(matchComputer(list, 'la tablet')).toBeNull()
    expect(matchComputer(list, '')).toBeNull()
  })
})


describe('la extensión del navegador', () => {
  it('la extensión del navegador no entra en el reparto de modelos ni de «Tu ordenador»', async () => {
    const b = new DeviceBridge()
    expect(b.browserDevices()).toEqual([])
    await expect(b.browser('{}')).rejects.toBeInstanceOf(BridgeOfflineError)
    // Apagada: conectada pero sin permiso de los agentes.
    b.pollBrowser('x1', 'Chrome', false, 10).cancel()
    expect(b.browserDevices()).toEqual([])
    await expect(b.browser('{}')).rejects.toBeInstanceOf(BridgeOfflineError)
    const poll = b.pollBrowser('x1', 'Chrome', true, 5_000)
    expect(b.browserDevices()).toEqual([{ id: 'x1', name: 'Chrome' }])
    expect(b.device()).toBeNull()
    expect(b.connected()).toEqual([])
    expect(b.overview()).toEqual([])
    expect(b.computerDevices()).toEqual([])
    const pending = b.browser('{"name":"mi_navegador_leer"}')
    const job = await poll.job
    expect(job).toMatchObject({ kind: 'browser', call: '{"name":"mi_navegador_leer"}' })
    expect(b.reply('x1', job!.id, { status: 200 })).toBe(true)
    const res = await pending
    b.reply('x1', job!.id, { chunk: '{"result":"ok"}\n', done: true })
    expect(await res.text()).toBe('{"result":"ok"}\n')
    // Una acción demasiado grande no se manda.
    await expect(b.browser('x'.repeat(70 * 1024))).rejects.toThrow(/demasiado grande/)
  })
})
