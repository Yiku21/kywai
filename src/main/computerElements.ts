// «ordenador_elementos»: usar los programas de Windows y Linux SIN mover el ratón de la persona ni quitarle la ventana.
// Lee cada ventana como una lista de botones y campos con su referencia («@<snapshot_id>:eN») y pulsa o escribe en ellos
// con la accesibilidad del sistema (motor agent-desktop, agentDesktop.ts). Lo que solo se hace con el ratón
// (arrastrar, coordenadas, capturas) sigue en «ordenador_usar» (Cua Driver).
import { AD_ACTIONS, callAd, isAdAction, isAdReadAction, isAdRefAction, type AdAction, type AdEnvelope } from './agentDesktop'

export const ELEMENTS_TOOL_NAME = 'ordenador_elementos'

/** Qué hace cada acción, en una línea. */
export const AD_SUMMARY: Record<AdAction, string> = {
  list_apps: 'programas abiertos',
  list_windows: 'ventanas abiertas con su window_id ({app} para uno)',
  snapshot: 'lee una ventana: botones, campos y menús con su ref ({app} o {window_id}; {root: ref} para una sola zona)',
  find: 'busca elementos por {name}, {role} o {text} dentro de {app}',
  get: 'lee una propiedad de un elemento ({ref_id, property: text|value|title|bounds|role|states})',
  is: 'comprueba un estado ({ref_id, state: visible|enabled|checked|focused|expanded|selected})',
  wait: 'espera a que aparezca un elemento, un texto o una ventana ({app, text} o {element: ref} o {ms})',
  list_surfaces: 'ventanas, hojas y menús abiertos de un programa',
  click: 'pulsa un elemento ({ref_id})',
  right_click: 'abre el menú contextual de un elemento ({ref_id})',
  type: 'escribe en un campo, donde está el cursor ({ref_id, text})',
  set_value: 'pone el valor de un campo entero, sustituyendo lo que hubiera ({ref_id, value})',
  clear: 'vacía un campo ({ref_id})',
  select: 'elige una opción de una lista ({ref_id, value})',
  toggle: 'cambia una casilla o interruptor ({ref_id})',
  check: 'marca una casilla ({ref_id})',
  uncheck: 'desmarca una casilla ({ref_id})',
  expand: 'despliega un elemento ({ref_id})',
  collapse: 'pliega un elemento ({ref_id})',
  scroll_to: 'desplaza hasta que se vea un elemento ({ref_id})',
  press: 'pulsa una tecla o atajo en un programa sin traerlo al frente ({app, combo: "return"|"ctrl+s"…})',
  launch: 'abre un programa ({app})'
}

export const ELEMENTS_TOOL = {
  name: ELEMENTS_TOOL_NAME,
  description: [
    'Usa los programas del ordenador del usuario SIN mover su ratón ni quitarle la ventana (Windows y Linux): mientras él sigue trabajando, tú lees cada ventana como una lista de botones y campos y los pulsas o escribes en ellos. En Windows y Linux, úsala ANTES que ordenador_usar; ordenador_usar queda para lo que solo se hace con el ratón (arrastrar, coordenadas, capturas).',
    'Cómo: 1) snapshot({app:"Notas"}) (o list_windows y snapshot({window_id})): cada elemento sale en una línea con su ref «[@s…:eN] rol «nombre»». En ventanas grandes te llega primero un mapa: pide la zona con snapshot({app, root: ref}). 2) Actúa con esa ref exacta: click({ref_id}), type({ref_id, text}), set_value({ref_id, value})… 3) Vuelve a hacer snapshot para comprobar que salió bien. Las refs son de su snapshot: nunca un «e8» suelto.',
    'Nunca escribas contraseñas, códigos ni tarjetas: eso lo hace el usuario.',
    'Acciones: ' + AD_ACTIONS.map((a) => `${a} (${AD_SUMMARY[a as AdAction]})`).join('; ') + '.'
  ].join('\n'),
  inputSchema: {
    type: 'object',
    properties: {
      accion: { type: 'string', enum: [...AD_ACTIONS] },
      args: { type: 'object', description: 'Los argumentos de esa acción.', additionalProperties: true },
      motivo: { type: 'string', description: 'Para qué, en una frase (lo ve el usuario).' },
      equipo: {
        type: 'string',
        description: 'Solo en kywai cloud con varios equipos: en cuál hacerlo (su nombre, o «Windows», «Linux»), cuando el usuario lo nombra. Sin esto, en el equipo desde el que te escribe.'
      }
    },
    required: ['accion', 'motivo'],
    additionalProperties: false
  }
}

/** Un elemento visto en una instantánea: lo justo para nombrarlo, taparlo si es secreto y volver a encontrarlo. */
export interface SeenElement {
  role: string
  name: string
  /** Los nombres de sus contenedores, de fuera a dentro. */
  path: string[]
}

interface SeenSnapshot {
  args: Record<string, unknown>
  elements: Map<string, SeenElement>
}

/** Las últimas instantáneas (por snapshot_id). */
const seen = new Map<string, SeenSnapshot>()
const SEEN_MAX = 20

/** Recorre el árbol de una instantánea y apunta cada elemento con ref. */
export function collectElements(tree: unknown, out = new Map<string, SeenElement>(), path: string[] = [], depth = 0): Map<string, SeenElement> {
  if (!tree || typeof tree !== 'object' || depth > 60) return out
  const n = tree as { role?: unknown; name?: unknown; ref_id?: unknown; children?: unknown }
  const role = typeof n.role === 'string' ? n.role : ''
  const name = typeof n.name === 'string' ? n.name : ''
  if (typeof n.ref_id === 'string') out.set(n.ref_id, { role, name, path })
  if (Array.isArray(n.children)) {
    const next = name ? [...path, name] : path
    for (const c of n.children) collectElements(c, out, next, depth + 1)
  }
  return out
}

export function rememberSnapshot(data: Record<string, unknown> | undefined, args: Record<string, unknown>): void {
  const id = typeof data?.snapshot_id === 'string' ? data.snapshot_id : ''
  if (!id || !data) return
  seen.set(id, { args, elements: collectElements(data.tree) })
  while (seen.size > SEEN_MAX) seen.delete(seen.keys().next().value as string)
}

/** «@s123:e8» → { snapshot: 's123', ref } */
export function refParts(ref: unknown): { snapshot: string; ref: string } | null {
  const m = typeof ref === 'string' ? /^@([A-Za-z0-9_-]+):e\d+$/.exec(ref.trim()) : null
  return m ? { snapshot: m[1], ref: ref as string } : null
}

export function seenElement(ref: unknown): SeenElement | undefined {
  const p = refParts(ref)
  return p ? seen.get(p.snapshot)?.elements.get(p.ref) : undefined
}

const SECRET = /contrase|password|passwd|\bpin\b|clave|c[oó]digo|\bcode\b|cvv|cvc|tarjeta|card number|secret|token|2fa|otp/i

/** ¿Es un campo secreto? (entonces lo que se escribe no sale en la ventanita ni en el permiso). */
export function isSecretField(el: SeenElement | undefined): boolean {
  return !!el && (/password|secure|protected/i.test(el.role) || SECRET.test(el.name))
}

/** Cómo se le cuenta al usuario la acción (en el permiso y en la ventanita en vivo). */
export function elementsLabel(accion: string, args: Record<string, unknown>): string {
  const clip = (t: string, n: number): string => (t.length > n ? `${t.slice(0, n)}…` : t)
  const el = seenElement(args.ref_id)
  const target = el ? `«${clip(el.name || el.role, 60)}»` : typeof args.ref_id === 'string' ? `el elemento ${args.ref_id}` : ''
  const typed = (v: unknown): string => (isSecretField(el) ? '••••••' : clip(String(v ?? ''), 200))
  switch (accion) {
    case 'click':
      return `Pulsar ${target || 'un elemento'}`
    case 'right_click':
      return `Menú contextual de ${target || 'un elemento'}`
    case 'type':
      return `Escribir «${typed(args.text)}»${target ? ` en ${target}` : ''}`
    case 'set_value':
      return `Poner «${typed(args.value)}»${target ? ` en ${target}` : ''}`
    case 'clear':
      return `Vaciar ${target || 'un campo'}`
    case 'select':
      return `Elegir «${clip(String(args.value ?? ''), 80)}»${target ? ` en ${target}` : ''}`
    case 'toggle':
    case 'check':
    case 'uncheck':
      return `${accion === 'uncheck' ? 'Desmarcar' : accion === 'check' ? 'Marcar' : 'Cambiar'} ${target || 'una casilla'}`
    case 'expand':
    case 'collapse':
      return `${accion === 'expand' ? 'Desplegar' : 'Plegar'} ${target || 'un elemento'}`
    case 'scroll_to':
      return `Llevar a la vista ${target || 'un elemento'}`
    case 'press':
      return `Pulsar ${String(args.combo ?? '')}${args.app ? ` en ${String(args.app)}` : ''}`
    case 'launch':
      return `Abrir ${String(args.app ?? 'un programa')}`
    default:
      return isAdReadAction(accion) ? 'Mirar las ventanas' : accion
  }
}

/** Los argumentos con lo que pone kywai de serie (solo los elementos con los que se puede hacer algo, árbol compacto). */
export function withDefaults(accion: AdAction, args: Record<string, unknown>): Record<string, unknown> {
  if (accion === 'snapshot') return { interactive_only: true, compact: true, ...args }
  return args
}

/** El sobre de agent-desktop, en el texto que lee el agente. */
export function envelopeText(env: AdEnvelope, maxText = 60_000): string {
  if (!env.ok) throw new Error(errorText(env))
  const data = env.data ?? {}
  let text = typeof data.snapshot_id === 'string' && data.tree ? renderSnapshot(data) : isActionResult(data) ? actionText(data) : JSON.stringify(data)
  if (text.length > maxText) text = `${text.slice(0, maxText)}\n… (recortado: pide una zona con {root: ref} o busca con find)`
  return text
}

/** Estados que importan para decidir (el resto es ruido). */
const STATES = new Set(['focused', 'checked', 'selected', 'expanded', 'collapsed', 'disabled', 'pressed', 'modal', 'readonly', 'required', 'invalid'])

/**
 * La instantánea como líneas cortas en vez de JSON (gasta muchos menos tokens): una por elemento con ref o con nombre,
 * sangradas por nivel, y los grupos sin nombre ni ref no ocupan línea.
 *   [@s1:e3] button «OK»
 *   textfield «Nota» = «hola» (focused) [@s1:e1]
 */
export function renderSnapshot(data: Record<string, unknown>): string {
  const lines: string[] = []
  const walk = (node: unknown, depth: number): void => {
    if (!node || typeof node !== 'object' || lines.length > 4000) return
    const n = node as Record<string, unknown>
    const role = typeof n.role === 'string' ? n.role : ''
    const name = typeof n.name === 'string' ? n.name.replace(/\s+/g, ' ').slice(0, 120) : ''
    const ref = typeof n.ref_id === 'string' ? n.ref_id : ''
    const value = typeof n.value === 'string' && n.value ? ` = «${n.value.replace(/\s+/g, ' ').slice(0, 120)}»` : ''
    const states = Array.isArray(n.states) ? n.states.filter((x): x is string => typeof x === 'string' && STATES.has(x)) : []
    const more = typeof n.children_count === 'number' && !Array.isArray(n.children) ? ` (+${n.children_count} dentro)` : ''
    const shown = !!(ref || name || more)
    if (shown) lines.push(`${'  '.repeat(depth)}${ref ? `[${ref}] ` : ''}${role}${name ? ` «${name}»` : ''}${value}${states.length ? ` (${states.join(', ')})` : ''}${more}`)
    if (Array.isArray(n.children)) for (const c of n.children) walk(c, shown ? depth + 1 : depth)
  }
  walk(data.tree, 0)
  const win = (data.window && typeof data.window === 'object' ? data.window : {}) as Record<string, unknown>
  const head = [
    `Ventana «${String(win.title ?? data.app ?? '')}»${data.app ? ` de ${String(data.app)}` : ''}`,
    `snapshot ${String(data.snapshot_id)}`,
    `${typeof data.ref_count === 'number' ? data.ref_count : '?'} elementos`,
    ...(typeof win.id === 'string' ? [`window_id ${win.id}`] : []),
    ...(data.complete === false ? ['incompleta'] : [])
  ].join(' · ')
  return [head, ...lines].join('\n')
}

const isActionResult = (d: Record<string, unknown>): boolean => typeof d.action === 'string' && !!d.disposition && typeof d.disposition === 'object'

/** El resultado de pulsar o escribir, en una línea (sin los detalles internos del motor). */
export function actionText(d: Record<string, unknown>): string {
  const delivery = String((d.disposition as Record<string, unknown>).delivery ?? '')
  const post = (d.post_state && typeof d.post_state === 'object' ? d.post_state : {}) as Record<string, unknown>
  const value = typeof post.value === 'string' ? ` Ahora vale «${post.value.slice(0, 300)}».` : ''
  const ok = delivery === 'delivered_verified' ? 'Hecho y comprobado.' : delivery === 'delivered_unverified' ? 'Hecho (sin comprobar: haz snapshot si importa).' : `Hecho (${delivery || 'sin detalles'}).`
  return `${ok}${value}`
}

/** Más líneas que esto y la ventana se da primero como mapa (1.30.54). */
export const BIG_LINES = 150

/** El error, explicado para el agente (con lo que conviene hacer después). */
export function errorText(env: AdEnvelope): string {
  const e = env.error ?? {}
  const code = e.code ?? 'ACTION_FAILED'
  const hint: Record<string, string> = {
    STALE_REF: 'Esa ref ya no vale porque la ventana cambió: haz snapshot otra vez y usa la ref nueva.',
    SNAPSHOT_NOT_FOUND: 'Esa instantánea no existe: haz snapshot y usa una ref de su respuesta.',
    ELEMENT_NOT_FOUND: 'Ese elemento ya no está: haz snapshot otra vez.',
    AMBIGUOUS_TARGET: 'Hay varias ventanas que encajan: haz list_windows y pasa {window_id}.',
    APP_NOT_FOUND: 'Ese programa no está abierto: usa launch o list_apps.',
    WINDOW_NOT_FOUND: 'Esa ventana ya no está: haz list_windows.',
    POLICY_DENIED: 'Eso necesita mover el ratón de verdad: usa ordenador_usar para ese paso.',
    ACTION_NOT_SUPPORTED: 'Este programa o sistema no lo permite sin ratón: usa ordenador_usar para ese paso.',
    PERM_DENIED: 'El sistema no da acceso a la accesibilidad de ese programa.',
    PLATFORM_NOT_SUPPORTED: 'Este sistema o escritorio no lo permite (los avisos, en Linux, solo con GNOME): dilo en tu respuesta.',
    NOTIFICATION_NOT_FOUND: 'Ese aviso ya no está o cambió de número: vuelve a hacer list_notifications.',
    TIMEOUT: 'No respondió a tiempo: mira la ventana otra vez antes de seguir.'
  }
  const options = code === 'AMBIGUOUS_TARGET' && e.details ? ` Opciones: ${JSON.stringify(e.details).slice(0, 600)}.` : ''
  const retry = e.disposition?.retry === 'safe' ? ' Repetirlo es seguro.' : e.disposition?.delivery && e.disposition.delivery !== 'not_delivered' ? ' Puede que sí se hiciera: comprueba antes de repetir.' : ''
  return `${code}: ${(e.message ?? 'no se pudo').slice(0, 400)}. ${hint[code] ?? ''}${options}${retry}`.trim()
}

/** Errores tras los que el mismo botón puede seguir en la ventana con otra ref. */
const RECOVERABLE = new Set(['STALE_REF', 'ELEMENT_NOT_FOUND', 'WINDOW_NOT_FOUND'])

/**
 * El mismo elemento en una instantánea nueva: igual papel y nombre; si hay varios, el que tiene el mismo camino.
 * Solo si queda exactamente uno (si no, mejor que el agente mire).
 */
export function findSame(old: SeenElement, elements: Map<string, SeenElement>): string | null {
  if (!old.name) return null
  const same = [...elements].filter(([, e]) => e.role === old.role && e.name === old.name)
  if (same.length === 1) return same[0][0]
  const samePath = same.filter(([, e]) => e.path.join('\u0000') === old.path.join('\u0000'))
  return samePath.length === 1 ? samePath[0][0] : null
}

/**
 * Si la ventana cambió y la ref caducó, y el motor dice que repetir es seguro (no llegó a hacerse): kywai vuelve a leer
 * la ventana igual que antes, busca el mismo botón o campo y lo intenta UNA vez más con la ref nueva.
 */
async function retryStale(accion: AdAction, args: Record<string, unknown>, env: AdEnvelope): Promise<{ env: AdEnvelope; note: string } | null> {
  const e = env.error
  if (!isAdRefAction(accion) || !e?.code || !RECOVERABLE.has(e.code) || e.disposition?.retry !== 'safe') return null
  if (e.disposition.delivery && e.disposition.delivery !== 'not_delivered') return null
  const p = refParts(args.ref_id)
  const before = p ? seen.get(p.snapshot) : undefined
  const old = p ? before?.elements.get(p.ref) : undefined
  if (!before || !old) return null
  const snap = await callAd('snapshot', before.args)
  if (!snap.ok) return null
  rememberSnapshot(snap.data, before.args)
  const id = typeof snap.data?.snapshot_id === 'string' ? snap.data.snapshot_id : ''
  const ref = findSame(old, seen.get(id)?.elements ?? new Map())
  if (!ref) return null
  const again = await callAd(accion, { ...args, ref_id: ref })
  return { env: again, note: `(La ventana había cambiado: kywai la volvió a leer y lo hizo en el mismo «${old.name}», ahora ${ref}. Usa refs de ${id} a partir de aquí.)` }
}

/** Hace la acción en ESTE equipo (los permisos de kywai ya se pidieron). */
export async function runElements(accion: string, rawArgs: Record<string, unknown>): Promise<string> {
  if (!isAdAction(accion)) throw new Error(`Acción no válida: ${accion || '(vacía)'}. Usa una de: ${AD_ACTIONS.join(', ')}`)
  const args = withDefaults(accion, rawArgs)
  if (isAdRefAction(accion) && !refParts(args.ref_id)) throw new Error('Falta «ref_id» con una ref de un snapshot («@s…:eN»). Haz snapshot primero.')
  const env = await callAd(accion, args)
  if (!env.ok) {
    const retried = await retryStale(accion, args, env).catch(() => null)
    if (retried) return `${retried.note}\n${envelopeText(retried.env)}`
  }
  if (env.ok && accion === 'snapshot') {
    rememberSnapshot(env.data, args)
    // Ventana enorme (Slack, Excel, un navegador): en vez de miles de líneas, el mapa de sus zonas.
    if (!args.skeleton && !args.root && env.data && renderSnapshot(env.data).split('\n').length > BIG_LINES) {
      const map = await callAd('snapshot', { ...args, skeleton: true }).catch(() => null)
      if (map?.ok) {
        rememberSnapshot(map.data, args)
        return `Ventana grande (${String(env.data.ref_count ?? 'muchos')} elementos): te doy el mapa de sus zonas. Pide solo la que necesitas con snapshot({${args.app ? `app: "${String(args.app)}", ` : ''}root: "<ref de la zona>"}) o busca con find.\n${envelopeText(map)}`
      }
    }
  }
  return envelopeText(env)
}
