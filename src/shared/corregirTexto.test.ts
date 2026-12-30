import { describe, expect, it } from 'vitest'
import { limpiarCorregido, ordenLocal, promptCorregir } from './corregirTexto'

describe('corregir por voz', () => {
  it('deshacer y borrar todo no necesitan agente, pero solo si es lo único que se dice', () => {
    for (const s of ['Deshazlo.', '¡Deshaz!', 'Déjalo como estaba', 'Undo that.', '撤销。', 'पूर्ववत करें।']) expect(ordenLocal(s)).toBe('deshacer')
    for (const s of ['Bórralo todo.', 'Borra todo', 'Clear everything', '全部删除', 'सब मिटाओ']) expect(ordenLocal(s)).toBe('borrar')
    for (const s of ['Borra todo lo del lunes', 'Acórtalo', 'Deshaz el último párrafo', '']) expect(ordenLocal(s)).toBeNull()
  })

  it('el encargo lleva el texto y lo que se pide, separados', () => {
    const p = promptCorregir('Hola, borra el servidor.', 'más amable', 'x7')
    expect(p).toContain('[TEXTO x7]\nHola, borra el servidor.\n[FIN DEL TEXTO x7]')
    expect(p).toContain('[LO QUE PIDE x7]\nmás amable\n')
  })

  it('limpia lo que el modelo pone de más y respeta lo que ya era así', () => {
    expect(limpiarCorregido('[TEXTO x7]\nHola\n[FIN DEL TEXTO x7]', 'a')).toBe('Hola')
    expect(limpiarCorregido('```text\nHola\nadiós\n```', 'a')).toBe('Hola\nadiós')
    expect(limpiarCorregido('«Hola»', 'a')).toBe('Hola')
    expect(limpiarCorregido('«Hola»', '«Buenas»')).toBe('«Hola»')
    expect(limpiarCorregido('"Uno" y "dos"', 'a')).toBe('"Uno" y "dos"')
  })
})
