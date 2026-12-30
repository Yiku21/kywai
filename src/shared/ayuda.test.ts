import { describe, expect, it } from 'vitest'
import { BUILTIN_COMMANDS } from './chatCommands'
import { AYUDA_FRENTE, AYUDA_FUNCIONES, AYUDA_GRUPOS, AYUDA_VENTAJAS, ORDENES_GRUPOS, tx, type Tr } from './ayuda'

/** Todos los textos de la ayuda, con dónde están (para que un fallo diga cuál). */
function allTexts(): Array<{ where: string; tr: Tr }> {
  const out: Array<{ where: string; tr: Tr }> = []
  for (const g of AYUDA_GRUPOS) out.push({ where: `grupo ${g.id}`, tr: g.titulo })
  for (const f of AYUDA_FUNCIONES) {
    out.push({ where: `${f.id} · título`, tr: f.titulo }, { where: `${f.id} · qué es`, tr: f.que })
    f.pasos.forEach((p, i) => out.push({ where: `${f.id} · paso ${i + 1}`, tr: p }))
    if (f.nota) out.push({ where: `${f.id} · nota`, tr: f.nota })
  }
  for (const g of ORDENES_GRUPOS) out.push({ where: `órdenes ${g.id}`, tr: g.titulo })
  for (const v of AYUDA_VENTAJAS) out.push({ where: `ventaja ${v.id} · título`, tr: v.titulo }, { where: `ventaja ${v.id} · texto`, tr: v.texto })
  for (const v of AYUDA_FRENTE) out.push({ where: `frente ${v.id} · título`, tr: v.titulo }, { where: `frente ${v.id} · texto`, tr: v.texto })
  return out
}

describe('ayuda y guía', () => {
  it('cada texto está en los 6 idiomas y ninguno se queda en español', () => {
    const bad: string[] = []
    for (const { where, tr } of allTexts()) {
      if (tr.length !== 6 || tr.some((x) => !x.trim())) bad.push(`${where}: falta un idioma`)
      // Un texto largo igual al español en otro idioma es que se olvidó traducir (los nombres propios sueltos no cuentan).
      else if (tr[0].length > 25) tr.slice(1).forEach((x, i) => x === tr[0] && bad.push(`${where}: el idioma ${i + 1} es igual que el español`))
    }
    expect(bad).toEqual([])
  })

  it('los id son únicos y cada función tiene un grupo que existe y de 2 a 4 pasos', () => {
    const ids = AYUDA_FUNCIONES.map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
    const groups = new Set(AYUDA_GRUPOS.map((g) => g.id))
    for (const f of AYUDA_FUNCIONES) {
      expect(groups.has(f.grupo), f.id).toBe(true)
      expect(f.pasos.length, f.id).toBeGreaterThanOrEqual(2)
      expect(f.pasos.length, f.id).toBeLessThanOrEqual(4)
    }
    for (const g of AYUDA_GRUPOS) expect(AYUDA_FUNCIONES.some((f) => f.grupo === g.id), g.id).toBe(true)
  })

  it('no falta ninguna de las funciones que kywai debe contar', () => {
    const must = ['hermes', 'agentes', 'multicuenta', 'paralelo', 'control', 'verificar', 'directo', 'voz', 'lector', 'dictado', 'mensajeria', 'movil', 'proyectos', 'ventanas', 'ordenes', 'pc', 'amigos', 'compartir', 'archivos', 'extensiones', 'apps', 'cloud']
    for (const id of must) expect(AYUDA_FUNCIONES.some((f) => f.id === id), id).toBe(true)
  })

  it('todas las órdenes «/» de kywai tienen su sitio en la lista, una sola vez', () => {
    const placed = ORDENES_GRUPOS.flatMap((g) => g.nombres)
    expect(new Set(placed).size).toBe(placed.length)
    const names = BUILTIN_COMMANDS.map((c) => c.name)
    expect(names.filter((n) => !placed.includes(n))).toEqual([])
    expect(placed.filter((n) => !names.includes(n))).toEqual([])
  })

  it('«abrir» solo apunta a sitios que existen', () => {
    const tabs = ['general', 'look', 'sound', 'pc', 'agents', 'connectors', 'extensions', 'connection', 'advanced', 'about']
    for (const f of AYUDA_FUNCIONES) {
      if (!f.abrir) continue
      expect(f.abrir === 'amigos' || (f.abrir.startsWith('ajustes:') && tabs.includes(f.abrir.slice(8))), f.id).toBe(true)
    }
  })

  it('tx elige el idioma y cae en español si falta', () => {
    const v: Tr = ['hola', 'hello', 'olá', 'salut', '你好', 'नमस्ते']
    expect(tx(v, 'en')).toBe('hello')
    expect(tx(v, 'hi')).toBe('नमस्ते')
    expect(tx(['hola', '', '', '', '', ''], 'fr')).toBe('hola')
  })

  it('nada de claves, IP ni código de acceso en los textos', () => {
    const text = allTexts().map((x) => x.tr.join(' ')).join(' ')
    expect(text).not.toMatch(/\?t=|\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b|sk-[A-Za-z0-9]{10}/)
  })
})
