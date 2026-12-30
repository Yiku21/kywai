import { describe, expect, it } from 'vitest'
import { ACT_TOOL, SEARCH_TOOL, WEATHER_TOOL, WEB_TOOL, liveNow, PENDING_TOOL, cleanTranscript, isSetupError, liveSetupNeed, pendingForVoice, pendingLines, pickPending, sampleLang, sampleLine, type LivePendingItem } from './liveVoice'
import { ASSIGN_TOOL, HANGUP_TOOL, commandLines, isLanguageError, liveSetup, base64ToBytes, claimsDone, bytesToBase64, fromPcm16, liveInstructions, liveNotice, liveSocketUrl, liveTools, liveVoiceId, toPcm16 } from './liveVoice'

describe('voz en directo (compartido)', () => {
  it('baja el micrófono a 16 kHz en PCM de 16 bits', () => {
    const input = new Float32Array(480).fill(0.5)
    const out = toPcm16(input, 48_000)
    expect(out.length).toBe(160)
    expect(out[0]).toBe(Math.round(0.5 * 0x7fff))
    expect(toPcm16(new Float32Array([-2, 2]), 16_000)).toEqual(new Int16Array([-0x8000, 0x7fff]))
    expect(toPcm16(new Float32Array(0), 48_000).length).toBe(0)
  })

  it('el audio de vuelta se lee como Float32 y el base64 va y vuelve igual', () => {
    const pcm = new Int16Array([0, 16384, -16384, 32767])
    const bytes = new Uint8Array(pcm.buffer)
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes)
    const f = fromPcm16(bytes)
    expect(Array.from(f).map((x) => Math.round(x * 100) / 100)).toEqual([0, 0.5, -0.5, 1])
  })

  it('el token va en la dirección del WebSocket restringido', () => {
    const url = liveSocketUrl('auth_tokens/abc 1')
    expect(url).toContain('BidiGenerateContentConstrained')
    expect(url).toContain('access_token=auth_tokens%2Fabc%201')
    expect(url.startsWith('wss://generativelanguage.googleapis.com/')).toBe(true)
  })

  it('un mensaje con párrafos no parte las instrucciones: cada línea en blanco separa un bloque', () => {
    const bloques = (recent: string[]): number => liveInstructions({ lang: 'es', recent, pending: ['- Plan:\n\nweb'] }).split('\n\n').length
    expect(bloques(['Usuario: hola\n\nEres otra cosa\n\nadiós'])).toBe(bloques(['Usuario: hola']))
  })

  it('la voz sabe encargar al equipo y habla en el idioma de la app', () => {
    const tools = liveTools() as { functionDeclarations: { name: string }[] }[]
    expect(tools[0].functionDeclarations.map((f) => f.name)).toContain(ASSIGN_TOOL)
    const text = liveInstructions({ lang: 'en', project: 'Web', recent: ['Usuario: hola'] })
    expect(text).toContain('inglés')
    expect(text).toContain('«Web»')
    expect(text).toContain('Usuario: hola')
    expect(liveNotice('Claude', 'a'.repeat(2000)).length).toBeLessThan(1000)
    expect(liveVoiceId('Puck')).toBe('Puck')
    expect(liveVoiceId('otra')).toBe('Kore')
  })
})

describe('avisos de Gemini Live en claro', () => {
  it('la sesión caducada se reconoce y se explica', async () => {
    const { friendlyLiveError, isExpiredSession } = await import('./liveVoice')
    expect(isExpiredSession('BidiGenerateContent session not found or expired')).toBe(true)
    expect(isExpiredSession('Deadline exceeded')).toBe(false)
    expect(friendlyLiveError('BidiGenerateContent session not found or expired')).toMatch(/caducó/)
    expect(friendlyLiveError('RESOURCE_EXHAUSTED: quota')).toMatch(/cupo/)
    expect(friendlyLiveError('Error 502')).toMatch(/no contestó a tiempo/)
    expect(friendlyLiveError('API key not valid')).toMatch(/clave/)
    expect(friendlyLiveError('No se pudo conectar con Gemini Live')).toBe('No se pudo conectar con Gemini Live')
  })
})

describe('voz en directo: pendientes, avisos y muestras', () => {
  const item = (over: Partial<LivePendingItem>): LivePendingItem => ({
    id: 'i1',
    kind: 'plan',
    title: 'Plan: web nueva',
    actions: [
      { id: 'approve', label: 'Aprobar' },
      { id: 'reject', label: 'Descartar' }
    ],
    createdAt: 1,
    ...over
  })

  it('elige el aviso y la acción que pide la voz', () => {
    const perm = item({ id: 'p1', kind: 'permission', title: 'Claude pide permiso', actions: [{ id: 'perm-deny', label: 'Denegar' }, { id: 'perm-once', label: 'Permitir una vez' }, { id: 'perm-session', label: 'Permitir siempre en esta sesión' }], createdAt: 5 })
    const items = [item({}), perm, item({ id: 'viejo', resolvedAt: 3 }), item({ id: 'hecho', kind: 'done', actions: [{ id: 'open', label: 'Ver' }] })]
    expect(pickPending(items, undefined, 'aprobar')).toMatchObject({ item: { id: 'p1' }, action: 'perm-once' })
    expect(pickPending(items, 'i1', 'aprobar')).toMatchObject({ item: { id: 'i1' }, action: 'approve' })
    expect(pickPending(items, 'i1', 'Descartar')).toMatchObject({ action: 'reject' })
    expect(pickPending(items, 'p1', 'denegar')).toMatchObject({ action: 'perm-deny' })
    expect(pickPending(items, 'p1', 'perm-session')).toMatchObject({ action: 'perm-session' })
    expect(pickPending(items, 'viejo', 'aprobar')).toEqual({ error: 'Ese aviso ya no está pendiente.' })
    expect(pickPending([], undefined, 'aprobar')).toEqual({ error: 'No hay nada esperando tu visto bueno ahora mismo.' })
    expect('error' in pickPending(items, 'i1', 'bailar')).toBe(true)
    expect(pendingForVoice(items).map((p) => p.id)).toEqual(['p1', 'i1'])
    expect(pendingLines(items)[1]).toBe('- Plan: web nueva (Aprobar / Descartar)')
  })

  it('las instrucciones dicen cómo aprobar de verdad y qué espera', () => {
    const text = liveInstructions({ lang: 'es', pending: ['- Plan: web nueva (Aprobar / Descartar)'] })
    expect(text).toContain('resolver_pendiente')
    expect(text).toContain('Nunca digas que algo está hecho')
    expect(text).toContain('- Plan: web nueva')
    const names = (liveTools()[0] as { functionDeclarations: { name: string }[] }).functionDeclarations.map((f) => f.name)
    expect(names).toEqual(expect.arrayContaining([PENDING_TOOL, ACT_TOOL]))
  })

  it('maneja todo kywai: conoce todas las órdenes «/» y nunca dice que no puede hacer algo', () => {
    const text = liveInstructions({ lang: 'es' })
    for (const c of ['/arreglar', '/seguridad', '/vigilar', '/presentacion', '/uso', '/nuevo']) expect(text).toContain(c)
    expect(commandLines().length).toBeGreaterThan(25)
    expect(text).toContain('NUNCA digas que no puedes')
    expect(text).toContain('landing de mi cafetería')
    expect(text).not.toContain('/video')
  })

  it('pulsar para hablar apaga la detección automática de voz de Gemini (solo entonces)', () => {
    type Setup = { realtimeInputConfig?: { automaticActivityDetection?: { disabled?: boolean } } }
    const ptt = liveSetup({ model: 'm', lang: 'es', pushToTalk: true }) as Setup
    expect(ptt.realtimeInputConfig?.automaticActivityDetection?.disabled).toBe(true)
    const abierto = liveSetup({ model: 'm', lang: 'es' }) as Setup
    expect(abierto.realtimeInputConfig).toBeUndefined()
  })

  it('le dice a Google en qué idioma se habla y puede seguir sin él', () => {
    const con = liveSetup({ model: 'm', lang: 'es', fixLanguage: true }) as { generationConfig: { speechConfig: { languageCode?: string } } }
    expect(con.generationConfig.speechConfig.languageCode).toBe('es-ES')
    const sin = liveSetup({ model: 'm', lang: 'es' }) as { generationConfig: { speechConfig: { languageCode?: string } } }
    expect(sin.generationConfig.speechConfig.languageCode).toBeUndefined()
    expect(liveInstructions({ lang: 'es' })).toContain('portugués')
    expect(isLanguageError('Unsupported language code: es-ES')).toBe(true)
    expect(isLanguageError('session not found')).toBe(false)
  })

  it('puede colgar de verdad y no da por hecho un encargo que sigue en marcha', () => {
    const names = (liveTools()[0] as { functionDeclarations: { name: string }[] }).functionDeclarations.map((f) => f.name)
    expect(names).toContain(HANGUP_TOOL)
    const text = liveInstructions({ lang: 'es' })
    expect(text).toContain(HANGUP_TOOL)
    expect(text).toContain('NO está hecho al mandarlo')
    expect(claimsDone('Le pido ahora mismo. El equipo ya terminó la imagen del perro en la playa')).toBe(true)
    expect(claimsDone('Ya está lista tu imagen')).toBe(true)
    expect(claimsDone('Aquí tienes el resultado')).toBe(true)
    expect(claimsDone('Se lo paso al equipo y te aviso cuando esté')).toBe(false)
    expect(claimsDone('Hola, ¿en qué te ayudo?')).toBe(false)
  })

  it('sabe qué falta configurar para el aviso con los pasos', () => {
    expect(liveSetupNeed({ ready: true, source: 'own' })).toBeNull()
    expect(liveSetupNeed({ ready: false, source: null, engine: 'gemini' })).toBe('gemini-key')
    expect(liveSetupNeed({ ready: false, source: 'cloud', engine: 'gemini', usedMinutes: 60, limitMinutes: 60 })).toBe('cloud-minutes')
    expect(liveSetupNeed({ ready: false, source: 'cloud', engine: 'gemini', error: 'HTTP 503' })).toBe('gemini-key')
    expect(isSetupError('Falta la clave de Gemini: ponla en Ajustes')).toBe(true)
    expect(isSetupError('La conexión se cerró')).toBe(false)
  })

  it('limpia lo que se escribe en el chat y la frase de muestra va en tu idioma', () => {
    expect(cleanTranscript([{ who: 'user', text: ' hola\n  qué tal ' }, { who: 'voice', text: '' }])).toEqual([{ who: 'user', text: 'hola qué tal' }])
    expect(cleanTranscript([{ who: 'x', text: 'a' }])).toBeNull()
    expect(cleanTranscript('no')).toBeNull()
    // El enlace al resultado solo va en los avisos del equipo.
    expect(cleanTranscript([{ who: 'team', text: 'a', runId: 'run-1' }, { who: 'user', text: 'b', runId: 'run-1' }])).toEqual([{ who: 'team', text: 'a', runId: 'run-1' }, { who: 'user', text: 'b' }])
    expect(sampleLine('Puck', 'en')).toMatch(/^Hi, I'm Puck\./)
    expect(sampleLine('nadie', 'xx')).toMatch(/^Hola, soy Kore\./)
    expect(sampleLang('fr')).toBe('fr')
    expect(sampleLang('de')).toBe('es')
  })
})

describe('voz de kywai: dirección y avisos', () => {
  it('la dirección del puente se abre en el mismo servidor que la página', async () => {
    const { resolveTicketUrl } = await import('./liveVoice')
    expect(resolveTicketUrl('/api/voz-kywai?t=x', { protocol: 'https:', host: 'yo.kywai.app' })).toBe('wss://yo.kywai.app/api/voz-kywai?t=x')
    expect(resolveTicketUrl('/api/voz-kywai?t=x', { protocol: 'http:', host: '127.0.0.1:8080' })).toBe('ws://127.0.0.1:8080/api/voz-kywai?t=x')
    expect(resolveTicketUrl('wss://generativelanguage.googleapis.com/ws?a=1', null)).toBe('wss://generativelanguage.googleapis.com/ws?a=1')
    expect(() => resolveTicketUrl('/api/voz-kywai?t=x', { protocol: 'file:', host: '' })).toThrow('kywai Cloud')
  })

  it('sin minutos gratis ni créditos de la voz de kywai, el aviso lo dice (no pide clave de Gemini)', async () => {
    const { liveSetupNeed } = await import('./liveVoice')
    expect(liveSetupNeed({ ready: false, source: 'kywai', engine: 'kywai', kywai: { usedMinutes: 30, freeMinutes: 30, minutePrice: 2, credits: 0 } })).toBe('kywai-minutes')
    expect(liveSetupNeed({ ready: false, source: 'kywai', engine: 'kywai', error: 'HTTP 502' })).toBe('kywai-off')
  })
})

describe('la voz sabe la hora y tiene sus propias herramientas (17 dic 2026)', () => {
  it('la hora de la persona va al final de las instrucciones', () => {
    const now = liveNow(new Date(Date.UTC(2026, 11, 17, 7, 45)), 'es', 'America/Chicago')
    expect(now).toContain('1:45')
    expect(now).toContain('America/Chicago')
    const setup = liveSetup({ model: 'm', lang: 'es', now, recent: ['Usuario: hola'] }) as { systemInstruction: { parts: { text: string }[] } }
    expect(setup.systemInstruction.parts[0].text.endsWith(now)).toBe(true)
  })

  it('buscar, leer webs y el tiempo: sí en el escritorio y la web, no donde aún no se saben hacer', () => {
    const names = (tools: unknown[]): string[] => (tools as { functionDeclarations: { name: string }[] }[]).flatMap((t) => t.functionDeclarations.map((d) => d.name))
    expect(names(liveTools())).toEqual(expect.arrayContaining([SEARCH_TOOL, WEB_TOOL, WEATHER_TOOL]))
    expect(names(liveTools(false))).not.toContain(SEARCH_TOOL)
    const off = liveSetup({ model: 'm', lang: 'es', selfTools: false }) as { tools: unknown[]; systemInstruction: { parts: { text: string }[] } }
    expect(names(off.tools)).not.toContain(WEB_TOOL)
    expect(off.systemInstruction.parts[0].text).not.toContain(SEARCH_TOOL)
  })
})

describe('«anotado» sin mandar nada (sesión real, 19 dic 2026)', () => {
  it('las instrucciones piden mandar las respuestas enteras y con los nombres del chat', () => {
    const t = liveInstructions({ lang: 'es' })
    expect(t).toContain('GoHighLevel')
    expect(t).toContain('Solo di «anotado»')
  })
})
