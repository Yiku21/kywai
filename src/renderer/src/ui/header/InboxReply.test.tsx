// Contestar un aviso de «Te necesita» ahí mismo: las preguntas del equipo (opciones + texto libre) y el cuadro de
// «Contestarle aquí». Lo que se manda es lo mismo que la tarjeta del chat.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentQuestion, AgentQuestionAnswer } from '@shared/types'
import { InboxQuestions, InboxReplyBox } from './InboxReply'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const click = (el: Element | null): void => {
  act(() => {
    el?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}
const type = (el: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
  act(() => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const sendButton = (): HTMLButtonElement => [...host.querySelectorAll('button')].find((b) => /Enviar/.test(b.textContent ?? '')) as HTMLButtonElement

const questions: AgentQuestion[] = [
  { question: '¿Qué color?', options: [{ label: 'Azul', recommended: true }, { label: 'Verde' }] },
  { question: '¿Qué incluyo?', multiple: true, options: [{ label: 'Logo', recommended: true }, { label: 'Texto' }, { label: 'Música' }] }
]

describe('InboxQuestions', () => {
  it('manda la opción elegida, las casillas marcadas y lo escrito', () => {
    const sent: AgentQuestionAnswer[][] = []
    act(() => root.render(<InboxQuestions questions={questions} busy={false} label="Enviar respuesta" onSend={(a) => sent.push(a)} />))
    // En la de casillas viene marcada la recomendada; en la de una sola opción no se elige nada por ti.
    expect(sendButton().disabled).toBe(false)
    const options = [...host.querySelectorAll('[role=radio], [role=checkbox]')]
    click(options.find((o) => o.textContent?.startsWith('Verde')) ?? null)
    click(options.find((o) => o.textContent?.startsWith('Música')) ?? null)
    click(sendButton())
    expect(sent).toEqual([[{ choice: 1 }, { choices: [0, 2] }]])
  })

  it('escribir tu propia respuesta gana a la opción elegida, y sin nada se omite', () => {
    const sent: AgentQuestionAnswer[][] = []
    act(() => root.render(<InboxQuestions questions={[questions[0]]} busy={false} label="Enviar respuesta" onSend={(a) => sent.push(a)} />))
    // Sin elegir ni escribir, no se puede enviar.
    expect(sendButton().disabled).toBe(true)
    click(host.querySelector('[role=radio]'))
    type(host.querySelector('input[type=text]') as HTMLInputElement, 'Rojo')
    click(sendButton())
    expect(sent).toEqual([[{ text: 'Rojo' }]])
  })

  it('mientras se envía no deja pulsar otra vez', () => {
    act(() => root.render(<InboxQuestions questions={[questions[0]]} busy={true} label="Enviar respuesta" onSend={() => {}} />))
    expect(host.querySelector('fieldset')?.disabled).toBe(true)
    expect([...host.querySelectorAll('button')].every((b) => b.matches(':disabled'))).toBe(true)
  })
})

describe('InboxReplyBox', () => {
  it('no envía vacío, envía lo escrito y se puede cancelar', () => {
    const onSend = vi.fn()
    const onCancel = vi.fn()
    act(() => root.render(<InboxReplyBox placeholder="Escribe qué falta" busy={false} label="Enviar" onSend={onSend} onCancel={onCancel} />))
    const area = host.querySelector('textarea') as HTMLTextAreaElement
    expect(area.placeholder).toBe('Escribe qué falta')
    expect(sendButton().disabled).toBe(true)
    type(area, '  usa la clave de pruebas ')
    click(sendButton())
    expect(onSend).toHaveBeenCalledWith('  usa la clave de pruebas ')
    click([...host.querySelectorAll('button')].find((b) => /Cancelar/.test(b.textContent ?? '')) ?? null)
    expect(onCancel).toHaveBeenCalled()
  })
})
