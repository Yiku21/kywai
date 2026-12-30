// Esto es de kywai Cloud, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
export interface SpaceConnection {
  provider: string
  name: string
}

export const ensureSpaceOmniRoute = async (): Promise<string | null> => null
export const spaceConnections = async (): Promise<SpaceConnection[]> => []
export const spaceHermesKey = async (): Promise<string> => ''
export const spaceApiHeaders = async (): Promise<Record<string, string>> => ({})
