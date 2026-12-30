// Pizarras colaborativas de kywai Cloud: el apartado «Pizarras» de la app habla con el portal de Mi cuenta
//, que guarda quién está dentro de cada pizarra, con qué permiso y los
// topes por plan. El lienzo en vivo (notas, dibujos, sync Yjs) lo sirve colab-server (Rust); la app obtiene su
// dirección (campo «colab») y el uid propio (campo «yo») aquí y los usa para conectar el lienzo desde la
// interfaz. Fuera de la nube no hay cuentas: available=false.
import {
  PIZARRA_ACCIONES,
  PIZARRA_PERMISOS,
  type Pizarra,
  type PizarraAcceso,
  type PizarraAccion,
  type PizarraDetalle,
  type PizarraMiembro,
  type PizarraPermiso,
  type PizarraPersona,
  type PizarraResult,
  type PizarrasState
} from '@shared/pizarras'
import { portalUrlOk } from './portalUrl'

type Fetch = typeof fetch
interface Portal {
  url: string
  token: string
}

/** El portal de pizarras de este espacio (null fuera de kywai Cloud). Mismo secreto que Amigos/la voz incluida. */
export function pizarrasPortal(env: NodeJS.ProcessEnv = process.env): Portal | null {
  const url = env.KYWAI_VOZ_URL?.trim()
  const token = env.KYWAI_VOZ_SECRETO?.trim()
  if (!url || !token || !portalUrlOk(url, env)) return null
  return { url: url.replace(/\/api\/voz\/?$/, '') + '/api/pizarras', token }
}

const EMPTY: PizarrasState = { available: false, pizarras: [], invitaciones: 0, topes: { pizarras: 0, amigos: 0, usados: 0 }, colab: '' }

const persona = (x: unknown): PizarraPersona | null => {
  const p = x as Partial<PizarraPersona> | null
  if (!p || typeof p.codigo !== 'string' || typeof p.clave !== 'string' || typeof p.nombre !== 'string') return null
  return {
    codigo: p.codigo,
    clave: p.clave,
    nombre: p.nombre.slice(0, 60),
    ...(p.soporte === true ? { soporte: true } : {})
  }
}

const miembro = (x: unknown): PizarraMiembro | null => {
  const m = x as (Partial<PizarraMiembro> & { permiso?: unknown; estado?: unknown }) | null
  const base = persona(x)
  if (!base || !m || !PIZARRA_PERMISOS.includes(m.permiso as PizarraPermiso)) return null
  const estado = m.estado === 'invitado' ? 'invitado' : 'dentro'
  return { ...base, ...(typeof m.uid === 'string' && m.uid ? { uid: m.uid.slice(0, 64) } : {}), permiso: m.permiso as PizarraPermiso, estado }
}

const PIZARRA_ID = /^[a-z0-9]{12}$/

const pizarra = (x: unknown): Pizarra | null => {
  const p = x as (Partial<Pizarra> & { dueno?: unknown; miembros?: unknown }) | null
  if (!p || typeof p.id !== 'string' || !PIZARRA_ID.test(p.id) || typeof p.nombre !== 'string') return null
  const dueno = persona(p.dueno)
  if (!dueno) return null
  return {
    id: p.id,
    nombre: p.nombre.slice(0, 80),
    plantilla: typeof p.plantilla === 'string' ? p.plantilla.slice(0, 80) : '',
    creado: Number.isFinite(p.creado) ? (p.creado as number) : 0,
    soy: p.soy === 'dueno' ? 'dueno' : 'miembro',
    permiso: PIZARRA_PERMISOS.includes(p.permiso as PizarraPermiso) ? (p.permiso as PizarraPermiso) : 'colaborar',
    estado: p.estado === 'invitado' ? 'invitado' : 'dentro',
    dueno,
    miembros: Array.isArray(p.miembros) ? p.miembros.map(miembro).filter((m): m is PizarraMiembro => !!m) : []
  }
}

const detalle = (x: unknown): PizarraDetalle | null => {
  const d = x as (Partial<PizarraDetalle> & { dueno?: unknown }) | null
  if (!d || typeof d.id !== 'string' || !PIZARRA_ID.test(d.id) || typeof d.nombre !== 'string') return null
  const dueno = persona(d.dueno)
  if (!dueno) return null
  return {
    id: d.id,
    nombre: d.nombre.slice(0, 80),
    plantilla: typeof d.plantilla === 'string' ? d.plantilla.slice(0, 80) : '',
    soy: d.soy === 'dueno' ? 'dueno' : 'miembro',
    permiso: PIZARRA_PERMISOS.includes(d.permiso as PizarraPermiso) ? (d.permiso as PizarraPermiso) : 'colaborar',
    estado: d.estado === 'invitado' ? 'invitado' : 'dentro',
    dueno,
    colab: typeof d.colab === 'string' ? d.colab.slice(0, 300) : '',
    acceso: typeof d.acceso === 'string' && d.acceso ? d.acceso.slice(0, 300) : null,
    puedo_escribir: d.puedo_escribir === true
  }
}

export function createPizarras(deps: { portal: () => Portal | null; fetch?: Fetch }) {
  const call = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: Record<string, unknown> }> => {
    const portal = deps.portal()
    if (!portal) throw new Error('kywai Colab solo está en kywai Cloud')
    const res = await (deps.fetch ?? fetch)(portal.url + path, {
      method: init.method ?? 'GET',
      headers: { Authorization: 'Bearer ' + portal.token, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000)
    })
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    if (res.status === 401 || res.status === 403) throw new Error('No se pudo abrir kywai Colab. Vuelve a intentarlo en un momento.')
    if (res.status >= 500) throw new Error('No se pudo abrir kywai Colab. Vuelve a intentarlo en un momento.')
    return { status: res.status, data }
  }

  const result = (data: Record<string, unknown>): PizarraResult => ({
    ok: data.ok === true,
    aviso: typeof data.aviso === 'string' ? data.aviso.slice(0, 300) : ''
  })

  const pid = (id: unknown): string => {
    if (typeof id !== 'string' || !PIZARRA_ID.test(id)) throw new Error('Esa pizarra no es válida')
    return id
  }

  return {
    async state(): Promise<PizarrasState> {
      if (!deps.portal()) return EMPTY
      const { data } = await call('')
      const topes = data.topes as Partial<PizarrasState['topes']> | undefined
      return {
        available: true,
        yo: typeof data.yo === 'string' ? data.yo : undefined,
        pizarras: Array.isArray(data.pizarras) ? data.pizarras.map(pizarra).filter((p): p is Pizarra => !!p) : [],
        invitaciones: Number.isSafeInteger(data.invitaciones) ? (data.invitaciones as number) : 0,
        topes: {
          pizarras: Number.isSafeInteger(topes?.pizarras) ? (topes?.pizarras as number) : 0,
          amigos: Number.isSafeInteger(topes?.amigos) ? (topes?.amigos as number) : 0,
          usados: Number.isSafeInteger(topes?.usados) ? (topes?.usados as number) : 0
        },
        colab: typeof data.colab === 'string' ? data.colab.slice(0, 300) : ''
      }
    },
    async detail(id: unknown): Promise<PizarraDetalle> {
      const { status, data } = await call(`/${pid(id)}`)
      if (status === 404) throw new Error('Esa pizarra ya no existe.')
      const d = detalle(data.pizarra)
      if (!d) throw new Error('Esa pizarra ya no existe.')
      return d
    },
    /** Crea una pizarra (también en colab-server). `plantilla` es opcional. Devuelve el id nuevo si salió. */
    async create(nombre: unknown, plantilla?: unknown): Promise<PizarraResult & { id?: string }> {
      const body: Record<string, string> = { nombre: nombre as string }
      if (typeof plantilla === 'string' && plantilla.trim()) body.plantilla = plantilla.trim().slice(0, 80)
      const { data } = await call('/crear', { method: 'POST', body })
      const r = result(data)
      return { ...r, ...(r.ok && typeof data.id === 'string' ? { id: data.id } : {}) }
    },
    async invite(id: unknown, codigo: unknown, permiso: unknown): Promise<PizarraResult> {
      if (typeof codigo !== 'string' || codigo.length > 40) throw new Error('Ese ID no es válido')
      const { data } = await call(`/${pid(id)}/invitar`, { method: 'POST', body: { codigo, ...(permiso ? { permiso: permiso as string } : {}) } })
      return result(data)
    },
    async rename(id: unknown, nombre: unknown): Promise<PizarraResult> {
      const { data } = await call(`/${pid(id)}/ajustes`, { method: 'POST', body: { nombre: nombre as string } })
      return result(data)
    },
    async setPermiso(id: unknown, codigo: unknown, permiso: unknown): Promise<PizarraResult> {
      if (!PIZARRA_PERMISOS.includes(permiso as PizarraPermiso)) throw new Error('Datos no válidos')
      const { data } = await call(`/${pid(id)}/permiso`, { method: 'POST', body: { codigo, permiso: permiso as string } })
      return result(data)
    },
    async remove(id: unknown, codigo: unknown): Promise<PizarraResult> {
      if (typeof codigo !== 'string' || codigo.length > 40) throw new Error('Ese ID no es válido')
      const { data } = await call(`/${pid(id)}/quitar`, { method: 'POST', body: { codigo } })
      return result(data)
    },
    /** Aceptar, rechazar, salir o cerrar. */
    async act(id: unknown, accion: unknown): Promise<PizarraResult> {
      if (!PIZARRA_ACCIONES.includes(accion as PizarraAccion)) throw new Error('Datos no válidos')
      const { data } = await call(`/${pid(id)}/${accion as PizarraAccion}`, { method: 'POST', body: {} })
      return result(data)
    },
    /** El token de colab-server de un agente de quien llama (D22): con el permiso de su usuario en esa pizarra. */
    async agentAccess(id: unknown, como: unknown): Promise<PizarraAcceso> {
      if (typeof como !== 'string' || como.trim().length < 1 || como.trim().length > 40) throw new Error('Datos no válidos')
      const { status, data } = await call(`/${pid(id)}/acceso?como=${encodeURIComponent(como.trim())}`)
      if (status === 404) throw new Error('Esa persona no está en la pizarra.')
      const a = (data.acceso ?? {}) as Partial<PizarraAcceso> & { permiso?: unknown }
      if (typeof a.colab !== 'string') throw new Error('Esa persona no está en la pizarra.')
      return {
        id: typeof a.id === 'string' ? a.id : pid(id),
        colab: a.colab.slice(0, 300),
        acceso: typeof a.acceso === 'string' && a.acceso ? a.acceso.slice(0, 300) : null,
        permiso: PIZARRA_PERMISOS.includes(a.permiso as PizarraPermiso) ? (a.permiso as PizarraPermiso) : 'colaborar'
      }
    }
  }
}
