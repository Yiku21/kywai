import { describe, expect, it } from 'vitest'
import { liveVoiceTool } from './liveVoiceTools'

describe('herramientas propias de la voz (17 dic 2026)', () => {
  it('busca, lee webs y mira el tiempo ella misma', async () => {
    const seen: string[] = []
    const deps = {
      search: async (q: string) => (seen.push(`buscar:${q}`), 'Resultados para «precio del oro»'),
      read: async (u: string) => (seen.push(`leer:${u}`), 'x'.repeat(9000)),
      weather: async (l: string | null, lang: string) => (seen.push(`tiempo:${l}:${lang}`), 'Ahora: soleado')
    }
    expect(await liveVoiceTool({ name: 'buscar_en_internet', args: { consulta: ' precio del oro ' } }, deps)).toEqual({ result: 'Resultados para «precio del oro»' })
    const web = await liveVoiceTool({ name: 'leer_web', args: { url: 'https://ejemplo.com' } }, deps)
    expect(web.result.length).toBe(8001)
    expect(await liveVoiceTool({ name: 'consultar_tiempo', args: { lugar: 'Chicago' }, lang: 'en' }, deps)).toEqual({ result: 'Ahora: soleado' })
    await liveVoiceTool({ name: 'consultar_tiempo', args: {} }, deps)
    expect(seen).toEqual(['buscar:precio del oro', 'leer:https://ejemplo.com', 'tiempo:Chicago:en', 'tiempo:null:es'])
  })

  it('sin datos o con otra herramienta, falla claro', async () => {
    await expect(liveVoiceTool({ name: 'buscar_en_internet', args: {} })).rejects.toThrow('Falta qué buscar')
    await expect(liveVoiceTool({ name: 'leer_web', args: { url: '' } })).rejects.toThrow('Falta la dirección')
    await expect(liveVoiceTool({ name: 'borrar_todo', args: {} })).rejects.toThrow('No conozco')
  })

  it('no abre direcciones de la red de casa', async () => {
    await expect(liveVoiceTool({ name: 'leer_web', args: { url: 'http://192.168.1.10/admin' } })).rejects.toThrow(/locales o privadas/)
  })

  it('cuenta su agenda del día en su hora, con calendarios y notas (17 dic 2026)', async () => {
    const off = -6 * 3600 // Chicago
    const dia = Date.UTC(2026, 11, 17) - off * 1000 // 17 dic 00:00 en Chicago
    const pedidos: [number, number][] = []
    const deps = {
      agenda: (from: number, to: number) => (
        pedidos.push([from, to]),
        {
          conectado: true,
          eventos: [
            { titulo: 'Dentista', at: dia + 15 * 3_600_000, fin: dia + 16 * 3_600_000 },
            { titulo: 'Otro día', at: dia + 30 * 3_600_000 }
          ],
          notas: [{ tipo: 'recordatorio', at: dia + 9.5 * 3_600_000, titulo: 'Llamar a Ana', proyecto: 'Casa' }]
        }
      )
    }
    const { result } = await liveVoiceTool({ name: 'ver_agenda', args: { desde: '2026-12-17' }, offset: off }, deps)
    expect(pedidos).toEqual([[dia, dia + 86_400_000]])
    expect(result).toContain('2026-12-17 09:30: recordatorio «Llamar a Ana» (proyecto Casa)')
    expect(result).toContain('2026-12-17 15:00-16:00: Dentista')
    expect(result).not.toContain('Otro día')
    expect(result.indexOf('Llamar a Ana')).toBeLessThan(result.indexOf('Dentista'))
    const vacia = await liveVoiceTool({ name: 'ver_agenda', args: { desde: '2026-12-20' }, offset: off }, { agenda: () => ({ conectado: false, eventos: [], notas: [] }) })
    expect(vacia.result).toMatch(/No hay nada.*Ajustes → Conectores/)
    await expect(liveVoiceTool({ name: 'ver_agenda', args: {} })).rejects.toThrow('agenda')
  })
})
