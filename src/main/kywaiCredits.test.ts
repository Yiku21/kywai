import { describe, expect, it } from 'vitest'
import { creditsPortal, kywaiCredits } from './kywaiCredits'

const CLOUD = { KYWAI_CLOUD: '1', KYWAI_VOZ_URL: 'https://cuenta.kywai.app/api/voz', KYWAI_VOZ_SECRETO: 'uid.firma' }
const APPS = { base: 'https://cuenta.kywai.app', headers: { Authorization: 'Bearer kyl_x.y' } }

function fakeFetch(status: number, body: unknown, seen: { url?: string; auth?: string } = {}) {
  return async (url: string, init?: { headers?: Record<string, string> }) => {
    seen.url = url
    seen.auth = init?.headers?.Authorization
    return { ok: status < 400, status, json: async () => body }
  }
}

describe('créditos kywai en «Uso y coste»', () => {
  it('pregunta al portal con el secreto del espacio en la nube y, si no, con la cuenta enlazada', () => {
    expect(creditsPortal(null, CLOUD)).toEqual({ base: 'https://cuenta.kywai.app', headers: { Authorization: 'Bearer uid.firma' } })
    expect(creditsPortal(APPS, CLOUD)?.headers.Authorization).toBe('Bearer uid.firma')
    expect(creditsPortal(APPS, {})).toBe(APPS)
    expect(creditsPortal(null, {})).toBeNull()
    expect(creditsPortal(null, { ...CLOUD, KYWAI_VOZ_URL: 'http://inseguro/api/voz' })).toBeNull()
  })

  it('sin cuenta kywai no pregunta nada', async () => {
    expect(await kywaiCredits(0, null, fakeFetch(200, {}))).toEqual({ status: 'none' })
  })

  it('lee lo que queda, lo gastado y en qué, desde el inicio del periodo', async () => {
    const seen: { url?: string; auth?: string } = {}
    const body = {
      total: 143, mes: 43, saldo: 100, plan: 'cloud', nombre: 'kywai Cloud', creditosDelPlan: 200, gastado: 157, anadido: 300,
      enQue: [{ tipo: 'aspecto', creditos: 150, veces: 1 }, { tipo: 'imagen', creditos: 7, veces: 3 }, { tipo: 'raro', creditos: 1, veces: 1 }],
      movimientos: [{ fecha: 1_000, tipo: 'imagen', creditos: -2 }],
      recargar: 'https://cuenta.kywai.app/cuenta/creditos'
    }
    const st = await kywaiCredits(1_700_000_000_500, APPS, fakeFetch(200, body, seen))
    expect(seen).toEqual({ url: 'https://cuenta.kywai.app/api/creditos?desde=1700000000', auth: 'Bearer kyl_x.y' })
    expect(st).toEqual({
      status: 'ok', total: 143, month: 43, bought: 100, unlimited: false, plan: 'kywai Cloud', planCredits: 200, spent: 157, added: 300,
      byKind: [{ kind: 'aspecto', credits: 150, times: 1 }, { kind: 'imagen', credits: 7, times: 3 }, { kind: 'otro', credits: 1, times: 1 }],
      moves: [{ at: 1_000, kind: 'imagen', credits: -2 }],
      topUpUrl: 'https://cuenta.kywai.app/cuenta/creditos'
    })
  })

  it('cuenta la prueba gratis en curso y nada más si no la hay', async () => {
    const withTrial = await kywaiCredits(0, APPS, fakeFetch(200, { prueba: { fin: 1_800_000_000_000, cancelada: false, precio: 10 } }))
    expect(withTrial.status === 'ok' && withTrial.trial).toEqual({ endsAt: 1_800_000_000_000, canceled: false, price: 10 })
    const none = await kywaiCredits(0, APPS, fakeFetch(200, { prueba: null }))
    expect(none.status === 'ok' && 'trial' in none).toBe(false)
    const broken = await kywaiCredits(0, APPS, fakeFetch(200, { prueba: { fin: 'ayer' } }))
    expect(broken.status === 'ok' && 'trial' in broken).toBe(false)
  })

  it('separa lo de kywai pocket, y no lo inventa si el portal aún no lo da', async () => {
    const st = await kywaiCredits(0, APPS, fakeFetch(200, { pocket: { creditos: 35, segundos: 1260, cuentaDesde: 1_700_000_000_000 } }))
    expect(st.status === 'ok' && st.pocket).toEqual({ credits: 35, seconds: 1260, countedSince: 1_700_000_000_000 })
    const old = await kywaiCredits(0, APPS, fakeFetch(200, {}))
    expect(old.status === 'ok' && 'pocket' in old).toBe(false)
  })

  it('el enlace de recarga solo puede ser de la misma web del portal', async () => {
    const st = await kywaiCredits(0, APPS, fakeFetch(200, { recargar: 'https://otra.web/pagar' }))
    expect(st.status === 'ok' && st.topUpUrl).toBe('https://cuenta.kywai.app/cuenta/creditos')
  })

  it('dice por qué no hay dato: sin permiso, portal antiguo o sin conexión', async () => {
    expect(await kywaiCredits(0, APPS, fakeFetch(401, {}))).toEqual({ status: 'error', reason: 'auth' })
    expect(await kywaiCredits(0, APPS, fakeFetch(404, {}))).toEqual({ status: 'error', reason: 'old' })
    expect(await kywaiCredits(0, APPS, fakeFetch(502, {}))).toEqual({ status: 'error', reason: 'down' })
    const boom = async () => {
      throw new Error('sin red')
    }
    expect(await kywaiCredits(0, APPS, boom)).toEqual({ status: 'error', reason: 'down' })
  })
})
