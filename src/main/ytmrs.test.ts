// @vitest-environment node
// La copia de ytm-rs de kywai, de mentira: un programa en la carpeta de datos (como si ya se hubiera descargado) y un
// mando WebSocket en 127.0.0.1:YTMRS_PORT que contesta como el de verdad (manda lo que suena al conectar y en cada
// cambio, y la letra aparte al pedirla). El mando, solo en Linux.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { createHash } from 'node:crypto'
import type { Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { YTMRS_PORT, YTMRS_TAG } from '@shared/ytmrs'

const data = mkdtempSync(join(tmpdir(), 'ytmrs-datos-'))
vi.mock('./sistema', () => ({ app: { getPath: () => data } }))

import { findYtmrsIn, YTMRS_ASSETS, ytmrs, ytmrsEnv, ytmrsSupported } from './ytmrs'

const linux = process.platform === 'linux'

describe('la copia de ytm-rs de kywai', () => {
  it('encuentra el programa dentro de lo descomprimido, en cada sistema', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ytmrs-paquete-'))
    try {
      expect(findYtmrsIn(dir, 'linux')).toBeNull()
      mkdirSync(join(dir, 'ytm-rs-portable-0.4.0-linux-x86_64'))
      writeFileSync(join(dir, 'ytm-rs-portable-0.4.0-linux-x86_64', 'ytm-rs'), '')
      expect(findYtmrsIn(dir, 'linux')).toBe(join(dir, 'ytm-rs-portable-0.4.0-linux-x86_64', 'ytm-rs'))
      writeFileSync(join(dir, 'ytm-rs.exe'), '')
      expect(findYtmrsIn(dir, 'win32')).toBe(join(dir, 'ytm-rs.exe'))
      const mac = join(dir, 'ytm-rs-portable-0.4.0-macos-aarch64', 'ytm-rs.app', 'Contents', 'MacOS')
      mkdirSync(mac, { recursive: true })
      writeFileSync(join(mac, 'ytm-rs'), '')
      expect(findYtmrsIn(dir, 'darwin')).toBe(join(mac, 'ytm-rs'))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('la abre por dentro, con su puerto y sus datos, y sin las claves de kywai', () => {
    const env = ytmrsEnv({ PATH: '/bin', HOME: '/home/x', OPENAI_API_KEY: 'k', KYWAI_CLOUD: '0', ELECTRON_RUN_AS_NODE: '1', GITHUB_TOKEN: 't', YTM_UPDATE_FORCE: '1' }, '/datos')
    expect(env).toEqual({ PATH: '/bin', HOME: '/home/x', YTM_EMBEDDED: '1', YTM_REMOTE_PORT: String(YTMRS_PORT), YTM_DATA_DIR: '/datos' })
  })

  it('no hay copia en kywai cloud ni en un sistema sin versión', async () => {
    expect(ytmrsSupported('linux', 'arm64')).toBe(false)
    expect(ytmrsSupported('freebsd', 'x64')).toBe(false)
    const was = process.env.KYWAI_CLOUD
    process.env.KYWAI_CLOUD = '1'
    try {
      expect(await ytmrs({ kind: 'status' })).toMatchObject({ supported: false, installed: false, running: false })
    } finally {
      if (was === undefined) delete process.env.KYWAI_CLOUD
      else process.env.KYWAI_CLOUD = was
    }
  })
})

/** Un servidor WebSocket mínimo (sin máscara al enviar, con máscara al leer), como el de ytm-rs. */
function frame(text: string): Buffer {
  const body = Buffer.from(text)
  const head = body.length < 126 ? Buffer.from([0x81, body.length]) : Buffer.from([0x81, 126, body.length >> 8, body.length & 255])
  return Buffer.concat([head, body])
}
function readFrames(buf: Buffer): string[] {
  const out: string[] = []
  let i = 0
  while (i + 6 <= buf.length) {
    let len = buf[i + 1] & 127
    let off = i + 2
    if (len === 126) {
      len = buf.readUInt16BE(off)
      off += 2
    }
    const mask = buf.subarray(off, off + 4)
    off += 4
    const data = Buffer.from(buf.subarray(off, off + len)).map((b, k) => b ^ mask[k % 4])
    if ((buf[i] & 15) === 1) out.push(Buffer.from(data).toString('utf8'))
    i = off + len
  }
  return out
}

describe.runIf(linux && typeof WebSocket === 'function')('mando de ytm-rs', () => {
  let server: Server
  let oldSha = ''
  const received: string[] = []
  const origins: (string | undefined)[] = []
  const sockets: Socket[] = []
  const state: Record<string, unknown> = { title: 'Espresso', artist: 'Sabrina Carpenter', album: 'Espresso', cover_url: null, playing: true, liked: false, repeat: 'off', shuffle: false, volume: 0.5, position: 10, duration: 175 }

  beforeAll(async () => {
    // Ya descargada: el programa en su carpeta y una huella para que este sistema cuente como con copia.
    const dir = join(data, 'ytm-rs', YTMRS_TAG, 'ytm-rs-portable-linux')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'ytm-rs'), '#!/bin/sh\nexit 0\n')
    chmodSync(join(dir, 'ytm-rs'), 0o755)
    oldSha = YTMRS_ASSETS['linux-x64'].sha256
    YTMRS_ASSETS['linux-x64'].sha256 = 'a'.repeat(64)
    server = createServer()
    server.on('upgrade', (req, socket: Socket) => {
      origins.push(req.headers.origin)
      sockets.push(socket)
      const accept = createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
      socket.write(frame(JSON.stringify(state)))
      socket.on('data', (buf: Buffer) => {
        for (const text of readFrames(buf)) {
          received.push(text)
          const cmd = JSON.parse(text) as { cmd: string; value?: number }
          if (cmd.cmd === 'toggle') state.playing = !state.playing
          if (cmd.cmd === 'set_volume') state.volume = cmd.value ?? state.volume
          // Pedir la letra: llega en su propio mensaje, aparte de lo que suena.
          if (cmd.cmd === 'lyrics') {
            socket.write(frame(JSON.stringify({ lyrics: { video_id: null, source: 'LRCLib', sync: 'line', lines: [{ start: 0, dur: 2000, text: 'Hola', parts: [], translation: 'Hello' }] } })))
            continue
          }
          socket.write(frame(JSON.stringify(state)))
        }
      })
      socket.on('error', () => undefined)
    })
    await new Promise<void>((r) => server.listen(YTMRS_PORT, '127.0.0.1', r))
  })
  afterAll(async () => {
    YTMRS_ASSETS['linux-x64'].sha256 = oldSha
    for (const s of sockets) s.destroy()
    await new Promise((r) => server.close(r))
    rmSync(data, { recursive: true, force: true })
  })

  it('lee lo que suena, manda las órdenes y no se presenta como navegador', async () => {
    const first = await ytmrs({ kind: 'status' })
    expect(first).toMatchObject({ supported: true, installed: true, running: true, remote: true, state: 'playing', title: 'Espresso', positionMs: 10000, volume: 50 })
    const paused = await ytmrs({ kind: 'playpause' })
    expect(paused.state).toBe('paused')
    const louder = await ytmrs({ kind: 'volume', percent: 80 })
    expect(louder.volume).toBe(80)
    expect(received).toEqual(['{"cmd":"toggle"}', '{"cmd":"set_volume","value":0.8}'])
    expect(origins.every((o) => o === undefined)).toBe(true)
    await expect(ytmrs({ kind: 'play', videoId: 'dQw4w9WgXcQ' })).rejects.toThrow(/todavía no sabe/)
    await expect(ytmrs({ kind: 'lyrics' })).rejects.toThrow(/todavía no sabe/)
    // Un ytm-rs que sabe «lyrics»: kywai se la pide y la recibe aparte, sin tomarla por lo que suena.
    Object.assign(state, { commands: ['lyrics'] })
    await ytmrs({ kind: 'volume', percent: 70 })
    const withLyrics = await ytmrs({ kind: 'lyrics', lang: 'en' })
    expect(withLyrics.title).toBe('Espresso')
    expect(withLyrics.lyrics).toMatchObject({ found: true, source: 'ytmrs', provider: 'LRCLib', synced: [{ ms: 0, endMs: 2000, text: 'Hola', translation: 'Hello' }] })
    await ytmrs({ kind: 'lyrics', lang: 'en' })
    expect(received.filter((r) => r.includes('"lyrics"'))).toEqual(['{"cmd":"lyrics","value":"en"}'])
    // Otro idioma: se le vuelve a pedir.
    await ytmrs({ kind: 'lyrics', lang: 'fr' })
    expect(received.filter((r) => r.includes('"lyrics"'))).toEqual(['{"cmd":"lyrics","value":"en"}', '{"cmd":"lyrics","value":"fr"}'])
    // Su ventana, para entrar con tu cuenta.
    await ytmrs({ kind: 'show' })
    expect(received.at(-1)).toBe('{"cmd":"show"}')
    expect((await ytmrs({ kind: 'status' })).title).toBe('Espresso')
  })
})
