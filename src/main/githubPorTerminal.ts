// GitHub por terminal o por las apps conectadas (30 dic 2026, revisión de un espacio de verdad). La persona pidió usar
// GitHub por terminal, donde `gh` ya tenía sesión, y los agentes siguieron con Composio: el encargo les decía que en ese
// equipo no había ni `gh` ni `git`. Composio rechazó varias subidas y se contó como un rechazo de GitHub.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { MemoryEntry } from '@shared/types'

export type ViaGithub = 'terminal' | 'composio'

const re = (s: string): RegExp => new RegExp(`(?<!\\p{L})${s}(?!\\p{L})`, 'iu')
const GH = '(?:git ?hub|git|gh|prs?|pull requests?)'
const TERMINAL = '(?:terminal|consola|l[ií]nea de comandos|command line|gh)'
/** Lo que puede ir entre GitHub y el cómo sin que la frase hable de otra cosa: «el PR 12», «en este proyecto va». */
const HUECO = '(?: ?#?\\d{1,6})?(?: (?:siempre|aqu[ií]|en este proyecto|in this project|va|ir[aá]|van|ya|solo|mejor|always|only|goes))*'
const POR = '(?:por|desde|con|v[ií]a|mediante|usando|through|from|with|using|via)(?: (?:la|el|tu|mi|the))?'
const USA = '(?:usa|usad|use|usar|usando|utiliza|utilizar|prefiero|trabaja con|entra (?:por|desde|con))(?: (?:siempre|solo|mejor|always|only))?(?: (?:la|el|tu|the))?'
const NO_USES = '(?:(?:no|nunca|don[’\']?t|do not|never) (?:me |lo |la )?(?:uses|us[eé]is|usar|usemos|use|utilices|utilizar|quiero (?:usar|que uses|que se use)|tires de|vayas por)|deja(?:d)? de usar|sin(?: usar)?|en vez de(?: usar)?|en lugar de(?: usar)?|nada de|no(?: va)?(?: (?:por|con))?|without(?: using)?|instead of(?: using)?|stop using)(?: (?:la|el|the))?'
/** «Composio para Gmail» no habla de GitHub. */
const PARA_OTRA = `(?! (?:para|con|en|for|with|to) (?!(?:el |la |los |las |the )?${GH}(?!\\p{L})))`
const SIN_COMPOSIO = re(`${NO_USES} (?:${GH} ${POR} )?composio${PARA_OTRA}`)
const SIN_TERMINAL = re(`${NO_USES} (?:${GH} ${POR} )?${TERMINAL}`)
/** «No uses GitHub por terminal»: lo contrario, aunque no diga por dónde. */
const GITHUB_SIN_TERMINAL = re(`(?:${NO_USES} ${GH} ${POR} ${TERMINAL}|${NO_USES} ${TERMINAL} (?:para|con|en|for|with) (?:el |la |los |las |the )?${GH})`)
const POR_TERMINAL = re(`${GH}${HUECO} ${POR} ${TERMINAL}(?! de(?:l)? )`)
/** Al empezar la frase o tras «y», «mejor»…: una orden, no «el script usa gh». */
const MANDA = '(?<=^\\s*|(?:y|e|pero|mejor|favor|siempre|quiero que|and|please|but|github|terminal) )'
const USA_TERMINAL = re(`${MANDA}${USA} (?:gh|git y gh|git and gh|${TERMINAL} (?:para|con|en|y|for|with) (?:el |la |los |las |the )?(?:${GH}|repos?|repositorios?))`)
const PARA_GH = re(`(?:para|for|en|in) (?:el |la |los |las |the )?${GH} ${USA} ${TERMINAL}`)
const CON_COMPOSIO = re(`(?:${USA}|${GH}${HUECO} ${POR}) composio${PARA_OTRA}`)
/** Una queja, una pregunta o lo que tiene que hacer lo que se programa no es una orden de por dónde ir. */
const NO_ES_ORDEN = re('(?:por ?qu[eé]|c[oó]mo|para que|que se|que (?:maneje|use|abra|funcione|suba|entre)|funciona|fall[ao]n?|error(?:es)?|tutorial|gu[ií]a|art[ií]culo|post|curso|v[ií]deo|documentaci[oó]n|readme|script|cli|programa|puedo|puede|pude|deja(?!d? de)|why|how|fails?|broken|can[’\']?t|cannot)')

/** Por dónde pide un texto que se use GitHub, o null si no lo dice claro. */
export function viaGithub(text: string): ViaGithub | null {
  let via: ViaGithub | null = null
  // Cada frase por su lado, y manda la última que lo diga.
  for (const f of text.replace(/((?:para|for) git ?hub),/gi, '$1').split(/[.;:,\n!]+|\?|(?<!\p{L})(?:porque|ya que|because|since)(?!\p{L})/u)) {
    if (/¿/.test(f) || NO_ES_ORDEN.test(f)) continue
    if (SIN_COMPOSIO.test(f)) via = 'terminal'
    else if (SIN_TERMINAL.test(f)) via = CON_COMPOSIO.test(f) || GITHUB_SIN_TERMINAL.test(f) ? 'composio' : via
    else if (POR_TERMINAL.test(f) || USA_TERMINAL.test(f) || PARA_GH.test(f)) via = 'terminal'
    else if (CON_COMPOSIO.test(f)) via = 'composio'
  }
  return via
}

const SOLO_AHORA = re('(?:esta vez|solo (?:hoy|ahora|esta)|por ahora|de momento|this time|just now|for now)')
/** Lo mismo, pero solo si vale para todo el proyecto: nombra GitHub y no dice «esta vez». Es lo que se guarda o se quita. */
export const viaParaSiempre = (text: string): ViaGithub | null =>
  text.length < 2000 && !SOLO_AHORA.test(text) && re(`(?:git ?hub|gh|prs|pull requests)`).test(text) ? viaGithub(text) : null

/** Lo que manda en el proyecto: la petición de ahora y, si no lo dice, lo último que la persona dejó decidido en la memoria. */
export function viaDelProyecto(userText: string, memory: readonly Pick<MemoryEntry, 'kind' | 'text' | 'status' | 'updatedAt'>[]): ViaGithub | null {
  const now = viaGithub(userText)
  if (now) return now
  const dichas = memory
    .filter((e) => e.status === 'confirmed' && (e.kind === 'decision' || e.kind === 'preference'))
    .sort((a, b) => b.updatedAt - a.updatedAt)
  for (const e of dichas) {
    const v = viaGithub(e.text)
    if (v) return v
  }
  return null
}

/** Lo que se guarda en la memoria cuando la persona lo pide: vale para todo el proyecto, no solo para esa petición. */
export const NOTA_TERMINAL = 'GitHub en este proyecto va por terminal (git y gh), no por Composio.'

const DE_GITHUB = re('(?:git ?hub|gh|git|prs?|pull requests?|repos?|repositorios?|ramas?|branch(?:es)?|commits?|issues?|push|merge)')
/** Las otras cosas que se hacen con las apps conectadas, se nombre la app o no. */
const DE_OTRA_APP = re('(?:gitlab|gmail|outlook|correos?|e-?mails?|inbox|bandeja|drive|sheets?|docs|calendar|calendario|agenda|reuni[oó]n(?:es)?|citas?|meetings?|slack|teams|notion|jira|linear|trello|miro|figma|canva|airtable|dropbox|hubspot|asana|clickup|youtube|tiktok|instagram|facebook|linkedin|whatsapp|composio|apps? conectadas?|cuentas? conectadas?)')

/** ¿La tarea es de GitHub y de ninguna otra app conectada? Solo entonces sobra Composio; ante la duda, se lleva. */
export function soloDeGithub(text: string, title: string): boolean {
  if (!DE_GITHUB.test(text) || DE_OTRA_APP.test(text)) return false
  const t = text.toLowerCase()
  return !title
    .replace(/^Apps (?:conectadas|directas):\s*/, '')
    .split(/,| y /)
    .map((n) => n.replace(/\(.*?\)/g, '').replace(/\d+ más/, '').trim().toLowerCase())
    .some((n) => n.length > 1 && n !== 'github' && t.includes(n))
}

/** ¿Hay sesión de GitHub en la terminal de este equipo? Solo mira si existe, nunca la lee. */
export function haySesionGh(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.GH_TOKEN || env.GITHUB_TOKEN) return true
  const dirs = [env.GH_CONFIG_DIR, env.XDG_CONFIG_HOME && join(env.XDG_CONFIG_HOME, 'gh'), env.APPDATA && join(env.APPDATA, 'GitHub CLI'), join(homedir(), '.config', 'gh')]
  return dirs.some((d) => !!d && existsSync(join(d, 'hosts.yml')))
}

/** Para el agente, cuando GitHub va por terminal. `conApps`: lleva Composio para otra app. */
export function notaTerminal(conApps: boolean, sesion: boolean): string {
  return [
    '',
    '',
    '## GitHub va por terminal en este proyecto',
    '- La persona pidió usar GitHub por terminal: usa `git` y `gh`, no Composio ni «CONECTAR: GitHub».',
    sesion ? '- `gh` ya tiene la sesión iniciada en este equipo: no le pidas que la inicie ni un token.' : '- Mira primero la sesión con `gh auth status`. Si no hay, dilo y para: no cambies a Composio por tu cuenta.',
    ...(conApps ? ['- Las herramientas COMPOSIO_* de esta tarea son solo para las otras apps. No las uses con GitHub.'] : [])
  ].join('\n')
}
