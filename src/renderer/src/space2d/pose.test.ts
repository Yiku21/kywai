import { describe, expect, it } from 'vitest'
import { CELEBRATE_MS, SLEEP_AFTER_MS, leaderMood, poseFor } from './pose'

const now = 1_000_000

describe('poseFor', () => {
  it('sigue el estado del motor', () => {
    expect(poseFor({ activity: 'working', needsYou: false, now })).toBe('trabaja')
    expect(poseFor({ activity: 'thinking', needsYou: false, now })).toBe('piensa')
    expect(poseFor({ activity: 'waiting', needsYou: false, now })).toBe('espera')
    expect(poseFor({ activity: 'offline', needsYou: true, now })).toBe('duerme')
    expect(poseFor({ activity: 'error', needsYou: false, now })).toBe('error')
  })
  it('un aviso sin contestar manda sobre el trabajo', () => {
    expect(poseFor({ activity: 'working', needsYou: true, now })).toBe('te-necesita')
  })
  it('celebra un rato al terminar y luego reposa; duerme tras mucho sin hacer nada', () => {
    expect(poseFor({ activity: 'idle', needsYou: false, doneAt: now - 1000, now })).toBe('celebra')
    expect(poseFor({ activity: 'idle', needsYou: false, doneAt: now - CELEBRATE_MS - 1, now })).toBe('reposo')
    expect(poseFor({ activity: 'idle', needsYou: false, idleSince: now - SLEEP_AFTER_MS - 1, now })).toBe('duerme')
  })
})

describe('leaderMood', () => {
  it('la cotorra coordina mientras el equipo trabaja y avisa si alguien te necesita', () => {
    expect(leaderMood('reposo', ['trabaja', 'reposo'])).toBe('coordina')
    expect(leaderMood('reposo', ['trabaja', 'te-necesita'])).toBe('te-necesita')
    expect(leaderMood('piensa', ['reposo'])).toBe('piensa')
    expect(leaderMood('reposo', ['celebra'])).toBe('celebra')
    expect(leaderMood('duerme', ['duerme', 'duerme'])).toBe('duerme')
    expect(leaderMood('reposo', ['reposo'])).toBe('reposo')
  })
})
