// «Comprobar» una clave antes de añadir el agente (ventana «Modelos» → «Claves»): se piden los modelos del proveedor con
// ella. La clave solo viaja a la dirección de su proveedor (nunca sigue una redirección) y no se guarda aquí.
import type { EndpointModels } from '@shared/types'
import { normalizeEndpoint } from '@shared/agentEndpoint'
import { keyProvider } from '@shared/keyProviders'
import { endpointModels } from './agentEndpoint'

export async function tryProviderKey(id: unknown, key: unknown, base?: unknown, fetcher: typeof fetch = fetch): Promise<EndpointModels> {
  const p = keyProvider(id)
  const secret = typeof key === 'string' ? key.trim() : ''
  // Fuera de los proveedores conocidos la dirección la escribe la persona; en los demás manda la de la lista.
  const url = p?.base || (typeof base === 'string' ? base : '')
  if (!p || !url || secret.length > 400 || /\s/.test(secret)) return { ok: false, reason: 'bad' }
  if (!secret && p.id !== 'custom') return { ok: false, reason: 'auth' }
  const safe = ((input: string, init?: RequestInit) => fetcher(input, { ...init, redirect: 'error' })) as typeof fetch
  if (p.id === 'anthropic') return listWith(safe, `${url}/models?limit=100`, { 'x-api-key': secret, 'anthropic-version': '2023-06-01' })
  if (p.id === 'gemini') return listWith(safe, `${url}/models?pageSize=200`, { 'x-goog-api-key': secret })
  // La lista de modelos de OpenRouter es pública: la clave se comprueba en su propia página.
  if (p.id === 'openrouter') {
    const r = await ask(safe, `${normalizeEndpoint(url)}/key`, { Authorization: `Bearer ${secret}` })
    if (!r.ok) return r
  }
  return endpointModels(url, secret, 15_000, safe)
}

type Asked = { ok: true; body: unknown } | { ok: false; reason: 'offline' | 'auth' | 'bad' }

async function ask(fetcher: typeof fetch, url: string, headers: Record<string, string>): Promise<Asked> {
  let res: Response
  try {
    res = await fetcher(url, { headers, signal: AbortSignal.timeout(15_000) })
  } catch {
    return { ok: false, reason: 'offline' }
  }
  // Gemini contesta 400 cuando la clave no existe.
  if (res.status === 400 || res.status === 401 || res.status === 403) return { ok: false, reason: 'auth' }
  if (res.status >= 500) return { ok: false, reason: 'offline' }
  if (!res.ok) return { ok: false, reason: 'bad' }
  try {
    return { ok: true, body: await res.json() }
  } catch {
    return { ok: false, reason: 'bad' }
  }
}

async function listWith(fetcher: typeof fetch, url: string, headers: Record<string, string>): Promise<EndpointModels> {
  const r = await ask(fetcher, url, headers)
  if (!r.ok) return r
  const b = r.body as { data?: { id?: unknown }[]; models?: { name?: unknown }[] } | null
  const ids = [...(b?.data ?? []).map((m) => m.id), ...(b?.models ?? []).map((m) => (typeof m.name === 'string' ? m.name.replace(/^models\//, '') : null))]
  const models = ids.filter((x): x is string => typeof x === 'string' && !!x)
  return models.length ? { ok: true, models } : { ok: false, reason: 'empty' }
}
