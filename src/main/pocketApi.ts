// Esto es de kywai pocket, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'

export const POCKET_ROUTES: Array<[RegExp, string, string[]]> = []

export class PocketApi {
  readonly conectados: number = 0

  constructor(_entorno: object) {}

  async atiende(_name: string, _params: string[], _req: IncomingMessage, _res: ServerResponse, _url: URL, _deviceId?: string): Promise<boolean> {
    return false
  }

  conecta(_path: string, _url: URL, _req: IncomingMessage, _socket: Duplex, _head: Buffer, _expires: number, _deviceId?: string): boolean {
    return false
  }

  vinculado(_platform?: string): void {}
  revoca(_id: string): void {}
  cierra(): void {}
}
