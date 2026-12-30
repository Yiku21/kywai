import { describe, expect, it } from 'vitest'
import { horaEnZona, leerIcal, urlIcal } from './ical'

const DESDE = Date.UTC(2026, 10, 1)
const HASTA = Date.UTC(2027, 5, 1)
const cal = (...eventos: string[][]): string =>
  ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Trabajo', 'X-APPLE-CALENDAR-COLOR:#FF2968', ...eventos.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n')

describe('leerIcal', () => {
  it('lee nombre, color, días enteros, hora con zona y textos escapados', () => {
    const r = leerIcal(
      cal(
        ['UID:a', 'SUMMARY:Navidad', 'DTSTART;VALUE=DATE:20261225', 'DTEND;VALUE=DATE:20261226'],
        [
          'UID:b',
          'SUMMARY:Dentista\\, revisión',
          'DTSTART;TZID=America/Chicago:20261216T103000',
          'DTEND;TZID=America/Chicago:20261216T113000',
          'DESCRIPTION:Línea 1\\nLínea 2',
          'LOCATION:Calle 5',
          'BEGIN:VALARM',
          'TRIGGER:-PT15M',
          'END:VALARM'
        ],
        ['UID:c', 'SUMMARY:Llamada', 'DTSTART:20261217T150000Z', 'DURATION:PT30M'],
        ['UID:d', 'SUMMARY:Cancelada', 'STATUS:CANCELLED', 'DTSTART:20261218T150000Z']
      ),
      DESDE,
      HASTA
    )
    expect(r.nombre).toBe('Trabajo')
    expect(r.color).toBe('#ff2968')
    expect(r.eventos.map((e) => e.titulo)).toEqual(['Navidad', 'Dentista, revisión', 'Llamada'])
    expect(r.eventos[0]).toMatchObject({
      todoElDia: true,
      at: Date.UTC(2026, 11, 25),
      fin: Date.UTC(2026, 11, 26)
    })
    expect(r.eventos[1]).toMatchObject({
      at: Date.parse('2026-12-16T16:30:00Z'),
      fin: Date.parse('2026-12-16T17:30:00Z'),
      texto: 'Línea 1\nLínea 2',
      ubicacion: 'Calle 5'
    })
    expect(r.eventos[2]).toMatchObject({
      at: Date.parse('2026-12-17T15:00:00Z'),
      fin: Date.parse('2026-12-17T15:30:00Z')
    })
  })

  it('las líneas largas partidas se juntan', () => {
    const r = leerIcal(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:x', 'SUMMARY:Reunión muy', '  larga', 'DTSTART:20261217T150000Z', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), DESDE, HASTA)
    expect(r.eventos[0]?.titulo).toBe('Reunión muy larga')
  })

  it('repite cada semana a la misma hora de pared aunque cambie el horario de verano, sin las excluidas y con los cambios', () => {
    const r = leerIcal(
      cal(
        [
          'UID:w',
          'SUMMARY:Clase',
          'DTSTART;TZID=Central Standard Time:20270301T090000',
          'DTEND;TZID=Central Standard Time:20270301T100000',
          'RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=4',
          'EXDATE;TZID=Central Standard Time:20270308T090000'
        ],
        ['UID:w', 'RECURRENCE-ID;TZID=Central Standard Time:20270322T090000', 'SUMMARY:Clase (cambiada)', 'DTSTART;TZID=Central Standard Time:20270322T110000']
      ),
      DESDE,
      HASTA
    )
    const horas = r.eventos.map((e) => [e.titulo, new Date(e.at).toISOString()]).sort((a, b) => a[1]!.localeCompare(b[1]!))
    expect(horas).toEqual([
      ['Clase', '2027-03-01T15:00:00.000Z'],
      // El 14 de marzo de 2027 empieza el horario de verano en Chicago: sigue a las 9:00 de allí.
      ['Clase', '2027-03-15T14:00:00.000Z'],
      ['Clase (cambiada)', '2027-03-22T16:00:00.000Z']
    ])
  })

  it('cumpleaños cada año, el segundo martes de cada mes y cada 2 días hasta una fecha', () => {
    const anual = leerIcal(cal(['UID:y', 'SUMMARY:Cumple', 'DTSTART;VALUE=DATE:19900105', 'RRULE:FREQ=YEARLY']), DESDE, HASTA)
    expect(anual.eventos.map((e) => new Date(e.at).toISOString().slice(0, 10))).toEqual(['2027-01-05'])
    const mensual = leerIcal(cal(['UID:m', 'SUMMARY:Junta', 'DTSTART:20261110T170000Z', 'RRULE:FREQ=MONTHLY;BYDAY=2TU;UNTIL=20270201T000000Z']), DESDE, HASTA)
    expect(mensual.eventos.map((e) => new Date(e.at).toISOString().slice(0, 10))).toEqual(['2026-11-10', '2026-12-08', '2027-01-12'])
    const diaria = leerIcal(cal(['UID:d', 'SUMMARY:Pastilla', 'DTSTART:20261228T130000Z', 'RRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20270103T235959Z']), DESDE, HASTA)
    expect(diaria.eventos.map((e) => new Date(e.at).toISOString().slice(0, 10))).toEqual(['2026-12-28', '2026-12-30', '2027-01-01', '2027-01-03'])
  })

  it('un evento de varios días que empezó antes del rango sigue saliendo; fuera del rango no', () => {
    const r = leerIcal(cal(['UID:v', 'SUMMARY:Viaje', 'DTSTART;VALUE=DATE:20261028', 'DTEND;VALUE=DATE:20261104'], ['UID:z', 'SUMMARY:Lejos', 'DTSTART:20280101T000000Z']), DESDE, HASTA)
    expect(r.eventos.map((e) => e.titulo)).toEqual(['Viaje'])
  })
})

describe('urlIcal y horaEnZona', () => {
  it('webcal pasa a https; http, con usuario o basura no valen', () => {
    expect(urlIcal(' webcal://calendar.yahoo.com/x.ics ')).toBe('https://calendar.yahoo.com/x.ics')
    expect(urlIcal('http://ejemplo.com/a.ics')).toBeNull()
    expect(urlIcal('https://yo:clave@ejemplo.com/a.ics')).toBeNull()
    expect(urlIcal('no es un enlace')).toBeNull()
  })

  it('la hora de pared en una zona', () => {
    expect(new Date(horaEnZona(2026, 6, 1, 9, 0, 0, 'America/Chicago')).toISOString()).toBe('2026-07-01T14:00:00.000Z')
    expect(new Date(horaEnZona(2026, 11, 1, 9, 0, 0, 'Asia/Tokyo')).toISOString()).toBe('2026-12-01T00:00:00.000Z')
  })
})
