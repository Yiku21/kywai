/**
 * El acceso web a la API del motor (lib/api.ts): cada método se convierte en una llamada HTTP. Lo propio de la web
 * (`own`) va por delante.
 *
 * Cada método se crea UNA vez y se guarda. Antes cada lectura de `api.metodo` devolvía una función nueva, y quien la
 * guardaba como dependencia de un efecto o un useCallback (como «Mi YouTube») se volvía a ejecutar en cada
 * redibujado: pedía el estado, la respuesta redibujaba, volvía a pedir… unas 16 peticiones por segundo sin parar y
 * pantalla a tirones, solo en la web (en la app de escritorio la API es un objeto fijo).
 */
export function methodProxy<T extends object>(own: Partial<Record<string, unknown>>, call: (method: string, args: unknown[]) => Promise<unknown>): T {
  const made = new Map<string, (...args: unknown[]) => Promise<unknown>>()
  return new Proxy({} as T, {
    get: (_t, key) => {
      if (typeof key !== 'string') return undefined
      if (own[key] !== undefined && own[key] !== null) return own[key]
      let fn = made.get(key)
      if (!fn) {
        fn = (...args: unknown[]) => call(key, args)
        made.set(key, fn)
      }
      return fn
    }
  })
}
