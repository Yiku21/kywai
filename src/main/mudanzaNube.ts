// Esto es de kywai Cloud, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
import type { IncomingMessage, ServerResponse } from 'node:http'

export async function handleMoveRoute(
  _req: IncomingMessage,
  res: ServerResponse,
  _path: string,
  json: (res: ServerResponse, status: number, data: unknown) => void,
  _readBody: (req: IncomingMessage, limit: number) => Promise<Buffer>
): Promise<void> {
  json(res, 404, { error: 'Not found' })
}
