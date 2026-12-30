// kywai Colab en la web: la barra para hablar con tus agentes. Lo que pides sale por el portal al espacio de kywai Cloud
// de quien lo pide (al chat de su proyecto más reciente) y los agentes contestan en la pizarra con sus herramientas colab_*.
import { useCowork } from './store'

interface Proyecto {
  id: string
  nombre: string
  ocupado: boolean
}

let sondeo: ReturnType<typeof setTimeout> | null = null

async function leer(): Promise<Proyecto[]> {
  const res = await fetch('/api/pizarras-asistente', { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
  if (!res.ok) return []
  const d = (await res.json()) as { proyectos?: Proyecto[] }
  return Array.isArray(d.proyectos) ? d.proyectos : []
}

/** Pone en el almacén el proyecto al que va lo que se pide y si los agentes están trabajando. Devuelve si hay trabajo en marcha. */
export async function cargarAsistente(): Promise<boolean> {
  try {
    const proyectos = await leer()
    const p = proyectos[0]
    const ocupado = !!p?.ocupado
    useCowork.setState((s) => ({ live: { ...s.live, project: p ? { id: p.id, name: p.nombre } : null, activeRunIds: ocupado ? ['espacio'] : [] } }))
    return ocupado
  } catch {
    return false
  }
}

/** Tras pedir algo: el logo de la barra se enciende y se pregunta cada pocos segundos hasta que los agentes terminan (máximo 6 min). */
export function vigilarTrabajo(): void {
  if (sondeo) clearTimeout(sondeo)
  const hasta = Date.now() + 6 * 60_000
  const inicio = Date.now()
  useCowork.setState((s) => ({ live: { ...s.live, activeRunIds: ['espacio'] } }))
  const vuelta = async (): Promise<void> => {
    const ocupado = await cargarAsistente()
    // Los primeros segundos el espacio aún puede no marcar el trabajo: no se apaga el logo antes de tiempo.
    if (!ocupado && Date.now() - inicio < 8000) useCowork.setState((s) => ({ live: { ...s.live, activeRunIds: ['espacio'] } }))
    sondeo = ocupado || Date.now() - inicio < 8000 ? (Date.now() < hasta ? setTimeout(() => void vuelta(), 4000) : null) : null
  }
  sondeo = setTimeout(() => void vuelta(), 3000)
}

/** Lo que pide la barra: va al portal, que lo manda al chat del proyecto de tu espacio. */
export async function pedirAlEspacio(proyecto: string, texto: string, archivos: string[] = []): Promise<void> {
  const res = await fetch('/api/pizarras-asistente', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ proyecto, texto, archivos })
  })
  if (res.status === 401) {
    window.location.reload()
    throw new Error('Tu sesión caducó.')
  }
  if (!res.ok) throw new Error('No se pudo pedir a tus agentes.')
  vigilarTrabajo()
}

/** Una foto o un archivo de la barra: sube al espacio de quien pide (por el portal) y devuelve su ruta allí. */
export async function subirAlEspacio(nombre: string, datos: Uint8Array): Promise<string> {
  const res = await fetch('/api/pizarras-asistente/archivo?name=' + encodeURIComponent(nombre), {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    credentials: 'same-origin',
    body: datos as unknown as BodyInit
  })
  if (res.status === 401) {
    window.location.reload()
    throw new Error('Tu sesión caducó.')
  }
  const d = (await res.json().catch(() => ({}))) as { ruta?: string }
  if (!res.ok || typeof d.ruta !== 'string') throw new Error('No se pudo subir el archivo.')
  return d.ruta
}
