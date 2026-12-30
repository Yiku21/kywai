import { describe, expect, it } from 'vitest'
import { MIC_DENIED, MIC_MISSING, isMicDenied, isMicMissing, micProblem, micSteps, privacyPaneCommand } from './micPermission'
import { friendlyLiveError } from './liveVoice'

describe('permiso del micrófono', () => {
  it('reconoce el «no» del Mac (WebKit) y de Windows (WebView2)', () => {
    expect(isMicDenied('The request is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.')).toBe(true)
    expect(isMicDenied('NotAllowedError: Permission denied')).toBe(true)
    expect(isMicDenied('Permission denied')).toBe(true)
    expect(isMicDenied('Permission dismissed')).toBe(true)
  })

  it('no confunde la clave rechazada de Gemini ni otros fallos', () => {
    expect(isMicDenied('PERMISSION_DENIED: API key not valid')).toBe(false)
    expect(isMicDenied('No se pudo conectar con Gemini Live')).toBe(false)
    expect(isMicMissing('NotFoundError: Requested device not found')).toBe(true)
  })

  it('la voz enseña una frase clara en vez del error del navegador', () => {
    expect(friendlyLiveError('The request is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.')).toBe(MIC_DENIED)
    expect(friendlyLiveError('Requested device not found')).toBe(MIC_MISSING)
    expect(friendlyLiveError('PERMISSION_DENIED')).toMatch(/clave/)
  })

  it('micProblem: por el nombre o por el mensaje, y null si es otra cosa', () => {
    expect(micProblem(Object.assign(new Error('x'), { name: 'NotAllowedError' }))).toBe('denied')
    expect(micProblem(new Error('Permission denied'))).toBe('denied')
    expect(micProblem(Object.assign(new Error('x'), { name: 'NotFoundError' }))).toBe('missing')
    expect(micProblem(new Error('Whisper no contestó'))).toBeNull()
    expect(micProblem(undefined)).toBeNull()
  })

  it('pasos de Mac y Windows empiezan por el botón que abre el ajuste', () => {
    expect(micSteps('mac')[0]).toMatch(/^Pulsa «Abrir Ajustes del micrófono»/)
    expect(micSteps('win')[0]).toMatch(/^Pulsa «Abrir Ajustes del micrófono»/)
    expect(micSteps('win').join(' ')).toMatch(/aplicaciones de escritorio/)
  })

  it('abre el ajuste justo de cada sistema y nada en Linux', () => {
    expect(privacyPaneCommand('darwin', 'microphone')).toEqual({ cmd: 'open', args: ['x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone'] })
    expect(privacyPaneCommand('win32', 'microphone')).toEqual({ cmd: 'explorer.exe', args: ['ms-settings:privacy-microphone'] })
    expect(privacyPaneCommand('linux', 'microphone')).toBeNull()
  })
})
