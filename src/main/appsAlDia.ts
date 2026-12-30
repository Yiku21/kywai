// Que la lista de apps conectadas (Composio) esté al día antes de mandar una tarea a un agente (21 dic 2026).
// Fallo que vio el equipo: Miro no estaba conectado, Codex lo dijo, el equipo lo conectó y pidió que lo volviera a intentar… y Codex
// volvió a decir que no estaba. El agente se fía de la lista que kywai le pasa («El usuario tiene conectadas: …») y esa
// lista solo se pone al día cuando alguien vuelve a preguntar a Composio (abrir Ajustes → Conectores, la vuelta de la web).
// Si se conectó por otro camino o con la pestaña cerrada, la tarea salía con la lista vieja: sin Miro. Ahora, antes de
// lanzar la tarea, se vuelve a preguntar (como mucho cada pocos minutos, y siempre que la tarea hable de conectar).

/** Vuelve a preguntar a Composio por las apps conectadas y pone al día la extensión «composio». */
export type AppsRefresher = () => Promise<unknown>

/** Sin hablar de conectar: como mucho una vez cada 2 minutos. */
export const APPS_REFRESH_EVERY_MS = 2 * 60_000
/** Hablando de conectar o de volver a intentarlo: como mucho una vez cada 15 s (no repetir en un mismo plan). */
export const APPS_REFRESH_FORCED_MS = 15_000
/** Lo más que espera una tarea a la respuesta: si el portal tarda, sale con lo que hay. */
export const APPS_REFRESH_WAIT_MS = 8_000

/** ¿La tarea habla de conectar una app o de volver a comprobarlo? Entonces la lista tiene que estar recién leída. */
export function talksAboutConnecting(text: string): boolean {
  return /\b(?:conect|desconect|reconect|conexi[oó]n|connect|disconnect|reconnect|vuelve a (?:comprobar|intentar|mirar|probar)|volver a (?:comprobar|intentar|mirar|probar)|comprueba de nuevo|reintent|composio|apps? conectadas?|conectores?)/i.test(text)
}

export interface AppsFreshener {
  /** Pone al día la lista si toca (o si `text` habla de conectar). Nunca lanza y nunca espera más de `waitMs`. */
  freshen(text: string): Promise<void>
  /** Para las pruebas y para cambiar quién pregunta. */
  setRefresher(fn: AppsRefresher | null): void
}

export function createAppsFreshener(opts: { now?: () => number; waitMs?: number } = {}): AppsFreshener {
  const now = opts.now ?? Date.now
  const waitMs = opts.waitMs ?? APPS_REFRESH_WAIT_MS
  let refresher: AppsRefresher | null = null
  let lastAt = -Infinity
  let running: Promise<void> | null = null

  const start = (): Promise<void> => {
    lastAt = now()
    const fn = refresher!
    running = (async () => {
      try {
        await fn()
      } catch {
        /* sin portal o sin red: la tarea sale con la lista que ya había */
      }
    })().finally(() => {
      running = null
    })
    return running
  }

  return {
    setRefresher(fn) {
      refresher = fn
      lastAt = -Infinity
    },
    async freshen(text) {
      if (!refresher) return
      const since = now() - lastAt
      const forced = talksAboutConnecting(text)
      // Ya hay una pregunta en marcha: se espera a esa en vez de lanzar otra.
      const job = running ?? (since >= (forced ? APPS_REFRESH_FORCED_MS : APPS_REFRESH_EVERY_MS) ? start() : null)
      if (!job) return
      let timer: NodeJS.Timeout | undefined
      await Promise.race([job, new Promise<void>((r) => (timer = setTimeout(r, waitMs)))])
      if (timer) clearTimeout(timer)
    }
  }
}

/** El de la app: index.ts le dice cómo preguntar (portal con comprobar=1) y el orquestador lo usa antes de cada tarea. */
export const connectedAppsFreshener = createAppsFreshener()
