// «Novedades»: las notas de parche (src/shared/patchNotes.ts) y cuáles se enseñan.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { PATCH_NOTES, type PatchNote } from '@shared/patchNotes'
import { NOTAS_ANTERIORES } from '@shared/patchNotesAnteriores'
import { deviceUnseen, notesFor, recentNotes, sortForDisplay, unseenNotes } from '@shared/patchNotesUtil'
import { LANGS } from '@shared/i18n'

const dir = mkdtempSync(join(tmpdir(), 'novedades-'))
vi.mock('./sistema', () => ({ app: { getPath: () => dir, getVersion: () => '0.1.0' } }))
vi.mock('./config', () => ({ loadConfig: () => ({ language: 'en' }) }))

process.env.KYWAI_TAURI = '1'
process.env.KYWAI_INSTALADA = '1'
const news = await import('./whatsNew')

const note = (id: string, fecha: string, tipo: PatchNote['tipo'] = 'mejora', solo?: PatchNote['solo']): PatchNote => ({ id, fecha, tipo, titulo: { es: id }, solo })

describe('notas de parche', () => {
  it('cada nota está bien escrita: id único, fecha, los 5 idiomas y explicación en los destacados', () => {
    const ids = new Set<string>()
    for (const n of PATCH_NOTES) {
      expect(ids.has(n.id), n.id).toBe(false)
      ids.add(n.id)
      expect(n.id, n.id).toMatch(/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/)
      expect(n.fecha, n.id).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(Number.isNaN(Date.parse(n.fecha)), n.id).toBe(false)
      for (const l of LANGS) expect(n.titulo[l.id], `${n.id} sin título en ${l.id}`).toBeTruthy()
      if (n.tipo === 'destacado') for (const l of LANGS) expect(n.texto?.[l.id], `${n.id} sin texto en ${l.id}`).toBeTruthy()
      if (n.abrir) expect(n.abrir, n.id).toMatch(/^(ajustes:(general|look|sound|pc|agents|connectors|extensions|media|connection|advanced|about)|https:\/\/.+)$/)
    }
  })

  it('van de la más nueva a la más vieja', () => {
    const dates = PATCH_NOTES.map((n) => n.fecha)
    expect([...dates].sort().reverse()).toEqual(dates)
  })

  it('cada nota suelta vive en un archivo con su id, y la lista de antes de la 1.31.0 no cambia de orden', () => {
    const sueltas = import.meta.glob<PatchNote>('../shared/notasDeParche/*.ts', { eager: true, import: 'default' })
    for (const [ruta, n] of Object.entries(sueltas)) expect(ruta.split('/').pop(), n.id).toBe(`${n.id}.ts`)
    const anteriores = new Set(NOTAS_ANTERIORES.map((n) => n.id))
    expect(PATCH_NOTES.filter((n) => anteriores.has(n.id))).toEqual(NOTAS_ANTERIORES)
    expect(PATCH_NOTES.length).toBe(NOTAS_ANTERIORES.length + Object.keys(sueltas).length)
  })

  it('las de la última semana, para quien no tiene apuntado qué vio', () => {
    const list = [note('c', '2026-11-20'), note('b', '2026-11-14'), note('a', '2026-11-01')]
    expect(recentNotes(list).map((n) => n.id)).toEqual(['c', 'b'])
    expect(unseenNotes(list, null).map((n) => n.id)).toEqual(['c', 'b'])
    expect(unseenNotes(list, ['c', 'a']).map((n) => n.id)).toEqual(['b'])
  })

  it('las «solo nube» solo salen en la nube y las «solo equipo» fuera de ella', () => {
    const list = [note('n', '2026-11-20', 'mejora', 'nube'), note('e', '2026-11-20', 'mejora', 'equipo'), note('t', '2026-11-20')]
    expect(notesFor(list, true).map((n) => n.id)).toEqual(['n', 't'])
    expect(notesFor(list, false).map((n) => n.id)).toEqual(['e', 't'])
  })

  it('en un dispositivo nuevo (descarga o primer inicio de sesión) no sale nada; en uno usado, solo lo no visto', () => {
    const notes = [note('b', '2026-12-21'), note('a', '2026-12-20')]
    expect(deviceUnseen(notes, null, null)).toEqual({ fresh: [], firstTime: true })
    expect(deviceUnseen(notes, ['a'], null)).toEqual({ fresh: [notes[0]], firstTime: false })
    expect(deviceUnseen(notes, null, 'viejo').firstTime).toBe(false)
  })

  it('destacados primero, luego mejoras y al final arreglos', () => {
    const list = [note('a1', '2026-11-20', 'arreglo'), note('m1', '2026-11-20'), note('d1', '2026-11-20', 'destacado'), note('m2', '2026-11-19')]
    expect(sortForDisplay(list).map((n) => n.id)).toEqual(['d1', 'm1', 'm2', 'a1'])
  })
})

describe('qué ve este equipo', () => {
  const state = join(dir, 'novedades-vistas.json')
  // Fuera de kywai cloud no salen las notas «solo nube»: la más nueva que ve este equipo puede no ser la primera.
  const VISIBLES = notesFor(PATCH_NOTES, false)

  it('primera vez en el equipo (aunque venga configurado): no sale nada y se dan todas por vistas', async () => {
    expect(await news.getWhatsNew()).toBeNull()
    expect(JSON.parse(readFileSync(state, 'utf8')).notas).toContain(VISIBLES[0].id)
  })

  it('después de actualizar salen solo las notas nuevas, una vez', async () => {
    writeFileSync(state, JSON.stringify({ notas: VISIBLES.slice(1).map((n) => n.id) }))
    const got = await news.getWhatsNew()
    expect(got?.notes?.map((n) => n.id)).toEqual([VISIBLES[0].id])
    expect(got?.version).toBe('0.1.0')
    news.markWhatsNewSeen()
    expect(await news.getWhatsNew()).toBeNull()
  })

  it('venía de la versión que enseñaba commits: salen las de la última semana', async () => {
    writeFileSync(state, JSON.stringify({ seen: '0.1.900' }))
    const got = await news.getWhatsNew()
    expect(got?.notes?.length).toBe(recentNotes(notesFor(PATCH_NOTES, false)).length)
  })

  it('los dispositivos reciben todas las notas, y los títulos en el idioma de la cuenta para Órbita', async () => {
    const got = await news.latestWhatsNew()
    expect(got?.to).toBe(VISIBLES[0].id)
    expect(got?.notes?.[0].id).toBe(VISIBLES[0].id)
    expect(got?.items).toContain(VISIBLES[0].titulo.en)
  })
})

describe('dónde salen las novedades', () => {
  it('en kywai 2.0 instalado (Tauri) y no en desarrollo', () => {
    expect(news.novedadesActivas({ KYWAI_TAURI: '1', KYWAI_INSTALADA: '1' })).toBe(true)
    // Las versiones de Tauri de antes solo ponían KYWAI_REPO al núcleo instalado.
    expect(news.novedadesActivas({ KYWAI_TAURI: '1', KYWAI_REPO: '/app' })).toBe(true)
    expect(news.novedadesActivas({ KYWAI_TAURI: '1' })).toBe(false)
    expect(news.novedadesActivas({})).toBe(false)
    expect(news.novedadesActivas({ KYWAI_CLOUD: '1' })).toBe(true)
  })
})
