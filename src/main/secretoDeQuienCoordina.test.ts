// @vitest-environment node
// «SECRETO: …» en una respuesta de quien coordina (24 dic 2026, espacio de Vera): pidió «el cuadro seguro» y no
// salió ninguno, porque esa línea solo se leía al terminar una tarea.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import type { ChatMessage } from '@shared/types'
import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, approvePlan, cancelRun, resumeRun, sendMessage } from './orchestrator'
import { conversationMessages, listConversations, newConversation, openConversation } from './conversations'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { actInbox, initInbox, listInbox } from './inbox'
import { __clearSecretAsksForChecks, setSecretStore } from './pedirSecreto'
import { setSecretEnvProvider } from './agents/secretScope'
import { McpRegistry, initExtensions } from './extensions'

const LINK = 'https://us-east-1.signin.aws.amazon.com/v1/authorize?response_type=code&client_id=arn%3Aaws%3Asignin&state=abc'
const CODIGO = btoa('state=3f0c1a52-7d1e-4b8a-9c55-0a1b2c3d4e5f&code=eyJraWQiOiJhYmMxMjMifQ.AbC123')
/** La respuesta de la captura de Noa. */
const CAPTURA =
  'Pásame el código en el cuadro seguro de kywai, no en el chat.\n\nSECRETO: AWS_LOGIN_CODE — código de autorización que muestra AWS al iniciar sesión, desde https://us-east-1.signin.aws.amazon.com'

type Call = { mode: string; prompt: string; secrets?: Record<string, string> }
let calls: Call[] = []
let coordina = ''
let trabaja: (c: Call) => string | Promise<string> = () => 'Hecho.'
let falla: () => boolean = () => false
let secretos: Record<string, string> = {}
let projectId = ''

const carpeta = (): string => join(env.root, '.cache', 'aws-login')
function abreSesion(mas = ''): void {
  mkdirSync(carpeta(), { recursive: true })
  writeFileSync(join(carpeta(), 'codigo'), '')
  writeFileSync(join(carpeta(), 'salida'), `Please visit the following URL:\n\n${LINK}${mas}\n\n`)
}
const cierraSesion = (): void => rmSync(carpeta(), { recursive: true, force: true })
const trabajos = (): Call[] => calls.filter((c) => c.mode !== 'plan')
const cuadros = () => listInbox().filter((i) => i.kind === 'secret' && !i.resolvedAt)
const mensajes = (): ChatMessage[] => store.snapshotProject(projectId).messages
const propuesta = (): ChatMessage | undefined => mensajes().findLast((m) => m.proposal?.status === 'pending')
const hasta = async (ok: () => boolean): Promise<void> => {
  for (let i = 0; i < 600 && !ok(); i++) await new Promise((r) => setTimeout(r, 10))
  expect(ok()).toBe(true)
}
const quieto = (): Promise<void> => hasta(() => activeRunsFor(projectId).length === 0)
const pide = (text: string, extra: object = {}) => sendMessage({ projectId, text, filePaths: [], ...extra })

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'kywai-secreto-coord-'))
  vi.stubEnv('HOME', env.root)
  vi.stubEnv('USERPROFILE', env.root) // Windows: homedir() mira aquí, no en HOME.
  vi.stubEnv('KYWAI_CLOUD', '1')
  const cfg = loadConfig()
  cfg.orquestadorLee = true
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = true
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  setSecretEnvProvider(() => ({ ...secretos }))
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const c = { mode: o.mode ?? '', prompt: o.prompt, secrets: o.secrets }
      calls.push(c)
      return { ok: true, text: c.mode === 'plan' ? coordina : await trabaja(c), usage: { input: 1, output: 1 }, sessionId: 's1' }
    }
  })
  projectId = store.listProjects()[0]!.id
})
beforeEach(() => {
  calls = []
  secretos = {}
  falla = () => false
  getConfig().hilos = false
  trabaja = () => 'Hecho.'
  setSecretStore({
    has: (_p, n) => n in secretos,
    save: (_p, i) => void (secretos[i.name] = i.value),
    remove: (_p, n) => void delete secretos[n]
  })
})
afterAll(() => vi.unstubAllEnvs())

it('la respuesta de la captura abre el cuadro y el código guardado llega a la tarea que lo espera', async () => {
  abreSesion()
  coordina = CAPTURA
  trabaja = () => (cierraSesion(), 'Conectado con AWS.')
  await pide('ya tengo el codigo para dartelo')
  await hasta(() => cuadros().length === 1)
  // Nada empieza hasta que lo escribe, y el enlace es el de verdad (no el que copió el modelo).
  expect(trabajos()).toHaveLength(0)
  expect(mensajes().some((m) => m.text.includes('SECRETO:'))).toBe(false)
  expect(mensajes().find((m) => m.secretAsk)?.secretAsk).toMatchObject({ name: 'AWS_LOGIN_CODE', state: 'pending', url: LINK })

  // Vuelve a decirlo: ni otro cuadro ni otra tarea; se le dice dónde está.
  await pide('no me aparece el cuadro')
  await hasta(() => mensajes().some((m) => m.text.includes('ya está abierto')))
  expect(cuadros()).toHaveLength(1)

  await actInbox(cuadros()[0]!.id, 'secret-save', { text: CODIGO })
  await quieto()
  expect(trabajos()).toHaveLength(1)
  expect(trabajos()[0]!.secrets).toEqual({ AWS_LOGIN_CODE: CODIGO })
  expect(trabajos()[0]!.prompt).toContain('## Clave guardada')
  expect(trabajos()[0]!.prompt).toContain('kywai-aws.py codigo')
  expect(trabajos()[0]!.prompt).not.toContain(CODIGO)
  // Vale una vez: no se queda en Secretos para reutilizarse.
  expect(secretos).toEqual({})
  expect(mensajes().some((m) => m.text.includes('Conectado con AWS.'))).toBe(true)
}, 40_000)

it('si la tarea da el enlace, pide el código en el cuadro y sigue con él; si falla, saca otro cuadro', async () => {
  coordina = 'PLAN'
  __plan('Conectar con AWS')
  let n = 0
  trabaja = (c) => {
    n++
    if (c.secrets?.AWS_LOGIN_CODE === CODIGO) return (cierraSesion(), 'Conectado con AWS.')
    if (c.secrets?.AWS_LOGIN_CODE) cierraSesion()
    abreSesion()
    return 'Entra en el enlace.\n\nSECRETO: AWS_LOGIN_CODE — el código que te da AWS'
  }
  await pide('conéctame con aws')
  await hasta(() => cuadros().length === 1)
  await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'uno-malo' })
  await hasta(() => n === 2 && cuadros().length === 1)
  expect(secretos).toEqual({})
  // Pegado en el chat con el cuadro abierto: va al cuadro, sin otra tarea.
  await pide(CODIGO)
  await quieto()
  expect(n).toBe(3)
  expect(cuadros()).toHaveLength(0)
  expect(secretos).toEqual({})
}, 40_000)

it('si el inicio de sesión ya caducó, no pide un código que no sirve: saca otro enlace', async () => {
  cierraSesion()
  coordina = CAPTURA
  trabaja = () => 'Hecho.'
  await pide('ya tengo el codigo para dartelo')
  await quieto()
  expect(cuadros()).toHaveLength(0)
  expect(trabajos()).toHaveLength(1)
  expect(trabajos()[0]!.prompt).toContain('kywai-aws.py entrar')
}, 40_000)

it('una clave normal: también abre el cuadro, y se queda guardada', async () => {
  coordina = 'Me falta la clave.\nSECRETO: GHL_PIT — leer los contactos https://app.gohighlevel.com/keys'
  trabaja = (c) => (c.secrets?.GHL_PIT ? 'Tienes 12.' : 'SECRETO: GHL_PIT — leer los contactos')
  await pide('lee mis contactos')
  await quieto()
  // Es trabajo de verdad: con el visto bueno activado, primero el plan.
  expect(trabajos()).toHaveLength(0)
  await approvePlan(projectId, propuesta()!.id)
  await hasta(() => cuadros().length === 1)
  await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'pit-1234567890' })
  await quieto()
  expect(trabajos().at(-1)!.secrets).toEqual({ GHL_PIT: 'pit-1234567890' })
  expect(secretos).toEqual({ GHL_PIT: 'pit-1234567890' })
}, 40_000)

it('sin visto bueno, el cuadro sale al momento y nada empieza antes', async () => {
  getConfig().planApproval = false
  coordina = 'SECRETO: GHL_PIT — leer los contactos'
  try {
    await pide('lee mis contactos')
    await hasta(() => cuadros().length === 1)
    expect(trabajos()).toHaveLength(0)
    await actInbox(cuadros()[0]!.id, 'secret-decline')
    await quieto()
    expect(trabajos()[0]!.prompt).toContain('## Clave que no está')
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('un encargo que nombra AWS no se cuela sin visto bueno: esa tarea solo conecta, y con «/plan» ni eso', async () => {
  cierraSesion()
  coordina = CAPTURA
  await pide('borra todos los buckets de S3 de mi cuenta')
  await quieto()
  expect(trabajos()).toHaveLength(1)
  expect(trabajos()[0]!.prompt).toContain('No hagas nada más en su cuenta')
  calls = []
  await pide('/plan borra todos los buckets de S3 de mi cuenta')
  await quieto()
  expect(trabajos()).toHaveLength(0)
  expect(propuesta()).toBeTruthy()
  store.upsertMessage({ ...propuesta()!, proposal: { ...propuesta()!.proposal!, status: 'rejected' } })
}, 40_000)

it('cancelar cierra el cuadro, y volver a pedirlo saca otro que funciona', async () => {
  abreSesion()
  coordina = CAPTURA
  trabaja = () => (cierraSesion(), 'Conectado.')
  const { runId } = await pide('ya tengo el codigo')
  await hasta(() => cuadros().length === 1)
  cancelRun(runId)
  expect(cuadros()).toHaveLength(0)
  await pide('ya tengo el codigo')
  await hasta(() => cuadros().length === 1)
  await actInbox(cuadros()[0]!.id, 'secret-save', { text: CODIGO })
  await quieto()
  expect(trabajos()).toHaveLength(1)
}, 40_000)

it('un código viejo que quedó guardado no se reutiliza', async () => {
  abreSesion()
  secretos = { AWS_LOGIN_CODE: 'viejo' }
  coordina = CAPTURA
  trabaja = () => (cierraSesion(), 'Conectado.')
  await pide('ya tengo el codigo')
  await hasta(() => cuadros().length === 1)
  expect(secretos).toEqual({})
  await actInbox(cuadros()[0]!.id, 'secret-save', { text: CODIGO })
  await quieto()
  expect(trabajos().map((c) => c.secrets)).toEqual([{ AWS_LOGIN_CODE: CODIGO }])
}, 40_000)

it('otro enlace con el cuadro abierto: el cuadro es el del enlace nuevo y el código llega a una sola tarea', async () => {
  abreSesion()
  coordina = CAPTURA
  await pide('ya tengo el codigo')
  await hasta(() => cuadros().length === 1)
  const primero = cuadros()[0]!.id
  // Caduca, y quien coordina vuelve a pedirlo: la tarea nueva saca otro enlace.
  cierraSesion()
  trabaja = (c) => (c.secrets?.AWS_LOGIN_CODE ? (cierraSesion(), 'Conectado.') : (abreSesion('&n=2'), 'SECRETO: AWS_LOGIN_CODE — el código'))
  await pide('ha caducado, dame otro enlace')
  await hasta(() => cuadros().length === 1 && cuadros()[0]!.id !== primero)
  expect(mensajes().findLast((m) => m.secretAsk)?.secretAsk?.url).toBe(`${LINK}&n=2`)
  await actInbox(cuadros()[0]!.id, 'secret-save', { text: CODIGO })
  await quieto()
  expect(trabajos().filter((c) => c.secrets?.AWS_LOGIN_CODE)).toHaveLength(1)
}, 40_000)

it('si conectar falla, volver a planificar el encargo sí espera el visto bueno', async () => {
  cierraSesion()
  coordina = CAPTURA
  let n = 0
  __plan('Borrar los buckets', () => (n ? 'PLAN' : CAPTURA))
  trabaja = () => (n++, 'Conectado.')
  falla = () => n < 2 && ++n > 0
  await pide('borra todos los buckets de S3 de mi cuenta')
  await quieto()
  expect(trabajos().some((c) => c.prompt.includes('Borrar los buckets'))).toBe(false)
  expect(propuesta()).toBeTruthy()
  store.upsertMessage({ ...propuesta()!, proposal: { ...propuesta()!.proposal!, status: 'rejected' } })
}, 40_000)

it('dos trabajos que necesitan entrar en AWS a la vez: un código, y los dos siguen', async () => {
  cierraSesion()
  coordina = 'PLAN'
  getConfig().planApproval = false
  const pasos: string[] = []
  __plan('', () => coordina, [
    { key: 'a', title: 'Desplegar la web en AWS', description: 'Desplegar la web en AWS', agent: 'claude', difficulty: 'medium', deliverable: 'text' },
    { key: 'b', title: 'Crear la base en AWS', description: 'Crear la base en AWS', agent: 'codex', difficulty: 'medium', deliverable: 'text' }
  ])
  let dentro = false
  trabaja = (c) => {
    if (c.secrets?.AWS_LOGIN_CODE) {
      pasos.push('código')
      dentro = true
      cierraSesion()
      return 'Hecho.'
    }
    if (dentro) return (pasos.push(c.prompt.includes('## Conexión con AWS') ? 'sigue' : 'otra'), 'Hecho.')
    abreSesion()
    pasos.push('pide')
    return 'SECRETO: AWS_LOGIN_CODE — el código'
  }
  try {
    await pide('despliega la web y crea la base de datos')
    await hasta(() => pasos.length === 2 && cuadros().length === 1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: CODIGO })
    await quieto()
    expect(pasos).toEqual(['pide', 'pide', 'código', 'sigue'])
    expect(cuadros()).toHaveLength(0)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('dos trabajos esperando al mismo inicio de sesión: cada uno sigue una sola vez', async () => {
  cierraSesion()
  coordina = 'PLAN'
  getConfig().planApproval = false
  const nombres = ['Alfa', 'Beta', 'Gamma']
  const de = (c: Call): string => /«Hacer (\w+)» → \w+[^\n]*ESTA ES TU TAREA/.exec(c.prompt)![1]!
  const pasos: string[] = []
  let dentro = false
  let malo = false
  trabaja = async (c) => {
    const yo = de(c)
    if (c.secrets?.AWS_LOGIN_CODE === 'uno-malo') {
      // Mientras prueba el código malo, Gamma abre su cuadro: luego Alfa y Gamma quedan detrás de este.
      malo = true
      await hasta(() => pasos.includes('pide Gamma'))
      await hasta(() => cuadros().length === 1)
    } else if (yo === 'Gamma' && !malo && !dentro) await hasta(() => malo)
    if (c.secrets?.AWS_LOGIN_CODE === CODIGO) (dentro = true), cierraSesion()
    if (!dentro) return abreSesion(), pasos.push(`pide ${yo}`), 'SECRETO: AWS_LOGIN_CODE — el código'
    pasos.push(`hecho ${yo}`)
    return 'Hecho.'
  }
  __plan('', () => coordina, nombres.map((n, k) => ({ key: `k${k}`, title: `Hacer ${n}`, description: `Hacer ${n} propia, en AWS`, agent: k % 2 ? 'codex' : 'claude', difficulty: 'medium', deliverable: 'text' })))
  try {
    await pide('haz las tres cosas en aws')
    await hasta(() => pasos.length === 2 && cuadros().length === 1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'uno-malo' })
    await hasta(() => pasos.length === 4 && cuadros().length === 1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: CODIGO })
    await quieto()
    expect(pasos.filter((p) => p.startsWith('hecho')).sort()).toEqual(nombres.map((n) => `hecho ${n}`))
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('un trabajo espera a AWS y el enlace se renueva dos veces: no lo cierra él', async () => {
  cierraSesion()
  getConfig().planApproval = false
  let fase = 'PLAN'
  __plan('', () => fase, [{ key: 'a', title: 'Desplegar en AWS', description: 'Desplegar en AWS', agent: 'codex', difficulty: 'medium', deliverable: 'text' }])
  let enlaces = 0
  let dentro = false
  trabaja = (c) => {
    if (c.secrets?.AWS_LOGIN_CODE) return (dentro = true), cierraSesion(), 'Conectado.'
    if (dentro) return 'Desplegado.'
    abreSesion(`&n=${++enlaces}`)
    return 'SECRETO: AWS_LOGIN_CODE — el código'
  }
  try {
    await pide('despliega la web')
    await hasta(() => cuadros().length === 1)
    fase = CAPTURA
    for (const n of [2, 3]) {
      cierraSesion()
      await pide('ha caducado, dame otro enlace')
      await hasta(() => enlaces === n && cuadros().length === 1 && !!cuadros()[0]!.actions.some((a) => a.url?.endsWith(`&n=${n}`)))
    }
    await new Promise((r) => setTimeout(r, 100))
    expect(enlaces).toBe(3)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: CODIGO })
    await quieto()
    expect(enlaces).toBe(3)
    expect(mensajes().some((m) => m.text.includes('Desplegado.'))).toBe(true)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('pausar y reanudar un trabajo que esperaba por otro inicio de sesión: al guardar el código, sigue', async () => {
  cierraSesion()
  getConfig().planApproval = false
  let fase = 'PLAN'
  __plan('', () => fase, [{ key: 'a', title: 'Desplegar en AWS', description: 'Desplegar en AWS', agent: 'codex', difficulty: 'medium', deliverable: 'text' }])
  let enlaces = 0
  trabaja = (c) => {
    if (c.secrets?.AWS_LOGIN_CODE) return cierraSesion(), 'Desplegado tras la pausa.'
    abreSesion(`&n=${++enlaces}`)
    return 'SECRETO: AWS_LOGIN_CODE — el código'
  }
  try {
    const { runId } = await pide('despliega la web')
    await hasta(() => cuadros().length === 1)
    fase = CAPTURA
    cierraSesion()
    await pide('dame otro enlace')
    await hasta(() => enlaces === 2 && cuadros().length === 1)
    cancelRun(runId, 'pause')
    await resumeRun(projectId, runId)
    await hasta(() => enlaces === 3 && cuadros().length === 1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: CODIGO })
    await quieto()
    expect(mensajes().some((m) => m.text.includes('Desplegado tras la pausa.'))).toBe(true)
    expect(secretos).toEqual({})
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('otro encargo que necesita la misma clave no se pierde: los dos siguen con el mismo cuadro', async () => {
  getConfig().planApproval = false
  __plan('', () => coordina)
  coordina = 'SECRETO: GHL_PIT — leer los contactos\nSECRETO: GHL_ID — la cuenta'
  try {
    await pide('lee mis contactos')
    await hasta(() => cuadros().length === 1)
    await pide('crea un embudo nuevo')
    await hasta(() => mensajes().at(-1)!.text.includes('ya está abierto'))
    expect(cuadros()).toHaveLength(1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'pit-1234567890' })
    await quieto()
    for (const x of ['lee mis contactos', 'crea un embudo nuevo']) expect(trabajos().some((c) => c.prompt.includes(x) && c.secrets?.GHL_PIT)).toBe(true)
    // «No me aparece el cuadro» también acaba aquí: que no repita el trabajo que ya espera.
    expect(trabajos().filter((c) => c.prompt.includes('no repitas lo que se pidió antes'))).toHaveLength(1)
    // La segunda clave que nombró no se pierde.
    expect(trabajos()[0]!.prompt).toContain('GHL_ID')
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('explicar el formato no abre ningún cuadro', async () => {
  coordina = 'El agente termina así:\n\n```\nSECRETO: OPENAI_API_KEY — para qué\n```\n\nSECRETO: NOMBRE — para qué'
  await pide('¿cómo piden una clave los agentes?')
  await quieto()
  expect(cuadros()).toHaveLength(0)
  expect(trabajos()).toHaveLength(0)
}, 40_000)

it('un mensaje directo a un agente también abre el cuadro', async () => {
  trabaja = (c) => (c.secrets?.GHL_PIT ? 'Tienes 12 contactos.' : 'Necesito entrar.\nSECRETO: GHL_PIT — leer los contactos')
  const antes = mensajes().length
  await pide('@codex lee mis contactos')
  await hasta(() => cuadros().length === 1)
  expect(mensajes().slice(antes).map((m) => m.text)).toContain('Necesito entrar.')
  expect(mensajes().slice(antes).some((m) => m.text.includes('SECRETO:'))).toBe(false)
  await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'pit-1234567890' })
  await quieto()
  expect(trabajos()).toHaveLength(2)
  expect(trabajos()[1]!.prompt).toContain('## Clave guardada')
  expect(mensajes().some((m) => m.text.includes('Tienes 12 contactos.'))).toBe(true)
}, 40_000)

it('el trabajo va a un hilo: el cuadro sale también en el chat principal, y al guardarlo se cierra en los dos', async () => {
  getConfig().hilos = true
  getConfig().planApproval = false
  coordina = 'PLAN'
  __plan('', () => coordina, [{ key: 'a', title: 'Leer contactos', description: 'Leer contactos', agent: 'codex', difficulty: 'medium', deliverable: 'text' }])
  trabaja = (c) => (c.secrets?.GHL_PIT ? 'Tienes 12.' : 'SECRETO: GHL_PIT — leer los contactos')
  const antes = mensajes().length
  try {
    await pide('lee mis contactos')
    await hasta(() => cuadros().length === 1)
    await hasta(() => mensajes().slice(antes).some((m) => m.secretAsk?.state === 'pending'))
    const elHilo = () => listConversations(projectId).find((c) => c.hilo)!
    await hasta(() => elHilo().hilo!.state === 'te_necesita')
    const hilo = elHilo()
    expect(conversationMessages(projectId, hilo.id).filter((m) => m.secretAsk?.state === 'pending')).toHaveLength(1)
    // Contesta mirando otro chat: se cierran los dos y no aparece nada en el que mira.
    const principal = store.getProject(projectId).conversation!.id
    newConversation(projectId)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'pit-1234567890' })
    await quieto()
    expect(mensajes().some((m) => m.secretAsk)).toBe(false)
    openConversation(projectId, principal)
    for (const lista of [mensajes().slice(antes), conversationMessages(projectId, hilo.id)]) expect(lista.filter((m) => m.secretAsk).map((m) => m.secretAsk!.state)).toEqual(['saved'])
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('anuncia el cuadro sin abrirlo, o pide la clave en el chat: se le devuelve una vez y, si insiste, lo abre kywai', async () => {
  getConfig().planApproval = false
  const antes = mensajes().length
  try {
    // Lo corrige a la primera.
    __plan('', () => (calls.at(-1)!.prompt.includes('no se ha abierto ninguno') ? 'SECRETO: GMAIL_APP — leer el correo' : 'Escribe la contraseña en el cuadro seguro.'))
    await pide('entra en mi correo de Gmail')
    await hasta(() => cuadros().length === 1)
    expect(calls.some((c) => c.prompt.includes('no se ha abierto ninguno'))).toBe(true)
    expect(mensajes().findLast((m) => m.secretAsk)?.secretAsk?.name).toBe('GMAIL_APP')
    await actInbox(cuadros()[0]!.id, 'secret-decline')
    await quieto()
    // No lo corrige nunca.
    __plan('', () => 'Claro. Pásame la contraseña de Gmail y entro.')
    await pide('entra en mi correo')
    await hasta(() => cuadros().length === 1)
    expect(mensajes().findLast((m) => m.secretAsk)?.secretAsk?.name).toBe('GMAIL_PASSWORD')
    expect(mensajes().slice(antes).some((m) => m.text.includes('SECRETO:'))).toBe(false)
    await actInbox(cuadros()[0]!.id, 'secret-decline')
    await quieto()
    expect(cuadros()).toHaveLength(0)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('una tarea que pide la contraseña en el chat también acaba abriendo el cuadro, y sigue con ella', async () => {
  getConfig().planApproval = false
  __plan('', () => 'PLAN', [{ key: 'a', title: 'Leer el correo', description: 'Leer el correo', agent: 'codex', difficulty: 'medium', deliverable: 'text' }])
  trabaja = (c) => (c.secrets?.GMAIL_PASSWORD ? 'Tienes 3 correos.' : 'Para seguir necesito tu contraseña de Gmail.')
  try {
    await pide('lee mi correo')
    await hasta(() => cuadros().length === 1)
    expect(trabajos()).toHaveLength(2)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'abcd-1234' })
    await quieto()
    expect(trabajos()).toHaveLength(3)
    expect(trabajos()[2]!.prompt).toContain('## Clave guardada')
    expect(trabajos()[2]!.prompt).not.toContain('no se ha abierto ninguno')
    expect(mensajes().some((m) => m.text.includes('Tienes 3 correos.'))).toBe(true)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('una clave guardada que no vale: el cuadro vuelve a salir para cambiarla', async () => {
  getConfig().planApproval = false
  secretos = { GHL_PIT: 'vieja' }
  __plan('', () => 'SECRETO: GHL_PIT — leer los contactos')
  trabaja = (c) => (c.secrets?.GHL_PIT === 'nueva' ? 'Tienes 12.' : 'SECRETO: GHL_PIT — la guardada no vale')
  try {
    await pide('lee mis contactos')
    await hasta(() => cuadros().length === 1)
    expect(mensajes().some((m) => m.text.includes('Ya tengo GHL_PIT guardada'))).toBe(true)
    expect(secretos).toEqual({ GHL_PIT: 'vieja' })
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'nueva' })
    await quieto()
    expect(secretos).toEqual({ GHL_PIT: 'nueva' })
    calls = []
    trabaja = () => 'Hecho.'
    // Lo pide la persona: sale directamente, sin gastar una vuelta con la que hay.
    await pide('la clave está mal, quiero cambiarla')
    await hasta(() => cuadros().length === 1)
    expect(trabajos()).toHaveLength(0)
    await actInbox(cuadros()[0]!.id, 'secret-decline')
    await quieto()
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('una clave de otro servicio no se usa por tener un nombre parecido, y un cuadro de otra cosa no tapa este', async () => {
  getConfig().planApproval = false
  secretos = { PASSWORD: 'la-del-banco' }
  trabaja = (c) => `Hecho con ${Object.keys(c.secrets ?? {}).sort().join()}.`
  __plan('', () => 'SECRETO: GHL_PIT — leer los contactos')
  try {
    await pide('lee mis contactos')
    await hasta(() => cuadros().length === 1)
    __plan('', () => 'Dame tu contraseña para entrar en Gmail.')
    await pide('entra en mi correo')
    await hasta(() => cuadros().length === 2)
    expect(mensajes().findLast((m) => m.secretAsk)?.secretAsk?.name).toBe('GMAIL_PASSWORD')
    for (const c of cuadros()) await actInbox(c.id, 'secret-decline')
    await quieto()
    __plan('', () => 'Dame tu contraseña y sigo.')
    await pide('entra en el panel')
    await hasta(() => cuadros().length === 1)
    expect(mensajes().findLast((m) => m.secretAsk)?.secretAsk?.name).toBe('PASSWORD_2')
    await actInbox(cuadros()[0]!.id, 'secret-decline')
    await quieto()
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('pide el código de AWS sin la línea: sale su cuadro, con su enlace', async () => {
  abreSesion()
  __plan('', () => 'Pásame el código de autorización que te da AWS en el cuadro seguro.')
  trabaja = () => (cierraSesion(), 'Conectado.')
  await pide('ya tengo el codigo')
  await hasta(() => cuadros().length === 1)
  expect(mensajes().findLast((m) => m.secretAsk)?.secretAsk).toMatchObject({ name: 'AWS_LOGIN_CODE', url: LINK })
  await actInbox(cuadros()[0]!.id, 'secret-save', { text: CODIGO })
  await quieto()
  expect(secretos).toEqual({})
}, 40_000)

it('una pregunta que pide la clave no sale como pregunta: la pide la tarea en su cuadro', async () => {
  getConfig().planApproval = false
  trabaja = (c) => (c.secrets?.GMAIL_PASSWORD ? 'Leído.' : 'SECRETO: GMAIL_PASSWORD — entrar')
  const plan = JSON.stringify({ reply: 'Voy.', questions: [{ question: '¿Cuál es la contraseña de Gmail?', options: ['Te la escribo', 'No la sé'] }], tasks: [{ key: 'a', title: 'Leer el correo', description: 'Leer el correo', agent: 'codex', difficulty: 'medium', deliverable: 'text' }] })
  __plan('', () => (calls.at(-1)!.prompt.includes('Responde solo «PLAN»') ? 'PLAN' : plan))
  const antes = mensajes().length
  try {
    await pide('lee mi correo')
    await hasta(() => cuadros().length === 1)
    expect(mensajes().slice(antes).some((m) => m.questions)).toBe(false)
    expect(trabajos()[0]!.prompt).toContain('GMAIL_PASSWORD')
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'abcd-1234' })
    await quieto()
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('una tarea con dos claves las tiene las dos, y un trabajo terminado no se queda esperando', async () => {
  getConfig().planApproval = false
  __plan('', () => 'PLAN', [{ key: 'a', title: 'Leer', description: 'Leer', agent: 'codex', difficulty: 'medium', deliverable: 'text' }])
  trabaja = (c) => (!c.secrets?.UNO_KEY ? 'SECRETO: UNO_KEY — a' : !c.secrets.DOS_KEY ? 'SECRETO: DOS_KEY — b' : 'Hecho con las dos.\n- SECRETO: UNO_KEY — probada con la API\nSECRETOS: NINGUNO\nDime si quieres que añada la recuperación de contraseña.')
  try {
    await pide('lee')
    for (const n of ['UNO_KEY', 'DOS_KEY']) {
      await hasta(() => cuadros().length === 1 && mensajes().findLast((m) => m.secretAsk)?.secretAsk?.name === n)
      await actInbox(cuadros()[0]!.id, 'secret-save', { text: `valor-${n}` })
    }
    await quieto()
    expect(trabajos()).toHaveLength(3)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('un código que no es el de AWS no toca AWS, ni se pisa la clave de otro servicio', async () => {
  getConfig().planApproval = false
  abreSesion()
  secretos = { GMAIL_PASSWORD: 'la-de-gmail' }
  const ultima = (): string | undefined => mensajes().findLast((m) => m.secretAsk)?.secretAsk?.name
  try {
    __plan('', () => 'Necesito tu contraseña de Outlook.')
    await pide('mira en Outlook el código de descuento de Amazon')
    await hasta(() => cuadros().length === 1)
    expect(ultima()).toBe('OUTLOOK_PASSWORD')
    await actInbox(cuadros()[0]!.id, 'secret-decline')
    await quieto()
    for (const [dice, nombre] of [
      ['Tengo el código listo para desplegar en AWS. Necesito tu token de GitHub.', 'GITHUB_TOKEN'],
      ['Ya entré con la contraseña de Gmail. Ahora necesito la contraseña de Instagram.', 'INSTAGRAM_PASSWORD'],
      ['Necesito tu contraseña de Gmail.', 'GMAIL_PASSWORD_2']
    ]) {
      __plan('', () => 'PLAN', [{ key: 'a', title: 'Hacer', description: 'Hacer', agent: 'codex', difficulty: 'medium', deliverable: 'text' }])
      trabaja = (c) => (c.prompt.includes('## Clave que no está') ? 'Hecho.' : dice!)
      await pide('hazlo')
      await hasta(() => cuadros().length === 1)
      expect(ultima()).toBe(nombre)
      await actInbox(cuadros()[0]!.id, 'secret-decline')
      await quieto()
    }
    expect(secretos).toEqual({ GMAIL_PASSWORD: 'la-de-gmail' })
  } finally {
    cierraSesion()
    getConfig().planApproval = true
  }
}, 40_000)

it('anuncia el cuadro y abre un hilo: quien trabaja en él sabe que tiene que abrirlo', async () => {
  getConfig().hilos = true
  getConfig().planApproval = false
  const plan = JSON.stringify({ reply: 'Pásame la contraseña de Gmail en el cuadro seguro.', tasks: [], hilos: [{ titulo: 'Leer correo', title: 'Leer correo', encargo: 'Lee el correo', brief: 'Lee el correo' }] })
  const suyo = JSON.stringify({ reply: 'Voy.', tasks: [{ key: 'a', title: 'Leer', description: 'Leer', agent: 'codex', difficulty: 'medium', deliverable: 'text' }] })
  __plan('', () => (!calls.at(-1)!.prompt.includes('"tasks"') ? 'PLAN' : calls.filter((c) => c.prompt.includes('"tasks"')).length > 1 ? suyo : plan))
  try {
    await pide('lee mi correo')
    await quieto()
    expect(calls.some((c) => c.prompt.includes('se la pides tú en el cuadro seguro'))).toBe(true)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('con visto bueno, cambiar una clave guardada también saca el cuadro', async () => {
  secretos = { GHL_PIT: 'vieja' }
  __plan('', () => 'SECRETO: GHL_PIT — leer los contactos')
  trabaja = (c) => (c.secrets?.GHL_PIT === 'nueva' ? 'Listo.' : c.prompt.includes('la guardada no vale') ? 'SECRETO: GHL_PIT — la guardada no vale' : 'Hecho con la vieja.')
  await pide('quiero cambiar la clave y leer mis contactos')
  await quieto()
  await approvePlan(projectId, propuesta()!.id)
  await hasta(() => cuadros().length === 1)
  await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'nueva' })
  await quieto()
  expect(secretos).toEqual({ GHL_PIT: 'nueva' })
}, 40_000)

it('la sesión de Vera: promete el cuadro sin lanzar a nadie, y sale de verdad, dato a dato', async () => {
  getConfig().planApproval = false
  const datos = ['TIENDA_DB_USER', 'TIENDA_DB_PASSWORD', 'TIENDA_DB_HOST', 'TIENDA_DB_PORT', 'TIENDA_DB_NAME']
  const promesa = 'Vale, un agente te abre ahora el cuadro seguro para que metas el usuario, la contraseña, el puerto, el host y el nombre de la base. No pegues nada de eso en el chat. Todo va solo en el cuadro.'
  trabaja = (c) => {
    const falta = datos.find((d) => !c.secrets?.[d])
    return falta ? `SECRETO: ${falta} — conectar con la base` : 'Conexión probada, solo lectura.'
  }
  try {
    for (const insiste of [false, true]) {
      secretos = {}
      calls = []
      __plan('', () => (!insiste && calls.at(-1)!.prompt.includes('no se ha abierto ninguno') ? datos.map((d) => `SECRETO: ${d} — conectar con la base`).join('\n') : promesa))
      await pide('Vale, entonces muéstrame el cuadro seguro para pasarte estos datos.')
      for (const d of datos) {
        await hasta(() => cuadros().length === 1 && mensajes().findLast((m) => m.secretAsk)?.secretAsk?.name === d)
        await actInbox(cuadros()[0]!.id, 'secret-save', { text: `valor-${d}` })
      }
      await quieto()
      expect(Object.keys(secretos)).toEqual(datos)
      expect(mensajes().at(-1)!.text).toContain('Conexión probada')
    }
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('pide el cuadro y le dicen que ya está en pantalla, dos veces: lo abre un agente; preguntar cómo funciona no abre nada', async () => {
  getConfig().planApproval = false
  trabaja = (c) => (c.prompt.includes('## Clave que no está') ? 'Hecho sin ella.' : 'SECRETO: DB_PASSWORD — conectar')
  try {
    __plan('', () => 'Listo, el cuadro seguro está en tu pantalla.')
    await pide('¿Me puedes abrir el cuadro seguro?')
    await hasta(() => cuadros().length === 1)
    expect(mensajes().some((m) => m.text.includes('está en tu pantalla'))).toBe(false)
    await actInbox(cuadros()[0]!.id, 'secret-decline')
    await quieto()
    calls = []
    __plan('', () => 'Cuando un agente necesita una clave, se abre el cuadro seguro y la escribes ahí.')
    await pide('¿Cómo funciona el cuadro seguro?')
    await quieto()
    expect(cuadros()).toHaveLength(0)
    expect(trabajos()).toHaveLength(0)
    expect(mensajes().at(-1)!.text).toContain('la escribes ahí')
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('pedir una tabla no abre ningún cuadro, y un informe con la línea en un bloque de código no se pierde', async () => {
  getConfig().planApproval = false
  try {
    __plan('', () => '| Mes | Gasto |\n|---|---|\n| Enero | 40 € |')
    await pide('Muéstrame los gastos en un cuadro.')
    await quieto()
    expect(trabajos()).toHaveLength(0)
    expect(cuadros()).toHaveLength(0)
    calls = []
    __plan('', () => 'SECRETO: STRIPE_KEY — leer los pagos')
    trabaja = (c) => (c.secrets?.STRIPE_KEY ? 'Informe de pagos: 45 cobros.\n\n```\nSECRETO: STRIPE_KEY — leer los pagos\n```' : 'SECRETO: STRIPE_KEY — leer los pagos')
    await pide('lee mis pagos')
    await hasta(() => cuadros().length === 1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'buena' })
    await quieto()
    expect(mensajes().some((m) => m.text.includes('45 cobros'))).toBe(true)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('la clave guardada no vale: sale el cuadro otra vez y la línea nunca se ve', async () => {
  getConfig().planApproval = false
  __plan('', () => 'SECRETO: STRIPE_KEY — leer los pagos')
  trabaja = (c) => (c.secrets?.STRIPE_KEY === 'buena' ? 'Pagos leídos.' : c.secrets?.STRIPE_KEY ? 'SECRETO: STRIPE_KEY — la API la rechaza (401)' : 'SECRETO: STRIPE_KEY — leer los pagos')
  const antes = mensajes().length
  try {
    await pide('lee mis pagos')
    await hasta(() => cuadros().length === 1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'mala' })
    await hasta(() => cuadros().length === 1 && calls.some((c) => c.secrets?.STRIPE_KEY === 'mala'))
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'buena' })
    await quieto()
    expect(mensajes().at(-1)!.text).toContain('Pagos leídos')
    expect(mensajes().slice(antes).some((m) => m.text.includes('SECRETO:'))).toBe(false)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('contar que usó la clave no abre otro cuadro, y uno que insiste no encadena cuadros', async () => {
  getConfig().planApproval = false
  try {
    __plan('', () => 'SECRETO: STRIPE_KEY — leer los pagos')
    trabaja = (c) => (c.secrets?.STRIPE_KEY ? 'Pagos leídos: 45 cobros. Los tienes en la tabla. He usado la clave que escribes en el cuadro seguro.' : 'SECRETO: STRIPE_KEY — leer los pagos')
    await pide('lee mis pagos')
    await hasta(() => cuadros().length === 1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'buena' })
    await quieto()
    expect(trabajos()).toHaveLength(1)
    expect(mensajes().at(-1)!.text).toContain('45 cobros')

    calls = []
    secretos = {}
    __plan('', () => 'PLAN', [{ key: 'a', title: 'Resumir', description: 'Resumir', agent: 'codex', difficulty: 'medium', deliverable: 'text' }])
    trabaja = () => 'Resumen del correo. Ana dice: necesito la contraseña de la web antes del lunes'
    await pide('resume mi correo')
    await hasta(() => cuadros().length === 1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'x' })
    await quieto()
    expect(cuadros()).toHaveLength(0)
    expect(Object.keys(secretos)).toHaveLength(1)
    expect(mensajes().at(-1)!.text).toContain('Resumen del correo')
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('la captura de Noa (MCP): en vez de los pasos por Ajustes, un agente pide los datos en el cuadro', async () => {
  getConfig().planApproval = false
  const pasos = 'Vale, esperamos. Cómo añadir el MCP sin exponer la clave:\n\n1. Ve a ⚙ → Ajustes → Extensiones y pulsa «Añadir a mano».\n2. Pega la URL del MCP.\n3. Guarda el valor en la pestaña Secretos con un nombre como ACME_MCP_TOKEN, usando /secreto ACME_MCP_TOKEN seguido del valor.'
  const antes = mensajes().length
  __plan('', () => pasos)
  trabaja = (c) => (c.secrets?.ACME_MCP_TOKEN ? 'acme conectado: 12 tablas.' : 'SECRETO: ACME_MCP_TOKEN — conectar acme')
  try {
    await pide('Voy a conectarme por MCP a la base de datos, tengo una url y un header de autorización')
    await hasta(() => cuadros().length === 1)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'tok-123' })
    await quieto()
    expect(trabajos()[0]!.prompt).toContain('conectar_mcp')
    expect(mensajes().slice(antes).some((m) => m.text.includes('Extensiones') || m.text.includes('/secreto'))).toBe(false)
    expect(mensajes().at(-1)!.text).toContain('12 tablas')
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('con una clave ya dada, si anuncia el siguiente dato sin abrirlo, también sale', async () => {
  getConfig().planApproval = false
  __plan('', () => 'SECRETO: DB_USER — entrar en la base')
  trabaja = (c) => (c.secrets?.DB_PASSWORD ? 'Conectado.' : c.secrets?.DB_USER ? (c.prompt.includes('no se ha abierto ninguno') ? 'SECRETO: DB_PASSWORD — entrar en la base' : 'Ya tengo el usuario. Te abro el cuadro seguro para la contraseña.') : 'SECRETO: DB_USER — entrar en la base')
  try {
    await pide('conecta mi base de datos')
    for (const n of ['DB_USER', 'DB_PASSWORD']) {
      await hasta(() => cuadros().length === 1 && mensajes().findLast((m) => m.secretAsk)?.secretAsk?.name === n)
      await actInbox(cuadros()[0]!.id, 'secret-save', { text: `v-${n}` })
    }
    await quieto()
    expect(mensajes().at(-1)!.text).toContain('Conectado')
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('con el servidor recién puesto se le retoma una sola vez, y sabe qué herramientas tiene', async () => {
  getConfig().planApproval = false
  const reg = new McpRegistry(join(env.root, 'mcp.json'), { available: () => false, encrypt: (x) => x, decrypt: (x) => x })
  initExtensions(reg, { geminiDir: join(env.root, 'gemini') })
  reg.save({ id: 'acme', transport: 'http', url: 'https://acme.example/mcp' })
  reg.setTest('acme', { ok: true, at: 1, message: 'ok', tools: ['consultar_tablas'] })
  reg.setAgents('acme', ['claude', 'codex'])
  const antes = mensajes().length
  __plan('', () => 'PLAN', [{ key: 'a', title: 'Conectar', description: 'Conectar acme', agent: 'codex', difficulty: 'medium', deliverable: 'text' }])
  trabaja = () => 'Servidor listo.\n\nCONECTAR: acme — seguir'
  try {
    await pide('conecta el mcp de acme')
    await quieto()
    expect(trabajos()).toHaveLength(2)
    expect(trabajos()[1]!.prompt).toContain('consultar_tablas')
    expect(trabajos()[1]!.prompt).not.toContain('acaba tu turno ahora con la línea «CONECTAR: acme»')
    expect(mensajes().slice(antes).some((m) => m.text.includes('CONECTAR:'))).toBe(false)
    expect(mensajes().at(-1)!.text).toContain('Servidor listo')
  } finally {
    reg.remove('acme')
    getConfig().planApproval = true
  }
}, 40_000)

it('un cuadro de otra cosa no tapa el que anuncia, y una clave buena no se vuelve a pedir por hablar de «rechazados»', async () => {
  getConfig().planApproval = false
  __plan('', () => 'SECRETO: GHL_PIT — leer los contactos')
  try {
    await pide('lee mis contactos')
    await hasta(() => cuadros().length === 1)
    __plan('', () => 'Escribe la contraseña de Instagram en el cuadro seguro.')
    await pide('entra en Instagram')
    await hasta(() => cuadros().length === 2)
    for (const c of cuadros()) await actInbox(c.id, 'secret-decline')
    await quieto()
    secretos = { STRIPE_KEY: 'buena' }
    calls = []
    __plan('', () => 'PLAN', [{ key: 'a', title: 'Revisar', description: 'Revisar', agent: 'codex', difficulty: 'medium', deliverable: 'text' }])
    trabaja = (c) => (c.prompt.includes('## Clave guardada') ? 'Hecho.' : 'SECRETO: STRIPE_KEY — revisar los pagos rechazados')
    await pide('revisa los pagos')
    await quieto()
    expect(cuadros()).toHaveLength(0)
    expect(trabajos()).toHaveLength(2)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

it('tras reiniciar kywai, guardar la clave cierra el cuadro del chat', async () => {
  getConfig().planApproval = false
  __plan('', () => 'La reunión es el martes. Escríbela en el cuadro seguro.\nSECRETO: GHL_PIT — leer')
  try {
    const { runId } = await pide('lee mis contactos')
    await hasta(() => cuadros().length === 1)
    __clearSecretAsksForChecks(true)
    await actInbox(cuadros()[0]!.id, 'secret-save', { text: 'pit-1234567890' })
    await hasta(() => mensajes().findLast((m) => m.secretAsk)?.secretAsk?.state === 'saved')
    cancelRun(runId)
    await quieto()
    // Ya guardada: no se pierde lo que contestó.
    await pide('otra cosa')
    await quieto()
    expect(mensajes().some((m) => m.text.startsWith('La reunión es el martes.') && m.text.includes('Ya tengo GHL_PIT guardada') && !m.text.includes('cuadro seguro'))).toBe(true)
  } finally {
    getConfig().planApproval = true
  }
}, 40_000)

/** Quien coordina: contesta lo que diga `fase`; con «PLAN», un plan con esas tareas (o una suya con ese título). */
function __plan(title: string, fase: () => string = () => coordina, tasks: object[] = []): void {
  const own = [{ key: 't1', title, description: `${title}: conectar con AWS con aws login`, agent: 'claude', own: title === 'Conectar con AWS', difficulty: 'medium', deliverable: 'text' }]
  const plan = JSON.stringify({ reply: 'Voy.', tasks: tasks.length ? tasks : own })
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const c = { mode: o.mode ?? '', prompt: o.prompt, secrets: o.secrets }
      calls.push(c)
      const usage = { input: 1, output: 1 }
      if (c.mode !== 'plan' && falla()) return { ok: false, text: '', usage, errorKind: 'failed', errorMessage: 'no hay red en el servidor' }
      const text = c.mode !== 'plan' ? await trabaja(c) : fase() === 'PLAN' ? (o.prompt.includes('Responde solo «PLAN»') ? 'PLAN' : plan) : fase()
      return { ok: true, text, usage, sessionId: 's1' }
    }
  })
}
