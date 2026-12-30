// Dictado con atajo global (idea de Handy, cjpais/Handy, MIT; reimplementado): con kywai abierto, el atajo empieza a
// grabar en cualquier aplicación; al pulsarlo otra vez, Whisper lo pasa a texto en el propio equipo y kywai lo pega
// donde estaba el cursor. El atajo lo registra la app de Tauri (src-tauri/src/atajos.rs); el texto vuelve aquí.

import { execFile } from 'node:child_process'
import { tr as t } from '@shared/i18n'
import { clipboard, Notification } from './sistema'

/** Cómo se pulsa «pegar» en la aplicación de delante. Sin herramienta para hacerlo (Linux sin xdotool), null. */
export function pasteCommand(platform: NodeJS.Platform, env: NodeJS.ProcessEnv = process.env): { cmd: string; args: string[] } | null {
  if (platform === 'darwin') return { cmd: 'osascript', args: ['-e', 'tell application "System Events" to keystroke "v" using command down'] }
  if (platform === 'win32') return { cmd: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command', "(New-Object -ComObject WScript.Shell).SendKeys('^v')"] }
  if (env.WAYLAND_DISPLAY) return { cmd: 'wtype', args: ['-M', 'ctrl', 'v', '-m', 'ctrl'] }
  if (env.DISPLAY) return { cmd: 'xdotool', args: ['key', '--clearmodifiers', 'ctrl+v'] }
  return null
}

function notify(body: string): void {
  try {
    if (Notification.isSupported()) new Notification({ title: t('Dictado de kywai'), body }).show()
  } catch {
    // Sin notificaciones no pasa nada: el dictado sigue.
  }
}

/** Pone el texto en el portapapeles, pulsa «pegar» y, al rato, deja el portapapeles como estaba. */
async function pasteText(text: string): Promise<void> {
  const before = clipboard.readText()
  clipboard.writeText(text)
  const how = pasteCommand(process.platform)
  const pasted = how
    ? await new Promise<boolean>((ok) => execFile(how.cmd, how.args, { timeout: 5000, windowsHide: true }, (err) => ok(!err)))
    : false
  if (!pasted) {
    // No se pudo pulsar «pegar» (en el Mac, falta el permiso de Accesibilidad): el texto se queda copiado.
    notify(t('Copiado: pégalo con Ctrl+V (⌘V en el Mac). Para que se pegue solo, da permiso de Accesibilidad a kywai.'))
    return
  }
  setTimeout(() => {
    if (clipboard.readText() === text) clipboard.writeText(before)
  }, 1500)
}

/**
 * Lo que vuelve de la ventana: el texto se pega en la aplicación de delante; si no hay texto, se avisa.
 * Llega por la API de la ventana (deskMethods).
 */
export async function dictationResult(r: unknown): Promise<void> {
  const o = (r && typeof r === 'object' ? r : {}) as { text?: unknown; error?: unknown }
  const text = typeof o.text === 'string' ? o.text.trim() : ''
  if (text) await pasteText(text)
  else notify(typeof o.error === 'string' && o.error ? o.error : t('No se entendió nada en la nota de voz'))
}
