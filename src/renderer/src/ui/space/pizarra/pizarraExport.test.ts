// El export (PNG/PDF): la caja que contiene todo, el salto de líneas y el dibujo (con un canvas falso
// que anota lo que le piden: fondo, formas y texto).
import { describe, expect, it } from 'vitest'
import type { PizarraItem } from '@shared/pizarraItems'
import { PIZARRA_AJUSTES_BASE } from '@shared/pizarraItems'
import { cajaPizarra, dibujarPizarra, envolverTexto } from './pizarraExport'

const nota = (parciales: Partial<PizarraItem> = {}): PizarraItem => ({
  id: 'n1',
  kind: 'stickyNote',
  x: 100,
  y: 50,
  w: 220,
  h: 220,
  rotation: 0,
  z: 1,
  locked: false,
  data: { texto: 'hola', color: '#fff3bf' },
  creadoPor: 'ana',
  creado: 0,
  actualizado: 0,
  ...parciales
})

describe('cajaPizarra', () => {
  it('una pizarra vacía da una página', () => {
    const c = cajaPizarra([])
    expect(c.w).toBeGreaterThan(0)
    expect(c.h).toBeGreaterThan(0)
  })

  it('contiene todos los objetos, con margen, aunque haya w/h negativos', () => {
    const c = cajaPizarra([
      nota(),
      nota({ id: 'n2', x: 400, y: 300, w: 100, h: 80 }),
      nota({ id: 'n3', kind: 'arrow', x: 500, y: 500, w: -120, h: -40 })
    ])
    expect(c.x).toBeLessThanOrEqual(100)
    expect(c.y).toBeLessThanOrEqual(50)
    expect(c.x + c.w).toBeGreaterThanOrEqual(500)
    expect(c.y + c.h).toBeGreaterThanOrEqual(540)
  })
})

describe('envolverTexto', () => {
  const ctxFalso = { measureText: (t: string) => ({ width: t.length * 10 }) }
  it('parte las palabras largas en líneas que caben', () => {
    const lineas = envolverTexto(ctxFalso, 'hola mundo que tal', 50)
    expect(lineas.every((l) => l.length * 10 <= 50 || l.length === 10)).toBe(true)
    expect(lineas.join(' ')).toBe('hola mundo que tal')
  })
  it('respetan los saltos de línea escritos', () => {
    expect(envolverTexto(ctxFalso, 'a\nb', 999)).toEqual(['a', 'b'])
  })
})

describe('dibujarPizarra', () => {
  class CtxFalso {
    llamado: Array<{ fn: string; args: unknown[] }> = []
    fillStyle = ''
    strokeStyle = ''
    font = ''
    measureText = (t: string) => ({ width: t.length * 8 })
    save(): void {
      this.llamado.push({ fn: 'save', args: [] })
    }
    restore(): void {
      this.llamado.push({ fn: 'restore', args: [] })
    }
    translate(x: number, y: number): void {
      this.llamado.push({ fn: 'translate', args: [x, y] })
    }
    rotate(a: number): void {
      this.llamado.push({ fn: 'rotate', args: [a] })
    }
    fillRect(x: number, y: number, w: number, h: number): void {
      this.llamado.push({ fn: 'fillRect', args: [x, y, w, h] })
    }
    beginPath(): void {
      this.llamado.push({ fn: 'beginPath', args: [] })
    }
    moveTo(x: number, y: number): void {
      this.llamado.push({ fn: 'moveTo', args: [x, y] })
    }
    lineTo(x: number, y: number): void {
      this.llamado.push({ fn: 'lineTo', args: [x, y] })
    }
    closePath(): void {
      this.llamado.push({ fn: 'closePath', args: [] })
    }
    arcTo(): void {
      this.llamado.push({ fn: 'arcTo', args: [] })
    }
    ellipse(): void {
      this.llamado.push({ fn: 'ellipse', args: [] })
    }
    fill(): void {
      this.llamado.push({ fn: 'fill', args: [] })
    }
    stroke(): void {
      this.llamado.push({ fn: 'stroke', args: [] })
    }
    fillText(txt: string, x: number, y: number): void {
      this.llamado.push({ fn: 'fillText', args: [txt, x, y] })
    }
    drawImage(): void {
      this.llamado.push({ fn: 'drawImage', args: [] })
    }
    strokeRect(): void {
      this.llamado.push({ fn: 'strokeRect', args: [] })
    }
  }

  it('pinta el fondo y cada objeto en su sitio', () => {
    const ctx = new CtxFalso() as unknown as CanvasRenderingContext2D
    const caja = cajaPizarra([nota()])
    dibujarPizarra(ctx, caja, { items: [nota()], ajustes: { ...PIZARRA_AJUSTES_BASE, fondo: '#fff' }, imagenes: {} })
    const c = ctx as unknown as CtxFalso
    // El fondo cubre la caja completa.
    expect(c.llamado[0]).toEqual({ fn: 'fillRect', args: [0, 0, caja.w, caja.h] })
    // La nota se traslada a su posición…
    expect(c.llamado.some((l) => l.fn === 'translate' && l.args[0] === 100 && l.args[1] === 50)).toBe(true)
    // …y su texto sale.
    expect(c.llamado.some((l) => l.fn === 'fillText' && l.args[0] === 'hola')).toBe(true)
  })

  it('las líneas y flechas se dibujan entre sus puntos', () => {
    const ctx = new CtxFalso() as unknown as CanvasRenderingContext2D
    const flecha = nota({ id: 'f1', kind: 'arrow', x: 0, y: 0, w: 120, h: 40, data: { p1: [0, 0], p2: [120, 40], color: '#000' } })
    dibujarPizarra(ctx as CanvasRenderingContext2D, cajaPizarra([flecha]), { items: [flecha], ajustes: PIZARRA_AJUSTES_BASE, imagenes: {} })
    const c = ctx as unknown as CtxFalso
    expect(c.llamado.some((l) => l.fn === 'moveTo' && l.args[0] === 0 && l.args[1] === 0)).toBe(true)
    expect(c.llamado.some((l) => l.fn === 'lineTo' && l.args[0] === 120 && l.args[1] === 40)).toBe(true)
  })
})
