import { describe, expect, it } from 'vitest'
import { appendToDraft, designPickText, MAX_PICK_HTML } from './designPick'

const pick = { selector: 'main > button.cta', html: '<button class="cta">Comprar</button>', styles: { color: 'rgb(0, 0, 0)', 'font-size': '16px' }, text: 'Comprar', url: 'https://ejemplo.com/', width: 120, height: 40 }

describe('designPickText', () => {
  it('lleva la web, el selector, el tamaño, los estilos y el HTML', () => {
    const text = designPickText(pick)
    expect(text).toContain('https://ejemplo.com/')
    expect(text).toContain('`main > button.cta` · 120×40 px')
    expect(text).toContain('color: rgb(0, 0, 0); font-size: 16px;')
    expect(text).toContain('```html\n<button class="cta">Comprar</button>\n```')
  })
  it('corta el HTML largo', () => {
    const text = designPickText({ ...pick, html: 'x'.repeat(MAX_PICK_HTML + 50) })
    expect(text).toContain(`${'x'.repeat(MAX_PICK_HTML)}…`)
  })
})

describe('appendToDraft', () => {
  it('añade debajo de lo escrito', () => {
    expect(appendToDraft('hazlo azul  ', 'B')).toBe('hazlo azul\n\nB\n')
    expect(appendToDraft('', 'B')).toBe('B\n')
  })
})
