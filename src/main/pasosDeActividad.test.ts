// @vitest-environment node
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workSteps } from '@shared/work'
import { activitySteps } from './pasosDeActividad'
import { finishTrace, getTaskTrace, initTaskTraces, startTrace, traceUpdate } from './taskTrace'

initTaskTraces(mkdtempSync(join(tmpdir(), 'aicw-pasos-')))
const oks = (id: string): unknown[] => workSteps(getTaskTrace(id)).steps.flatMap((s) => (s.kind === 'tools' ? (s.refs ?? []).map((r) => r.ok) : []))

describe('pasos de estado de un agente', () => {
  it('cada paso acaba al empezar el siguiente, y el último con la tarea', () => {
    startTrace('t1', 'p')
    const steps = activitySteps((u) => traceUpdate('t1', u))
    steps.step('Trabajando')
    expect(oks('t1')).toEqual([undefined])
    steps.step('Hermes sigue con los modelos gratis')
    expect(oks('t1')).toEqual([true, undefined])
    steps.close()
    steps.close(false)
    expect(oks('t1')).toEqual([true, true])
    finishTrace('t1')
  })

  it('si la tarea falla, el último paso sale con error', () => {
    startTrace('t2', 'p')
    const steps = activitySteps((u) => traceUpdate('t2', u))
    steps.step('Trabajando')
    steps.close(false)
    expect(oks('t2')).toEqual([false])
    finishTrace('t2')
  })
})
