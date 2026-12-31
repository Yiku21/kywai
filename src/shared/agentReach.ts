// Fuentes de internet (Agent Reach): los 14 canales que leen los agentes con la orden «kywai-reach». Lo usan el núcleo
// (src/main/agentReach) y Ajustes → Conectores → Fuentes de internet.

/** «libre»: va sin cuenta. «cuenta»: la persona entra una vez, a mano. «clave»: pide la clave gratis de Groq. */
export type TipoCanal = 'libre' | 'cuenta' | 'clave'

export interface CanalReach {
  id: string
  nombre: string
  tipo: TipoCanal
  /** Qué da (clave de traducción). */
  da: string
  /** Agent Reach avisa de que puede dejar de funcionar cuando cambie esa web. */
  inestable?: boolean
  /** Tras entrar hay que pasar la sesión a su programa. */
  pasar?: boolean
}

export const CANALES_REACH: CanalReach[] = [
  { id: 'web', nombre: 'Web', tipo: 'libre', da: 'Buscar en internet y leer páginas' },
  { id: 'github', nombre: 'GitHub', tipo: 'libre', da: 'Repositorios, código e incidencias públicas' },
  { id: 'youtube', nombre: 'YouTube', tipo: 'libre', da: 'Buscar vídeos y leer sus subtítulos' },
  { id: 'v2ex', nombre: 'V2EX', tipo: 'libre', da: 'Foro chino de tecnología' },
  { id: 'bilibili', nombre: 'Bilibili', tipo: 'libre', da: 'Buscar vídeos y leer su ficha' },
  { id: 'reddit', nombre: 'Reddit', tipo: 'cuenta', da: 'Publicaciones, comentarios y comunidades' },
  { id: 'linkedin', nombre: 'LinkedIn', tipo: 'cuenta', da: 'Ofertas de trabajo' },
  { id: 'twitter', nombre: 'X (Twitter)', tipo: 'cuenta', da: 'Buscar y leer publicaciones', inestable: true },
  { id: 'facebook', nombre: 'Facebook', tipo: 'cuenta', da: 'Buscar y leer publicaciones', inestable: true },
  { id: 'instagram', nombre: 'Instagram', tipo: 'cuenta', da: 'Buscar y leer publicaciones', inestable: true },
  { id: 'xiaohongshu', nombre: 'Xiaohongshu', tipo: 'cuenta', da: 'Notas y comentarios de la red china' },
  { id: 'xueqiu', nombre: 'Xueqiu', tipo: 'cuenta', da: 'Bolsa: cotizaciones y comunidad china', pasar: true },
  { id: 'boss', nombre: 'BOSS Zhipin', tipo: 'cuenta', da: 'Ofertas de trabajo en China', pasar: true },
  { id: 'xiaoyuzhou', nombre: 'Xiaoyuzhou', tipo: 'clave', da: 'Pasar a texto podcasts chinos' }
]

export const canalReach = (id: unknown): CanalReach | undefined => CANALES_REACH.find((c) => c.id === id)

/** «activada»: puesta, pero aún sin comprobar. «funciona»: la última comprobación salió bien. */
export type EstadoCanal = 'apagada' | 'activada' | 'funciona' | 'entrar' | 'espera' | 'falla' | 'falta'

export type AccionReach = 'activar' | 'entrar' | 'comprobar' | 'quitar'

export interface EstadoReach {
  instalado: boolean
  /** En kywai Cloud no hay ventana donde entrar: solo los canales sin cuenta. */
  nube: boolean
  canales: Record<string, EstadoCanal>
  /** Lo que se está haciendo ahora (de una en una). */
  trabajo: { canal: string; accion: AccionReach | 'instalar' | 'clave' } | null
  /** Con la clave de Groq se pasan a texto los vídeos sin subtítulos y los podcasts. */
  clave: boolean
  error?: string
}
