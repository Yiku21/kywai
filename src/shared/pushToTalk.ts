// «Pulsar para hablar» en «Hablar con kywai»: kywai solo te oye mientras mantienes una tecla (o una combinación).
// Aquí está lo que comparten la interfaz y el motor: el formato de la tecla (p. ej.
// «Control+Shift+K» o «F8»), cómo se saca de una pulsación del teclado y cómo se compara con otra.

/** Cómo te escucha la voz en directo: micrófono abierto (sabe sola cuándo terminas) o solo mientras pulsas la tecla. */
export type LiveListenMode = 'open' | 'ptt'

export function liveListenMode(v: unknown): LiveListenMode {
  return v === 'ptt' ? 'ptt' : 'open'
}

/** La tecla por defecto: F8, que casi ninguna aplicación usa y se pulsa con una mano. */
export const DEFAULT_PTT_KEY = 'F8'

/** Sin hablar ni pulsar, la conexión con la voz se pone en pausa a los 15 s (ese rato no gasta minutos). */
export const PTT_IDLE_MS = 15_000

export interface PttAccel {
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
  /** La tecla principal, con su nombre en inglés: «K», «5», «F8», «Space», «Home»… */
  key: string
}

/** Teclas que valen solas (sin Ctrl, Alt…): las de función y unas pocas que no escriben nada. */
const ALONE = /^(F([1-9]|1\d|2[0-4])|Insert|Home|End|PageUp|PageDown|Pause|ScrollLock)$/

/** Teclas principales que se aceptan. Una letra, una cifra o el espacio solo valen con Ctrl, Alt, Mayús o ⌘. */
const KEYS = /^([A-Z]|[0-9]|F([1-9]|1\d|2[0-4])|Space|Insert|Home|End|PageUp|PageDown|Pause|ScrollLock|Up|Down|Left|Right)$/

/** El nombre de la tecla, a partir de `KeyboardEvent.code` (no depende de la distribución del teclado). */
export function keyFromCode(code: string): string | null {
  let m = /^Key([A-Z])$/.exec(code)
  if (m) return m[1]
  m = /^Digit([0-9])$/.exec(code)
  if (m) return m[1]
  if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code
  const named: Record<string, string> = {
    Space: 'Space',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    Pause: 'Pause',
    ScrollLock: 'ScrollLock',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right'
  }
  return named[code] ?? null
}

/** Lee una tecla guardada («Control+Shift+K»). null si no se entiende o no vale para hablar (una letra sola). */
export function parsePttKey(value: string | null | undefined): PttAccel | null {
  const parts = (value ?? '').split('+').map((p) => p.trim()).filter(Boolean)
  if (!parts.length) return null
  const a: PttAccel = { ctrl: false, alt: false, shift: false, meta: false, key: '' }
  for (const p of parts) {
    const low = p.toLowerCase()
    if (low === 'control' || low === 'ctrl' || low === 'commandorcontrol' || low === 'cmdorctrl') a.ctrl = true
    else if (low === 'alt' || low === 'option') a.alt = true
    else if (low === 'shift') a.shift = true
    else if (low === 'super' || low === 'meta' || low === 'command' || low === 'cmd') a.meta = true
    else if (a.key) return null
    else a.key = p.length === 1 ? p.toUpperCase() : p
  }
  if (!KEYS.test(a.key)) return null
  if (!a.ctrl && !a.alt && !a.shift && !a.meta && !ALONE.test(a.key)) return null
  return a
}

/** La tecla en el formato de Electron, siempre en el mismo orden (para guardarla y compararla). */
export function formatPttKey(a: PttAccel): string {
  return [a.ctrl && 'Control', a.alt && 'Alt', a.shift && 'Shift', a.meta && 'Super', a.key].filter(Boolean).join('+')
}

/** La tecla que se usa: la guardada si vale; si no, F8. */
export function pttKey(value: string | null | undefined): string {
  const a = parsePttKey(value)
  return a ? formatPttKey(a) : DEFAULT_PTT_KEY
}

export interface KeyLike {
  code: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

/**
 * La tecla que has pulsado al elegirla en Ajustes. null mientras solo hay Ctrl, Alt… (se espera a la tecla principal)
 * o si no vale para hablar (una letra sola escribiría en el chat).
 */
export function pttKeyFromEvent(e: KeyLike): string | null {
  const key = keyFromCode(e.code)
  if (!key) return null
  const a = parsePttKey(formatPttKey({ ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey, key }))
  return a ? formatPttKey(a) : null
}

/** Esta pulsación es la tecla de hablar (con exactamente esos Ctrl, Alt, Mayús y ⌘). */
export function isPttDown(e: KeyLike, accel: string): boolean {
  const a = parsePttKey(accel)
  if (!a) return false
  return keyFromCode(e.code) === a.key && e.ctrlKey === a.ctrl && e.altKey === a.alt && e.shiftKey === a.shift && e.metaKey === a.meta
}

/** Al soltar la tecla principal o cualquiera de las de la combinación, dejas de hablar. */
export function isPttUp(code: string, accel: string): boolean {
  const a = parsePttKey(accel)
  if (!a) return false
  if (keyFromCode(code) === a.key) return true
  if (a.ctrl && /^Control(Left|Right)$/.test(code)) return true
  if (a.alt && /^Alt(Left|Right)$/.test(code)) return true
  if (a.shift && /^Shift(Left|Right)$/.test(code)) return true
  if (a.meta && /^(Meta|OS)(Left|Right)$/.test(code)) return true
  return false
}

/** Cómo se enseña la tecla: «Ctrl + Mayús + K» (en el Mac «⌃ ⇧ K»). `names` traduce Mayús y Espacio. */
export function pttKeyLabel(accel: string, mac: boolean, names: { shift: string; space: string } = { shift: 'Shift', space: 'Space' }): string {
  const a = parsePttKey(accel)
  if (!a) return accel
  const key = a.key === 'Space' ? names.space : a.key
  if (mac) return [a.ctrl && '⌃', a.alt && '⌥', a.shift && '⇧', a.meta && '⌘', key].filter(Boolean).join(' ')
  return [a.ctrl && 'Ctrl', a.alt && 'Alt', a.shift && names.shift, a.meta && 'Win', key].filter(Boolean).join(' + ')
}

/** Lo que el motor dice que puede hacer con la tecla con kywai en segundo plano. */
export interface PttWatchStatus {
  /**
   * - hold: mantener la tecla también fuera de kywai.
   * - toggle: fuera de kywai, una pulsación abre el micro y otra envía (no se pudo ver cuándo sueltas).
   * - off: fuera de kywai la tecla no hace nada (solo con kywai delante).
   */
  mode: 'hold' | 'toggle' | 'off'
  /** Por qué no es «hold»: falta el permiso de Accesibilidad (Mac), no cargó la pieza, Wayland, o la tecla está cogida. */
  reason?: 'accesibilidad' | 'sin-pieza' | 'wayland' | 'ocupada' | 'tecla'
}
