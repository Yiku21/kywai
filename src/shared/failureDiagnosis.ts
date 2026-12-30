// Por qué falló una tarea y cómo arreglarlo (1.300.0). El equipo, 8 dic 2026: «que si ve que un agente está fallando o
// tardando mucho le pase el encargo a otro y después revise por qué falló, y cómo arreglarlo». El relevo ya existía;
// esto pone nombre a la causa con lo que dijo el agente (tipo de error y mensaje), sin gastar ningún modelo, para que
// el chat, el registro de la tarea y «Te necesita» digan qué pasó y qué hacer. Los textos son claves de i18n.

export type FailureKind = 'auth' | 'quota' | 'missing' | 'offline' | 'failed' | 'cancelled'

export interface FailureDiagnosis {
  /** Qué lo causó, en una frase. */
  why: string
  /** Cómo se arregla (o «no hay que hacer nada»), en una frase. */
  fix: string
}

const SLOW = /tardaba demasiado|dej[oó] de responder|sin salida durante|sin dar se[ñn]ales|stalled|no output/i
const CONTEXT = /context (?:length|window)|too long|maximum context|prompt is too long|token limit|demasiado largo/i
// La caja de arena del propio agente no arranca (bwrap de Codex en Docker / kywai Cloud): no es un permiso que dé el
// usuario ni se arregla conectando un equipo. Va antes que PERMISSION, que también casa con «Permission denied».
const SANDBOX = /\bbwrap\b|bubblewrap|create (?:a )?new namespace|setting up uid map|landlock/i
const PERMISSION = /permission denied|not permitted|EACCES|EPERM|operation not allowed|permiso denegado|sin permiso/i
const TRANSIENT = /\b(?:429|500|502|503|504|529)\b|overloaded|high demand|temporarily unavailable|service unavailable|try again later|server is busy|saturad[oa]/i
const NETWORK = /ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|socket hang up|fetch failed|network|sin conexi[oó]n/i
const RATE = /rate limit|usage limit|quota|cuota|l[ií]mite de uso/i
// El modelo del agente ya no existe en su proveedor (ver MODEL_GONE_RE en agents/generic.ts). Va antes que AUTH.
const MODEL_GONE = /ya no existe en su proveedor|NotFoundError|Not found for account|No endpoints found/i
const AUTH = /unauthori[sz]ed|\b401\b|invalid api key|not logged in|login required|sesi[oó]n caducada|clave no v[aá]lida/i

export function failureDiagnosis(kind: FailureKind | undefined, message: string | undefined): FailureDiagnosis {
  const m = message ?? ''
  if (kind === 'quota' || (kind !== 'auth' && RATE.test(m)))
    return { why: 'Se quedó sin cuota en su cuenta.', fix: 'Se renueva sola en unas horas (mírala con /usage); mientras, el trabajo va a otros agentes.' }
  if (MODEL_GONE.test(m))
    return { why: 'Su modelo ya no existe en el proveedor (error 404).', fix: 'Elige otro modelo en ⚙ → Ajustes → Configurar agentes; mientras, kywai no le da trabajo.' }
  if (kind === 'auth' || AUTH.test(m))
    return { why: 'Su sesión o su clave ya no vale (caducó o se cerró).', fix: 'Vuelve a conectarlo en ⚙ → Ajustes → Configurar agentes, con el botón «Conectar».' }
  if (kind === 'missing') return { why: 'Su programa no está instalado en este equipo.', fix: 'Instálalo desde ⚙ → Ajustes → Configurar agentes, con el botón «Conectar».' }
  if (SANDBOX.test(m))
    return {
      why: 'La caja de arena del agente no arranca en este equipo o contenedor (no es un fallo de la tarea).',
      fix: 'No hay que activar nada: kywai lo repite solo con otra caja de arena y, si no sirve, la revisa o la hace otro agente.'
    }
  if (SLOW.test(m))
    return {
      why: 'Se quedó atascado: llevaba mucho rato sin dar señales.',
      fix: 'Si le pasa a menudo, mira si el equipo le enseña un aviso de permisos (macOS) o dale tareas más cortas.'
    }
  if (CONTEXT.test(m)) return { why: 'El encargo era demasiado largo para su modelo.', fix: 'Pide la tarea en partes más pequeñas o dásela a un agente con más contexto.' }
  if (PERMISSION.test(m))
    return { why: 'Le faltó un permiso para hacer algo en el equipo.', fix: 'Elige «Preguntarme antes» o «Acceso completo» en ⚙ → Ajustes → Permisos de los agentes.' }
  if (TRANSIENT.test(m)) return { why: 'Su servicio estaba saturado (es pasajero).', fix: 'No hay que hacer nada: suele arreglarse solo en unos minutos.' }
  if (kind === 'offline' || NETWORK.test(m)) return { why: 'Se cortó la conexión con su servicio.', fix: 'Comprueba la conexión a internet del equipo; kywai lo vuelve a intentar.' }
  return {
    why: 'El agente dio un error al hacerla.',
    fix: 'Mira los pasos de la tarea para ver dónde se paró; si le pasa a menudo con este tipo de tareas, kywai le dará menos.'
  }
}
