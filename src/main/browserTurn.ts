// Esto es de kywai Cloud, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
export interface IceServer {
  urls: string | string[]
  username?: string
  credential?: string
}

export const browserIceServers = async (): Promise<IceServer[]> => []
