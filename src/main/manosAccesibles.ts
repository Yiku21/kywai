// El equipo conserva las referencias nativas. El espacio solo recibe una vista acotada sin valores de campos.
import { randomUUID } from 'node:crypto'
import { callAd, adNotifySupported } from './agentDesktop'
import { screenCursor, screenMark } from './pantallaEncima'
import { invokeButton, prepareButtons, startButtonWorker, stopButtonWorker } from './manosWindows'
import { psRun } from './powershellCaliente'
import { normalize } from './manosLibresRapido'

export type Control = { id: number; role: string; name: string; group: number; parent: string; selected: boolean; checked?: boolean; focused?: boolean }
export type View = { token: string; app: string; mail?: boolean; page?: string; dom?: { tab: number; device: string }; controls: Control[] }
type Element = Control & { ref: string; x: number; y: number }
type Native = { id: string; pid: number; title: string; app_name: string; process_instance?: string; is_focused: boolean; minimized: boolean }
type RecordValue = Record<string, unknown>

export const isTextRole = (role: string): boolean => /^(textfield|textbox|edit|textarea|searchfield|searchbox|entry)$/.test(role)
export const isListRole = (role: string): boolean => /^(combobox|popupbutton|select|listbox|dropdown)$/.test(role)
export const isCheckRole = (role: string): boolean => /^(checkbox|switch|togglebutton)$/.test(role)

export function controlsOf(tree: unknown): Element[] {
  const controls: Element[] = []
  let seq = 0
  function visit(raw: unknown, group: number, parent: string, depth: number): void {
    if (!raw || typeof raw !== 'object' || depth > 40 || controls.length >= 180) return
    const n = raw as RecordValue
    const role = String(n.role ?? '')
      .toLowerCase()
      .replace(/^(ax|controltype\.)/, '')
    const states = (Array.isArray(n.states) ? n.states : []).map((x) => String(x).toLowerCase())
    const document = /^(document|webarea|rootwebarea)$/.test(role)
    if (
      // Chromium marca el documento como de solo lectura incluso si contiene botones utilizables.
      (states.includes('readonly') && !document) ||
      states.some((x) => /^(disabled|hidden|offscreen|protected|password|secure)$/.test(x)) ||
      /password|secure/.test(role) ||
      n.is_password ||
      n.protected
    )
      return
    const name = typeof n.name === 'string' ? n.name.replace(/\s+/g, ' ').trim().slice(0, 96) : ''
    const box = n.bounds as RecordValue | undefined
    const x = Number(box?.x) + Number(box?.width) / 2
    const y = Number(box?.y) + Number(box?.height) / 2
    const row = /^(row|listitem|dataitem|treeitem)$/.test(role)
    const tab = /^(tab|tabitem)$/.test(role)
    const container = /^(list|table|grid|tree|datagrid|tabgroup|tablist)$/.test(role)
    const id = ++seq
    const field = isTextRole(role) || isListRole(role)
    if (
      typeof n.ref_id === 'string' &&
      name &&
      (tab || row || field || /^(button|menubutton|link|menuitem|checkbox|radiobutton|switch|togglebutton|cell|hyperlink)$/.test(role)) &&
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number(box?.width) > 0 &&
      Number(box?.height) > 0
    ) {
      // De un campo solo sale su nombre: nunca lo que tiene escrito.
      const c: Element = { id, role, name, parent, selected: states.includes('selected'), group, ref: n.ref_id, x: Math.round(x), y: Math.round(y) }
      if (isCheckRole(role)) c.checked = states.includes('checked') || states.includes('on')
      if (field && states.includes('focused')) c.focused = true
      controls.push(c)
    }
    // Las opciones de un desplegable y el texto de un campo no se listan.
    if (field) return
    if (Array.isArray(n.children))
      for (const child of n.children) {
        visit(child, container ? id : group, tab ? name : parent, depth + 1)
      }
  }
  visit(tree, 0, '', 0)
  return controls
}

const snapshots = new Map<string, { win: Native; elements: Element[]; at: number; browser: boolean }>()
async function foreground(): Promise<Native | undefined> {
  if (process.platform === 'win32') {
    const raw = await psRun('foco').catch(() => '')
    if (raw) return JSON.parse(raw) as Native
  }
  const r = await callAd('list_windows', {}, 1500)
  return r.ok && Array.isArray(r.data) ? (r.data as Native[]).find((w) => w.is_focused && !w.minimized) : undefined
}
export function sameWindow(a: Native, b: Native | undefined): boolean {
  return !!b && b.is_focused && !b.minimized && a.id === b.id && a.pid === b.pid && a.title === b.title && a.process_instance === b.process_instance
}
export function clearControls(): void {
  snapshots.clear()
  stopButtonWorker()
}

// Solo el puente interno admite estas operaciones. La app comprueba de nuevo el foco antes de entregar la entrada.
export async function nativeControls(args: RecordValue, check: () => void, beforeClick?: () => void): Promise<string> {
  if (!adNotifySupported()) {
    if (args.op === 'leer') return ''
    throw new Error('Control no disponible')
  }
  for (const [key, s] of snapshots) if (Date.now() - s.at > 15_000) snapshots.delete(key)
  const win = await foreground()
  if (args.op === 'leer') {
    if (!win) return ''
    const browser = /chrome|brave|msedge|chromium/i.test(win.app_name)
    if (browser && process.platform === 'win32') startButtonWorker()
    const result = await callAd('snapshot', { window_id: win.id, max_depth: 30, compact: true, include_bounds: true }, 3500)
    if (!result.ok || !result.data?.tree) return ''
    check()
    const elements = controlsOf(result.data.tree)
    const token = randomUUID()
    if (snapshots.size >= 6) snapshots.delete(snapshots.keys().next().value!)
    // En navegadores, las primeras posiciones suelen pertenecer a la barra. Resuelve solo el botón elegido.
    if (!browser) void prepareButtons(win, token, elements).catch(() => {})
    snapshots.set(token, { win, elements, at: Date.now(), browser })
    const controls = elements.map(({ ref: _r, x: _x, y: _y, ...c }) => c)
    const page = browser
      ? win.title.replace(/ (?:-|–) (?:Google Chrome|Brave|Microsoft Edge|Chromium).*$/i, '').slice(0, 80)
      : undefined
    return JSON.stringify({ token, app: win.app_name, page, mail: !!page && /\b(?:recibidos|inbox|boîte de réception|caixa de entrada)\b.*\bgmail\b/i.test(page), controls })
  }
  const token = String(args.token)
  const cached = snapshots.get(token)
  if (!cached || !sameWindow(cached.win, win)) throw new Error('La ventana ha cambiado. Vuelve a mirar.')
  check()
  if (args.op === 'numeros') {
    const ids = Array.isArray(args.ids) ? args.ids.slice(0, 20) : []
    await Promise.all(
      ids.map(async (id, i) => {
        const item = cached.elements.find((c) => c.id === id)
        if (item) await screenMark({ forma: 'paso', numero: i + 1, x: item.x, y: item.y, texto: item.name.slice(0, 32) })
      })
    )
    return 'ok'
  }
  const item = cached.elements.find((c) => c.id === args.id)
  if (args.op === 'escribir' && item && (isTextRole(item.role) || isListRole(item.role))) {
    const value = typeof args.texto === 'string' ? args.texto.replace(/[\r\n]+/g, ' ').slice(0, 500) : ''
    if (!value.trim()) throw new Error('No hay nada que escribir.')
    snapshots.delete(token)
    screenCursor({ x: item.x, y: item.y, accion: 'escribir', texto: item.name.slice(0, 48) })
    check()
    beforeClick?.()
    // Un desplegable se elige por el nombre de la opción; un campo se sustituye entero, sin teclear letra a letra.
    const result = isListRole(item.role) ? await callAd('select', { ref_id: item.ref, value }, 3000) : await callAd('set_value', { ref_id: item.ref, value }, 3000)
    if (!result.ok) throw new Error(isListRole(item.role) ? 'Esa opción no está en la lista.' : 'El campo ya no está disponible. Vuelve a mirar.')
    return 'ok'
  }
  if (args.op !== 'pulsar' || !item) throw new Error('No he encontrado ese control.')
  snapshots.delete(token)
  if (cached.browser && process.platform === 'win32' && item.role === 'button') {
    await prepareButtons(cached.win, token, [item])
    if (!sameWindow(cached.win, await foreground())) throw new Error('La ventana ha cambiado. Vuelve a mirar.')
    check()
  }
  screenCursor({ x: item.x, y: item.y, accion: 'clic', texto: item.name.slice(0, 48) })
  check()
  beforeClick?.()
  const native = invokeButton(token, item.id)
  if (native) {
    if ((await native) !== 'ok') throw new Error('El botón ya no está disponible.')
    return 'ok'
  }
  const result = await callAd('click', { ref_id: item.ref }, 3000)
  if (!result.ok) throw new Error('El control ya no está disponible. Vuelve a mirar.')
  return 'ok'
}

export type Intent =
  | { kind: 'row'; index: number }
  | { kind: 'relative'; delta: number }
  | { kind: 'name'; name: string; recovered?: boolean }
  | { kind: 'close'; name: string }
  | { kind: 'fill'; field: string; value: string; how: 'type' | 'choose' | 'auto' }
  | { kind: 'check'; field: string; on: boolean }

const FIELD_WORDS = '(?:(?:el|la)\\s+)?(?:(?:campo|casilla|cuadro|caja|apartado|desplegable|lista|menu|menú|selector)(?:\\s+de(?:\\s+texto)?)?\\s+)?(?:(?:de|del)\\s+)?'
/** Escribir en un campo o elegir en un desplegable. El texto se guarda tal cual se dijo (mayúsculas y acentos). */
export function fieldIntent(text: string): Intent | null {
  const raw = text.trim().replace(/[.!¡¿?]+$/u, '').replace(/^(?:oye|vale|venga|por favor)[, ]+/iu, '')
  const unquote = (v: string) => v.trim().replace(/^["«“'](.*)["»”']$/u, '$1').trim()
  const fieldName = (v: string) => normalize(v).replace(/^(?:el|la|los|las) /, '')
  const fill = raw.match(new RegExp('^(escribe|escríbeme|escribeme|teclea|pon|elige|escoge|selecciona)\\s+(.+)\\s+en\\s+' + FIELD_WORDS + '(.{1,60})$', 'iu'))
  if (fill) {
    const verb = normalize(fill[1])
    const value = unquote(fill[2])
    const field = fieldName(fill[3])
    if (value && field && value.length <= 500) return { kind: 'fill', field, value, how: /^(elige|escoge|selecciona)$/.test(verb) ? 'choose' : verb === 'pon' ? 'auto' : 'type' }
  }
  const fillWith = raw.match(new RegExp('^rellena\\s+' + FIELD_WORDS + '(.{1,60}?)\\s+con\\s+(.+)$', 'iu'))
  if (fillWith && unquote(fillWith[2])) return { kind: 'fill', field: fieldName(fillWith[1]), value: unquote(fillWith[2]), how: 'auto' }
  const bare = raw.match(/^(?:escribe|escríbeme|escribeme|teclea)\s+(.{1,500})$/iu)
  if (bare && unquote(bare[1])) return { kind: 'fill', field: '', value: unquote(bare[1]), how: 'type' }
  const t = normalize(raw)
  const tick = t.match(/^(marca|activa|desmarca|desactiva|quita) (?:(?:la|el) )?(?:(?:casilla|opcion|interruptor|check)(?: de)? )?(.{1,60})$/)
  if (tick && tick[2] !== 'todo') return { kind: 'check', field: tick[2].replace(/^(?:el|la) /, ''), on: /^(marca|activa)$/.test(tick[1]) }
  return null
}

/** El campo, desplegable o casilla al que se refiere la orden; undefined si no es inequívoco. */
export function selectField(v: View, q: Extract<Intent, { kind: 'fill' } | { kind: 'check' }>): Control | undefined {
  const fits = (c: Control): boolean =>
    q.kind === 'check' ? isCheckRole(c.role) : q.how === 'type' ? isTextRole(c.role) : q.how === 'choose' ? isListRole(c.role) : isTextRole(c.role) || isListRole(c.role)
  const cs = v.controls.filter(fits)
  const unique = (list: Control[]) => (list.length === 1 ? list[0] : undefined)
  if (!q.field) return unique(cs.filter((c) => c.focused)) ?? unique(cs)
  const name = (c: Control) => normalize(c.name)
  return (
    unique(cs.filter((c) => name(c) === q.field)) ??
    unique(cs.filter((c) => name(c).startsWith(q.field))) ??
    unique(cs.filter((c) => name(c).includes(q.field)))
  )
}

export function controlIntent(text: string): Intent | null {
  const field = fieldIntent(text)
  if (field) return field
  const t = normalize(text)
  const move = t.match(/^(?:no )?(?:el|la)(?: de)? (abajo|arriba|siguiente|anterior)$/)
  if (move) return { kind: 'relative', delta: /abajo|siguiente/.test(move[1]) ? 1 : -1 }
  const row = t.match(
    /^(?:abre |pulsa |selecciona )?(?:el |la )?(primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa])(?: (?:correo|mensaje|fila|elemento|resultado)(?: de la bandeja(?: de entrada)?)?)?$/
  )
  if (row) return { kind: 'row', index: ['pri', 'seg', 'ter', 'cua', 'qui'].indexOf(row[1].slice(0, 3)) }
  const close = t.match(/^(?:(?:pulsa|toca|dale a|clic en) (?:la )?(?:x|equis) (?:de|para cerrar)|cierra) (?:la |esta )?pestana(?: (.+))?$/)
  if (close) return { kind: 'close', name: close[1] ?? '' }
  // Solo se repara el verbo de una orden completa, nunca el dictado, las teclas ni una confirmación.
  const verb = /^(?:pulsa|toca|(?:haz )?click? en|dale a|selecciona) /
  const recovered = !verb.test(t)
  const prefix = recovered ? /^(?:pursa|puesa|pusa|seleccion a|(?:has|as) click? en|athclica en|usa(?= (?:el |la )?(?:boton|enlace|opcion) )) / : verb
  if (!prefix.test(t)) return null
  const name = t.replace(prefix, '')
    .replace(/^(?:en|al) (?=(?:el |la )?(?:boton|enlace|opcion) )/, '')
    .replace(/^(?:el |la )?(?:boton |enlace |opcion )?/, '')
  if (!name || name.length > 75) return null
  return recovered ? { kind: 'name', name, recovered: true } : { kind: 'name', name }
}
export type Anchor = { app: string; name: string; role: string; group: number; siblings: string[] }
export function siblings(v: View, c: Control): Control[] {
  return v.controls.filter((x) => x.group === c.group && x.role === c.role)
}
export function anchorOf(v: View, c: Control): Anchor {
  return { app: v.app, name: c.name, role: c.role, group: c.group, siblings: siblings(v, c).map((x) => x.name) }
}
export function selectControl(v: View, q: Intent, previous?: Anchor): Control | undefined {
  const unique = (cs: Control[]) => (cs.length === 1 ? cs[0] : undefined)
  const cs = v.controls
  if (q.kind === 'relative') {
    if (!previous || v.app !== previous.app) return
    const c = unique(cs.filter((x) => x.name === previous.name && x.role === previous.role && x.group === previous.group))
    if (!c) return
    const list = siblings(v, c)
    if (JSON.stringify(list.map((x) => x.name)) !== JSON.stringify(previous.siblings)) return
    return list[list.indexOf(c) + q.delta]
  }
  if (q.kind === 'row') {
    for (const role of ['row', 'listitem', 'dataitem', 'treeitem']) {
      const rows = cs.filter((c) => c.role === role)
      if (rows.length) return new Set(rows.map((r) => r.group)).size === 1 ? rows[q.index] : undefined
    }
    return
  }
  if (q.kind === 'close') {
    const tab = unique(cs.filter((c) => /^tab(item)?$/.test(c.role) && (q.name ? normalize(c.name).includes(q.name) : c.selected)))
    return tab && unique(cs.filter((c) => c.parent === tab.name && /^(cerrar|close)( (tab|pestana))?$/.test(normalize(c.name))))
  }
  if (q.kind === 'fill' || q.kind === 'check') return selectField(v, q)
  return unique(matchingNames(cs, q))
}

/** Devolver también los empates para que la sesión no intente resolverlos a ciegas. */
export function matchingNames(cs: Control[], q: Extract<Intent, { kind: 'name' }>): Control[] {
  const exact = cs.filter((c) => normalize(c.name) === q.name)
  if (exact.length) return exact
  // «Botón de ayuda», «con figuración», «bista previa». Exigir el nombre completo y único.
  // No se elige la palabra más parecida ni se usa la primera de dos coincidencias.
  const label = q.name.replace(/^(?:de|del|a|en) /, '')
  const sound = (s: string) => s.replace(/ del /g, ' de ').replace(/ /g, '').replace(/v/g, 'b')
  const key = sound(label)
  const same = cs.filter((c) => {
    const name = normalize(c.name)
    return name === label || (key.length >= 6 && sound(name) === key)
  })
  if (same.length || q.recovered) return same
  return cs.filter((c) => normalize(c.name).startsWith(q.name + ' '))
}
