import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ConnectorAccount } from '@shared/connectors'
import { avisoCalendarios, buscarCuenta, leerCalendariosGoogle, leerListaGoogle, type EstadoGoogleCalendario } from '@shared/googleCalendario'
import {
  colorGoogleCalendario,
  anadirIcal,
  crearEventoGoogle,
  descargarIcalPara,
  estadoGoogleCalendario,
  initGoogleCalendario,
  quitarIcal,
  refrescarEnlaces,
  sincronizarGoogleCalendario,
  stopGoogleCalendario,
  verCalendarioGoogle,
  type PortalCalendario
} from './googleCalendario'

const DIA = 86_400_000
const NOW = Date.UTC(2026, 11, 13, 12)

/** Un portal falso con dos cuentas: la personal (con Cumpleaños) y la del trabajo. */
function portalFalso() {
  const llamadas: Array<{ tool: string; account: string; args: Record<string, unknown> }> = []
  const p = {
    cuentas: [
      { id: 'ca_personal', name: '' },
      { id: 'ca_trabajo', name: 'trabajo@empresa.test' }
    ] as ConnectorAccount[],
    cuentasMs: [] as ConnectorAccount[],
    canAct: true,
    llamadas,
    async accounts(slug: string) {
      return slug === 'outlook' ? { accounts: p.cuentasMs, canAct: true } : { accounts: p.cuentas, canAct: p.canAct }
    },
    async execute(tool: string, account: string, args: Record<string, unknown>) {
      llamadas.push({ tool, account, args })
      if (tool === 'GOOGLECALENDAR_LIST_CALENDARS') {
        return account === 'ca_personal'
          ? { response_data: { items: [{ id: 'yo@gmail.test', summary: 'yo@gmail.test', primary: true, backgroundColor: '#4986E7', selected: true }, { id: 'cumple', summary: 'Cumpleaños', backgroundColor: '#16A765' }] } }
          : { items: [{ id: 'trabajo@empresa.test', summary: 'trabajo@empresa.test', primary: true, backgroundColor: '#E67C73' }] }
      }
      if (tool === 'GOOGLECALENDAR_EVENTS_LIST') {
        const items =
          args.calendarId === 'cumple'
            ? [{ id: 'c1', summary: 'Cumple de Ana', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } }]
            : account === 'ca_personal'
              ? [
                  { id: 'v1', summary: 'Vuelo a Lisboa', location: 'Madrid MAD', description: 'Vuelo <b>XX 1234</b><br>Asiento 3C', start: { dateTime: '2026-12-08T12:00:00-06:00' }, end: { dateTime: '2026-12-08T15:02:00-06:00' } },
                  { id: 'x', status: 'cancelled', start: { dateTime: '2026-12-09T12:00:00Z' } }
                ]
              : [{ id: 't1', summary: 'Reunión', start: { dateTime: '2026-12-15T15:00:00Z' }, end: { dateTime: '2026-12-15T16:00:00Z' } }]
        return { data: { items, summary: String(args.calendarId) } }
      }
      if (tool === 'GOOGLECALENDAR_CREATE_EVENT') return { response_data: { id: 'nuevo1' } }
      if (tool === 'OUTLOOK_LIST_CALENDARS')
        return { data: { value: [{ id: 'AAMk1', name: 'Calendar', hexColor: '', color: 'lightGreen', isDefaultCalendar: true }, { id: 'AAMk2', name: 'Festivos de Estados Unidos', hexColor: '#E03131' }] } }
      if (tool === 'OUTLOOK_GET_CALENDAR_VIEW') {
        if (args.top) throw new Error('top no admitido')
        return args.calendar_id === 'AAMk2'
          ? { value: [{ id: 'f1', subject: 'Navidad', isAllDay: true, start: { dateTime: '2026-12-25T00:00:00.0000000', timeZone: 'UTC' }, end: { dateTime: '2026-12-26T00:00:00.0000000', timeZone: 'UTC' } }] }
          : {
              response_data: {
                value: [
                  {
                    id: 'm1',
                    subject: 'Junta de equipo',
                    body: { contentType: 'html', content: '<html><body><p>Hola</p><p>Enlace https://teams.microsoft.com/x</p></body></html>' },
                    start: { dateTime: '2026-12-16T15:00:00.0000000', timeZone: 'UTC' },
                    end: { dateTime: '2026-12-16T16:00:00.0000000', timeZone: 'UTC' },
                    location: { displayName: 'Sala 2' },
                    webLink: 'https://outlook.office365.com/owa/?itemid=m1',
                    attendees: [{ status: { response: 'accepted' } }, { status: { response: 'none' } }]
                  },
                  { id: 'm2', subject: 'Cancelada', isCancelled: true, start: { dateTime: '2026-12-17T15:00:00.0000000', timeZone: 'UTC' } }
                ]
              }
            }
      }
      if (tool === 'OUTLOOK_CALENDAR_CREATE_EVENT') return { data: { id: 'msnuevo' } }
      throw new Error('herramienta inesperada')
    }
  }
  return p
}

let dir = ''
let avisos: EstadoGoogleCalendario[] = []

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cowork-gcal-'))
  avisos = []
})

afterEach(() => {
  stopGoogleCalendario()
  rmSync(dir, { recursive: true, force: true })
})

function iniciar(p: PortalCalendario): void {
  initGoogleCalendario({ workspaceRoot: dir, portal: p, avisar: (e) => void avisos.push(e), firstCheckMs: 3_600_000 })
}

describe('Google Calendar con varias cuentas', () => {
  it('trae cada cuenta y cada uno de sus calendarios, con su color', async () => {
    const p = portalFalso()
    iniciar(p)
    const e = await sincronizarGoogleCalendario({ now: NOW })
    expect(e.cuentas?.map((c) => [c.nombre, c.color, c.calendarios.length])).toEqual([
      ['yo@gmail.test', '#4986e7', 2],
      ['trabajo@empresa.test', '#e67c73', 1]
    ])
    expect(e.eventos.map((x) => x.titulo).sort()).toEqual(['Cumple de Ana', 'Reunión', 'Vuelo a Lisboa'])
    const vuelo = e.eventos.find((x) => x.googleId === 'v1')!
    expect(vuelo).toMatchObject({ cuenta: 'ca_personal', ubicacion: 'Madrid MAD', texto: 'Vuelo XX 1234\nAsiento 3C', at: Date.parse('2026-12-08T18:00:00Z') })
    expect(e.eventos.find((x) => x.googleId === 'c1')).toMatchObject({ todoElDia: true, calendario: 'cumple' })
    // Se pide un rango de un mes atrás a seis meses vista, con los eventos repetidos ya separados.
    const lista = p.llamadas.find((l) => l.tool === 'GOOGLECALENDAR_EVENTS_LIST')!
    expect(lista.args).toMatchObject({ singleEvents: true, timeMin: new Date(NOW - 31 * DIA).toISOString() })
    // Queda guardado para el próximo arranque.
    expect(JSON.parse(readFileSync(join(dir, 'google-calendar.json'), 'utf8')).eventos).toHaveLength(3)
    expect(avisos.at(-1)?.eventos).toHaveLength(3)
  })

  it('solo vuelve a traer una cuenta una vez al día, salvo «Sincronizar ahora» o una cuenta nueva', async () => {
    const p = portalFalso()
    iniciar(p)
    await sincronizarGoogleCalendario({ now: NOW })
    const antes = p.llamadas.length
    await sincronizarGoogleCalendario({ now: NOW + 3_600_000 })
    expect(p.llamadas.length).toBe(antes)
    p.cuentas = [...p.cuentas, { id: 'ca_otra', name: 'otra@gmail.test' }]
    await sincronizarGoogleCalendario({ now: NOW + 3_600_000 })
    expect(new Set(p.llamadas.slice(antes).map((l) => l.account))).toEqual(new Set(['ca_otra']))
    const n = p.llamadas.length
    await sincronizarGoogleCalendario({ now: NOW + 25 * 3_600_000 })
    expect(p.llamadas.length).toBeGreaterThan(n)
    const m = p.llamadas.length
    await sincronizarGoogleCalendario({ now: NOW + 25 * 3_600_000, todas: true })
    expect(p.llamadas.length).toBeGreaterThan(m)
  })

  it('una cuenta que se quitó se va con sus eventos', async () => {
    const p = portalFalso()
    iniciar(p)
    await sincronizarGoogleCalendario({ now: NOW })
    p.cuentas = p.cuentas.filter((c) => c.id !== 'ca_trabajo')
    const e = await sincronizarGoogleCalendario({ now: NOW + 1000 })
    expect(e.cuentas?.map((c) => c.id)).toEqual(['ca_personal'])
    expect(e.eventos.some((x) => x.cuenta === 'ca_trabajo')).toBe(false)
  })

  it('el color y la casilla de cada calendario se eligen aquí y se conservan', async () => {
    const p = portalFalso()
    iniciar(p)
    await sincronizarGoogleCalendario({ now: NOW })
    colorGoogleCalendario('ca_trabajo', null, '#2F9E44')
    verCalendarioGoogle('ca_personal', 'cumple', false)
    const e = await sincronizarGoogleCalendario({ now: NOW + 2 * DIA })
    expect(e.cuentas?.find((c) => c.id === 'ca_trabajo')?.color).toBe('#2f9e44')
    expect(e.cuentas?.find((c) => c.id === 'ca_trabajo')?.calendarios[0]?.color).toBe('#2f9e44')
    expect(e.eventos.some((x) => x.calendario === 'cumple')).toBe(false)
    expect(() => colorGoogleCalendario('ca_trabajo', null, 'rojo')).toThrow()
  })

  it('crea el evento en la cuenta elegida y ya sale en kywai', async () => {
    const p = portalFalso()
    iniciar(p)
    await sincronizarGoogleCalendario({ now: NOW })
    const at = new Date(2026, 11, 20, 10, 30).getTime()
    const ev = await crearEventoGoogle({ cuenta: 'ca_trabajo', titulo: 'Dentista', at, minutos: 90 }, 'America/Chicago')
    const crear = p.llamadas.find((l) => l.tool === 'GOOGLECALENDAR_CREATE_EVENT')!
    expect(crear.account).toBe('ca_trabajo')
    expect(crear.args).toMatchObject({ summary: 'Dentista', start_datetime: '2026-12-20T10:30:00', event_duration_hour: 1, event_duration_minutes: 30, timezone: 'America/Chicago' })
    expect(ev).toMatchObject({ googleId: 'nuevo1', cuenta: 'ca_trabajo', fin: at + 90 * 60_000 })
    expect(estadoGoogleCalendario().eventos.some((x) => x.googleId === 'nuevo1')).toBe(true)
    await expect(crearEventoGoogle({ cuenta: 'ca_nadie', titulo: 'x', at }, null)).rejects.toThrow()
  })

  it('si una cuenta falla, se apunta el motivo y las demás siguen', async () => {
    const p = portalFalso()
    const normal = p.execute
    p.execute = async (tool, account, args) => {
      if (account === 'ca_trabajo') throw new Error('Google Calendar no respondió.')
      return normal(tool, account, args)
    }
    iniciar(p)
    const e = await sincronizarGoogleCalendario({ now: NOW })
    expect(e.cuentas?.find((c) => c.id === 'ca_trabajo')?.error).toBe('Google Calendar no respondió.')
    expect(e.eventos.length).toBe(2)
  })
})

describe('Outlook / Microsoft 365', () => {
  it('trae sus calendarios y eventos, y crea eventos en UTC', async () => {
    const p = portalFalso()
    p.cuentas = []
    p.cuentasMs = [{ id: 'ca_ms', name: 'yo@outlook.test' }]
    iniciar(p)
    const e = await sincronizarGoogleCalendario({ now: NOW })
    expect(e.cuentas?.map((c) => [c.proveedor, c.nombre, c.color, c.calendarios.length])).toEqual([['microsoft', 'yo@outlook.test', '#2f9e44', 2]])
    const junta = e.eventos.find((x) => x.googleId === 'm1')!
    expect(junta).toMatchObject({ at: Date.parse('2026-12-16T15:00:00Z'), fin: Date.parse('2026-12-16T16:00:00Z'), ubicacion: 'Sala 2', texto: 'Hola\nEnlace https://teams.microsoft.com/x', invitados: { total: 2, si: 1 } })
    expect(junta.enlace).toMatch(/^https:\/\/outlook\.office365\.com\//)
    expect(e.eventos.find((x) => x.googleId === 'f1')).toMatchObject({ todoElDia: true, at: Date.UTC(2026, 11, 25) })
    expect(e.eventos.some((x) => x.googleId === 'm2')).toBe(false)
    // El principal sin calendar_id; los demás con el suyo.
    const vistas = p.llamadas.filter((l) => l.tool === 'OUTLOOK_GET_CALENDAR_VIEW' && !l.args.top)
    expect(vistas.map((l) => l.args.calendar_id)).toEqual([undefined, 'AAMk2'])
    const at = Date.UTC(2026, 11, 20, 16, 30)
    const ev = await crearEventoGoogle({ cuenta: 'ca_ms', titulo: 'Dentista', at, minutos: 45 }, 'America/Chicago')
    expect(p.llamadas.at(-1)).toMatchObject({ tool: 'OUTLOOK_CALENDAR_CREATE_EVENT', account: 'ca_ms', args: { subject: 'Dentista', start_datetime: '2026-12-20T16:30:00', end_datetime: '2026-12-20T17:15:00', time_zone: 'UTC' } })
    expect(ev).toMatchObject({ googleId: 'msnuevo', calendario: 'AAMk1' })
  })
})

describe('aviso de calendarios atrasados', () => {
  const cuenta = (id: string, sincronizada: number | null, error: string | null = null) => ({ id, nombre: id, color: '', calendarios: [], sincronizada, error })

  it('calla al día o recién añadida, y pasada una hora dice desde cuándo', () => {
    expect(avisoCalendarios([], NOW)).toBeNull()
    expect(avisoCalendarios([cuenta('a', NOW - 3_600_000), cuenta('b', null)], NOW)).toBeNull()
    expect(avisoCalendarios([cuenta('a', NOW - 2 * 3_600_000), cuenta('b', NOW - 5 * 3_600_000)], NOW)).toEqual({ fallan: [], desde: NOW - 5 * 3_600_000 })
  })

  it('un fallo avisa siempre y manda sobre el atraso de las demás', () => {
    const rota = cuenta('rota', NOW - 60_000, 'sin permiso')
    expect(avisoCalendarios([cuenta('a', NOW - 5 * 3_600_000), rota], NOW)).toEqual({ fallan: [rota], desde: null })
  })
})

describe('otros calendarios por enlace iCal', () => {
  const ICS = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Familia', 'BEGIN:VEVENT', 'UID:cumple', 'SUMMARY:Cumple de Leo', 'DTSTART;VALUE=DATE:20261218', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')

  it('se añade por su enlace (webcal también), se lee y se quita', async () => {
    const pedidos: string[] = []
    descargarIcalPara(async (url) => (pedidos.push(url), ICS))
    const p = portalFalso()
    iniciar(p)
    await sincronizarGoogleCalendario({ now: NOW })
    const e = await anadirIcal('webcal://p01-caldav.icloud.com/published/2/abc')
    expect(pedidos).toEqual(['https://p01-caldav.icloud.com/published/2/abc'])
    const ical = e.cuentas!.find((c) => c.proveedor === 'ical')!
    expect(ical.nombre).toBe('Familia')
    expect(e.eventos.find((x) => x.cuenta === ical.id)).toMatchObject({ titulo: 'Cumple de Leo', todoElDia: true, at: Date.UTC(2026, 11, 18) })
    await expect(anadirIcal('https://p01-caldav.icloud.com/published/2/abc')).rejects.toThrow()
    await expect(crearEventoGoogle({ cuenta: ical.id, titulo: 'x', at: NOW }, null)).rejects.toThrow()
    // Una vuelta del portal no se lleva el calendario por enlace.
    expect((await sincronizarGoogleCalendario({ now: NOW + 1000, todas: true })).cuentas?.some((c) => c.id === ical.id)).toBe(true)
    expect(quitarIcal(ical.id).eventos.some((x) => x.cuenta === ical.id)).toBe(false)
  })

  it('al abrir el Calendario se traen los enlaces con más de una hora, sin gastar acciones de Google', async () => {
    let bajadas = 0
    let falla = false
    descargarIcalPara(async () => {
      bajadas++
      if (falla) throw new Error('sin red')
      return ICS
    })
    const p = portalFalso()
    iniciar(p)
    await sincronizarGoogleCalendario({ now: NOW })
    await anadirIcal('https://p01-caldav.icloud.com/published/2/abc')
    const traida = estadoGoogleCalendario().cuentas!.find((c) => c.proveedor === 'ical')!.sincronizada!
    const llamadas = p.llamadas.length
    bajadas = 0
    await refrescarEnlaces(traida + 60_000)
    expect(bajadas).toBe(0)
    await refrescarEnlaces(traida + 3_600_001)
    expect(bajadas).toBe(1)
    expect(p.llamadas.length).toBe(llamadas)
    // Si falla, se conservan los eventos y la cuenta dice por qué.
    falla = true
    const e = await refrescarEnlaces(traida + 3 * 3_600_000)
    expect(e.sincronizando).toBe(false)
    expect(e.cuentas!.find((c) => c.proveedor === 'ical')).toMatchObject({ error: 'sin red', sincronizada: traida + 3_600_001 })
    expect(e.eventos.some((x) => x.titulo === 'Cumple de Leo')).toBe(true)
  })

  it('no se queda un enlace que no se puede leer, ni uno que no es https', async () => {
    descargarIcalPara(async () => {
      throw new Error('El calendario respondió 404.')
    })
    iniciar(portalFalso())
    await expect(anadirIcal('https://ejemplo.test/no.ics')).rejects.toThrow('404')
    await expect(anadirIcal('http://192.168.1.2/cal.ics')).rejects.toThrow()
    expect(estadoGoogleCalendario().cuentas ?? []).toEqual([])
  })
})

describe('lectura de lo que devuelve Google', () => {
  it('lee la lista con o sin envoltorio y la página siguiente', () => {
    const r = leerListaGoogle('ca', 'primary', { data: { response_data: { items: [{ id: 'a', start: { dateTime: '2026-01-01T10:00:00Z' } }], nextPageToken: 'p2' } } })
    expect(r.eventos[0]).toMatchObject({ id: 'ca:primary:a', titulo: 'Sin título' })
    expect(r.siguiente).toBe('p2')
  })

  it('los calendarios ocultos en Google empiezan sin marcar', () => {
    const r = leerCalendariosGoogle({ items: [{ id: 'a', summary: 'A', selected: false }, { id: 'b', summaryOverride: 'Festivos', summary: 'x', backgroundColor: 'nada' }] })
    expect(r.calendarios.map((c) => [c.nombre, c.visible, c.color])).toEqual([
      ['A', false, '#1f7cf2'],
      ['Festivos', true, '#1f7cf2']
    ])
  })

  it('un agente nombra la cuenta por su correo o parte de él', () => {
    const cuentas = [
      { id: 'ca_1', nombre: 'yo@gmail.com', color: '', calendarios: [], sincronizada: null, error: null },
      { id: 'ca_2', nombre: 'yo@empresa.com', color: '', calendarios: [], sincronizada: null, error: null }
    ]
    expect(buscarCuenta(cuentas, 'empresa')?.id).toBe('ca_2')
    expect(buscarCuenta(cuentas, 'YO@GMAIL.COM')?.id).toBe('ca_1')
    expect(buscarCuenta(cuentas, 'yo')).toBeNull()
    expect(buscarCuenta(cuentas, '')).toBeNull()
  })
})
