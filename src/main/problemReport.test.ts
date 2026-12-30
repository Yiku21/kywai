import { describe, expect, it } from 'vitest'
import type { AgentConfig, ChatMessage } from '@shared/types'
import { problemConversation, problemDetails, sendProblemReport, type ProblemDeps } from './problemReport'

const agents = [
  { id: 'claude', name: 'Claude', provider: 'claude', model: 'opus', enabled: true, apiKey: 'sk-secreto' },
  { id: 'codex', name: 'Codex', provider: 'codex', enabled: false },
  { id: 'sub', name: 'Ayudante', provider: 'claude', enabled: true, isSubagent: true }
] as unknown as AgentConfig[]

function deps(env: NodeJS.ProcessEnv, status = 200): { d: ProblemDeps; calls: Array<{ url: string; headers: Record<string, string>; body: string }> } {
  const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = []
  const d: ProblemDeps = {
    version: '1.931.0',
    agents: () => agents,
    language: () => 'es',
    env,
    fetch: async (url, init) => {
      calls.push({ url, headers: init.headers, body: init.body })
      return { ok: status === 200, status, json: async () => (status === 200 ? { id: 7 } : { error: 'Espera un poco' }) }
    }
  }
  return { d, calls }
}

describe('reportar un problema', () => {
  it('enseña versión, sistema y solo los agentes encendidos, sin claves', () => {
    const det = problemDetails(deps({}).d)
    expect(det.version).toBe('1.931.0')
    expect(det.where).toBe('self host')
    expect(det.agents).toEqual(['Claude (claude · opus)'])
    expect(JSON.stringify(det)).not.toContain('sk-secreto')
  })

  it('desde la self host va a Mi cuenta sin cuenta, con el correo', async () => {
    const { d, calls } = deps({})
    await expect(sendProblemReport({ text: 'Se queda cargando', email: 'ana@ejemplo.com', device: 'Mac' }, d)).resolves.toEqual({ id: 7 })
    expect(calls[0].url).toBe('https://cuenta.kywai.app/api/problemas')
    expect(calls[0].headers.Authorization).toBeUndefined()
    const body = JSON.parse(calls[0].body)
    // Sin conversación detrás: «sin sesión», delante del texto y en los datos.
    expect(body).toMatchObject({ texto: '[sin sesión] Se queda cargando', correo: 'ana@ejemplo.com', datos: { version: '1.931.0', dispositivo: 'Mac', session: 'sin sesión' } })
    expect(calls[0].body).not.toContain('sk-secreto')
  })

  it('tapa las claves y contraseñas que la persona pegue en el texto', async () => {
    const { d, calls } = deps({})
    const key = '\u0073k-proj-AbCdEfGhIjKlMnOpQrStUv123456'
    await sendProblemReport({ text: `Falla con mi clave ${key} y contraseña: Hunter2024`, includeDetails: false }, d)
    const body = JSON.parse(calls[0].body)
    expect(calls[0].body).not.toContain(key)
    expect(calls[0].body).not.toContain('Hunter2024')
    expect(body.texto).toMatch(/^\[sin sesión\] Falla con mi clave \[clave oculta\]/)
  })

  it('desde kywai Cloud va firmado con el secreto del espacio', async () => {
    const { d, calls } = deps({ KYWAI_CLOUD: '1', KYWAI_VOZ_URL: 'https://cuenta.test/api/voz', KYWAI_VOZ_SECRETO: 'u1.firma' })
    await sendProblemReport({ text: 'No sale el micro', includeDetails: false }, d)
    expect(calls[0].url).toBe('https://cuenta.test/api/problemas')
    expect(calls[0].headers.Authorization).toBe('Bearer u1.firma')
    expect(JSON.parse(calls[0].body).datos).toBeUndefined()
  })

  it('pide algo de texto y un correo válido, y explica el límite de envíos', async () => {
    await expect(sendProblemReport({ text: 'mal' }, deps({}).d)).rejects.toThrow(/un poco más/)
    await expect(sendProblemReport({ text: 'Algo falla aquí', email: 'no-es-correo' }, deps({}).d)).rejects.toThrow(/correo/)
    await expect(sendProblemReport({ text: 'Algo falla aquí' }, deps({}, 429).d)).rejects.toThrow('Espera un poco')
  })
})

describe('«Adjuntar esta conversación»', () => {
  const SESSION = '8821be9c-a322-4a40-8053-87a8b67f07a7'
  const msg = (i: number, type: 'user' | 'agent', text: string, extra: Partial<ChatMessage> = {}): ChatMessage =>
    ({ id: `m${i}`, projectId: 'p1', author: type === 'user' ? { type: 'user' } : { type: 'agent', agentId: 'claude' }, text, createdAt: 1_700_000_000_000 + i * 1000, ...extra }) as ChatMessage
  const withChat = (env: NodeJS.ProcessEnv, messages: ChatMessage[]) => {
    const { d, calls } = deps(env)
    return { d: { ...d, sessionOf: () => SESSION, messagesOf: () => messages }, calls }
  }
  const where = { projectId: 'p1', conversationId: 'c1' }

  it('sin la casilla marcada no viaja ningún mensaje, solo el ID', async () => {
    const { d, calls } = withChat({}, [msg(1, 'user', 'Hola, se queda cargando')])
    await sendProblemReport({ text: 'Se queda cargando', ...where }, d)
    const body = JSON.parse(calls[0].body)
    expect(body.conversacion).toBeUndefined()
    expect(calls[0].body).not.toContain('Hola, se queda cargando')
    expect(body.texto.startsWith(`[sesión ${SESSION}]`)).toBe(true)
  })

  it('con la casilla marcada viaja la copia: sin claves, sin archivos y con el ID', async () => {
    const key = '\u0073k-proj-AbCdEfGhIjKlMnOpQrStUv123456'
    const { d, calls } = withChat({}, [
      msg(1, 'user', `Mi clave es ${key}`, { attachments: [{ id: 'a', name: 'secreto-personal.pdf' }] as ChatMessage['attachments'] }),
      msg(2, 'agent', 'Lo reviso')
    ])
    await sendProblemReport({ text: 'Se queda cargando', attachConversation: true, ...where }, d)
    const body = JSON.parse(calls[0].body)
    expect(body.conversacion.session).toBe(SESSION)
    expect(body.conversacion.mensajes.map((m: { de: string }) => m.de)).toEqual(['persona', 'claude'])
    expect(calls[0].body).not.toContain(key)
    expect(calls[0].body).not.toContain('secreto-personal.pdf')
    expect(body.conversacion.mensajes[0].texto).toContain('1 archivo adjunto, no incluido')
  })

  it('sin conversación o sin mensajes no hay nada que adjuntar, aunque marquen la casilla', async () => {
    const solo = withChat({}, [])
    await sendProblemReport({ text: 'Se queda cargando', attachConversation: true, ...where }, solo.d)
    expect(JSON.parse(solo.calls[0].body).conversacion).toBeUndefined()
    const fuera = withChat({}, [msg(1, 'user', 'Hola')])
    await sendProblemReport({ text: 'Se queda cargando', attachConversation: true }, fuera.d)
    expect(JSON.parse(fuera.calls[0].body).conversacion).toBeUndefined()
    expect(problemConversation(fuera.d)).toBeNull()
  })

  it('la vista previa es exactamente lo que se envía y recorta lo más antiguo', async () => {
    const many = Array.from({ length: 80 }, (_, i) => msg(i, i % 2 ? 'agent' : 'user', `mensaje ${i}`))
    const { d, calls } = withChat({}, many)
    const preview = problemConversation(d, where)
    expect(preview?.mensajes).toHaveLength(60)
    expect(preview?.omitidos).toBe(20)
    expect(preview?.mensajes.at(-1)?.texto).toBe('mensaje 79')
    await sendProblemReport({ text: 'Se queda cargando', attachConversation: true, ...where }, d)
    expect(JSON.parse(calls[0].body).conversacion).toEqual(preview)
  })

  it('no manda la conversación de otra persona: solo la del proyecto y chat desde donde se escribe', () => {
    const asked: string[][] = []
    const d = { sessionOf: () => SESSION, messagesOf: (p: string, c: string) => (asked.push([p, c]), [msg(1, 'user', 'Hola')]) }
    problemConversation(d, { projectId: 'p1', conversationId: 'c9' })
    expect(asked).toEqual([['p1', 'c9']])
  })
})
