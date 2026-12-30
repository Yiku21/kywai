import { describe, expect, it } from 'vitest'
import { CLAUDE_AUTH_RETRIES, authCause, createClaudeParser, strayLoginVars } from './claude'

// Lo que escribe Claude Code 2.1.330 con «--output-format stream-json» cuando la API rechaza la clave (23 nov 2026):
// reintenta el 401 diez veces con esperas cada vez más largas.
const retry = (attempt: number, status = 401) => ({
  type: 'system', subtype: 'api_retry', attempt, max_retries: 10, retry_delay_ms: 600 * attempt, error_status: status,
  error: status === 401 ? 'authentication_failed' : 'overloaded'
})

describe('Claude Code con la clave rechazada', () => {
  it('tras unos pocos 401 seguidos se para y dice que falta conectarlo', () => {
    let stopped = 0
    const p = createClaudeParser({}, () => stopped++)
    for (let i = 1; i < CLAUDE_AUTH_RETRIES; i++) p.line(retry(i))
    expect(stopped).toBe(0)
    p.line(retry(CLAUDE_AUTH_RETRIES))
    expect(stopped).toBe(1)
    const r = p.finish({ code: null, stderrTail: '', cancelled: true })
    expect(r).toMatchObject({ ok: false, errorKind: 'auth' })
  })

  it('otros reintentos (servidor saturado) no lo paran', () => {
    let stopped = 0
    const p = createClaudeParser({}, () => stopped++)
    for (let i = 1; i <= 6; i++) p.line(retry(i, 529))
    // Un 401 suelto entre medias tampoco.
    p.line(retry(7))
    p.line(retry(8, 529))
    p.line(retry(9))
    expect(stopped).toBe(0)
  })
})

describe('«Sesión de Claude expirada» dice la causa de verdad', () => {
  it('con tres 401 seguidos cuenta el código que dio la API', () => {
    const p = createClaudeParser({}, () => undefined)
    for (let i = 1; i <= CLAUDE_AUTH_RETRIES; i++) p.line(retry(i))
    const r = p.finish({ code: null, stderrTail: '', cancelled: true })
    expect(r.cause).toBe('la API respondió 401 (authentication_failed)')
  })

  it('una clave o un token del entorno que kywai no puso se detectan; los de kywai, no', () => {
    expect(strayLoginVars({ ANTHROPIC_API_KEY: 'sk-ant-vieja', PATH: 'x' }, {})).toEqual(['ANTHROPIC_API_KEY'])
    expect(strayLoginVars({ ANTHROPIC_API_KEY: 'sk-ant-vieja', CLAUDE_CODE_OAUTH_TOKEN: 't' }, { ANTHROPIC_API_KEY: 'sk-ant-de-kywai' })).toEqual(['CLAUDE_CODE_OAUTH_TOKEN'])
    expect(strayLoginVars({ PATH: 'x' }, {})).toEqual([])
  })

  it('explica la causa y nombra lo que desvía a Claude Code, sin enseñar claves', () => {
    const why = authCause('la API respondió 401', ['ANTHROPIC_API_KEY'], null, { ANTHROPIC_API_KEY: 'sk-ant-secreta' })
    expect(why).toBe('la API respondió 401 · este equipo tiene ANTHROPIC_API_KEY')
    expect(why).not.toContain('sk-ant')
    expect(authCause(undefined, [], '{"env":{"ANTHROPIC_BASE_URL":"http://localhost:20128/v1"}}', {})).toBe('Claude Code pasa por http://localhost:20128')
    expect(authCause(undefined, [], null, {})).toBe('')
  })
})

describe('un gancho o complemento de la persona para el encargo', () => {
  const fin = (result: string, turns = 0) => ({ type: 'result', subtype: 'success', is_error: false, num_turns: turns, result })
  const end = (...lines: Record<string, unknown>[]) => {
    const p = createClaudeParser({}, () => undefined)
    for (const l of lines) p.line(l)
    return p.finish({ code: 0, stderrTail: '', cancelled: false })
  }

  it('no cuenta como hecho y dice el motivo, sin enseñar el encargo', () => {
    const r = end(
      { type: 'system', subtype: 'informational', prompt_submit_outcome: { kind: 'blocked_by_hook', prompt_kept: false, reason: 'clave detectada' } },
      fin('UserPromptSubmit operation blocked by hook:\n[command hook 1]: clave detectada\n\n\nOriginal prompt: secreto\n')
    )
    expect(r).toMatchObject({ ok: false, errorKind: 'failed', text: '' })
    expect(r.errorMessage).toContain('clave detectada')
    expect(r.errorMessage).not.toContain('secreto')
  })

  it('también cuando solo lo dice el texto (los complementos)', () => {
    const r = end(fin('Prompt dropped by a hook: Parece que pegaste una clave'))
    expect(r.ok).toBe(false)
    expect(r.errorMessage).toContain('Parece que pegaste una clave')
  })

  it('una respuesta de verdad que habla de ello sigue valiendo', () => {
    expect(end(fin('Prompt dropped by a hook: ese aviso sale cuando…', 1)).ok).toBe(true)
  })
})
