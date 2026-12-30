import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { actInbox, initInbox, listInbox } from './inbox'
import { BAD_KEY, __clearSecretAsksForChecks, askSecret, pageOf, onSecretAskChange, secretAdded, secretInReply, secretNameOf, secretNeed, setSecretStore, waitingSecret } from './pedirSecreto'

describe('pedir un secreto con un cuadro', () => {
  let saved: Array<{ projectId: string; name: string; value: string; note: string; host?: string }>
  beforeEach(() => {
    initInbox(mkdtempSync(join(tmpdir(), 'secreto-')))
    saved = []
    setSecretStore({
      has: (p, n) => saved.some((s) => s.projectId === p && s.name === n),
      save: (projectId, i) => {
        if (i.value.length < 4) throw new Error('El valor es demasiado corto')
        saved.push({ projectId, ...i })
      },
      remove: (p, n) => void (saved = saved.filter((s) => s.projectId !== p || s.name !== n))
    })
  })
  afterEach(() => {
    __clearSecretAsksForChecks()
    setSecretStore(null)
  })

  const ask = { projectId: 'p1', name: 'GHL_PIT', why: 'Leer los contactos de GoHighLevel', agentName: 'Codex', agentId: 'codex', runId: 'r1', taskId: 't1', taskTitle: 'Contactos' }
  const box = () => listInbox().find((i) => i.kind === 'secret' && !i.resolvedAt)!

  it('lee el nombre y el para qué de «SECRETO: …» al final de la respuesta', () => {
    expect(secretNeed('Hice la mitad.\n\nSECRETO: OPENAI_API_KEY — para generar los textos')).toEqual({ name: 'OPENAI_API_KEY', why: 'para generar los textos' })
    expect(secretNeed('**SECRETO:** $GHL_PIT')).toEqual({ name: 'GHL_PIT', why: '' })
    expect(secretNeed('Todo listo, sin secretos.')).toBeNull()
    expect(secretNeed('Uso el secreto: no hace falta')).toBeNull()
    expect(secretNeed('Secreto: no lo tengo')).toBeNull()
    // Una palabra suelta no es el nombre de una clave (26 dic 2026: «Necesito la clave CODE para seguir»).
    expect(secretNeed('SECRETO: CODE — para seguir')).toBeNull()
    expect(secretInReply('Te lo explico.\n\nSECRETO: CLAVE')).toBeNull()
    expect(secretNeed('SECRETO: AWS_LOGIN_CODE — el código de AWS')?.name).toBe('AWS_LOGIN_CODE')
    expect(secretNameOf('openai api-key')).toBe('OPENAI_API_KEY')
    expect(secretNameOf('1abc')).toBe('')
  })

  it('el cuadro guarda lo escrito como secreto del proyecto, sin dejar el valor en el aviso, y el agente sigue', async () => {
    const states: string[] = []
    onSecretAskChange((_a, _id, st) => void states.push(st))
    const waiting = askSecret(ask)
    // Otro agente pide lo mismo: no sale un segundo cuadro.
    const again = askSecret({ ...ask, agentName: 'Gemini' })
    expect(listInbox().filter((i) => i.kind === 'secret' && !i.resolvedAt)).toHaveLength(1)
    expect(waitingSecret('p1', 'GHL_PIT')).toEqual(['t1', 't1'])
    // Un valor que no vale: error en el cuadro, que sigue abierto.
    await expect(actInbox(box().id, 'secret-save', { text: 'x' })).rejects.toThrow(/corto/)
    await expect(actInbox(box().id, 'secret-save', {})).rejects.toThrow(/Escribe el valor/)
    const id = box().id
    const r = await actInbox(id, 'secret-save', { text: 'pit-1234567890' })
    expect(await waiting).toBe('saved')
    expect(await again).toBe('saved')
    expect(saved).toEqual([{ projectId: 'p1', name: 'GHL_PIT', value: 'pit-1234567890', note: 'Leer los contactos de GoHighLevel' }])
    expect(JSON.stringify(listInbox())).not.toContain('pit-1234567890')
    expect(JSON.stringify(r)).not.toContain('pit-1234567890')
    expect(states).toEqual(['pending', 'saved'])
    // Ya está: no vuelve a preguntar.
    expect(await askSecret(ask)).toBe('saved')
    expect(listInbox().filter((i) => i.kind === 'secret' && !i.resolvedAt)).toHaveLength(0)
  })

  it('con la página donde se saca: el aviso la nombra y trae un botón que la abre (solo https)', async () => {
    expect(secretNeed('SECRETO: RESEND_API_KEY — enviar la newsletter (https://resend.com/api-keys).')).toEqual({ name: 'RESEND_API_KEY', why: 'enviar la newsletter (https://resend.com/api-keys).', url: 'https://resend.com/api-keys' })
    expect(pageOf('http://resend.com')).toBeUndefined()
    expect(pageOf('https://yo:clave@resend.com')).toBeUndefined()
    expect(pageOf('resend.com/api-keys')).toBe('https://resend.com/api-keys')
    void askSecret({ ...ask, url: 'https://app.gohighlevel.com/settings/private-integrations' })
    expect(box().detail).toContain('https://app.gohighlevel.com/settings/private-integrations')
    expect(box().actions.find((a) => a.id === 'secret-page')).toMatchObject({ url: 'https://app.gohighlevel.com/settings/private-integrations' })
  })

  it('«No la tengo» deja seguir al agente sin ella', async () => {
    const waiting = askSecret({ ...ask, host: 'https://services.leadconnectorhq.com/x' })
    expect(box().detail).toContain('services.leadconnectorhq.com')
    await actInbox(box().id, 'secret-decline')
    expect(await waiting).toBe('declined')
    expect(saved).toEqual([])
  })

  it('guardada a mano en la pestaña «Secretos»: el cuadro se cierra y el agente sigue', async () => {
    const waiting = askSecret(ask)
    saved.push({ projectId: 'p1', name: 'GHL_PIT', value: 'pit-1234567890', note: '' })
    secretAdded('p1', 'GHL_PIT')
    expect(await waiting).toBe('saved')
    expect(listInbox().filter((i) => i.kind === 'secret' && !i.resolvedAt)).toHaveLength(0)
  })

  it('tras reiniciar kywai el cuadro abierto aún guarda la clave', async () => {
    void askSecret(ask)
    const id = box().id
    __clearSecretAsksForChecks()
    await actInbox(id, 'secret-save', { text: 'pit-1234567890' })
    expect(saved.map((s) => s.name)).toEqual(['GHL_PIT'])
  })

  it('en el chat, separa la línea del resto y no confunde una explicación con una petición', () => {
    expect(secretInReply('Pásamelo en el cuadro.\n\n**SECRETO: GHL_PIT** — leer contactos\n\nGracias.')).toEqual({ need: { name: 'GHL_PIT', why: 'leer contactos' }, more: [], rest: 'Pásamelo en el cuadro.\n\nGracias.' })
    expect(secretInReply('Así:\n```\nSECRETO: GHL_PIT — x\n```')).toBeNull()
    expect(secretInReply('```\nSECRETO: GHL_PIT — x\n```\nSECRETO: GHL_PIT — a\nSECRETO: GHL_ID — b')).toEqual({ need: { name: 'GHL_PIT', why: 'a' }, more: ['GHL_ID'], rest: '```\nSECRETO: GHL_PIT — x\n```' })
    expect(secretInReply('SECRETO: NOMBRE — para qué')).toBeNull()
  })

  it('la línea vale aunque el modelo la adorne', () => {
    const name = (x: string): string | undefined => secretInReply(x)?.need.name
    for (const x of ['«SECRETO: GHL_PIT — x»', '- SECRETO: GHL_PIT — x', '1. SECRETO: GHL_PIT — x', '🔐 SECRETO: GHL_PIT — x', '**SECRETO**: GHL_PIT — x', 'SECRETO: «GHL_PIT» — x', 'SECRETO: [GHL_PIT] — x', 'SECRETO：GHL_PIT — x', '| SECRETO: GHL_PIT | x |', 'SECRETO:\nGHL_PIT — x', 'SECRETO: GHL-PIT — x', '> *SECRETO: GHL_PIT* — x'])
      expect(name(x), x).toBe('GHL_PIT')
    expect(name('SECRETO: contraseña de Gmail — entrar')).toBe('CONTRASENA_DE_GMAIL')
    expect(name('SECRETO: CONTRASEÑA_GMAIL — entrar')).toBe('CONTRASENA_GMAIL')
    expect(name('SECRETO: gmail_password — entrar')).toBe('GMAIL_PASSWORD')
    expect(name('SECRETO: AWS Access Key — entrar')).toBe('AWS_ACCESS_KEY')
    expect(secretInReply('Necesito entrar. SECRETO: GHL_PIT — x')).toEqual({ need: { name: 'GHL_PIT', why: 'x' }, more: [], rest: 'Necesito entrar.' })
    expect(secretInReply('SECRETOS: AWS_KEY_ID, AWS_SECRET_KEY — entrar')).toMatchObject({ need: { name: 'AWS_KEY_ID', why: 'entrar' }, more: ['AWS_SECRET_KEY'] })
    for (const x of ['STRIPE_KEY — set up payments', 'STRIPE_KEY — lista de contactos', 'STRIPE_KEY — puesta en marcha del embudo', 'STRIPE_KEY — está en Ajustes > API', 'STRIPE_KEY — está caducada, hace falta otra', 'STRIPE_KEY — ya no funciona, hace falta otra']) expect(name(`SECRETO: ${x}`), x).toBe('STRIPE_KEY')
    for (const x of ['la guardada no vale', 'la clave guardada es incorrecta', 'la contraseña guardada no funciona', 'el servicio la ha rechazado', 'wrong password', 'la API la rechaza (401)', 'la contraseña no es correcta', 'da error 401', 'la que me diste no funciona', 'no es correcta', 'está caducada, hace falta otra', 'key expired']) expect(BAD_KEY.test(x), x).toBe(true)
    for (const x of ['revisar los pagos rechazados', 'no funciona el login de la web', 'invalid emails cleanup', 'facturas vencidas', 'leer los contactos', 'mirar por qué el webhook da error 401']) expect(BAD_KEY.test(x), x).toBe(false)
    expect(secretNeed('SECRETO: TOKEN para usar la API de pago')).toEqual({ name: 'TOKEN', why: 'para usar la API de pago' })
    // Hablar de la línea o de un secreto no pide nada, y el propio valor no se toma por nombre.
    for (const x of ['«SECRETO: GHL_PIT — x» es la línea que usan los agentes', 'SECRETO: el final de la película', 'SECRETOS: NINGUNO', '**SECRETOS:** OK', 'SECRETO: la clave ya está guardada', 'SECRETOS: todas las claves están bien', 'SECRETOS: API keys cifradas', 'SECRETO: clave no encontrada — revisa el panel', 'SECRETO: contraseña hunter2 — entrar', 'SECRETO: ninguno', '- SECRETO: STRIPE_KEY — ya configurada y probada', 'SECRETOS: STRIPE_KEY, GHL_PIT ya guardadas en Vercel', '- SECRETO: STRIPE_KEY configurado', 'SECRETOS: GHL_PIT (guardada)', 'SECRETO: clave de API — guardada en .env', 'Nota: SECRETO: GHL_PIT — está puesta', 'SECRETO: no hace falta ninguna clave', 'SECRETO: sk-proj-a1b2c3d4e5f6g7 — la clave', 'El agente escribe «SECRETO: GHL_PIT — x» al final'])
      expect(secretInReply(x), x).toBeNull()
  })

  it('una página larga no se corta: el enlace de AWS dejaría de abrir', () => {
    const url = `https://us-east-1.signin.aws.amazon.com/v1/authorize?x=${'a'.repeat(900)}&state=fin`
    expect(pageOf(url)).toBe(url)
    expect(pageOf(`https://a.com/${'a'.repeat(5000)}`)).toBeUndefined()
  })

  it('un nombre que no vale no saca ningún cuadro', async () => {
    await expect(askSecret({ ...ask, name: '¿?' })).rejects.toThrow(/no válido/)
    expect(listInbox().filter((i) => i.kind === 'secret')).toHaveLength(0)
  })
})
