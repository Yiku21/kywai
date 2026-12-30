// Apps conectadas en la instalación propia (self host), a través de la cuenta kywai. Ver src/main/kywaiApps.ts.

export interface KywaiApp {
  slug: string
  name: string
  /** La persona dejó que los agentes también creen y envíen con esta app (borrar está siempre bloqueado). */
  canAct: boolean
}

/** Qué falló la última vez, para enseñar el aviso en el idioma de la interfaz. */
export type KywaiAppsProblem = 'offline' | 'disabled' | 'busy' | 'failed' | 'denied' | 'expired' | 'unlinked' | 'tools'

export interface KywaiAppsStatus {
  /** Este equipo está enlazado con una cuenta kywai. */
  linked: boolean
  apps: KywaiApp[]
  /** Esperando a que la persona confirme en el navegador: el código que debe ver allí. */
  waiting?: boolean
  code?: string
  linkUrl?: string
  /** Acciones de hoy, el límite del día y las acciones extra que le quedan. */
  used?: number
  limit?: number
  extra?: number
  /** La cuenta tiene espacio en kywai Cloud (límite completo). */
  cloud?: boolean
  checkedAt?: number
  problem?: KywaiAppsProblem
  /** En kywai Cloud esto se configura en Mi cuenta, no aquí. */
  inCloud?: boolean
}

export const KYWAI_APPS_MANAGE_URL = 'https://cuenta.kywai.app/cuenta/apps'
export const KYWAI_CREDITS_URL = 'https://cuenta.kywai.app/cuenta/creditos'
/** Mis agentes en Mi cuenta: donde se conecta cada agente de kywai cloud (clave o inicio de sesión). */
export const KYWAI_AGENTS_URL = 'https://cuenta.kywai.app/cuenta/agentes'
