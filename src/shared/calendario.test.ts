import { describe, expect, it } from 'vitest'
import { escribirCuando, fechaLargaDia, informeDelDia, informeHtml, leerCuando, limpiarNota, limpiarRedaccion, recordatoriosPendientes, resumenEnPalabras, tituloLlano, zonaValida, type NotaCalendario, type TareaDelDia } from './calendario'

describe('calendario', () => {
  it('valida lo que llega', () => {
    expect(limpiarNota({ tipo: 'nota', at: 1000, titulo: '  Llamar   a Ana ' })).toEqual({ tipo: 'nota', at: 1000, titulo: 'Llamar a Ana' })
    expect(() => limpiarNota({ tipo: 'otra', at: 1000, titulo: 'x' })).toThrow('tipo')
    expect(() => limpiarNota({ tipo: 'nota', at: 1000, titulo: '  ' })).toThrow('titulo')
    expect(() => limpiarNota({ tipo: 'nota', at: Number.NaN, titulo: 'x' })).toThrow('at')
  })

  it('lee horas en la zona del usuario, con y sin zona', () => {
    expect(leerCuando('2026-12-08T09:30', 'America/Chicago')).toBe(Date.UTC(2026, 11, 8, 15, 30))
    expect(leerCuando('2026-07-08T09:30', 'America/Chicago')).toBe(Date.UTC(2026, 6, 8, 14, 30))
    expect(leerCuando('2026-12-08', 'Europe/Madrid')).toBe(Date.UTC(2026, 11, 8, 8, 0))
    expect(leerCuando('2026-12-08T09:30-06:00', 'Europe/Madrid')).toBe(Date.UTC(2026, 11, 8, 15, 30))
    expect(leerCuando('2026-12-08T09:30Z', null)).toBe(Date.UTC(2026, 11, 8, 9, 30))
    expect(leerCuando('el jueves', 'America/Chicago')).toBeNull()
    expect(leerCuando('2026-13-01', null)).toBeNull()
  })

  it('escribe horas en la zona del usuario', () => {
    expect(escribirCuando(Date.UTC(2026, 11, 8, 15, 30), 'America/Chicago')).toBe('2026-12-08 09:30')
  })

  it('solo acepta zonas IANA reales', () => {
    expect(zonaValida('America/Chicago')).toBe('America/Chicago')
    expect(zonaValida('Mars/Base')).toBeNull()
    expect(zonaValida('../etc')).toBeNull()
  })

  it('avisa los recordatorios que tocan, no las notas ni los ya avisados', () => {
    const now = Date.UTC(2026, 11, 8, 12)
    const n = (x: Partial<NotaCalendario>): NotaCalendario => ({ id: String(Math.random()), tipo: 'recordatorio', at: now - 1000, titulo: 't', createdAt: 0, ...x })
    const lista = [n({ id: 'a' }), n({ id: 'b', tipo: 'nota' }), n({ id: 'c', avisado: now }), n({ id: 'd', at: now + 60_000 }), n({ id: 'e', at: now - 30 * 86_400_000 })]
    expect(recordatoriosPendientes(lista, now).map((x) => x.id)).toEqual(['a'])
  })
})

describe('resumen del día en palabras', () => {
  const tr = (s: string, v: Record<string, string | number> = {}): string => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''))
  const t = (id: string, titulo: string, extra: Partial<TareaDelDia> = {}): TareaDelDia => ({ id, titulo, at: Number(id.slice(1)) * 1000, ...extra })

  it('convierte las peticiones en algo que se lee dentro de una frase', () => {
    expect(tituloLlano('¿Cuál es el siguiente evento?')).toBe('cuál es el siguiente evento')
    expect(tituloLlano('API nueva para pagos.')).toBe('API nueva para pagos')
    expect(tituloLlano('Puedes ver si tengo algún pendiente?')).toBe('ver si tengo algún pendiente')
    expect(tituloLlano('A partir de ahora, cada cambio y cada plan que hagamos debe quedar anotado', 40)).toBe('a partir de ahora, cada cambio y cada…')
  })

  it('cuenta el día en frases, sin repetir la misma petición', () => {
    const texto = resumenEnPalabras([t('t1', 'Limpiar el disco', { ms: 60_000 }), t('t2', 'Limpiar el disco', { ms: 120_000 }), t('t3', 'Traducir la web'), t('t4', 'Revisar el móvil', { fallo: true })], tr)
    expect(texto).toBe('Ese día se terminaron 2 encargos, con unos 3 min de trabajo. Los encargos fueron: limpiar el disco y traducir la web. No salió bien: revisar el móvil. Conviene repasarlo. El detalle de cada uno está en el informe del día.')
    expect(resumenEnPalabras([t('t1', 'a', { fallo: true }), t('t2', 'b', { fallo: true })], tr, { sinCierre: true })).toBe('Ese día no se terminó ningún encargo. 2 encargos no salieron bien y conviene repasarlos.')
  })

  it('limpia lo que redacta quien coordina', () => {
    expect(limpiarRedaccion('- **Hoy** se dejó el disco limpio\n- y se tradujo la web al inglés para los clientes.')).toBe('Hoy se dejó el disco limpio y se tradujo la web al inglés para los clientes.')
    expect(limpiarRedaccion('Hecho.')).toBeNull()
    expect(limpiarRedaccion('PLAN {"tasks": [] , "reply": "algo largo de más de cuarenta letras"}')).toBeNull()
  })

  it('el informe lleva cada encargo con lo que contestó y sale en HTML escapado', () => {
    const md = informeDelDia([t('t1', 'Limpiar el disco', { seq: 1, agente: 'Claude', resultado: 'Borré **3 GB**.\n\n```\nrm -rf <tmp>\n```', archivos: ['a.sh'] })], { fecha: 'martes, 8 de diciembre de 2026', resumen: 'Se limpió el disco.', tr, zona: 'UTC' })
    expect(md).toContain('## En pocas palabras\n\nSe limpió el disco.')
    expect(md).toContain('### #1 Limpiar el disco')
    expect(md).toContain('- Lo hizo: Claude')
    const html = informeHtml(md, 'es')
    expect(html).toContain('<h3>#1 Limpiar el disco</h3>')
    expect(html).toContain('<strong>3 GB</strong>')
    expect(html).toContain('rm -rf &lt;tmp&gt;')
    expect(html).not.toContain('<tmp>')
  })

  it('pone la fecha larga en el idioma de la app', () => {
    expect(fechaLargaDia('2026-12-13', 'es')).toMatch(/domingo, 13 de diciembre de 2026/)
  })
})
