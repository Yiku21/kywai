import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { IconSwap } from './IconSwap'

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const view = (k: string) => (
  <button type="button">
    <IconSwap k={k} pulse={k === 'ok'}>
      <i>{k}</i>
    </IconSwap>
  </button>
)

describe('IconSwap', () => {
  it('al principio solo enseña el icono, sin animar', () => {
    act(() => root.render(view('copy')))
    expect(host.querySelectorAll('.kw-swap > span')).toHaveLength(1)
    expect(host.querySelector('.kw-swap-in')).toBeNull()
  })

  it('al cambiar, el viejo se va y el nuevo entra; con pulse el botón late', () => {
    act(() => root.render(view('copy')))
    act(() => root.render(view('ok')))
    expect(host.querySelector('.kw-swap-out')?.textContent).toBe('copy')
    expect(host.querySelector('.kw-swap-in')?.textContent).toBe('ok')
    expect(host.querySelector('button')?.hasAttribute('data-pulse-ok')).toBe(true)
  })
})
