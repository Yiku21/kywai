// Las claves de API de los agentes de catálogo en este equipo, cifradas con una clave propia de kywai (nunca sin cifrar).
import { join } from 'node:path'
import { plataforma } from './plataforma'
import { fileKeyCipher } from './localCipher'
import { ProjectSecrets } from './projectSecrets'
import { AgentKeys, type KeyCipher } from './secrets'

let instance: AgentKeys | null = null

let cipher: KeyCipher | null = null

/** La clave propia, en la carpeta de datos (localCipher.ts). */
const own = (): KeyCipher => (cipher ??= fileKeyCipher(join(plataforma().rutaDe('userData'), 'clave-local.key')))

export const systemCipher: KeyCipher = {
  available: () => own().available(),
  encrypt: (plain) => own().encrypt(plain),
  decrypt: (sealed) => own().decrypt(sealed)
}

export function keys(): AgentKeys {
  return (instance ??= new AgentKeys(join(plataforma().rutaDe('userData'), 'agent-keys.json'), systemCipher))
}

/** La clave guardada de un agente, o null. */
export function agentKey(agentId: string): string | null {
  try {
    return keys().get(agentId)
  } catch {
    return null
  }
}

let secretsInstance: ProjectSecrets | null = null

/** Los secretos de los proyectos (pestaña «Secretos»), cifrados igual que las claves de los agentes. */
export function projectSecrets(): ProjectSecrets {
  return (secretsInstance ??= new ProjectSecrets(join(plataforma().rutaDe('userData'), 'secretos-proyectos.json'), systemCipher))
}
