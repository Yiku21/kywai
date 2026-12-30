// Lo que frenó al equipo en la carrera del 29 dic 2026 en Windows: entregas de mentira, habilidades que no venían a
// cuento, la página abierta sin su servidor y repartir sin mirar lo rápido que va cada uno.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { UsageRun } from '@shared/types'
import { agentPace, fastestOf } from './agentProfile'
import { seedBuiltinSkills } from './builtinSkills'
import { deliveryProblems } from './deliveryCheck'
import { triagePrompt } from './plan'
import { relevantSkills } from './skills'
import { isApiCall } from './uiShots'

const dir = (): string => mkdtempSync(join(tmpdir(), 'equipo-'))

describe('el equipo no espera por lo que no hace falta', () => {
  it('el archivo de datos que crea el programa al usarlo no es una entrega que falte', async () => {
    const d = dir()
    const code = join(d, 'server.mjs')
    writeFileSync(code, "const DATOS = process.env.DATOS ?? 'datos.json'\n")
    const ctx = { roots: [d], changed: [code] }
    expect(await deliveryProblems('He creado `server.mjs`, que guarda los gastos en `datos.json`.', ctx)).toEqual([])
    expect(await deliveryProblems('He creado `server.mjs` y `informe.json`.', ctx)).toMatchObject([{ path: 'informe.json', fault: 'missing' }])
  })

  it('a un encargo largo de programar no le llegan habilidades de otra cosa', () => {
    const d = dir()
    seedBuiltinSkills(d)
    const servicio =
      'Construye un servicio de gastos en Node, sin dependencias: servidor con su API, página web en español para añadir, listar y borrar gastos, datos guardados en un archivo que se conservan al reiniciar la máquina, pruebas y README. La persona tiene que poder elegir la categoría y ver el total; una lista larga no puede ir lenta ni dar errores al terminar una tarea grande.'
    expect(relevantSkills(servicio, undefined, d).map((s) => s.name)).toEqual([])
    expect(relevantSkills('Entrena un modelo con una GPU prestada en Colab', undefined, d).map((s) => s.name)).toEqual(['gpu-prestada'])
  })

  it('lo que la página pide a su servidor no es un archivo que falte', () => {
    expect(isApiCall('http://127.0.0.1:4000/api/gastos')).toBe(true)
    expect(isApiCall('http://127.0.0.1:4000/app.js')).toBe(false)
    expect(isApiCall('http://127.0.0.1:4000/')).toBe(false)
    expect(isApiCall(undefined)).toBe(false)
  })

  it('la rapidez se mide por lo que escribe y solo con tres tareas o más', () => {
    const call = (agentId: string, durationMs: number, output: number) => ({ kind: 'task', ok: true, ts: Date.now(), agentId, durationMs, output })
    const runs = [{ calls: [call('claude', 10_000, 1000), call('claude', 40_000, 4000), call('claude', 30_000, 1000), call('codex', 5_000, 1000)] }] as unknown as UsageRun[]
    expect(agentPace(runs, 'claude')).toBe(10_000)
    expect(agentPace(runs, 'codex')).toBeNull()
  })

  it('a quien no cuenta sus tokens se le supone lo que escribe el equipo en ese tipo de tarea', () => {
    const call = (agentId: string, durationMs: number, output: number, noTokens = false) => ({ kind: 'task', ok: true, ts: Date.now(), agentId, durationMs, output, noTokens, category: 'code' })
    const calls = [call('uno', 10_000, 1000), call('uno', 10_000, 1000), call('uno', 10_000, 1000), ...[1, 2, 3].map(() => call('dos', 30_000, 0, true))]
    expect(agentPace([{ calls }] as unknown as UsageRun[], 'dos')).toBe(30_000)
  })

  it('el que va bastante más rápido lleva más trabajo; sin medir a todos, o parecidos, a partes iguales', () => {
    expect(fastestOf([{ id: 'a', pace: 16 }, { id: 'b', pace: 7 }])).toEqual({ id: 'b', share: 2 })
    expect(fastestOf([{ id: 'a', pace: 7 }, { id: 'b', pace: 11 }])).toEqual({ id: 'a', share: 1.5 })
    expect(fastestOf([{ id: 'a', pace: 10 }, { id: 'b', pace: 8 }])).toBeNull()
    expect(fastestOf([{ id: 'a', pace: 16 }, { id: 'b', pace: null }])).toBeNull()
    const args = ['X', 'español', 'Crea dos módulos', [], [], '', true, true, 2] as const
    expect(triagePrompt(...(args as unknown as Parameters<typeof triagePrompt>))).toContain('de peso parecido')
    expect(triagePrompt(...([...args, 2] as unknown as Parameters<typeof triagePrompt>))).toContain('la de más trabajo primero')
  })
})
