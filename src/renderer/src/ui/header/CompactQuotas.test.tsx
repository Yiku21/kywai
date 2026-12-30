import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { QuotaInfo } from '@shared/types'
import { CompactQuotas } from './CompactQuotas'

let root: Root
let caja: HTMLElement
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  caja = document.createElement('div')
  root = createRoot(caja)
})
afterEach(() => act(async () => root.unmount()))

const q = (id: string, label: string, remainingPct: number): QuotaInfo => ({
  id, label, kind: 'usage', agentIds: [id], remainingPct, source: 'real', updatedAt: 1, usedWeekRequests: 3
})

it('con Claude 35 %, Hermes 26 % y Antigravity 98 %, el botón dice «Hermes 26 %»', async () => {
  await act(async () => root.render(<CompactQuotas quotas={[q('claude', 'Claude', 35), q('hermes', 'Hermes', 26), q('agy', 'Antigravity CLI', 98)]} />))
  const boton = caja.querySelector('button')!
  expect(boton.textContent).toBe('Hermes 26 %')
  expect(boton.getAttribute('aria-label')).toContain('La cuota más justa: Hermes (26 %)')
})
