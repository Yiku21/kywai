// Vídeo del navegador de kywai por WebSocket (src/main/browserStream.ts): llega H.264 o VP8 ya codificado, se
// decodifica con WebCodecs (el chip de vídeo del equipo) y se pinta en un lienzo. Ratón y teclado salen por el mismo
// socket. Funciona por el mismo HTTPS que la interfaz, así que llega a kywai Cloud, túneles y Órbita.

export interface VideoMeta {
  cursor: string
  width: number
  height: number
}

export interface BrowserVideoEvents {
  /** Primer fotograma pintado (desde aquí se ve en directo). */
  onLive(): void
  /** Se cerró o este equipo no sabe decodificar: seguir con imágenes. */
  onOff(): void
  onMeta(meta: VideoMeta): void
  /** Cada fotograma pintado (para el medidor y para soltar el desplazamiento adelantado). */
  onFrame(): void
}

/** Lo que trae un mensaje de vídeo: [1, completo (1/0), …datos]. null si no lo es. */
export function parseVideoPacket(buf: ArrayBuffer): { key: boolean; data: Uint8Array } | null {
  const b = new Uint8Array(buf)
  if (b.length < 3 || b[0] !== 1) return null
  return { key: b[1] === 1, data: b.subarray(2) }
}

/** Base64 a bytes (la descripción del H.264 llega así en el aviso de configuración). */
export function fromBase64(s: string): Uint8Array {
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** Este equipo puede intentar el vídeo por WebSocket (WebCodecs y WebSocket). */
export function canSocketVideo(): boolean {
  return typeof WebSocket !== 'undefined' && typeof VideoDecoder !== 'undefined' && typeof EncodedVideoChunk !== 'undefined'
}

export class BrowserVideo {
  private ws: WebSocket
  private decoder: VideoDecoder | null = null
  private configured = false
  private waitKey = true
  private stopped = false
  private ctx: CanvasRenderingContext2D | null
  private pingTimer: ReturnType<typeof setInterval>
  private live = false
  /** Última ida y vuelta medida con «ping» (ms), para el medidor. */
  rtt = 0

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ev: BrowserVideoEvents
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true })
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    this.ws = new WebSocket(`${proto}//${location.host}/api/browser-video`)
    this.ws.binaryType = 'arraybuffer'
    this.ws.onmessage = (m) => (typeof m.data === 'string' ? this.onText(m.data) : this.onVideo(m.data as ArrayBuffer))
    this.ws.onclose = () => this.stop()
    this.ws.onerror = () => this.stop()
    this.pingTimer = setInterval(() => this.sendText(JSON.stringify({ type: 'ping', t: performance.now() })), 2000)
  }

  get open(): boolean {
    return !this.stopped && this.ws.readyState === WebSocket.OPEN
  }

  sendText(text: string): boolean {
    if (!this.open) return false
    this.ws.send(text)
    return true
  }

  stop(): void {
    if (this.stopped) return
    this.stopped = true
    clearInterval(this.pingTimer)
    try {
      this.ws.close()
    } catch {
      /* ya estaba */
    }
    try {
      this.decoder?.close()
    } catch {
      /* ya estaba */
    }
    this.decoder = null
    this.ev.onOff()
  }

  private onText(text: string): void {
    let m: { type?: string; t?: number; codec?: string; width?: number; height?: number; description?: string; cursor?: string }
    try {
      m = JSON.parse(text)
    } catch {
      return
    }
    if (m.type === 'pong' && typeof m.t === 'number') this.rtt = Math.round(performance.now() - m.t)
    else if (m.type === 'meta' && typeof m.width === 'number' && typeof m.height === 'number') this.ev.onMeta({ width: m.width, height: m.height, cursor: m.cursor || 'default' })
    else if (m.type === 'unsupported') this.stop()
    else if (m.type === 'config' && typeof m.codec === 'string') void this.configure(m.codec, m.width ?? 0, m.height ?? 0, m.description)
  }

  private async configure(codec: string, width: number, height: number, description?: string): Promise<void> {
    const cfg: VideoDecoderConfig = {
      codec,
      codedWidth: width,
      codedHeight: height,
      optimizeForLatency: true,
      ...(description ? { description: fromBase64(description) } : {})
    }
    try {
      const ok = await VideoDecoder.isConfigSupported(cfg)
      if (!ok.supported) return this.stop()
      if (!this.decoder || this.decoder.state === 'closed') {
        this.decoder = new VideoDecoder({
          output: (frame) => this.paint(frame),
          error: () => {
            // Un error de decodificación: se espera al siguiente fotograma completo.
            this.configured = false
            this.waitKey = true
          }
        })
      }
      this.decoder.configure(cfg)
      this.configured = true
      this.waitKey = true
    } catch {
      this.stop()
    }
  }

  private onVideo(buf: ArrayBuffer): void {
    const p = parseVideoPacket(buf)
    const d = this.decoder
    if (!p || !d || !this.configured || d.state !== 'configured') return
    if (this.waitKey && !p.key) return
    this.waitKey = false
    // Atascado (equipo lento): se tira lo que falta hasta un fotograma completo para no ir con retraso.
    if (d.decodeQueueSize > 4 && !p.key) {
      this.waitKey = true
      return
    }
    try {
      d.decode(new EncodedVideoChunk({ type: p.key ? 'key' : 'delta', timestamp: Math.round(performance.now() * 1000), data: p.data }))
    } catch {
      this.waitKey = true
    }
  }

  private paint(frame: VideoFrame): void {
    try {
      const c = this.canvas
      if (c.width !== frame.displayWidth || c.height !== frame.displayHeight) {
        c.width = frame.displayWidth
        c.height = frame.displayHeight
      }
      this.ctx?.drawImage(frame, 0, 0)
    } finally {
      frame.close()
    }
    if (!this.live) {
      this.live = true
      this.ev.onLive()
    }
    this.ev.onFrame()
  }
}
