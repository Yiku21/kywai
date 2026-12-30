/**
 * Créditos kywai en ⚙ → «Uso y coste» (23 nov 2026): los que quedan y los gastados en el periodo, por tipo
 * (imágenes, aspecto de agentes, voz…). Se leen del portal de Mi cuenta (`GET /api/creditos?desde=`, kywai-cloud
 * kywai Cloud):
 *   - en kywai Cloud, con el mismo secreto que la voz incluida (KYWAI_VOZ_URL y KYWAI_VOZ_SECRETO);
 *   - en la instalación propia enlazada con la cuenta, con el token de «Apps conectadas» (kyl_…).
 * Sin ninguno de los dos no hay cuenta kywai que mirar ({ status: 'none' }). El portal solo da cantidades y tipos,
 * nunca el texto que escribió la persona.
 */
import { KYWAI_CREDITS_URL } from '@shared/kywaiApps'
import type { KywaiCreditKind, KywaiCreditsState } from '@shared/types'
import type { AppsPortal } from './appTriggers'

type Fetch = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

const KINDS: readonly KywaiCreditKind[] = ['imagen', 'aspecto', 'modelo3d', 'voz', 'voz_paquete', 'apps', 'modelo', 'ajuste', 'devolucion', 'bienvenida', 'plan', 'recarga']

/** Dónde preguntar: el espacio de la nube primero (su secreto) y si no, la cuenta enlazada por Apps conectadas. */
export function creditsPortal(apps: AppsPortal | null, env: NodeJS.ProcessEnv = process.env): AppsPortal | null {
  if (env.KYWAI_CLOUD === '1') {
    const url = env.KYWAI_VOZ_URL?.trim()
    const token = env.KYWAI_VOZ_SECRETO?.trim()
    if (url && token && /^https:\/\//.test(url)) {
      return { base: url.replace(/\/+$/, '').replace(/\/api\/voz$/, ''), headers: { Authorization: `Bearer ${token}` } }
    }
  }
  return apps
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0)
const kindOf = (v: unknown): KywaiCreditKind | 'otro' => (KINDS as readonly unknown[]).includes(v) ? (v as KywaiCreditKind) : 'otro'

/** El enlace para recargar: el que da el portal si es de su misma web; si no, el de Mi cuenta. */
function topUpUrl(raw: unknown, base: string): string {
  if (typeof raw !== 'string') return KYWAI_CREDITS_URL
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && u.origin === new URL(base).origin ? u.href : KYWAI_CREDITS_URL
  } catch {
    return KYWAI_CREDITS_URL
  }
}

/** Créditos kywai desde `sinceMs` (0 = todo). */
export async function kywaiCredits(sinceMs: unknown, portal: AppsPortal | null, fetchFn: Fetch = fetch as unknown as Fetch): Promise<KywaiCreditsState> {
  if (!portal) return { status: 'none' }
  const since = typeof sinceMs === 'number' && Number.isFinite(sinceMs) && sinceMs > 0 ? Math.floor(sinceMs / 1000) : 0
  try {
    const res = await fetchFn(`${portal.base}/api/creditos?desde=${since}`, { headers: portal.headers, signal: AbortSignal.timeout(15_000) })
    if (res.status === 401 || res.status === 403) return { status: 'error', reason: 'auth' }
    // Un portal que aún no tiene la ruta (despliegue a medias) responde 404: se dice sin asustar.
    if (!res.ok) return { status: 'error', reason: res.status === 404 ? 'old' : 'down' }
    const j = ((await res.json()) ?? {}) as Record<string, unknown>
    const tr = j.prueba && typeof j.prueba === 'object' ? (j.prueba as Record<string, unknown>) : null
    const trial = tr && num(tr.fin) > 0 ? { endsAt: num(tr.fin), canceled: tr.cancelada === true, price: num(tr.precio) } : null
    const pk = j.pocket && typeof j.pocket === 'object' ? (j.pocket as Record<string, unknown>) : null
    const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : [])
    return {
      status: 'ok',
      total: num(j.total),
      month: num(j.mes),
      bought: num(j.saldo),
      unlimited: j.ilimitado === true,
      plan: typeof j.nombre === 'string' && j.nombre ? j.nombre.slice(0, 40) : null,
      planCredits: num(j.creditosDelPlan),
      spent: num(j.gastado),
      added: num(j.anadido),
      byKind: list(j.enQue).slice(0, 20).map((x) => ({ kind: kindOf(x.tipo), credits: num(x.creditos), times: num(x.veces) })),
      moves: list(j.movimientos).slice(0, 30).map((x) => ({ at: num(x.fecha), kind: kindOf(x.tipo), credits: num(x.creditos) })),
      topUpUrl: topUpUrl(j.recargar, portal.base),
      ...(pk ? { pocket: { credits: num(pk.creditos), seconds: num(pk.segundos), countedSince: num(pk.cuentaDesde) } } : {}),
      ...(trial ? { trial } : {})
    }
  } catch {
    return { status: 'error', reason: 'down' }
  }
}
