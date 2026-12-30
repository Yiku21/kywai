// La extensión de kywai para el navegador (carpeta extension-navegador/): los agentes usan el Chrome o Edge de la
// persona con sus cuentas ya abiertas. Aquí, lo puro que comparten el motor y la extensión: los nombres de las
// herramientas y qué acciones piden permiso siempre. La extensión lleva su propia copia de estas reglas (no puede
// importar de aquí) y remoteBrowser.test.ts comprueba que las dos dicen lo mismo.

/** Las herramientas que ven los agentes cuando hay una extensión conectada y encendida. */
export const REMOTE_BROWSER_TOOL_NAMES = [
  'mi_navegador_pestanas',
  'mi_navegador_leer',
  'mi_navegador_captura',
  'mi_navegador_ir',
  'mi_navegador_atras',
  'mi_navegador_desplazar',
  'mi_navegador_clic',
  'mi_navegador_escribir',
  'mi_navegador_tecla'
] as const
export type RemoteBrowserTool = (typeof REMOTE_BROWSER_TOOL_NAMES)[number]

/** Las que solo miran o se mueven: sin preguntar (en una pestaña de un sitio que la persona ya permitió). */
export const REMOTE_BROWSER_READ_TOOLS: readonly RemoteBrowserTool[] = ['mi_navegador_pestanas', 'mi_navegador_leer', 'mi_navegador_captura', 'mi_navegador_ir', 'mi_navegador_atras', 'mi_navegador_desplazar']

export function isRemoteBrowserTool(name: unknown): name is RemoteBrowserTool {
  return typeof name === 'string' && (REMOTE_BROWSER_TOOL_NAMES as readonly string[]).includes(name)
}

/** Lo que suena a pagar, comprar, borrar, enviar o publicar: se pregunta siempre y la respuesta no se recuerda. */
const SENSITIVE_LABEL =
  /\b(pagar|pago|comprar|compra|pedir|realizar pedido|confirmar (?:pedido|compra|pago)|suscrib\w*|donar|transferi\w*|enviar dinero|borrar|eliminar|suprimir|vaciar|cerrar cuenta|dar de baja|cancelar (?:suscripci[oó]n|cuenta|pedido)|enviar|publicar|postear|tuitear|firmar|aceptar y continuar|pay|purchase|buy|checkout|place order|order now|subscribe|donate|transfer|send money|delete|remove|erase|close account|cancel (?:subscription|account|order)|send|post|publish|submit|sign)\b/i

export function sensitiveLabel(label: string): boolean {
  return SENSITIVE_LABEL.test(label.normalize('NFC'))
}

/** El sitio (anfitrión sin «www.») de una dirección http o https; '' si no lo es. */
export function hostOf(url: string): string {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.hostname.replace(/^www\./, '').toLowerCase() : ''
  } catch {
    return ''
  }
}
