// @vitest-environment node
// Vigilante de trabajos largos: un programa de fondo nunca deja a kywai esperando para siempre, se corta con todo lo
// que abrió y dice por qué. (El caso que lo originó, el render de casi 4 horas, está en videoStudioRun.test.ts.)
import { describe, expect, it } from 'vitest'
import { JOB_TIMEOUT_MS, cutReason, liveJobs, quietJobs, runJob, runJobTold, watchJobs, winShellCall } from './longJob'

const posix = process.platform !== 'win32'
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe('runJob', () => {
  it('devuelve la salida y el código, y avisa de cada línea (también la última sin salto)', async () => {
    const lines: string[] = []
    const r = await runJob(process.execPath, ['-e', 'console.log("uno"); process.stdout.write("dos")'], { timeoutMs: 10_000, onLine: (l) => lines.push(l) })
    expect(r).toMatchObject({ code: 0 })
    expect(r.cut).toBeUndefined()
    expect(lines).toEqual(['uno', 'dos'])
  })

  it('un programa que no existe no lanza una excepción: código -1 con el motivo', async () => {
    const r = await runJob('kywai-no-existe-este-programa', [], { timeoutMs: 5000 })
    expect(r.code).not.toBe(0)
    expect(r.out).not.toBe('')
  })

  it('le pasa por la entrada lo que tiene que leer (la voz del sistema lee de ahí el texto) y la cierra', async () => {
    const read = 'let t = ""; process.stdin.on("data", (c) => (t += c)); process.stdin.on("end", () => console.log("LEÍDO:" + t))'
    const r = await runJob(process.execPath, ['-e', read], { timeoutMs: 10_000, input: 'Hola, ¿qué tal? «ñ»' })
    expect(r).toMatchObject({ code: 0 })
    expect(r.out.trim()).toBe('LEÍDO:Hola, ¿qué tal? «ñ»')
    // Un programa que se cierra sin leer la entrada no rompe nada.
    const big = await runJob(process.execPath, ['-e', 'process.exit(3)'], { timeoutMs: 10_000, input: 'x'.repeat(2_000_000) })
    expect(big.code).toBe(3)
  })

  it('guarda solo el final de la salida', async () => {
    const r = await runJob(process.execPath, ['-e', 'console.log("a".repeat(5000) + "FIN")'], { timeoutMs: 10_000, keep: 100 })
    expect(r.out.length).toBeLessThanOrEqual(100)
    expect(r.out).toContain('FIN')
  })

  it.runIf(posix)('con shell: una orden entera, con tuberías', async () => {
    const r = await runJob('echo hola | tr a-z A-Z', [], { shell: true, timeoutMs: 10_000 })
    expect(r.code).toBe(0)
    expect(r.out.trim()).toBe('HOLA')
  })

  it.runIf(posix)('al pasarse del tiempo mata también a los nietos, que ya no siguen por detrás', async () => {
    const t0 = Date.now()
    // El nieto dice su pid, hereda la salida y duraría un minuto.
    const r = await runJob('sleep 60 & echo $!; sleep 60', [], { shell: true, timeoutMs: 400 })
    expect(r.cut).toBe('timeout')
    expect(Date.now() - t0).toBeLessThan(12_000)
    const pid = Number(r.out.trim().split('\n')[0])
    expect(pid).toBeGreaterThan(0)
    for (let i = 0; i < 60 && alive(pid); i++) await new Promise((ok) => setTimeout(ok, 100))
    expect(alive(pid)).toBe(false)
  }, 25_000)

  it.runIf(posix)('lo que está en marcha sale en liveJobs y desaparece al acabar', async () => {
    const ac = new AbortController()
    const p = runJob('sleep', ['30'], { timeoutMs: 60_000, signal: ac.signal, label: 'Prueba: dormir' })
    const mine = liveJobs().find((j) => j.label === 'Prueba: dormir')
    expect(mine).toBeTruthy()
    expect(mine!.deadline - mine!.startedAt).toBe(60_000)
    ac.abort()
    expect((await p).cut).toBe('abort')
    expect(liveJobs().some((j) => j.label === 'Prueba: dormir')).toBe(false)
  }, 25_000)
})

describe('el motivo, en palabras de usuario', () => {
  it('cutReason dice cuánto esperó', () => {
    expect(cutReason({ cut: 'timeout' }, { timeoutMs: 20 * 60_000 })).toContain('más de 20 min')
    expect(cutReason({ cut: 'timeout' })).toContain(`más de ${JOB_TIMEOUT_MS / 60_000} min`)
    expect(cutReason({ cut: 'idle' }, { idleMs: 10 * 60_000 })).toContain('10 min sin avanzar')
    expect(cutReason({})).toBe('')
  })

  it.runIf(posix)('runJobTold lo deja como última línea de la salida', async () => {
    const r = await runJobTold('sh', ['-c', 'echo trabajando; sleep 60'], { timeoutMs: 300 })
    expect(r.cut).toBe('timeout')
    expect(r.out.split('\n').pop()).toContain('tardaba demasiado')
    expect(r.out).toContain('trabajando')
  }, 25_000)
})

describe('nada se queda colgado sin avisar', () => {
  it.runIf(posix)('avisa una vez del programa que lleva mucho callado y dice cuándo acaba', async () => {
    const gone: string[] = []
    const stop = watchJobs({ quiet: () => undefined, gone: (j) => gone.push(j.label) }, 60_000)
    const ac = new AbortController()
    const p = runJob('sleep', ['30'], { timeoutMs: 60_000, signal: ac.signal, label: 'Prueba: callado' })
    // Recién lanzado no está callado; pasado el margen, sí (y solo se avisa una vez).
    expect(quietJobs(Date.now(), 10 * 60_000).some((j) => j.label === 'Prueba: callado')).toBe(false)
    const later = Date.now() + 11 * 60_000
    expect(quietJobs(later).map((j) => j.label)).toContain('Prueba: callado')
    expect(quietJobs(later).map((j) => j.label)).not.toContain('Prueba: callado')
    ac.abort()
    await p
    expect(gone).toEqual(['Prueba: callado'])
    stop()
  }, 25_000)

  it('de un programa que acaba sin haber avisado no se dice nada', async () => {
    const gone: string[] = []
    const stop = watchJobs({ quiet: () => undefined, gone: (j) => gone.push(j.label) }, 60_000)
    await runJob(process.execPath, ['-e', '1'], { timeoutMs: 10_000, label: 'Prueba: rápido' })
    expect(gone).toEqual([])
    stop()
  })
})

describe('winShellCall', () => {
  it('pone comillas a la ruta del programa y a los argumentos con espacios (la carpeta «AI Cowork»)', () => {
    expect(winShellCall('C:\\Users\\yo\\AppData\\Roaming\\AI Cowork\\node_modules\\.bin\\hyperframes.cmd', ['render', 'mi video.mp4'])).toEqual([
      '"C:\\Users\\yo\\AppData\\Roaming\\AI Cowork\\node_modules\\.bin\\hyperframes.cmd"',
      ['render', '"mi video.mp4"']
    ])
  })

  it('deja igual lo que no lleva espacios, lo que ya va entre comillas y lo que cmd interpretaría', () => {
    expect(winShellCall('npm', ['install', '--silent'])).toEqual(['npm', ['install', '--silent']])
    expect(winShellCall('"C:\\a b\\x.cmd"', ['"c d"', 'a & b'])).toEqual(['"C:\\a b\\x.cmd"', ['"c d"', 'a & b']])
  })
})
