// Pizarras colaborativas de kywai Cloud: lo que la app recibe del portal.
//
// La capa social (quién está dentro, con qué permiso, topes) vive en el portal. El lienzo en vivo (notas,
// dibujos, sync Yjs) vive en colab-server (Rust); la app obtiene su dirección en el campo «colab» y el uid
// propio en «yo» para hablar con él.

/** Una persona (dueño o miembro): su ID para enseñar, el mismo sin guion (claves) y el nombre que eligió. */
export interface PizarraPersona {
  codigo: string
  clave: string
  nombre: string
  /** «Soporte kywai»: el equipo de kywai. */
  soporte?: boolean
}

export type PizarraPermiso = 'colaborar' | 'ver'
export const PIZARRA_PERMISOS: readonly PizarraPermiso[] = ['colaborar', 'ver']

export type PizarraEstado = 'invitado' | 'dentro'
export type PizarraAccion = 'aceptar' | 'rechazar' | 'salir' | 'cerrar'
export const PIZARRA_ACCIONES: readonly PizarraAccion[] = ['aceptar', 'rechazar', 'salir', 'cerrar']

/** Un miembro de la pizarra: una persona más su permiso y si ya aceptó. */
export interface PizarraMiembro extends PizarraPersona {
  /** El uid real del miembro: el id de su cuenta, o el id del agente (D22) si es uno. */
  uid?: string
  permiso: PizarraPermiso
  estado: PizarraEstado
}

/** Una pizarra en la lista: la tuya (soy=dueno) o una a la que te han invitado (soy=miembro). */
export interface Pizarra {
  id: string
  nombre: string
  /** Plantilla con la que se creó (para reproducirla; '' si no tiene). */
  plantilla: string
  /** Segundos. */
  creado: number
  soy: 'dueno' | 'miembro'
  permiso: PizarraPermiso
  /** 'invitado' si aún no aceptas la invitación. */
  estado: PizarraEstado
  dueno: PizarraPersona
  miembros: PizarraMiembro[]
}

/** Los datos para abrir el lienzo: la url en vivo (colab) y si puedes escribir. */
export interface PizarraDetalle {
  id: string
  nombre: string
  plantilla: string
  soy: 'dueno' | 'miembro'
  permiso: PizarraPermiso
  estado: PizarraEstado
  dueno: PizarraPersona
  /** Dirección base de colab-server (para el WebSocket y las imágenes); '' fuera de la nube. */
  colab: string
  /** Token para colab-server (uid.exp.firma, lo emite el portal); null en modo desarrollo. */
  acceso: string | null
  puedo_escribir: boolean
}

export interface PizarrasState {
  /** false fuera de kywai Cloud (la self host no tiene cuentas): entonces no sale el apartado «Pizarras». */
  available: boolean
  /** Tu uid (para hablar con colab-server); solo dentro de la nube. */
  yo?: string
  pizarras: Pizarra[]
  /** Invitaciones pendientes (el número del apartado). */
  invitaciones: number
  topes: { pizarras: number; amigos: number; usados: number }
  /** Dirección base de colab-server (la misma que en PizarraDetalle). */
  colab: string
}

/** Lo que contesta una acción: el aviso ya viene traducido al idioma de la cuenta. */
export interface PizarraResult {
  ok: boolean
  aviso: string
}

/** El acceso de un miembro (dueño o agente) a la capa en vivo de una pizarra (D22). */
export interface PizarraAcceso {
  id: string
  /** Dirección base de colab-server (para el WebSocket, la REST y las imágenes). */
  colab: string
  /** Token para colab-server (uid.exp.firma); null en modo desarrollo. */
  acceso: string | null
  permiso: PizarraPermiso
}

export const PIZARRA_NOMBRE_MAX = 80
