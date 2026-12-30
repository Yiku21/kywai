// Esto es de kywai Cloud, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
import type { AgentConfig } from '@shared/types'

export interface HermesMovedToSpace {
  agent: Partial<Pick<AgentConfig, 'modelProvider' | 'model' | 'modelLabel' | 'lightModel' | 'lightModelLabel' | 'strongModel' | 'strongModelLabel'>>
  key: string
}

export type HermesSpaceMove = { ok: true; moved: HermesMovedToSpace } | { ok: false; message: string }
