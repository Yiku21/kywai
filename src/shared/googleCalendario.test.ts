import { describe, expect, it } from 'vitest'
import { diaGoogleLocal, diaGoogleTexto, eventosGoogleLocales, leerListaGoogle } from './googleCalendario'

describe('días enteros de Google', () => {
  it('Navidad es el 25 aunque el núcleo y la pantalla vayan en zonas distintas', () => {
    const [e] = leerListaGoogle('c', 'fest', { items: [{ id: 'n', summary: 'Navidad', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } }] }).eventos
    expect(e).toMatchObject({ todoElDia: true, at: Date.UTC(2026, 11, 25), fin: Date.UTC(2026, 11, 26) })
    expect(diaGoogleTexto(e!.at)).toBe('2026-12-25')
    const local = new Date(diaGoogleLocal(e!.at))
    expect([local.getFullYear(), local.getMonth(), local.getDate(), local.getHours()]).toEqual([2026, 11, 25, 0])
    const [l] = eventosGoogleLocales([e!])
    expect(new Date(l!.fin!).getDate()).toBe(26)
  })
})

describe('sin repetidos', () => {
  it('los festivos que traen varias cuentas salen una vez', async () => {
    const { sinRepetidos } = await import('./googleCalendario')
    const fest = 'es.usa#holiday@group.v.calendar.google.com'
    const base = { calendario: fest, googleId: 'navidad', titulo: 'Navidad', at: Date.UTC(2026, 11, 25), fin: Date.UTC(2026, 11, 26), todoElDia: true }
    const eventos = [
      { ...base, id: `a:${fest}:navidad`, cuenta: 'a' },
      { ...base, id: `b:${fest}:navidad`, cuenta: 'b' },
      { ...base, id: 'c:otro#holiday:x', cuenta: 'c', calendario: 'en.usa#holiday@group.v.calendar.google.com', googleId: 'x' },
      { id: 'a:primary:1', cuenta: 'a', calendario: 'primary', googleId: '1', titulo: 'Cena', at: 1 },
      { id: 'b:primary:1', cuenta: 'b', calendario: 'primary', googleId: '1', titulo: 'Otra cena', at: 1 }
    ]
    expect(sinRepetidos(eventos).map((e) => e.id)).toEqual([`a:${fest}:navidad`, 'a:primary:1'])
  })
})
