// Claves de API de los agentes que las exigen (por ejemplo DeepSeek). Se guardan en la carpeta de datos de este equipo,
// siempre cifradas (si el equipo no puede cifrar, no se guardan), y solo se leen aquí: nunca viajan por el acceso web ni a la API
// móvil, y no se escriben en el config.json ni en el registro de la tarea.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { tr } from '@shared/i18n'

export interface KeyCipher {
  available(): boolean
  encrypt(plain: string): string
  decrypt(sealed: string): string | null
}

interface Stored {
  value: string
  encrypted: boolean
  /** Cuándo se guardó (ms). Sin ella, de antes de la 1.517.0. */
  at?: number
}

/** El error cuando el equipo no puede cifrar: kywai nunca guarda una clave sin cifrar. */
export function cannotEncryptError(): Error {
  return new Error(tr('Este equipo no puede cifrar la clave, así que no se ha guardado: kywai nunca guarda claves sin cifrar'))
}

export class AgentKeys {
  constructor(
    private readonly file: string,
    private readonly cipher: KeyCipher
  ) {}

  private read(): Record<string, Stored> {
    try {
      const data = JSON.parse(readFileSync(this.file, 'utf8')) as Record<string, Stored>
      return data && typeof data === 'object' ? data : {}
    } catch {
      return {}
    }
  }

  private write(data: Record<string, Stored>): void {
    mkdirSync(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, this.file)
  }

  /** Guarda la clave de un agente (sin espacios ni saltos de línea, de longitud razonable). */
  set(agentId: string, key: string): void {
    const clean = key.trim()
    if (!/^[\w.\-:/+=!~*]{8,400}$/.test(clean)) throw new Error('Esa clave no parece válida')
    if (!this.cipher.available()) throw cannotEncryptError()
    const data = this.read()
    data[agentId] = { value: this.cipher.encrypt(clean), encrypted: true, at: Date.now() }
    this.write(data)
  }

  get(agentId: string): string | null {
    const data = this.read()
    const s = data[agentId]
    if (!s || typeof s.value !== 'string') return null
    const plain = s.encrypted ? this.cipher.decrypt(s.value) : s.value
    // Lo guardado sin cifrar (versiones anteriores, en un Linux sin llavero) se cifra ahora.
    if (plain !== null && !s.encrypted && this.cipher.available()) {
      data[agentId] = { value: this.cipher.encrypt(plain), encrypted: true }
      try {
        this.write(data)
      } catch {
        /* se reintenta en la próxima lectura */
      }
    }
    return plain
  }

  /** Cuándo se guardó la clave de un agente (ms), o null si no se sabe. */
  savedAt(agentId: string): number | null {
    const at = this.read()[agentId]?.at
    return typeof at === 'number' ? at : null
  }

  has(agentId: string): boolean {
    return !!this.get(agentId)
  }

  clear(agentId: string): void {
    const data = this.read()
    delete data[agentId]
    this.write(data)
  }
}
