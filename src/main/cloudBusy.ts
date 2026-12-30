// Esto es de kywai Cloud, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
import type { PendingUpdate } from '@shared/types'

export function noteActivity(_input: { voice?: unknown; tz?: unknown } = {}): void {}
export const readPending = (_dir: string): PendingUpdate => ({ pending: false })
export const requestUpdateNow = (): PendingUpdate => ({ pending: false })
