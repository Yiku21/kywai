import { describe, expect, it } from 'vitest'
import { GLIDE_FAST_MS, glideTravels, rippleRadius } from './touchFeedback'

describe('onda al pulsar', () => {
  it('llega hasta la esquina más lejana desde donde has pulsado', () => {
    expect(rippleRadius(0, 0, 30, 40)).toBeCloseTo(50)
    expect(rippleRadius(30, 40, 30, 40)).toBeCloseTo(50)
    expect(rippleRadius(15, 20, 30, 40)).toBeCloseTo(25)
  })
})

describe('resalte que se desliza', () => {
  it('viaja si el ratón va tranquilo y salta directo si va deprisa', () => {
    expect(glideTravels(true, 300, false)).toBe(true)
    expect(glideTravels(true, GLIDE_FAST_MS - 1, false)).toBe(false)
  })
  it('aparece en su sitio la primera vez y nunca viaja en modo tranquilo', () => {
    expect(glideTravels(false, 300, false)).toBe(false)
    expect(glideTravels(true, 300, true)).toBe(false)
  })
})
