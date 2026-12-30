// Esto es de kywai Cloud, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'

export class KywaiVoiceBridge {
  available(): boolean {
    return false
  }

  issue(): string {
    throw new Error('La voz de kywai solo está en kywai Cloud')
  }

  upgrade(_req: IncomingMessage, socket: Duplex, _head: Buffer): void {
    socket.destroy()
  }
}
