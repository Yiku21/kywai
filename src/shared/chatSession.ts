// ID de sesión de una conversación («Copiar session id» del menú ⋯ de cada chat): un UUID que se le da al crearla y
// no cambia nunca (ni al renombrarla, moverla, abrirla ni copiarla en una copia de seguridad). Una bifurcación es otra
// conversación y lleva el suyo. Sirve para citar una sesión concreta al contar un fallo: va en cada línea de log
// (src/main/sessionLog.ts), en el informe de «Reportar un problema» y en el archivo de la conversación.
// No es el `sessionId` de los CLI de los agentes (agentSessions.ts): ese es la sesión que retoma cada programa.

/** Lo que va en logs e informes cuando no hay una conversación detrás. */
export const NO_SESSION = 'sin sesión'

const SESSION_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Un ID de sesión válido (UUID en minúsculas): lo único que se acepta de fuera para logs e informes. */
export function isChatSessionId(v: unknown): v is string {
  return typeof v === 'string' && SESSION_RE.test(v)
}
