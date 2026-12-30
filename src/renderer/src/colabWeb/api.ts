// kywai Colab en la web: la «api» que ve el lienzo. En la app de escritorio el lienzo habla con el motor (IPC), y
// el motor con el portal; aquí lo hace el propio navegador, con la sesión de Mi cuenta (cookie), usando LOS MISMOS
// módulo del motor (main/pizarras.ts: valida lo que contesta el portal y trae los avisos).
// Solo existen los métodos que usa Colab; el resto de la app no se carga en este paquete.
import type { CoworkApi } from '@shared/types'
import { createPizarras } from '../../../main/pizarras'
import type { FriendsState } from '@shared/friends'
import { pedirAlEspacio, subirAlEspacio } from './asistente'

/** El portal contesta 401 cuando la sesión caducó: se vuelve a la página, que enseña el inicio de sesión. */
function sesionCaducada(): never {
  window.location.reload()
  throw new Error('Tu sesión caducó. Inicia sesión de nuevo.')
}

/** fetch con la cookie de la sesión y sin cabecera Authorization (esa es de la app del espacio: aquí manda la cookie). */
const webFetch: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers)
  headers.delete('Authorization')
  const res = await fetch(input, { ...init, headers, credentials: 'same-origin' })
  if (res.status === 401) sesionCaducada()
  return res
}

const portal = (ruta: string) => () => ({ url: window.location.origin + ruta, token: 'sesion' })
const pizarras = createPizarras({ portal: portal('/api/pizarras'), fetch: webFetch })

/** La lista de amigos (para el nombre propio y a quién invitar): solo la lectura, que el portal admite con la sesión. */
async function amigos(): Promise<FriendsState> {
  const res = await webFetch('/api/amigos', { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error('No se pudo abrir Colaboradores. Vuelve a intentarlo en un momento.')
  const d = (await res.json()) as Partial<FriendsState>
  return { available: true, yo: d.yo ?? undefined, avisos: d.avisos === true, amigos: d.amigos ?? [], grupos: [], recibidas: [], enviadas: [], pendientes: 0 }
}

const metodos = {
  pizarrasState: () => pizarras.state(),
  pizarrasDetail: (id: string) => pizarras.detail(id),
  pizarrasCreate: (nombre: string, plantilla?: string) => pizarras.create(nombre, plantilla),
  pizarrasInvite: (id: string, codigo: string, permiso: string) => pizarras.invite(id, codigo, permiso),
  pizarrasRename: (id: string, nombre: string) => pizarras.rename(id, nombre),
  pizarrasSetPermiso: (id: string, codigo: string, permiso: string) => pizarras.setPermiso(id, codigo, permiso),
  pizarrasRemove: (id: string, codigo: string) => pizarras.remove(id, codigo),
  pizarrasAct: (id: string, accion: string) => pizarras.act(id, accion),
  pizarrasAgentAccess: (id: string, como: string) => pizarras.agentAccess(id, como),
  friendsState: () => amigos(),
  /** La barra de «pedir a kywai»: sale por el portal al espacio de kywai Cloud (asistente.ts). */
  sendMessage: async (input: { projectId: string; text: string; filePaths?: string[] }) => {
    await pedirAlEspacio(input.projectId, input.text, input.filePaths ?? [])
    return { runId: '' }
  },
  /** Fotos y archivos de la barra (pegar, arrastrar, clip): suben al espacio y devuelven su ruta allí (como savePastedFile en la app). */
  savePastedFile: (name: string, data: Uint8Array) => subirAlEspacio(name, data)
}

export const api: CoworkApi | null = metodos as unknown as CoworkApi
export const isWeb = true
export const isClient = false
export const clientBridge = (): null => null
