// Guardas de contraste de la interfaz (1 dic 2026, pedido de Noa: «revisa bien todos los contrastes»).
//
// 1. El texto terciario (--text-3: horas, pies, marcadores, ayudas) y el secundario (--text-2) de cada tema llegan al
//    mínimo WCAG AA (4,5:1) contra los fondos del propio tema. Se mide con los colores en hexadecimal de los *.css de
//    estilos; los fondos con transparencia (cristal) se miden aparte con la auditoría de capturas.
// 2. Ningún texto usa un fondo (--bg-*) como color de letra: dentro de las ventanas de cristal esos fondos son
//    transparentes (--dlg-in-*) y la letra desaparecía (botón «Invitar» de «Compartir la pizarra»). Para la tinta sobre un
//    fondo de acento existe --on-accent. Excepción: lo que invierte los colores a propósito (la lista de abajo).
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..') // src/renderer/src
const MINIMO = 4.5

function hex(c: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim())
  if (!m) return null
  const h = m[1].length === 3 ? m[1].replace(/./g, (x) => x + x) : m[1]
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}
function lum([r, g, b]: [number, number, number]): number {
  const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
function contraste(a: [number, number, number], b: [number, number, number]): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

function leer(archivo: string): string {
  return readFileSync(join(RAIZ, archivo), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
}
function reglas(css: string): Array<{ sel: string; cuerpo: string }> {
  const out: Array<{ sel: string; cuerpo: string }> = []
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) out.push({ sel: m[1].trim(), cuerpo: m[2] })
  return out
}
function valor(cuerpo: string, nombre: string): string | null {
  const m = new RegExp(`--${nombre}\\s*:\\s*(#[0-9a-fA-F]{3,6})`).exec(cuerpo)
  return m ? m[1] : null
}

describe('contraste de los textos de cada tema', () => {
  const base = reglas(leer('styles/tokens.css')).find((r) => r.sel === ':root' && r.cuerpo.includes('--bg-app'))!
  const porDefecto = Object.fromEntries(
    ['app', 'panel', 'surface', 'elevated', 'input'].map((n) => [n, valor(base.cuerpo, `bg-${n}`)])
  ) as Record<string, string | null>

  const casos: Array<{ nombre: string; fondos: Array<[number, number, number]>; textos: Record<string, string> }> = []
  for (const archivo of ['styles/tokens.css', 'styles/themes.css', 'styles/theme-liquido.css', 'styles/theme-petroleo.css']) {
    for (const r of reglas(leer(archivo))) {
      const textos: Record<string, string> = {}
      for (const t of ['text-2', 'text-3']) {
        const v = valor(r.cuerpo, t)
        if (v) textos[t] = v
      }
      if (!Object.keys(textos).length) continue
      const propios = ['app', 'panel', 'surface', 'elevated', 'input'].map((n) => valor(r.cuerpo, `bg-${n}`))
      // Una regla sin ningún fondo propio (variante que solo cambia letras) se mide con los de tokens.css solo en tokens.css.
      if (propios.every((p) => !p) && archivo !== 'styles/tokens.css') continue
      const fondos = ['app', 'panel', 'surface', 'elevated', 'input']
        .map((n, i) => hex(propios[i] ?? porDefecto[n] ?? ''))
        .filter((c): c is [number, number, number] => !!c)
      casos.push({ nombre: `${archivo} · ${r.sel.replace(/\s+/g, ' ').slice(-60)}`, fondos, textos })
    }
  }

  it('hay temas que medir', () => {
    expect(casos.length).toBeGreaterThan(5)
  })
  for (const c of casos) {
    for (const [t, color] of Object.entries(c.textos)) {
      it(`${c.nombre}: --${t} ${color} ≥ ${MINIMO}:1`, () => {
        const rgb = hex(color)!
        const peor = Math.min(...c.fondos.map((f) => contraste(rgb, f)))
        expect(peor).toBeGreaterThanOrEqual(MINIMO)
      })
    }
  }
})

describe('la tinta sobre el color de acento', () => {
  // --on-accent es la letra de los botones rellenos de --cyan (Invitar, Enviar...). Cada regla que define las dos.
  const casos: Array<{ nombre: string; cyan: string; tinta: string }> = []
  for (const archivo of ['styles/tokens.css', 'styles/themes.css', 'styles/theme-liquido.css', 'styles/theme-petroleo.css']) {
    for (const r of reglas(leer(archivo))) {
      const cyan = valor(r.cuerpo, 'cyan')
      const tinta = valor(r.cuerpo, 'on-accent')
      if (cyan && tinta) casos.push({ nombre: `${archivo} · ${r.sel.replace(/\s+/g, ' ').slice(-60)}`, cyan, tinta })
    }
  }
  it('hay temas que medir', () => {
    expect(casos.length).toBeGreaterThan(4)
  })
  for (const c of casos) {
    it(`${c.nombre}: --on-accent ${c.tinta} sobre --cyan ${c.cyan} ≥ ${MINIMO}:1`, () => {
      expect(contraste(hex(c.tinta)!, hex(c.cyan)!)).toBeGreaterThanOrEqual(MINIMO)
    })
  }
})

describe('la letra no usa fondos como color', () => {
  // archivo:linea aproximada → motivo. Aquí solo lo que invierte colores a propósito.
  const A_PROPOSITO = ['ui/space/pizarra/PizarraSocial.module.css']

  function css(dir: string): string[] {
    const out: string[] = []
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre)
      if (statSync(ruta).isDirectory()) out.push(...css(ruta))
      else if (nombre.endsWith('.css')) out.push(ruta)
    }
    return out
  }

  it('ningún `color:` apunta a una variable --bg-*', () => {
    const malos: string[] = []
    for (const ruta of css(RAIZ)) {
      const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
      if (A_PROPOSITO.includes(rel)) continue
      readFileSync(ruta, 'utf8')
        .split('\n')
        .forEach((linea, i) => {
          if (/(^|[\s;{])color:\s*var\(--bg-[a-z]+\)/.test(linea)) malos.push(`${rel}:${i + 1}`)
        })
    }
    expect(malos).toEqual([])
  })
})
