import { describe, expect, it } from 'vitest'
import { CORE_DUMP_MESSAGE, PROCESS_LIMIT_MESSAGE, stderrSummary } from './spawn'

describe('error de un agente por falta de procesos o hilos', () => {
  it('EAGAIN al lanzar un hilo se explica en lugar de salir como «Aborted (core dumped)»', () => {
    const said = stderrSummary(
      "error: Failed to start HTTP Client thread: EAGAIN\nnote: The process or thread limit may have been reached (ulimit -u, or the container's pids limit)\nsh: 1: 41 Aborted (core dumped) claude"
    )
    expect(said.startsWith(PROCESS_LIMIT_MESSAGE)).toBe(true)
    expect(said).toContain('Failed to start HTTP Client thread')
  })

  it('un «core dumped» a secas dice que el programa se cerró de golpe', () => {
    const said = stderrSummary('sh: 1: 77 Aborted (core dumped) codex exec')
    expect(said.startsWith(CORE_DUMP_MESSAGE)).toBe(true)
    expect(said).toContain('Aborted (core dumped)')
  })

  it('un error cualquiera sigue saliendo como antes', () => {
    expect(stderrSummary('warning: algo\nboom: no se pudo abrir el archivo')).toBe('boom: no se pudo abrir el archivo')
  })

  it('el aviso no se confunde con una sesión caducada ni con un límite de uso', async () => {
    const { AUTH_RE, QUOTA_RE } = await import('./spawn')
    for (const m of [PROCESS_LIMIT_MESSAGE, CORE_DUMP_MESSAGE]) {
      expect(AUTH_RE.test(m)).toBe(false)
      expect(QUOTA_RE.test(m)).toBe(false)
    }
  })
})
