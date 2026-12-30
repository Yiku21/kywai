import { describe, expect, it } from 'vitest'
import type { UsageCall, UsageRun } from './types'
import { agentQuality, agentScore, baseAgentId, compareVerifiers, poorRecordReason, qualityLine, freerPeerChoice, freePeerChoice, unreliableVerifier, verifierStats, type QualityStats, type AgentQuality } from './agentQuality'

let clock = 1_000_000
const task = (agentId: string, taskId: string, ok: boolean, extra: Partial<UsageCall> = {}): UsageCall => ({
  ts: (clock += 1000),
  kind: 'task',
  taskId,
  agentId,
  agentName: agentId === 'codex' ? 'Codex' : agentId === 'claude' ? 'Claude' : 'Becario',
  provider: agentId.startsWith('codex') ? 'codex' : 'claude',
  input: 1000,
  output: 500,
  cached: 0,
  durationMs: 60_000,
  ok,
  difficulty: 'medium',
  ...extra
})
const verify = (taskId: string, verdict?: 'pass' | 'fail' | 'unverified'): UsageCall => ({
  ts: (clock += 1000),
  kind: 'verify',
  taskId,
  agentId: 'claude',
  agentName: 'Claude',
  provider: 'claude',
  input: 10,
  output: 10,
  cached: 0,
  durationMs: 1000,
  ok: !!verdict,
  verdict
})
const run = (calls: UsageCall[], status: UsageRun['status'] = 'ok'): UsageRun => ({
  runId: `r${clock}`,
  projectId: 'p',
  projectName: 'P',
  request: 'x',
  startedAt: 0,
  status,
  tasks: 0,
  tasksDone: 0,
  calls
})

describe('calidad por agente', () => {
  it('una tarea «BLOQUEADA» no cuenta como fallo del agente', () => {
    const [q] = agentQuality([run([task('codex', 'b1', false, { blocked: true }), task('codex', 'b2', false)])])
    expect(q.tasks).toBe(2)
    expect(q.failed).toBe(1)
  })

  it('cuenta tareas, 👍, verificación a la primera, correcciones, fallos y medianas', () => {
    const runs = [
      run([
        // t1: pasa a la primera y le sirve.
        task('codex', 't1', true, { rating: 'up' }),
        verify('t1', 'pass'),
        // t2: el verificador ve fallos, Codex corrige (otra llamada suya) y pasa; no le sirve.
        task('codex', 't2', true, { rating: 'down', difficulty: 'hard' }),
        verify('t2', 'fail'),
        task('codex', 't2', true, { rating: 'down', difficulty: 'hard', durationMs: 30_000 }),
        verify('t2', 'pass'),
        // t3: Codex falla y la termina Claude, que recibe la valoración.
        task('codex', 't3', false),
        task('claude', 't3', true, { rating: 'up' }),
        // Planificar no cuenta.
        { ...task('codex', 'x', true), kind: 'plan', taskId: undefined }
      ])
    ]
    const [codex, claude] = agentQuality(runs)
    expect(codex).toMatchObject({
      agentId: 'codex',
      agentName: 'Codex',
      tasks: 3,
      rated: 2,
      liked: 1,
      likedPct: 50,
      verified: 2,
      firstPass: 1,
      firstPassPct: 50,
      fixed: 1,
      fixedPct: 50,
      passedAfterFix: 1,
      reviewFailed: 0,
      unverified: 0,
      failed: 1,
      failedPct: 33,
      medianMs: 60_000,
      medianTokens: 1500
    })
    expect(codex.byDifficulty.map((g) => [g.difficulty, g.tasks])).toEqual([
      ['hard', 1],
      ['medium', 2]
    ])
    // La tarea corregida cuenta su tiempo y sus tokens de las dos llamadas.
    expect(codex.byDifficulty[0]).toMatchObject({ medianMs: 90_000, medianTokens: 3000, fixed: 1 })
    expect(claude).toMatchObject({ tasks: 1, liked: 1, rated: 1, failed: 0, verified: 0, firstPassPct: null })
  })

  it('separa aprobada a la primera, tras corregir, sin superar la revisión y sin verificar; el relevo tiene sus veredictos', () => {
    const runs = [
      run([
        // a: dos correcciones y aprobada después.
        task('codex', 'a', true),
        verify('a', 'fail'),
        task('codex', 'a', true),
        verify('a', 'fail'),
        task('codex', 'a', true),
        verify('a', 'pass'),
        // b: sin veredicto ni al pedirlo otra vez (la primera llamada no deja veredicto, la segunda «unverified»).
        task('codex', 'b', true),
        verify('b'),
        verify('b', 'unverified'),
        // c: Codex agota sus correcciones y la releva Claude, que tampoco pasa la revisión.
        task('codex', 'c', true),
        verify('c', 'fail'),
        task('codex', 'c', true),
        verify('c', 'fail'),
        task('codex', 'c', true),
        verify('c', 'fail'),
        task('claude', 'c', true),
        verify('c', 'fail')
      ])
    ]
    const [codex, claude] = agentQuality(runs)
    // «sin verificar» no cuenta como verificada (ni aprobada ni suspendida).
    expect(codex).toMatchObject({ tasks: 3, verified: 2, firstPass: 0, fixed: 2, passedAfterFix: 1, reviewFailed: 1, unverified: 1, unverifiedPct: 33 })
    expect(claude).toMatchObject({ tasks: 1, verified: 1, firstPass: 0, fixed: 1, passedAfterFix: 0, reviewFailed: 1, unverified: 0 })
  })

  it('los becarios cuentan para su jefe; lo cancelado no cuenta; registros antiguos sin dificultad ni veredicto', () => {
    expect(baseAgentId('codex-becario-3')).toBe('codex')
    const old = (agentId: string, taskId: string, ok: boolean): UsageCall => {
      const c = task(agentId, taskId, ok)
      delete c.difficulty
      return c
    }
    const runs = [
      run([old('codex-becario-1', 'a', true), task('codex', 'b', false, { cancelled: true })]),
      // Petición cancelada de antes de guardar «cancelled»: su llamada fallida no es un fallo del agente.
      run([old('codex', 'c', false)], 'cancelled')
    ]
    const [codex] = agentQuality(runs)
    expect(codex).toMatchObject({ agentId: 'codex', agentName: 'Codex', tasks: 1, failed: 0, verified: 0 })
    expect(codex.byDifficulty).toEqual([expect.objectContaining({ difficulty: 'unknown', tasks: 1 })])
  })

  it('sin tokens informados la mediana de tokens es null; el periodo filtra por fecha', () => {
    const runs = [run([task('codex', 'a', true, { noTokens: true, ts: 10 }), task('codex', 'b', true, { noTokens: true, ts: 5_000_000_000 })])]
    expect(agentQuality(runs)[0]).toMatchObject({ tasks: 2, medianTokens: null })
    expect(agentQuality(runs, 1000)[0].tasks).toBe(1)
  })

  it('la línea para el coordinador solo aparece con 5 tareas o más', () => {
    const base = { agentId: 'codex', agentName: 'Codex', provider: 'codex' as const }
    const q: AgentQuality = {
      ...base,
      tasks: 12,
      rated: 9,
      liked: 7,
      verified: 8,
      firstPass: 6,
      fixed: 2,
      passedAfterFix: 1,
      reviewFailed: 1,
      unverified: 1,
      failed: 1,
      likedPct: 78,
      firstPassPct: 75,
      fixedPct: 25,
      passedAfterFixPct: 13,
      reviewFailedPct: 13,
      unverifiedPct: 8,
      failedPct: 8,
      medianMs: 4 * 60_000,
      medianTokens: 120_000,
      byCategory: [],
      byDifficulty: [
        { difficulty: 'hard', tasks: 4, rated: 3, liked: 1, verified: 4, firstPass: 2, fixed: 2, passedAfterFix: 1, reviewFailed: 1, unverified: 0, failed: 1, likedPct: 33, firstPassPct: 50, fixedPct: 50, passedAfterFixPct: 25, reviewFailedPct: 25, unverifiedPct: 0, failedPct: 25, medianMs: 1, medianTokens: 1 },
        { difficulty: 'medium', tasks: 8, rated: 6, liked: 6, verified: 4, firstPass: 4, fixed: 0, passedAfterFix: 0, reviewFailed: 0, unverified: 1, failed: 0, likedPct: 100, firstPassPct: 100, fixedPct: 0, passedAfterFixPct: 0, reviewFailedPct: 0, unverifiedPct: 13, failedPct: 0, medianMs: 1, medianTokens: 1 }
      ]
    }
    expect(qualityLine(q)).toBe(
      'calidad (30 días, 12 tareas): le sirvieron al usuario 7 de 9 valoradas; verificación: 6 de 8 a la primera, 2 necesitaron corrección (1 aprobada después), 1 sin superar la revisión; 1 sin verificar; 1 falló o pasó a otro (8 %); mediana unos 4 min y 120 k tokens por tarea · por dificultad → difíciles 4: le sirvieron al usuario 1 de 3 valoradas; verificación: 2 de 4 a la primera, 2 necesitaron corrección (1 aprobada después), 1 sin superar la revisión; 1 falló o pasó a otro (25 %) · normales 8: le sirvieron al usuario 6 de 6 valoradas; verificación: 4 de 4 a la primera; 1 sin verificar; ninguna falló'
    )
    expect(qualityLine({ ...q, tasks: 4 })).toBeNull()
    expect(qualityLine(null)).toBeNull()
  })
})

describe('mala racha', () => {
  it('avisa con 3 tareas si casi todas acabaron suspendidas o fallidas; corregir y aprobar no cuenta en contra', () => {
    const bad = agentQuality([
      run([
        task('codex', 'a1', true),
        verify('a1', 'fail'),
        task('codex', 'a1', true),
        verify('a1', 'fail'),
        task('codex', 'a2', false),
        task('codex', 'a3', true),
        verify('a3', 'fail')
      ])
    ])[0]
    expect(poorRecordReason(bad)).toBe('3 de 3 tareas sin superar la revisión o fallidas en 14 días')
    const fixedThenPassed = agentQuality([
      run([task('claude', 'b1', true), verify('b1', 'fail'), task('claude', 'b1', true), verify('b1', 'pass'), task('claude', 'b2', true), task('claude', 'b3', false)])
    ])[0]
    // 1 de 3 mal: no es mala racha.
    expect(poorRecordReason(fixedThenPassed)).toBeNull()
    // Con 2 tareas aún no se juzga.
    expect(poorRecordReason(agentQuality([run([task('codex', 'c1', false), task('codex', 'c2', false)])])[0])).toBeNull()
    expect(poorRecordReason(null)).toBeNull()
  })
})

describe('verificadores', () => {
  const v = (agentId: string, durationMs: number, verdict: 'pass' | 'fail' | 'unverified' = 'pass'): UsageCall => ({ ...verify('t', verdict), agentId, durationMs })
  it('entre dos válidos prefiere al que da veredicto claro y, si no, al claramente más rápido; sin datos no decide', () => {
    const stats = verifierStats([
      run([v('claude', 17_000), v('claude', 20_000), v('claude', 15_000), v('codex', 77_000), v('codex', 90_000, 'fail'), v('codex', 60_000), v('gemini', 10_000, 'unverified'), v('gemini', 9_000, 'unverified'), v('gemini', 8_000)]),
      run([{ ...v('claude', 999_000), cancelled: true }])
    ])
    expect(stats.get('claude')).toEqual({ count: 3, medianMs: 17_000, unclear: 0 })
    expect(compareVerifiers(stats.get('claude'), stats.get('codex'))).toBeLessThan(0)
    expect(compareVerifiers(stats.get('codex'), stats.get('claude'))).toBeGreaterThan(0)
    // Gemini es más rápido, pero casi nunca da veredicto: mejor Codex.
    expect(compareVerifiers(stats.get('codex'), stats.get('gemini'))).toBeLessThan(0)
    expect(compareVerifiers(stats.get('claude'), undefined)).toBe(0)
    expect(compareVerifiers({ count: 3, medianMs: 20_000, unclear: 0 }, { count: 5, medianMs: 25_000, unclear: 0 })).toBe(0)
  })
})

describe('unreliableVerifier', () => {
  it('fuera quien acaba sin veredicto la mitad de las veces o más (Aider con un modelo retirado)', () => {
    expect(unreliableVerifier({ count: 1, medianMs: 3000, unclear: 1 })).toBe(true)
    expect(unreliableVerifier({ count: 4, medianMs: 3000, unclear: 2 })).toBe(true)
  })
  it('un «sin veredicto» suelto entre muchos no lo descarta, y sin datos tampoco', () => {
    expect(unreliableVerifier({ count: 15, medianMs: 17000, unclear: 1 })).toBe(false)
    expect(unreliableVerifier({ count: 3, medianMs: 17000, unclear: 0 })).toBe(false)
    expect(unreliableVerifier(undefined)).toBe(false)
  })
})

describe('freerPeerChoice', () => {
  const st = (firstPassPct: number, medianMs: number, verified = 4, failedPct = 0) => ({ firstPassPct, medianMs, verified, failedPct }) as QualityStats
  it('con calidad parecida, al que tiene bastante más cuota', () => {
    expect(freerPeerChoice({ pct: 20, stats: st(80, 300_000) }, [{ id: 'codex', pct: 70, stats: st(75, 250_000) }])).toEqual({ id: 'codex', pct: 70 })
  })
  it('no cambia si el otro es claramente peor, mucho más lento, tiene poca más cuota o no hay datos', () => {
    expect(freerPeerChoice({ pct: 20, stats: st(80, 300_000) }, [{ id: 'a', pct: 90, stats: st(50, 250_000) }])).toBeNull()
    expect(freerPeerChoice({ pct: 20, stats: st(80, 60_000) }, [{ id: 'b', pct: 90, stats: st(80, 600_000) }])).toBeNull()
    expect(freerPeerChoice({ pct: 50, stats: st(80, 300_000) }, [{ id: 'c', pct: 60, stats: st(80, 300_000) }])).toBeNull()
    expect(freerPeerChoice({ pct: 20, stats: st(80, 300_000) }, [{ id: 'd', pct: 90, stats: st(80, 300_000, 2) }])).toBeNull()
    expect(freerPeerChoice({ pct: 20, stats: undefined }, [{ id: 'e', pct: 90, stats: st(80, 300_000) }])).toBeNull()
  })
})

describe('freerPeerChoice (1.300.0): más reparto por cuota, sin hacer la tarea más lenta', () => {
  const st = (firstPassPct: number, medianMs: number, verified = 4) => ({ firstPassPct, medianMs, verified, failedPct: 0 }) as QualityStats
  it('15 puntos más de cuota ya bastan', () => {
    expect(freerPeerChoice({ pct: 40, stats: st(80, 300_000) }, [{ id: 'codex', pct: 55, stats: st(80, 300_000) }])).toEqual({ id: 'codex', pct: 55 })
  })
  it('un compañero un 50 % más lento no se lleva la tarea aunque tenga más cuota', () => {
    expect(freerPeerChoice({ pct: 20, stats: st(80, 300_000) }, [{ id: 'lento', pct: 90, stats: st(80, 450_000) }])).toBeNull()
  })
})

describe('freePeerChoice', () => {
  const st = (firstPassPct: number, medianMs: number, verified = 4) => ({ firstPassPct, medianMs, verified, failedPct: 0 }) as QualityStats
  it('el elegido está ocupado: va al compañero libre igual de bueno y con más cuota', () => {
    expect(
      freePeerChoice({ pct: 50, busy: true, stats: st(80, 300_000) }, [
        { id: 'a', pct: 70, busy: false, stats: st(78, 280_000) },
        { id: 'b', pct: 90, busy: true, stats: st(80, 300_000) }
      ])
    ).toEqual({ id: 'a', pct: 70 })
  })
  it('no cambia si el elegido está libre, si el otro tiene menos cuota, es más lento, peor o no hay datos', () => {
    const peer = { id: 'a', pct: 70, busy: false, stats: st(80, 300_000) }
    expect(freePeerChoice({ pct: 50, busy: false, stats: st(80, 300_000) }, [peer])).toBeNull()
    expect(freePeerChoice({ pct: 80, busy: true, stats: st(80, 300_000) }, [peer])).toBeNull()
    expect(freePeerChoice({ pct: 50, busy: true, stats: st(80, 100_000) }, [peer])).toBeNull()
    expect(freePeerChoice({ pct: 50, busy: true, stats: st(99, 300_000) }, [{ ...peer, stats: st(60, 300_000) }])).toBeNull()
    expect(freePeerChoice({ pct: 50, busy: true, stats: undefined }, [peer])).toBeNull()
  })
})

describe('agentScore', () => {
  const base = { tasks: 10, rated: 0, liked: 0, verified: 0, firstPass: 0, fixed: 0, passedAfterFix: 0, reviewFailed: 0, unverified: 0, failed: 0, likedPct: null, firstPassPct: null, fixedPct: null, passedAfterFixPct: null, reviewFailedPct: null, unverifiedPct: null, failedPct: null, medianMs: null, medianTokens: null }
  it('pesa verificación, valoración y fallos, y da un consejo', () => {
    expect(agentScore({ ...base, firstPassPct: 90, likedPct: 100, failedPct: 0 })).toEqual({ score: 95, grade: 'A', tip: 'reliable' })
    expect(agentScore({ ...base, failedPct: 40 }).tip).toBe('fails')
    expect(agentScore({ ...base, failedPct: 40 }).score).toBe(60)
    expect(agentScore({ ...base, firstPassPct: 50, fixedPct: 50, failedPct: 0 }).tip).toBe('fixes')
    expect(agentScore({ ...base, tasks: 2 }).tip).toBe('few')
    expect(agentScore(base).score).toBeNull()
  })
})
