import { describe, expect, it } from 'vitest'
import type { ManualSession } from './manual'
import { manualMarkdown, manualSpec, playwrightLocator } from './manualExport'

const view = { w: 1280, h: 800 }
const session = (): ManualSession => ({
  id: 'p:1',
  projectId: 'p',
  conversationId: 'c',
  dir: 'manuales/manual-1',
  startedAt: 1,
  updatedAt: 1,
  lang: 'español',
  quien: 'yo',
  steps: [
    { n: 1, ask: 'Abre app.ejemplo.com/login', note: 'Abre app.ejemplo.com/login.', shots: [{ raw: '.capturas/paso-01-1.png', marked: 'capturas/paso-01-1.png', action: 'abrir', view, url: 'https://app.ejemplo.com/login?x=1', title: 'Entrar', at: 1 }] },
    {
      n: 2,
      ask: 'Escribe «ana@correo.es» en «Correo»',
      typed: 'ana@correo.es',
      shots: [{ raw: 'r', marked: 'capturas/paso-02-1.png', action: 'escribir', text: 'ana@correo.es', label: 'Correo', view, url: 'https://app.ejemplo.com/login', title: '', at: 2, target: { tag: 'input', role: 'textbox', name: 'Correo', inputName: 'email' }, blurred: 1 }]
    },
    {
      n: 3,
      ask: 'Escribe «••••» en la contraseña',
      typed: '••••',
      secret: true,
      keys: ['Enter'],
      shots: [{ raw: 'r', marked: 'capturas/paso-03-1.png', action: 'escribir', text: '••••', view, url: 'https://app.ejemplo.com/login', title: '', at: 3, target: { tag: 'input', id: 'clave' } }]
    },
    { n: 4, ask: 'Haz clic en «Nuevo proyecto»', shots: [{ raw: 'r', marked: 'capturas/paso-04-1.png', action: 'clic', label: 'Nuevo proyecto', view, url: 'https://app.ejemplo.com/panel', title: '', at: 4, target: { tag: 'button', role: 'button', name: 'Nuevo proyecto', testId: 'nuevo' } }] }
  ]
})

describe('/manual: Markdown y prueba que lo repite', () => {
  it('elige el localizador más estable', () => {
    expect(playwrightLocator({ tag: 'button', testId: 'guardar', role: 'button', name: 'Guardar' })).toBe('page.getByTestId("guardar")')
    expect(playwrightLocator({ tag: 'a', role: 'link', name: 'Precios' })).toBe('page.getByRole("link", { name: "Precios" }).first()')
    expect(playwrightLocator({ tag: 'input', id: 'q' })).toBe('page.locator("#q")')
    expect(playwrightLocator({ tag: 'input', inputName: 'user"x' })).toBe('page.locator("[name=\\"user\\\\\\"x\\"]").first()')
    expect(playwrightLocator({ tag: 'div', css: 'main > div.card' })).toBe('page.locator("main > div.card").first()')
    expect(playwrightLocator(undefined)).toBeNull()
  })

  it('la prueba abre la página, repite los pasos y no guarda secretos', () => {
    const spec = manualSpec(session(), { title: 'Crear un proyecto' })!
    expect(spec).toContain("import { test, expect } from '@playwright/test'")
    expect(spec).toContain('await page.goto("https://app.ejemplo.com/login?x=1")')
    expect(spec.match(/page\.goto/g)).toHaveLength(1)
    expect(spec).toContain('await page.getByRole("textbox", { name: "Correo" }).first().fill("ana@correo.es")')
    expect(spec).toContain("await page.locator(\"#clave\").fill(process.env.KYWAI_SECRETO_3 ?? '')")
    expect(spec).toContain('await page.keyboard.press("Enter")')
    expect(spec).toContain('await page.getByTestId("nuevo").click()')
    expect(spec).toContain('await expect(page).toHaveURL(/^https:\\/\\/app\\.ejemplo\\.com\\/panel/)')
    expect(spec).toContain('KYWAI_SECRETO_3')
    expect(spec).not.toContain('fill("••••")')
  })

  it('sin dirección ni pasos que repetir no hay prueba', () => {
    const s = session()
    s.steps = s.steps.slice(0, 1)
    expect(manualSpec(s, { title: 'x' })).toBeNull()
  })

  it('el Markdown lleva los pasos para reproducir con sus capturas', () => {
    const md = manualMarkdown(session(), { title: 'Crear un proyecto', headline: (st) => st.ask, caption: (sh) => sh.label ?? sh.action, now: Date.UTC(2026, 11, 18) })
    expect(md.startsWith('# Crear un proyecto\n')).toBe(true)
    expect(md).toContain('Grabado con kywai el 2026-12-18 · 4 pasos')
    expect(md).toContain('## Pasos para reproducir')
    expect(md).toContain('4. **Haz clic en «Nuevo proyecto»**')
    expect(md).toContain('![Nuevo proyecto](capturas/paso-04-1.png)')
    expect(md).toContain('están difuminados')
    expect(md).toContain('## Dónde termina\n\nhttps://app.ejemplo.com/panel')
  })
})
