// La sync en vivo: con un WebSocket falso se comprueba el camino completo — estado completo al
// conectar, cambios locales hacia fuera, remotos hacia dentro, presencia y reintentos.
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import { agregarItem, crearDoc, leerItems } from './pizarraDoc'
import { PizarraSync, type PizarraSyncConfig } from './pizarraSync'

class FakeWS {
  static instances: FakeWS[] = []
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: unknown }) => void) | null = null
  onclose: ((ev: { code: number }) => void) | null = null
  onerror: (() => void) | null = null
  readyState = 0
  binaryType = ''
  readonly enviados: Array<{ bin: boolean; data: Uint8Array | string }> = []
  constructor(readonly url: string) {
    FakeWS.instances.push(this)
  }
  send(data: Uint8Array | string): void {
    this.enviados.push(data instanceof Uint8Array ? { bin: true, data } : { bin: false, data })
  }
  /** El servidor acepta la conexión. */
  abrir(): void {
    this.readyState = 1
    this.onopen?.()
  }
  /** El servidor manda algo (binario = update Yjs; texto = presencia/aviso). */
  recibir(datos: ArrayBuffer | string): void {
    this.onmessage?.({ data: datos })
  }
  /** El servidor cierra (4401 no identificado, 4403 sin permiso…). */
  cerrar(codigo: number): void {
    this.readyState = 3
    this.onclose?.({ code: codigo })
  }
  close(): void {
    this.cerrar(1000)
  }
}

const cfg = (extra: Partial<PizarraSyncConfig> = {}): PizarraSyncConfig => ({
  base: 'http://colab.test:8090',
  id: 'abc123def456',
  token: 'u.e.f',
  yo: { uid: 'ana', nombre: 'Ana', color: '#207efe' },
  wsFactory: (url: string) => new FakeWS(url) as unknown as WebSocket,
  ...extra
})

describe('pizarraSync', () => {
  afterEach(() => {
    vi.useRealTimers()
    FakeWS.instances = []
  })

  it('conecta con el formato v1 y el token, y aplica el estado completo', () => {
    const sync = new PizarraSync(cfg())
    sync.conectar()
    const ws = FakeWS.instances[0]
    expect(ws.url).toBe('ws://colab.test:8090/ws/pizarras/abc123def456?fmt=v1&token=u.e.f')
    ws.abrir()
    // El servidor manda el estado completo (v1) al recién llegado.
    const remoto = crearDoc()
    agregarItem(remoto, { kind: 'stickyNote', x: 1, y: 2, w: 0, h: 0, rotation: 0, z: 0, locked: false, data: { texto: 'hi' }, creadoPor: 'luis', creado: 1 })
    ws.recibir(Y.encodeStateAsUpdate(remoto).buffer as ArrayBuffer)
    expect(leerItems(sync.doc).length).toBe(1)
    expect(leerItems(sync.doc)[0].data.texto).toBe('hi')
    sync.desconectar()
  })

  it('en modo desarrollo usa el uid a la vista (sin token)', () => {
    const sync = new PizarraSync(cfg({ token: null }))
    sync.conectar()
    expect(FakeWS.instances[0].url).toContain('uid=ana')
    sync.desconectar()
  })

  it('los cambios locales salen por el socket y no salen los remotos', () => {
    const sync = new PizarraSync(cfg())
    sync.conectar()
    const ws = FakeWS.instances[0]
    ws.abrir()
    agregarItem(sync.doc, { kind: 'text', x: 0, y: 0, w: 0, h: 0, rotation: 0, z: 0, locked: false, data: { texto: 'mío' }, creadoPor: 'ana', creado: 1 })
    expect(ws.enviados.filter((e) => e.bin).length).toBe(1)
    // Un cambio remoto (origen) no debe reenviarse.
    const remoto = crearDoc()
    agregarItem(remoto, { kind: 'text', x: 5, y: 0, w: 0, h: 0, rotation: 0, z: 0, locked: false, data: { texto: 'suyo' }, creadoPor: 'luis', creado: 1 })
    ws.recibir(Y.encodeStateAsUpdate(remoto).buffer as ArrayBuffer)
    expect(ws.enviados.filter((e) => e.bin).length).toBe(1)
    sync.desconectar()
  })

  it('la presencia se ve a los demás, se manda la mía y se podan los que se van', () => {
    vi.useFakeTimers()
    const sync = new PizarraSync(cfg())
    sync.conectar()
    const ws = FakeWS.instances[0]
    ws.abrir()
    // Al abrir, se presenta una vez.
    const presenciaMia = ws.enviados.filter((e) => !e.bin && JSON.parse(e.data as string).t === 'p')
    expect(presenciaMia.length).toBe(1)
    // Se mueve el cursor: se avisa al momento.
    sync.moverCursor(10, 20)
    const ultimo = ws.enviados.at(-1)
    expect(ultimo && JSON.parse(ultimo.data as string).x).toBe(10)
    // Ve a otro.
    ws.recibir(JSON.stringify({ t: 'p', uid: 'luis', nombre: 'Luis', color: '#08ba7d', x: 1, y: 2, ts: Date.now() }))
    expect(sync.obtenerPresencia().map((p) => p.uid)).toEqual(['luis'])
    // El latido sigue yendo (uno a los 3 s).
    vi.advanceTimersByTime(3000)
    expect(ws.enviados.length).toBe(3)
    // El otro se va: a los 10 s sin avisar se poda.
    vi.advanceTimersByTime(15_500)
    expect(sync.obtenerPresencia().length).toBe(0)
    sync.desconectar()
  })

  it('si lo sacan (4403) avisa y no reintenta', () => {
    vi.useFakeTimers()
    const sacado = vi.fn()
    const sync = new PizarraSync(cfg({ onSacado: sacado }))
    sync.conectar()
    FakeWS.instances[0].abrir()
    FakeWS.instances[0].cerrar(4403)
    expect(sacado).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_000)
    expect(FakeWS.instances.length).toBe(1)
    sync.desconectar()
  })

  it('si se corta, reintenta con backoff creciente', () => {
    vi.useFakeTimers()
    const estados: boolean[] = []
    const sync = new PizarraSync(cfg({ onEstado: (e) => estados.push(e.conectado) }))
    sync.conectar()
    FakeWS.instances[0].abrir()
    FakeWS.instances[0].cerrar(1006) // caída normal
    expect(FakeWS.instances.length).toBe(1)
    vi.advanceTimersByTime(500)
    expect(FakeWS.instances.length).toBe(2)
    FakeWS.instances[1].cerrar(1006)
    vi.advanceTimersByTime(999)
    expect(FakeWS.instances.length).toBe(2) // todavía no (doble espera: 1 s)
    vi.advanceTimersByTime(1)
    expect(FakeWS.instances.length).toBe(3)
    sync.desconectar()
  })

  it('si no logra conectar tras varios intentos pide un acceso nuevo (3 y luego cada 6)', () => {
    vi.useFakeTimers()
    const fallos: number[] = []
    const sync = new PizarraSync(cfg({ onFallos: (n) => fallos.push(n) }))
    sync.conectar()
    for (let i = 0; i < 16; i++) {
      FakeWS.instances[FakeWS.instances.length - 1].cerrar(1006)
      vi.advanceTimersByTime(10000)
    }
    expect(fallos).toEqual([3, 9, 15])
    sync.desconectar()
  })

  it('los avisos del servidor (rol, guardado) llegan a sus callbacks', () => {
    const rol = vi.fn()
    const guardado = vi.fn()
    const sync = new PizarraSync(cfg({ onRol: rol, onGuardado: guardado }))
    sync.conectar()
    const ws = FakeWS.instances[0]
    ws.abrir()
    ws.recibir(JSON.stringify({ t: 'rol', uid: 'ana', rol: 'ver' }))
    expect(rol).toHaveBeenCalledWith('ver')
    ws.recibir(JSON.stringify({ t: 'guardado', ok: false }))
    expect(guardado).toHaveBeenCalledWith(false)
    expect(sync.guardando).toBe(false)
    sync.desconectar()
  })
})
