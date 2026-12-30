import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { dirname } from 'node:path'
import type { DeviceKind, DeviceRegistry } from './devices'
import { MobileError } from './mobileErrors'

/**
 * Un móvil emparejado no caduca: solo se desempareja al generar un código de acceso nuevo. La fecha de caducidad
 * (100 años) se mantiene en la respuesta porque el contrato la pide y las versiones anteriores de la app la leen.
 */
export const MOBILE_TOKEN_TTL_MS = 100 * 365 * 24 * 3600_000

export function equalSecret(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/** Un código corto para emparejar vale 10 minutos y un solo uso. */
export const PAIRING_PIN_TTL_MS = 10 * 60_000

/**
 * Fallos que aguanta el código de 6 cifras en total (vengan de donde vengan) antes de anularse: el tope por dirección
 * (10 por minuto) no basta si prueban desde muchas a la vez (prueba de seguridad del 24 nov 2026, kywai 1.26.3).
 */
export const PAIRING_PIN_MAX_MISSES = 10

/** Un pase de kywai Cloud vale 60 segundos y un solo uso. */
export const PAIRING_PASS_TTL_MS = 60_000

/**
 * Clave con la que se firman los tokens del móvil, guardada en `file` (se crea la primera vez). Así los móviles
 * emparejados siguen valiendo al reiniciar o actualizar kywai; antes cada arranque los invalidaba y la app del
 * móvil volvía a pedir el código.
 */
export function mobileSigningKey(file: string): Buffer {
  try {
    const saved = readFileSync(file, 'utf8').trim()
    if (/^[0-9a-f]{64}$/.test(saved)) return Buffer.from(saved, 'hex')
  } catch {
    /* no existe todavía */
  }
  const key = randomBytes(32)
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, key.toString('hex'), { encoding: 'utf8', mode: 0o600 })
  } catch (e) {
    console.error('[cowork] móvil: no se pudo guardar la clave de los tokens', e)
  }
  return key
}

/**
 * Credenciales de transporte sin una segunda base de usuarios o sesiones. No caducan (tampoco las de 30 días que
 * se dieron antes): se revocan al generar un código de acceso nuevo (forma parte de la firma) o al cambiar la clave;
 * sin `secret`, solo valen mientras dure este proceso.
 */
export class MobileAuth {
  /** Código de 6 cifras para emparejar sin teclear el código de acceso entero (lo genera el Mac a petición). */
  private pin: { value: string; expires: number; misses: number } | null = null
  /** kywai Cloud: pases de un solo uso que pide el portal (Mi cuenta) para conectar un equipo con la cuenta kywai. */
  private readonly passes = new Map<string, { expires: number; platform?: string }>()
  /** kywai Cloud: desde internet solo se empareja con pases; ni el código de acceso ni el de 6 cifras valen. */
  private passOnly = false

  constructor(
    private readonly code: string,
    private readonly now: () => number = Date.now,
    private readonly secret: Buffer = randomBytes(32),
    /** Registro de dispositivos: cada emparejamiento queda anotado y se puede revocar por separado. */
    private readonly devices?: DeviceRegistry
  ) {}

  /** Nuevo código de emparejamiento (sustituye al anterior). */
  newPin(): { pin: string; expiresAt: number } {
    const value = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const expires = this.now() + PAIRING_PIN_TTL_MS
    this.pin = { value, expires, misses: 0 }
    return { pin: value, expiresAt: expires }
  }

  /** kywai Cloud: a partir de ahora solo se empareja con pases del portal. */
  onlyPasses(): void {
    this.passOnly = true
    this.pin = null
  }

  /**
   * kywai Cloud: pase de emparejamiento que vale 60 segundos y un solo uso. Con `platform`, solo lo puede usar un
   * equipo de esa clase (el que pide Órbita para un kywai pocket no sirve para conectar otra cosa).
   */
  newPass(platform?: string): { pass: string; expiresAt: number } {
    const now = this.now()
    for (const [value, { expires }] of this.passes) if (expires <= now) this.passes.delete(value)
    if (this.passes.size >= 64) this.passes.delete(this.passes.keys().next().value!)
    const pass = randomBytes(32).toString('base64url')
    const expires = now + PAIRING_PASS_TTL_MS
    this.passes.set(pass, { expires, ...(platform ? { platform } : {}) })
    return { pass, expiresAt: expires }
  }

  /** El pase vigente (se gasta al usarlo). */
  private usePass(pass: string, platform?: string): boolean {
    for (const [value, entry] of this.passes) {
      if (!equalSecret(pass, value)) continue
      this.passes.delete(value)
      return entry.expires > this.now() && (!entry.platform || entry.platform === platform)
    }
    return false
  }

  /** El código de 6 cifras vigente (se gasta al usarlo). */
  private usePin(code: string): boolean {
    const typed = code.replace(/[\s-]+/g, '')
    if (!this.pin || this.pin.expires <= this.now() || !/^\d{6}$/.test(typed)) return false
    if (!equalSecret(typed, this.pin.value)) {
      if (++this.pin.misses >= PAIRING_PIN_MAX_MISSES) this.pin = null
      return false
    }
    this.pin = null
    return true
  }

  pair(code: string, deviceName: string, info: { kind?: DeviceKind; platform?: string; hardwareId?: string; ip?: string; pass?: string } = {}): { accessToken: string; expiresAt: string; deviceId?: string } {
    const valid = info.pass ? this.usePass(info.pass, info.platform) : !this.passOnly && ((!!this.code && equalSecret(code, this.code)) || this.usePin(code))
    if (!valid) {
      if (info.pass) throw new MobileError(401, 'INVALID_PAIRING_PASS', 'El permiso para conectar caducó o ya se usó: vuelve a conectar con tu cuenta kywai')
      if (this.passOnly) throw new MobileError(401, 'CLOUD_ACCOUNT_REQUIRED', 'Este kywai está en kywai Cloud: conecta con tu cuenta kywai en vez de con un código')
      throw new MobileError(401, 'INVALID_PAIRING_CODE', 'Código de acceso incorrecto')
    }
    const expires = this.now() + MOBILE_TOKEN_TTL_MS
    const device = this.devices?.register({ name: deviceName, kind: info.kind ?? 'mobile', platform: info.platform, hardwareId: info.hardwareId, ip: info.ip })
    const claims = Buffer.from(JSON.stringify({ exp: expires, deviceName, ...(device ? { did: device.id } : {}), nonce: randomBytes(16).toString('base64url') })).toString('base64url')
    return { accessToken: `${claims}.${this.sign(claims)}`, expiresAt: new Date(expires).toISOString(), ...(device ? { deviceId: device.id } : {}) }
  }

  /** Quién llama: su identificador de dispositivo (los tokens anteriores al registro no lo tienen). */
  authenticate(req: Pick<IncomingMessage, 'headers'> & { socket?: { remoteAddress?: string } }): { expires: number; deviceId?: string } {
    const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(req.headers.authorization ?? '')
    if (!match || match[1].length > 2048) throw new MobileError(401, 'UNAUTHORIZED', 'Se necesita un token móvil Bearer válido')
    return this.verify(match[1], req.socket?.remoteAddress)
  }

  /** Comprueba un token (el que va en Authorization o en la cookie de un cliente de escritorio). */
  verify(token: string, ip?: string): { expires: number; deviceId?: string } {
    if (token.length > 2048 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) throw new MobileError(401, 'UNAUTHORIZED', 'Token móvil no válido')
    const [claims, signature] = token.split('.')
    if (!equalSecret(signature, this.sign(claims))) throw new MobileError(401, 'UNAUTHORIZED', 'Token móvil no válido')
    let exp: unknown
    let did: unknown
    try {
      const parsed = JSON.parse(Buffer.from(claims, 'base64url').toString('utf8')) as { exp?: unknown; did?: unknown }
      exp = parsed.exp
      did = parsed.did
    } catch {
      throw new MobileError(401, 'UNAUTHORIZED', 'Token móvil no válido')
    }
    if (typeof exp !== 'number' || !Number.isSafeInteger(exp)) throw new MobileError(401, 'UNAUTHORIZED', 'Token móvil no válido')
    // La fecha del token no se aplica: vale mientras el dispositivo no se revoque ni pase tiempo sin usarse.
    if (typeof did === 'string' && this.devices) {
      if (!this.devices.isActive(did)) throw new MobileError(401, 'DEVICE_REVOKED', 'Este dispositivo ya no está emparejado: vuelve a emparejarlo')
      this.devices.touch(did, ip)
      return { expires: Number.POSITIVE_INFINITY, deviceId: did }
    }
    return { expires: Number.POSITIVE_INFINITY }
  }

  private sign(claims: string): string {
    return createHmac('sha256', this.secret).update(this.code).update('\0').update(claims).digest('base64url')
  }
}
