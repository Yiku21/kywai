import { mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { isKywaiCommand } from '@shared/chatCommands'
import { emit } from './events'
import { initInbox, openInbox } from './inbox'
import { initWebWatch, parseWatchRequest, readWatchState, stopWebWatch, trackWatch, watchFinished, watchPrompt, watchRoutineName, watchRoutineRequest, watchSlug, WATCH_STATE } from './webWatch'

describe('/vigilar: la orden', () => {
  it('solo reconoce la orden y sus nombres cortos', () => {
    expect(parseWatchRequest('vigila esta web')).toBeNull()
    expect(parseWatchRequest('/vigilante x')).toBeNull()
    expect(parseWatchRequest('/vigilar')).toEqual({ url: '', hours: 6, condition: '' })
    expect(parseWatchRequest('/watch https://a.com')?.url).toBe('https://a.com')
    expect(isKywaiCommand('/vigilar https://a.com')).toBe(true)
  })

  it('saca la web, cada cuánto y la condición', () => {
    expect(parseWatchRequest('/vigilar https://tienda.com/p/123 cada 3 horas avísame si baja de 50 €')).toEqual({ url: 'https://tienda.com/p/123', hours: 3, condition: 'avísame si baja de 50 €' })
    expect(parseWatchRequest('/vigila tienda.com/zapatillas, cuando vuelva a haber stock')).toEqual({ url: 'https://tienda.com/zapatillas', hours: 6, condition: 'cuando vuelva a haber stock' })
    expect(parseWatchRequest('/vigilar https://github.com/x/y/releases cada día si sale una versión nueva.')).toEqual({ url: 'https://github.com/x/y/releases', hours: 24, condition: 'si sale una versión nueva.' })
    expect(parseWatchRequest('/vigilar https://a.com cada 2 días')?.hours).toBe(48)
    expect(parseWatchRequest('/vigilar https://a.com cada hora')?.hours).toBe(1)
    // Fuera de los límites de las rutinas, se ajusta.
    expect(parseWatchRequest('/vigilar https://a.com cada 30 días')?.hours).toBe(168)
    // Un correo no es una web.
    expect(parseWatchRequest('/vigilar pepe@correo.com')?.url).toBe('')
  })

  it('la carpeta, la rutina y su nombre', () => {
    expect(watchSlug('https://www.tienda.com/p/123?talla=42')).toBe('tienda.com-p-123-talla-42')
    expect(watchSlug('https://a.com/')).toBe('a.com')
    const req = { url: 'https://tienda.com/p/123', hours: 3, condition: 'si baja de 50 €' }
    expect(watchRoutineRequest(req)).toBe('/vigilar https://tienda.com/p/123 si baja de 50 €')
    // La rutina repite la orden y se entiende igual (sin el horario, que va en la rutina).
    expect(parseWatchRequest(watchRoutineRequest(req))).toEqual({ ...req, hours: 6 })
    expect(watchRoutineName(req)).toBe('Vigilar tienda.com: si baja de 50 €')
    expect(watchRoutineName({ ...req, condition: 'x'.repeat(80) }).length).toBeLessThanOrEqual(48)
  })

  it('el encargo compara con la vez anterior, escribe estado.json y no se salta las reglas de la web', () => {
    const p = watchPrompt({ url: 'https://a.com', hours: 6, condition: 'si baja de 50 €' }, { dir: 'vigilancias/a.com', lang: 'español', first: false })
    expect(p).toContain('Avisa solo si se cumple esto: si baja de 50 €')
    expect(p).toContain('vigilancias/a.com/ultima.md')
    expect(p).toContain(`vigilancias/a.com/${WATCH_STATE}`)
    expect(p).toContain('scrapling extract get')
    expect(p).toContain('no te saltes captchas')
    expect(p).toContain('en español')
    const first = watchPrompt({ url: 'https://a.com', hours: 6, condition: '' }, { dir: 'v/a', lang: 'English', first: true })
    expect(first).toContain('Es la primera vez')
    expect(first).toContain('cambia lo importante')
  })
})

describe('/vigilar: el aviso', () => {
  afterEach(() => stopWebWatch())

  it('lee estado.json solo si es de esta vez', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vigilar-'))
    expect(readWatchState(dir)).toBeNull()
    writeFileSync(join(dir, WATCH_STATE), JSON.stringify({ aviso: true, resumen: '  Bajó a 45 €  ', valor: '45 €' }))
    expect(readWatchState(dir)).toEqual({ aviso: true, resumen: 'Bajó a 45 €', valor: '45 €' })
    const old = new Date(Date.now() - 3600_000)
    utimesSync(join(dir, WATCH_STATE), old, old)
    expect(readWatchState(dir, Date.now() - 60_000)).toBeNull()
    writeFileSync(join(dir, WATCH_STATE), 'no es json')
    expect(readWatchState(dir)).toBeNull()
  })

  it('al terminar avisa en «Te necesita» una sola vez por cambio, con el botón de la página', () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    initWebWatch()
    const dir = mkdtempSync(join(tmpdir(), 'vigilar-'))
    // Sin aviso: nada.
    trackWatch('r1', { projectId: 'p', dir, url: 'https://www.tienda.com/p/1', startedAt: Date.now() - 5000 })
    writeFileSync(join(dir, WATCH_STATE), JSON.stringify({ aviso: false, resumen: 'Sigue a 60 €', valor: '60 €' }))
    emit({ kind: 'run.finished', runId: 'r1', projectId: 'p', ok: true })
    expect(openInbox().filter((i) => i.kind === 'watch')).toHaveLength(0)
    // Con aviso: sale.
    trackWatch('r2', { projectId: 'p', dir, url: 'https://www.tienda.com/p/1', startedAt: Date.now() - 5000 })
    writeFileSync(join(dir, WATCH_STATE), JSON.stringify({ aviso: true, resumen: 'Bajó de 60 € a 45 €', valor: '45 €' }))
    emit({ kind: 'run.finished', runId: 'r2', projectId: 'p', ok: true })
    const items = openInbox().filter((i) => i.kind === 'watch')
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe('Ha cambiado lo que vigilas en tienda.com')
    expect(items[0].detail).toBe('Bajó de 60 € a 45 €\nAhora: 45 €')
    expect(items[0].actions.find((a) => a.id === 'open-watch')?.url).toBe('https://www.tienda.com/p/1')
    // El mismo motivo otra vez no añade otro aviso.
    trackWatch('r3', { projectId: 'p', dir, url: 'https://www.tienda.com/p/1', startedAt: Date.now() - 5000 })
    writeFileSync(join(dir, WATCH_STATE), JSON.stringify({ aviso: true, resumen: 'Bajó de 60 € a 45 €', valor: '45 €' }))
    expect(watchFinished('r3')).toBe(true)
    expect(openInbox().filter((i) => i.kind === 'watch')).toHaveLength(1)
    // Una petición que no es de vigilar no hace nada.
    expect(watchFinished('otra')).toBe(false)
  })
})
