// La conexión de verdad con WhatsApp para whatsapp.ts: Baileys (MIT), el mismo protocolo que WhatsApp Web. Se carga
// solo al encender WhatsApp en Ajustes (es un módulo grande y solo ESM).
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import type { WaHandlers, WaTransport } from './whatsapp'

const MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.zip': 'application/zip',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.html': 'text/html',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
}

type Baileys = typeof import('@whiskeysockets/baileys')
type Sock = ReturnType<Baileys['makeWASocket']>

/** Un registro que no escribe nada (Baileys es muy hablador). */
const silent = {
  level: 'silent',
  child: () => silent,
  trace: () => undefined,
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  fatal: () => undefined
}

/** El texto de un mensaje de WhatsApp (escrito, citando a otro o como pie de una foto). */
function textOf(msg: { message?: Record<string, unknown> | null }): string {
  const m = (msg.message ?? {}) as {
    conversation?: string
    extendedTextMessage?: { text?: string }
    imageMessage?: { caption?: string }
    videoMessage?: { caption?: string }
    documentMessage?: { caption?: string }
  }
  return m.conversation ?? m.extendedTextMessage?.text ?? m.imageMessage?.caption ?? m.videoMessage?.caption ?? m.documentMessage?.caption ?? ''
}

export function baileysTransport(): WaTransport {
  let sock: Sock | null = null
  let stopped = false
  return {
    async start(authDir: string, h: WaHandlers): Promise<void> {
      stopped = false
      const b = (await import('@whiskeysockets/baileys')) as Baileys
      const makeWASocket = (b.makeWASocket ?? (b as unknown as { default: Baileys['makeWASocket'] }).default) as Baileys['makeWASocket']
      const { state, saveCreds } = await b.useMultiFileAuthState(authDir)
      const version = await b.fetchLatestBaileysVersion().then((r) => r.version, () => undefined)
      const s = makeWASocket({
        auth: state,
        ...(version ? { version } : {}),
        browser: b.Browsers.appropriate('kywai'),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        logger: silent as any,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        printQRInTerminal: false
      } as Parameters<Baileys['makeWASocket']>[0])
      sock = s
      s.ev.on('creds.update', saveCreds)
      s.ev.on('connection.update', (u) => {
        if (stopped || sock !== s) return
        if (u.qr) h.onQr(u.qr)
        if (u.connection === 'open' && s.user) h.onOpen({ id: s.user.id, ...(s.user.lid ? { lid: s.user.lid } : {}), ...(s.user.name ? { name: s.user.name } : {}) })
        if (u.connection === 'close') {
          const code = (u.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode
          sock = null
          h.onClose(code === b.DisconnectReason.loggedOut, code === b.DisconnectReason.restartRequired ? undefined : (u.lastDisconnect?.error as Error | undefined)?.message)
        }
      })
      s.ev.on('messages.upsert', ({ messages, type }) => {
        if (stopped || type !== 'notify') return
        for (const msg of messages) {
          const id = msg.key.id
          const chat = msg.key.remoteJid
          if (!id || !chat) continue
          h.onMessage({ id, chat, fromMe: !!msg.key.fromMe, text: textOf(msg as { message?: Record<string, unknown> | null }) })
        }
      })
    },
    async sendText(jid: string, text: string): Promise<string | undefined> {
      const r = await sock?.sendMessage(jid, { text })
      return r?.key.id ?? undefined
    },
    async sendFile(jid: string, file: string, name: string): Promise<string | undefined> {
      const r = await sock?.sendMessage(jid, { document: readFileSync(file), fileName: name, mimetype: MIME[extname(name).toLowerCase()] ?? 'application/octet-stream' })
      return r?.key.id ?? undefined
    },
    async logout(): Promise<void> {
      const s = sock
      stopped = true
      sock = null
      await s?.logout().catch(() => undefined)
    },
    stop(): void {
      stopped = true
      const s = sock
      sock = null
      s?.end(undefined)
    }
  }
}
