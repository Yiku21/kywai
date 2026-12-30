// El permiso del micrófono en la app de escritorio, explicado para quien no sabe de ordenadores (21 dic 2026: «al
// instalar la app en Mac o Windows tiene que pedirte los permisos y guiarte paso a paso»). Lo usan el paso «Permisos»
// de la primera vez (ui/setup/FirstAgent.tsx) y «Hablar con kywai» cuando el micrófono no se abre (ui/left/LiveVoice.tsx).
import type { LoginPlatform } from './loginGuide'

/** El ajuste del sistema que se abre con «Abrir Ajustes del micrófono». */
export type PrivacyPane = 'microphone' | 'camera'

/** Frase (en español; la interfaz la traduce con t()) que sale cuando el sistema no deja usar el micrófono. */
export const MIC_DENIED = 'kywai no tiene permiso para usar el micrófono.'

/** Frase cuando no hay ningún micrófono conectado. */
export const MIC_MISSING = 'No hay ningún micrófono conectado. Conecta uno (o unos auriculares con micrófono) y vuelve a probar.'

/**
 * ¿Es un «no» del sistema al micrófono? WebKit (Mac): «The request is not allowed by the user agent or the platform in
 * the current context, possibly because the user denied permission.»; WebView2/Chrome (Windows): «Permission denied» o
 * «Permission dismissed»; y el nombre NotAllowedError. No confunde el PERMISSION_DENIED de una clave de Gemini.
 */
export function isMicDenied(raw: string | null | undefined): boolean {
  const r = raw ?? ''
  if (r === MIC_DENIED) return true
  return /NotAllowedError|not allowed by the user agent|user denied permission|^Permission (denied|dismissed)\b/i.test(r.trim())
}

/** ¿No hay ningún micrófono conectado? (NotFoundError / «Requested device not found»). */
export function isMicMissing(raw: string | null | undefined): boolean {
  return /NotFoundError|Requested device not found|no (audio input|microphone)/i.test(raw ?? '')
}

/** Qué le pasa al micrófono según el fallo al abrirlo: negado, sin conectar o null (es otra cosa). Vale para cualquier navegador. */
export function micProblem(e: unknown): 'denied' | 'missing' | null {
  const { name = '', message = '' } = (e ?? {}) as { name?: string; message?: string }
  if (name === 'NotAllowedError' || name === 'SecurityError' || isMicDenied(message)) return 'denied'
  if (name === 'NotFoundError' || isMicMissing(message)) return 'missing'
  return null
}

/**
 * Los pasos para dar el permiso, en el orden en que se hacen, en español (la interfaz los traduce con t()). El primero
 * siempre es el botón de la misma tarjeta, que abre el ajuste justo.
 */
export function micSteps(p: LoginPlatform): string[] {
  if (p === 'mac')
    return [
      'Pulsa «Abrir Ajustes del micrófono». Se abre Ajustes del Sistema → Privacidad y seguridad → Micrófono.',
      'Busca «kywai» en la lista y activa su interruptor (se pone azul). Si el Mac te pide tu contraseña o Touch ID, ponla.',
      'Si el interruptor ya estaba activado, apágalo y vuelve a encenderlo: tras una actualización, el Mac puede haber dejado de reconocer el permiso.',
      'Si el Mac dice que hay que salir de kywai, pulsa «Salir y volver a abrir».',
      'Si kywai no sale en la lista, cierra kywai del todo (⌘ Comando + Q) y ábrelo de nuevo. Al probar el micrófono, el Mac te preguntará: pulsa «Permitir».',
      'Vuelve aquí y pulsa «Probar otra vez».'
    ]
  if (p === 'win')
    return [
      'Pulsa «Abrir Ajustes del micrófono». Se abre Configuración → Privacidad y seguridad → Micrófono.',
      'Activa «Acceso al micrófono».',
      'Más abajo, activa también «Permitir que las aplicaciones de escritorio accedan al micrófono».',
      'Si Windows te pregunta si kywai puede usar el micrófono, pulsa «Permitir».',
      'Vuelve aquí y pulsa «Probar otra vez».'
    ]
  return [
    'Abre la configuración de sonido de tu sistema y comprueba que el micrófono está conectado y no está en silencio.',
    'Vuelve aquí y pulsa «Probar otra vez».'
  ]
}

/** Lo que se ejecuta para abrir el ajuste de privacidad de cada sistema (sin nada que venga de fuera: solo esta tabla). */
export function privacyPaneCommand(platform: string, pane: PrivacyPane): { cmd: string; args: string[] } | null {
  if (platform === 'darwin')
    return { cmd: 'open', args: [`x-apple.systempreferences:com.apple.preference.security?Privacy_${pane === 'camera' ? 'Camera' : 'Microphone'}`] }
  if (platform === 'win32') return { cmd: 'explorer.exe', args: [`ms-settings:privacy-${pane === 'camera' ? 'webcam' : 'microphone'}`] }
  return null
}
