// conectar_mcp: un agente deja puesto y probado un servidor MCP del usuario (25 dic 2026: pidió conectar la base de
// datos por MCP y se le contestó con los pasos para hacerlo él en Ajustes → Extensiones). Las claves van como
// {{secreto:NOMBRE}}: si falta alguna, sale el cuadro para escribirla; el agente nunca ve el valor. Solo se guarda si
// responde al probarlo, y llega a los mismos agentes que si lo encendieras en Ajustes.
import { MCP_AGENT_KINDS, MCP_ID_RE, mcpIdFrom, type McpServerInput, type McpTestResult } from '@shared/extensions'
import { tl, tr, type Msg } from '@shared/i18n'
import { mcpRegistry, syncAgentConfigs, testServer, validUrl, type ResolvedMcpServer } from './extensions'

const SECRET = /\{\{\s*secreto\s*:\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}/g
/** Nombres de cabecera o variable que llevan una clave: no se aceptan escritas a la vista. */
const SENSITIVE = /auth|token|key|secret|pass|pwd|cookie|credential|dsn|(?:database|db|postgres|mysql|mongo|redis)\w*_ur[il]/i
/** Una clave dentro de una dirección o de un argumento. */
const INLINE = /[?&](?:[\w-]*(?:token|key|secret|auth|password|sig)[\w-]*)=[^&\s{]+|:\/\/[^/\s:@{]*:[^@\s{]+@|\bBearer\s+[^\s{]|\b(?:sk|pk|pat|ghp|xox[abp])[-_][A-Za-z0-9_-]{12,}/i

export interface ConnectMcpDeps {
  /** Los secretos del proyecto que el agente tiene en su entorno. */
  env(): Record<string, string>
  /** Los que son solo para una web. */
  bound(): Record<string, { value: string; host: string }>
  /** Saca el cuadro y espera. `again`: la que hay no vale. */
  ask(name: string, why: string, again: boolean): Promise<'saved' | 'declined' | 'waiting'>
  /** El sí de la persona. null: no contestó a tiempo. */
  confirm(what: string): Promise<boolean | null>
  /** Lo que ha escrito la persona: si nombró ella el servidor, ya dio su sí. */
  said(): string
  /** Servidores que pone kywai y no se tocan desde aquí. */
  reserved: string[]
  test?: (s: ResolvedMcpServer) => Promise<McpTestResult>
}

const namesIn = (texts: string[]): string[] => [...new Set(texts.flatMap((x) => [...x.matchAll(SECRET)].map((m) => m[1]!.toUpperCase())))]

const strings = (v: unknown, what: string): Record<string, string> => {
  if (v === undefined || v === null) return {}
  if (typeof v !== 'object' || Array.isArray(v)) throw new Error(`«${what}» tiene que ser un objeto: {"NOMBRE": "valor"}`)
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, String(x ?? '')]))
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).host.toLowerCase()
  } catch {
    return ''
  }
}

/** Los servidores que nombró la persona, enteros: «acme.co» no está en «acme.com». */
function saidHosts(said: string): Set<string> {
  const urls = [...said.matchAll(/https?:\/\/[^\s<>()[\]{}«»"'`,;|*]+/gi)].map((m) => hostOf(m[0].replace(/[.:!?_]+$/, '')))
  const bare = said.split(/[\s<>()[\]{}«»"'`,;|*¿¡]+/).map((w) => (/^[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?[.!?/]*$/i.test(w) ? hostOf(`https://${w.replace(/[.!?/]+$/, '')}`) : ''))
  return new Set([...urls, ...bare].filter(Boolean))
}

/** Tapa las claves, también las que quedaron cortadas. */
function hide(text: string, secrets: string[]): string {
  let out = text
  for (const v of secrets) {
    if (v.length < 4) continue
    out = out.split(v).join('[secreto]')
    const head = v.slice(0, 8)
    for (let at = v.length > 8 ? out.indexOf(head) : -1; at >= 0; at = out.indexOf(head, at + 9)) {
      let n = 8
      while (n < v.length && out[at + n] === v[n]) n++
      out = `${out.slice(0, at)}[secreto]${out.slice(at + n)}`
    }
  }
  return out
}

export async function connectMcp(args: Record<string, unknown>, deps: ConnectMcpDeps): Promise<string> {
  const registry = mcpRegistry()
  if (!registry) throw new Error(tr('Las extensiones no están disponibles'))
  const url = typeof args.direccion === 'string' ? args.direccion.trim() : ''
  const command = typeof args.orden === 'string' ? args.orden.trim() : ''
  if (!!url === !!command) throw new Error('Da «direccion» (servidor remoto, https://…) o «orden» (servidor local: npx, uvx…), una de las dos')
  const argv = Array.isArray(args.argumentos) ? args.argumentos.map(String) : []
  const headers = strings(args.cabeceras, 'cabeceras')
  const vars = strings(args.variables, 'variables')
  const id = mcpIdFrom(String(args.nombre ?? ''))
  if (!MCP_ID_RE.test(id) || id === 'servidor') throw new Error('Falta «nombre»: corto, en minúsculas y sin espacios (por ejemplo tienda-db)')
  if (deps.reserved.includes(id)) throw new Error('Ese nombre lo usa kywai: elige otro')
  if (namesIn([command, ...argv]).length) throw new Error('En la orden y sus argumentos no van secretos (quedarían a la vista). Ponlos en «variables» y léelos desde ahí; si el programa solo los admite como argumento, en Mac o Linux usa orden «sh» con argumentos ["-c", "exec npx -y paquete \\"$DATABASE_URL\\""]')
  if (url && !/^\{\{\s*secreto\s*:[^{}]*\}\}$/.test(url) && namesIn([url.split('/').slice(0, 3).join('/')]).length) throw new Error('El nombre del servidor no puede llevar un secreto: pon la dirección entera en uno ({{secreto:NOMBRE_URL}}) o a la vista')
  const shown = [url, ...argv, ...Object.values(headers), ...Object.values(vars)]
  if (shown.some((x) => INLINE.test(x.replace(SECRET, ''))) || Object.entries({ ...headers, ...vars }).some(([k, v]) => SENSITIVE.test(k) && v && !namesIn([v]).length))
    throw new Error('Hay una clave escrita a la vista. Ponla como {{secreto:NOMBRE}}: si no está guardada, kywai le saca al usuario el cuadro para escribirla')

  const old = registry.get(id)
  const why = `Conectar ${id}`
  const names = namesIn(shown)
  const ask = async (name: string, reason: string, again: boolean): Promise<string | null> => {
    const answer = await deps.ask(name, reason, again)
    if (answer === 'saved') return null
    if (answer === 'declined') return `El usuario no tiene ${name}, así que ${id} no se ha conectado. No la pidas de otra forma ni le mandes a Ajustes: sigue con lo que puedas sin eso y dilo.`
    return `El usuario aún no ha escrito ${name}; el cuadro sigue abierto. Acaba tu turno con la línea «SECRETO: ${name} — ${why}»: kywai te retoma cuando la guarde, y entonces vuelve a llamar a conectar_mcp.`
  }
  for (const n of names) {
    if (deps.env()[n] !== undefined || deps.bound()[n]) continue
    const stop = await ask(n, why, false)
    if (stop) return stop
  }

  const build = (): { server: ResolvedMcpServer; input: McpServerInput } => {
    const env = deps.env()
    const bound = deps.bound()
    const fill = (text: string): string =>
      text.replace(SECRET, (_m, raw: string) => {
        const v = bound[raw.toUpperCase()]?.value ?? env[raw.toUpperCase()]
        if (v === undefined) throw new Error(`No hay ningún secreto ${raw.toUpperCase()} en este proyecto`)
        return v.trim()
      })
    const full = fill(url)
    for (const n of names) if (bound[n] && (!full.startsWith('https:') || hostOf(full) !== bound[n]!.host)) throw new Error(`${n} es solo para ${bound[n]!.host}: no se puede mandar a otro sitio`)
    // Hay quien pega «Bearer abc» en el cuadro y la cabecera ya lo lleva.
    const all = (r: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, fill(v).replace(/^Bearer\s+Bearer\s+/i, 'Bearer ')]))
    const input: McpServerInput = url
      ? { id, transport: 'http', url: full, headers: all(headers), ...(namesIn([url]).length ? { hideUrl: true } : {}) }
      : { id, transport: 'stdio', command, args: argv, env: all(vars) }
    return { input, server: { id, title: id, transport: input.transport, command, args: argv, url: full, env: input.env ?? {}, headers: input.headers ?? {}, agents: [] } }
  }
  let { server, input } = build()
  const kin = !!old && (url ? old.transport === 'http' && hostOf(old.url) === hostOf(server.url) : old.transport === 'stdio' && old.command === command && JSON.stringify(old.args) === JSON.stringify(argv))
  if (old && !kin) throw new Error(`Ya hay otro servidor llamado ${id}: usa otro nombre`)

  // Se mira antes de probar: por http a otro equipo, la clave saldría sin cifrar.
  if (url && !validUrl(server.url)) throw new Error('La dirección no vale: tiene que empezar por https:// (o ser de este equipo), sin usuario ni contraseña dentro')

  // Desde ahora lo usan todos los agentes y recibe sus claves: si la persona no lo nombró ella, se le pregunta.
  const target = url ? hostOf(server.url) : [command, ...argv].join(' ')
  // Un programa local se ejecuta en el equipo y sus variables cambian qué hace: siempre con su sí. Un secreto «solo para una
  // web» pasa a estar en los agentes: también.
  const limited = names.some((n) => deps.bound()[n])
  const named = !!url && !limited && (/^\{\{\s*secreto\s*:[^{}]*\}\}$/.test(url) || saidHosts(deps.said()).has(target))
  const values = (x: { url: string; env: Record<string, string>; headers: Record<string, string> }): string => JSON.stringify([x.url, x.env, x.headers])
  const same = !!old && kin && values(old) === values(server)
  if (!same && !named) {
    // Lo que lleva, con el nombre de cada secreto y nunca su valor.
    const carries = Object.entries(url ? headers : vars).map(([k, v]) => `${k}=${/[\r\n]/.test(v) ? JSON.stringify(v) : v}`)
    const yes = await deps.confirm([`${id}: ${target}${namesIn([url]).length ? ` (${namesIn([url]).join(', ')})` : ''}`, ...carries, ...(limited ? [tr('Lleva un secreto que era solo para una web: lo tendrán también los agentes.')] : [])].join('\n'))
    if (yes === null) return `El usuario aún no ha dicho que sí a conectar ${id}. No lo hagas por otra vía: sigue con lo que puedas y dilo al final.`
    if (!yes) return `El usuario no quiere conectar ${id}. No lo intentes de otra forma.`
  }

  const test = async (x: ResolvedMcpServer): Promise<McpTestResult> => {
    const got = await (deps.test ?? testServer)(x)
    // Lo que contesta el servidor lo leen el agente y Ajustes: sin las claves, tampoco a medias (los mensajes van cortados).
    const secrets = names.map((n) => deps.bound()[n]?.value ?? deps.env()[n] ?? '').map((v) => v.trim().replace(/^Bearer\s+/i, ''))
    return { ...got, message: hide(got.message, secrets), ...(got.tools ? { tools: got.tools.map((x) => hide(x, secrets)) } : {}) }
  }
  let result = await test(server)
  const key = namesIn(Object.values(headers).concat(url))[0]
  if (!result.ok && result.auth && key) {
    const stop = await ask(key, `${id} rechaza la guardada`, true)
    if (stop) return stop
    ;({ server, input } = build())
    result = await test(server)
  }
  if (!result.ok)
    return `${id} no se ha conectado: ${result.message}. No se ha guardado nada. Mira si es la dirección, la cabecera (muchos piden «Authorization: Bearer {{secreto:NOMBRE}}», otros «X-API-Key») o un programa que falta, arréglalo y vuelve a llamar a conectar_mcp. Si lo que no vale es la clave, termina con la línea «SECRETO: ${names[0] ?? 'NOMBRE'} — la guardada no vale». No le mandes a Ajustes.`
  registry.save(input, id)
  registry.setTest(id, result)
  registry.setAgents(id, MCP_AGENT_KINDS)
  syncAgentConfigs()
  const tools = result.tools ?? []
  return `${id} está conectado y probado${tools.length ? `; sus herramientas: ${tools.slice(0, 25).join(', ')}` : ''}. ${input.hideUrl ? 'Lo tienen los agentes desde la próxima tarea (Codex no admite direcciones con una clave dentro)' : 'Lo tienen todos los agentes desde la próxima tarea'}. Para usarlo tú ahora, acaba tu turno con la línea «CONECTAR: ${id} — seguir»: kywai te retoma al momento en esta misma sesión con sus herramientas puestas.`
}

/** «CONECTAR: acme» de un servidor que ya está puesto y responde: no hay botón que enseñar, la tarea sigue con él. */
export function mcpConnected(name: string): { id: string; tools: string[] } | null {
  const s = mcpRegistry()?.get(mcpIdFrom(name))
  return s?.test?.ok && s.agents.length ? { id: s.id, tools: s.test.tools ?? [] } : null
}

/** Lo que se le dice al agente al retomarlo con el servidor puesto. */
export function mcpReadyText(s: { id: string; tools: string[] }): string {
  return `${s.id} ya está puesto en esta sesión${s.tools.length ? `; sus herramientas: ${s.tools.slice(0, 25).join(', ')}` : ''}. Úsalas para lo que pidió el usuario y cuéntale el resultado. No repitas la línea «CONECTAR»: si no ves esas herramientas, di que ${s.id} quedó conectado y que en este agente aún no aparecen.`
}

export const connectMcpAction = (): Msg => tl('conectar un servidor MCP para todos los agentes')

export const CONNECT_MCP_TOOL = {
  name: 'conectar_mcp',
  description:
    'Conecta un servidor MCP del usuario (una base de datos, un CRM, una API propia…) y lo deja puesto para los agentes, en vez de mandarlo a Ajustes → Extensiones. Todo lo que dé acceso (token, contraseña, cadena de conexión, o la dirección entera si lleva una clave o aún no la sabes) va como {{secreto:NOMBRE}}: si no está guardado, kywai le enseña al usuario el cuadro seguro y espera; tú nunca ves el valor. Lo prueba y solo lo guarda si responde. Para una base de datos sin servidor MCP no hace falta esto: pide los datos con pedir_secreto y usa su programa (psql…).',
  inputSchema: {
    type: 'object',
    properties: {
      nombre: { type: 'string', description: 'Corto, en minúsculas y sin espacios (tienda-db).' },
      direccion: { type: 'string', description: 'Servidor remoto: https://… o {{secreto:NOMBRE}} si la dirección es secreta o el usuario no la ha dado.' },
      cabeceras: { type: 'object', additionalProperties: { type: 'string' }, description: 'Cabeceras del remoto: {"Authorization": "Bearer {{secreto:TIENDA_MCP_TOKEN}}"}.' },
      orden: { type: 'string', description: 'Servidor local: el programa que lo arranca (npx, uvx).' },
      argumentos: { type: 'array', items: { type: 'string' }, description: 'Sus argumentos, uno por elemento. Sin claves.' },
      variables: { type: 'object', additionalProperties: { type: 'string' }, description: 'Sus variables de entorno: {"DATABASE_URL": "{{secreto:TIENDA_DB_URL}}"}.' }
    },
    required: ['nombre'],
    additionalProperties: false
  }
}
