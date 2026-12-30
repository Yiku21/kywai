// «/paquete»: instala un equipo escrito en un solo archivo Markdown (formato y reglas en shared/teamPack.ts).
// Dos pasos: «/paquete <archivo o enlace>» lo lee y enseña lo que crearía (no crea nada); «/paquete confirmar» lo crea
// en ESTE proyecto: cada rol como plantilla con su orden, cada rutina APAGADA. Lo leído se guarda 15 minutos.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { MAX_PACK_CHARS, parseTeamPack, type PackCommand, type TeamPack } from '@shared/teamPack'
import { describeTrigger } from '@shared/routines'
import { tr } from '@shared/i18n'
import { createRoutine } from './routines'
import { createTemplate } from './templates'

const DRAFT_MS = 15 * 60_000
const FETCH_MS = 15_000
const HOSTS = ['github.com', 'raw.githubusercontent.com', 'gist.githubusercontent.com']

interface Draft {
  pack: TeamPack
  source: string
  at: number
}
const drafts = new Map<string, Draft>()

export interface PackDeps {
  fetch: typeof fetch
  /** Agentes del equipo con los que se puede fijar un rol. */
  agents(): Array<{ id: string; name: string }>
  now(): number
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Un enlace de GitHub a un archivo → su dirección «raw». Otro sitio no vale. */
export function rawPackUrl(link: string): string | null {
  let u: URL
  try {
    u = new URL(link)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname) || u.username || u.password || u.port) return null
  if (u.hostname === 'github.com') {
    const m = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(u.pathname)
    return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}` : null
  }
  return u.toString()
}

/** El texto del archivo o del enlace; lanza con un mensaje que se puede enseñar. */
export async function loadPackText(source: string, deps: Pick<PackDeps, 'fetch'>): Promise<string> {
  if (/^https?:\/\//i.test(source)) {
    const url = rawPackUrl(source)
    if (!url) throw new Error(tr('Solo se leen enlaces de GitHub a un archivo (https://github.com/dueño/repo/blob/main/equipo.md) o su versión «raw».'))
    const res = await deps.fetch(url, { signal: AbortSignal.timeout(FETCH_MS), redirect: 'error' })
    if (!res.ok) throw new Error(tr('No se pudo leer el enlace ({status}).', { status: res.status }))
    const len = Number(res.headers.get('content-length') ?? 0)
    if (len > MAX_PACK_CHARS * 4) throw new Error(tr('El archivo es demasiado grande (máximo {n} caracteres).', { n: MAX_PACK_CHARS }))
    return (await res.text()).slice(0, MAX_PACK_CHARS * 2)
  }
  if (!/^(\/|~|[A-Za-z]:[\\/])/.test(source)) throw new Error(tr('Escribe la ruta completa del archivo (empieza por / o ~) o un enlace de GitHub.'))
  const path = resolve(source.startsWith('~') ? join(homedir(), source.slice(1)) : source)
  if (!/\.(md|markdown|txt)$/i.test(path)) throw new Error(tr('El paquete tiene que ser un archivo .md.'))
  if (!existsSync(path) || !statSync(path).isFile()) throw new Error(tr('No encuentro ese archivo en el equipo donde corre kywai.'))
  if (statSync(path).size > MAX_PACK_CHARS * 4) throw new Error(tr('El archivo es demasiado grande (máximo {n} caracteres).', { n: MAX_PACK_CHARS }))
  return readFileSync(path, 'utf8')
}

/** El agente del equipo que pide el archivo (por id o por nombre), o undefined. */
function agentFor(name: string | undefined, agents: Array<{ id: string; name: string }>): { id: string; name: string } | undefined {
  if (!name) return undefined
  const f = fold(name)
  return agents.find((a) => fold(a.id) === f || fold(a.name) === f)
}

export function packHelp(): string {
  return tr('«/paquete <archivo.md o enlace de GitHub>» lee un equipo escrito en un solo archivo y te enseña lo que crearía; con «/paquete confirmar» lo crea en este proyecto (cada rol como plantilla con su «/orden», cada rutina apagada). Con «/paquete cancelar» lo descartas. El archivo lleva «## Rol: Nombre» y «## Rutina: Nombre» (con «cuando: lunes a las 9:00»); no puede traer claves ni contraseñas. Está explicado en el MANUAL, «Paquetes de equipo».')
}

/** Lo que se enseña antes de crear nada. */
export function packPreview(pack: TeamPack, agents: Array<{ id: string; name: string }>): string {
  const lines: string[] = [tr('Paquete «{name}»{desc}. Esto es lo que crearía en este proyecto (todavía no he creado nada):', { name: pack.name, desc: pack.description ? ` — ${pack.description}` : '' })]
  for (const r of pack.roles) {
    const a = agentFor(r.agent, agents)
    const extra = [
      a ? tr('siempre con {name}', { name: a.name }) : r.agent ? tr('«{name}» no está en tu equipo: iría al coordinador', { name: r.agent }) : tr('lo reparte el coordinador'),
      ...(r.askPlan ? [tr('te enseña el plan antes de empezar')] : [])
    ]
    lines.push(`- ${tr('Rol')} «${r.name}» → \`/${r.command}\` (${extra.join('; ')})`)
  }
  for (const r of pack.routines) lines.push(`- ${tr('Rutina')} «${r.name}» (${describeTrigger(r.trigger)}) — ${tr('se crea APAGADA, tú la enciendes')}`)
  if (pack.ignored.length) lines.push(tr('Ignoro estas secciones: {list}.', { list: pack.ignored.map((s) => `«${s}»`).join(', ') }))
  lines.push(tr('Si te parece bien, escribe «/paquete confirmar»; si no, «/paquete cancelar». Se queda esperando 15 minutos.'))
  return lines.join('\n')
}

/** Crea lo que dice el paquete en el proyecto y cuenta qué salió. */
export function installPack(projectId: string, pack: TeamPack, agents: Array<{ id: string; name: string }>): string {
  const done: string[] = []
  const skipped: string[] = []
  for (const r of pack.roles) {
    const a = agentFor(r.agent, agents)
    try {
      createTemplate({ name: r.name, prompt: r.prompt, command: r.command, projectId, ...(r.icon ? { icon: r.icon } : {}), ...(a ? { agentId: a.id } : {}), ...(r.askPlan ? { askPlan: true } : {}) })
      done.push(`${tr('rol')} «${r.name}» (\`/${r.command}\`)`)
    } catch (e) {
      skipped.push(`${tr('rol')} «${r.name}»: ${(e as Error).message}`)
    }
  }
  for (const r of pack.routines) {
    try {
      createRoutine(projectId, { name: r.name, request: r.request, trigger: r.trigger, enabled: false, askApproval: true })
      done.push(`${tr('rutina')} «${r.name}» (${tr('apagada')})`)
    } catch (e) {
      skipped.push(`${tr('rutina')} «${r.name}»: ${(e as Error).message}`)
    }
  }
  return [
    done.length ? tr('Creado desde «{name}»: {list}.', { name: pack.name, list: done.join('; ') }) : tr('No se creó nada desde «{name}».', { name: pack.name }),
    ...(skipped.length ? [tr('No se pudo crear: {list}.', { list: skipped.join('; ') })] : []),
    ...(pack.routines.length ? [tr('Las rutinas están apagadas: revísalas y enciéndelas en la pestaña Rutinas.')] : [])
  ].join('\n')
}

/** La respuesta a un «/paquete …» (sin gastar una llamada a Hermes). */
export async function packReply(projectId: string, cmd: PackCommand, deps: PackDeps): Promise<string> {
  if (cmd.action === 'help') return packHelp()
  if (cmd.action === 'cancel') return drafts.delete(projectId) ? tr('Descartado: no se crea nada.') : tr('No había ningún paquete esperando.')
  if (cmd.action === 'confirm') {
    const d = drafts.get(projectId)
    if (!d || deps.now() - d.at > DRAFT_MS) {
      drafts.delete(projectId)
      return tr('No hay ningún paquete esperando (o pasaron 15 minutos). Empieza con «/paquete <archivo o enlace>».')
    }
    drafts.delete(projectId)
    return installPack(projectId, d.pack, deps.agents())
  }
  let text: string
  try {
    text = await loadPackText(cmd.source, deps)
  } catch (e) {
    return (e as Error).message
  }
  const parsed = parseTeamPack(text, deps.now())
  if ('errors' in parsed) return [tr('No puedo usar ese paquete:'), ...parsed.errors.map((e) => `- ${e}`)].join('\n')
  drafts.set(projectId, { pack: parsed.pack, source: cmd.source, at: deps.now() })
  return packPreview(parsed.pack, deps.agents())
}

/** Solo para las pruebas. */
export function __clearPackDrafts(): void {
  drafts.clear()
}
