// Las capturas de pantalla en el bucle de los modelos locales (Agente kywai con visión): solo la última va como imagen.
import { describe, expect, it } from 'vitest'
import { pushScreenshot, wireMessages, type ChatMsg } from './lmstudio'

const img = (data: string) => ({ data, mimeType: 'image/png' })

describe('capturas en la conversación', () => {
  it('la imagen va en partes (texto + image_url) y los mensajes sin imagen no cambian', () => {
    const messages: ChatMsg[] = [{ role: 'user', content: 'hola' }]
    pushScreenshot(messages, img('AAA'), 'Así está la pantalla')
    const wire = wireMessages(messages)
    expect(wire[0]).toEqual({ role: 'user', content: 'hola' })
    expect(wire[1]).toEqual({ role: 'user', content: [{ type: 'text', text: 'Así está la pantalla' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } }] })
  })

  it('una captura nueva quita las anteriores: solo vale la última pantalla', () => {
    const messages: ChatMsg[] = []
    pushScreenshot(messages, img('UNO'), 'antes')
    pushScreenshot(messages, img('DOS'), 'después')
    expect(messages[0].images).toBeUndefined()
    expect(messages[0].content).toContain('captura anterior quitada')
    expect(JSON.stringify(wireMessages(messages))).not.toContain('UNO')
    expect(JSON.stringify(wireMessages(messages))).toContain('DOS')
  })
})
