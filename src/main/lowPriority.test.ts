// @vitest-environment node
// Prioridad baja del trabajo pesado de fondo: los programas que lanza el estudio de vídeo (ComfyUI en modo CPU, ffmpeg,
// voces) no deben competir con la interfaz de kywai por la CPU.
import { afterEach, describe, expect, it } from 'vitest'
import { constants, getPriority } from 'node:os'
import { spawn } from 'node:child_process'
import { lowerPriority } from './lowPriority'
import { runJob } from './longJob'

const BELOW = constants.priority.PRIORITY_BELOW_NORMAL
const PRINT_PRIORITY = 'console.log("PRIO:" + require("os").getPriority())'

afterEach(() => {
  delete process.env.KYWAI_JOBS_NORMAL_PRIORITY
})

describe('lowerPriority', () => {
  it('baja la prioridad de un programa ya lanzado', async () => {
    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], { stdio: 'ignore' })
    try {
      const before = getPriority(child.pid!)
      expect(lowerPriority(child.pid)).toBe(true)
      expect(getPriority(child.pid!)).toBe(BELOW)
      expect(before).not.toBe(BELOW)
    } finally {
      child.kill()
    }
  })

  it('no lanza nada si no hay proceso o ya terminó', () => {
    expect(lowerPriority(undefined)).toBe(false)
    expect(lowerPriority(2_147_483_000)).toBe(false)
  })

  it('KYWAI_JOBS_NORMAL_PRIORITY=1 lo apaga', async () => {
    process.env.KYWAI_JOBS_NORMAL_PRIORITY = '1'
    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], { stdio: 'ignore' })
    try {
      expect(lowerPriority(child.pid)).toBe(false)
      expect(getPriority(child.pid!)).not.toBe(BELOW)
    } finally {
      child.kill()
    }
  })
})

describe('runJob y la prioridad', () => {
  it('lanza los trabajos de fondo con prioridad baja', async () => {
    // La prioridad se baja justo después de arrancar: el hijo espera un poco antes de mirarla,
    // que en un equipo cargado (el Mac de las pruebas) podía mirarla antes y ver la normal.
    const r = await runJob(process.execPath, ['-e', `setTimeout(() => { ${PRINT_PRIORITY} }, 500)`], { timeoutMs: 10_000 })
    expect(r.out.trim()).toBe(`PRIO:${BELOW}`)
  })

  it('con priority: "normal" no la toca', async () => {
    const r = await runJob(process.execPath, ['-e', PRINT_PRIORITY], { timeoutMs: 10_000, priority: 'normal' })
    expect(r.out.trim()).not.toBe(`PRIO:${BELOW}`)
  })
})
