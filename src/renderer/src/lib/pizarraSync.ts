// Pizarras colaborativas: la sincronización en vivo con colab-server (D21).
//
// Un WebSocket por pizarra: el servidor envía el estado completo al conectar y reenvía los
// updates (binarios, Yjs v1) a todos los conectados; el canal de texto lleva la presencia
// (cursores) y los avisos del servidor (rol, sacado, guardado, error). La app anuncia el
// formato v1 (?fmt=v1) y el uid lo lleva el token del portal (?token=; en desarrollo, ?uid=).
//
// Si se corta, se reconecta con reintentos crecientes (0,5 s hasta 10 s) y vuelve a pedir el
// estado completo: el CRDT no necesita más.
import * as Y from 'yjs'
import type { PizarraPresencia } from '@shared/pizarraItems'
import { crearDoc, type PizarraDoc } from './pizarraDoc'

/** Cada cuánto se avisa la presencia, y cuánto se espera a los que no avisan. */
const LATIDO_MS = 3000
const PODAR_MS = 10000
/** Reintentos: 0,5 s, 1, 2, 4, 8, 10 s (y 10 s mientras no vuelva). */
const REINTENTO_INICIAL = 500
const REINTENTO_MAX = 10000

export interface PizarraSyncConfig {
  /** Dirección base de colab-server (http://equipo:puerto). */
  base: string
  /** Id de la pizarra. */
  id: string
  /** Token del portal (detalle.acceso); null en modo desarrollo. */
  token: string | null
  /** Quién soy. */
  yo: { uid: string; nombre: string; color: string; agente?: boolean }
  /** Cambió la conexión (para el indicador de la cabecera). */
  onEstado?: (estado: { conectado: boolean; error?: string }) => void
  /**
   * Van varios intentos seguidos sin conectar (3, y luego cada 6): la dirección o el token pueden estar viejos
   * (el servidor se movió, el token caducó); quien lo recibe puede pedir al portal un acceso nuevo.
   */
  onFallos?: (intentos: number) => void
  /** El servidor me ha sacado de la pizarra (no se reintenta). */
  onSacado?: () => void
  /** El servidor ha cambiado mi rol ('ver' = solo lectura). */
  onRol?: (rol: string) => void
  /** El guardado en el servidor falló o se recuperó (D27). */
  onGuardado?: (ok: boolean) => void
  /** Uno de mis updates llegó con «solo lectura» (cambian mi rol a la vez). */
  onDeny?: (mensaje: string) => void
  /** Para pruebas: crear el WebSocket (por defecto, el del entorno). */
  wsFactory?: (url: string) => WebSocket
}

export class PizarraSync {
  readonly doc: PizarraDoc
  private ws: WebSocket | null = null
  private cerrado = false
  private reintentos = 0
  private reintentoEn: number | null = null
  private latidoEn: number | null = null
  private podaEn: number | null = null
  /** Mi último cursor (coordenadas de lienzo) para el latido de presencia. */
  private miCursor: { x: number; y: number } | null = null
  /** Quiénes hay ahora (sin mí). */
  private presentes = new Map<string, PizarraPresencia>()
  private oyentesPresencia = new Set<() => void>()
  /** true mientras el servidor dice que guardó bien (empieza en true). */
  guardando = true
  /** El servidor ya mandó el estado completo (lo primero que llega al conectar). */
  completo = false

  constructor(private cfg: PizarraSyncConfig) {
    this.doc = crearDoc()
  }

  /** La URL del WebSocket (v1 anunciado, token o uid según el modo). */
  private url(): string {
    const base = this.cfg.base.replace(/^http/i, 'ws').replace(/\/+$/, '')
    const params = new URLSearchParams({ fmt: 'v1' })
    if (this.cfg.token) params.set('token', this.cfg.token)
    else params.set('uid', this.cfg.yo.uid)
    return `${base}/ws/pizarras/${encodeURIComponent(this.cfg.id)}?${params}`
  }

  conectar(): void {
    if (this.cerrado) return
    this.iniciar()
    if (!this.ws) this.abrir()
  }

  private abrir(): void {
    if (this.cerrado) return
    const Factory = this.cfg.wsFactory ?? ((u: string) => new WebSocket(u))
    let ws: WebSocket
    try {
      ws = Factory(this.url())
    } catch {
      this.programarReintento()
      return
    }
    this.ws = ws
    ws.binaryType = 'arraybuffer'
    ws.onopen = () => {
      this.reintentos = 0
      this.cfg.onEstado?.({ conectado: true })
      this.enviarPresencia()
    }
    ws.onmessage = (ev) => this.recibir(ev.data)
    ws.onclose = (ev) => this.cerradoCon(ev.code)
    ws.onerror = () => {
      /* el cierre llega a continuación */
    }
  }

  private cerradoCon(codigo: number): void {
    this.ws = null
    this.paraTimers()
    if (this.cerrado) return
    if (codigo === 4403) {
      // Ya no tengo permiso: el servidor me avisa (sacado) o me cierra la puerta.
      this.cfg.onSacado?.()
      this.cfg.onEstado?.({ conectado: false })
      return
    }
    if (codigo === 4401) {
      this.cfg.onEstado?.({ conectado: false, error: 'no identificado' })
    } else {
      this.cfg.onEstado?.({ conectado: false })
    }
    this.programarReintento()
  }

  private programarReintento(): void {
    if (this.cerrado || this.reintentoEn !== null) return
    const espera = Math.min(REINTENTO_MAX, REINTENTO_INICIAL * 2 ** this.reintentos)
    this.reintentos += 1
    if (this.reintentos === 3 || (this.reintentos > 3 && (this.reintentos - 3) % 6 === 0)) this.cfg.onFallos?.(this.reintentos)
    this.reintentoEn = window.setTimeout(() => {
      this.reintentoEn = null
      this.abrir()
    }, espera)
  }

  desconectar(): void {
    this.cerrado = true
    this.paraTimers()
    if (this.ws) {
      const ws = this.ws
      this.ws = null
      ws.onopen = null
      ws.onmessage = null
      ws.onclose = null
      ws.onerror = null
      try {
        ws.close()
      } catch {
        /* ya estaba caído */
      }
    }
  }

  private paraTimers(): void {
    if (this.latidoEn !== null) {
      window.clearInterval(this.latidoEn)
      this.latidoEn = null
    }
    if (this.podaEn !== null) {
      window.clearInterval(this.podaEn)
      this.podaEn = null
    }
  }

  /** Recibe un mensaje del servidor (binario = update Yjs; texto = presencia o aviso). */
  private recibir(datos: unknown): void {
    if (datos instanceof ArrayBuffer) {
      this.completo = true
      Y.applyUpdate(this.doc, new Uint8Array(datos), 'remoto')
      return
    }
    if (typeof datos !== 'string') return
    let m: Record<string, unknown>
    try {
      m = JSON.parse(datos) as Record<string, unknown>
    } catch {
      return
    }
    switch (m.t) {
      case 'p': {
        const uid = typeof m.uid === 'string' ? m.uid : ''
        if (!uid || uid === this.cfg.yo.uid) return
        const antes = this.presentes.get(uid)
        const ts = typeof m.ts === 'number' ? m.ts : Date.now()
        if (!antes || ts >= antes.ts) {
          this.presentes.set(uid, {
            uid,
            nombre: typeof m.nombre === 'string' ? m.nombre : '',
            color: typeof m.color === 'string' ? m.color : '#207efe',
            agente: m.agente === true,
            x: typeof m.x === 'number' ? m.x : null,
            y: typeof m.y === 'number' ? m.y : null,
            ts
          })
          this.avisaPresencia()
        }
        break
      }
      case 'deny':
        this.cfg.onDeny?.(typeof m.msg === 'string' ? m.msg : '')
        break
      case 'sacado':
        if (m.uid === this.cfg.yo.uid) {
          this.presentes.delete(this.cfg.yo.uid)
          this.cfg.onSacado?.()
        } else if (typeof m.uid === 'string') {
          this.presentes.delete(m.uid)
          this.avisaPresencia()
        }
        break
      case 'rol':
        if (m.uid === this.cfg.yo.uid && typeof m.rol === 'string') this.cfg.onRol?.(m.rol)
        break
      case 'guardado':
        this.guardando = m.ok === true
        this.cfg.onGuardado?.(this.guardando)
        break
      case 'error':
        this.cfg.onEstado?.({ conectado: true, error: typeof m.msg === 'string' ? m.msg : 'error' })
        break
    }
  }

  /** Mis cambios locales salen por el socket (los remotos ya traen su origen). */
  private alCambioLocal = (update: Uint8Array, origen: unknown): void => {
    if (origen === 'remoto' || !this.ws || this.ws.readyState !== WebSocket.OPEN) return
    // Copia sobre un buffer propio: el socket no toma de referencia el buffer interno de Yjs.
    this.ws.send(new Uint8Array(update))
  }

  /** Arranca el envío de cambios locales y los latidos de presencia (una sola vez). */
  private iniciar(): void {
    this.doc.on('update', this.alCambioLocal)
    if (this.latidoEn === null) {
      this.latidoEn = window.setInterval(() => this.enviarPresencia(), LATIDO_MS)
      this.podaEn = window.setInterval(() => {
        const ahora = Date.now()
        let cambio = false
        for (const [uid, p] of this.presentes) {
          if (ahora - p.ts > PODAR_MS) {
            this.presentes.delete(uid)
            cambio = true
          }
        }
        if (cambio) this.avisaPresencia()
      }, PODAR_MS / 2)
    }
  }

  /** Mi cursor en coordenadas de lienzo (lo ven los demás; el latido lo lleva). */
  moverCursor(x: number, y: number): void {
    this.miCursor = { x, y }
    this.enviarPresencia()
  }

  /** Saco el cursor (al salir de la pizarra o perder el foco). */
  quitarCursor(): void {
    this.miCursor = null
    this.enviarPresencia()
  }

  private enviarPresencia(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
    const { x, y } = this.miCursor ?? { x: null, y: null }
    this.ws.send(
      JSON.stringify({
        t: 'p',
        uid: this.cfg.yo.uid,
        nombre: this.cfg.yo.nombre,
        color: this.cfg.yo.color,
        agente: this.cfg.yo.agente === true,
        x,
        y,
        ts: Date.now()
      })
    )
  }

  /** Quiénes están ahora (sin mí). */
  obtenerPresencia(): PizarraPresencia[] {
    return Array.from(this.presentes.values())
  }

  /** Se avisa cuando cambia quién está (nace, se mueve, se va). */
  suscribirPresencia(cb: () => void): () => void {
    this.oyentesPresencia.add(cb)
    return () => this.oyentesPresencia.delete(cb)
  }

  private avisaPresencia(): void {
    for (const cb of this.oyentesPresencia) cb()
  }
}
