// «/arreglar»: llega un fallo (un enlace a una incidencia de GitHub o el fallo contado en el chat) y un agente lo
// reproduce con una prueba, lo arregla y abre un pull request en borrador, sin que tengas que pedirle cada paso.
// Con «/arreglar vigilar dueño/repo [cada N horas]» se queda vigilando las incidencias nuevas de ese repositorio con una
// rutina, y arregla una cada vez. Sale de la idea de los «disparadores» de DeepSeek Harness (MIT), vista en un reel;
// nada de su código está copiado aquí.
//
// Lo hace el agente con sus herramientas (git y, para GitHub, el programa gh con la sesión del usuario). Nunca fusiona,
// nunca fuerza un push y nunca toca la rama principal: el PR queda en borrador para que lo revises tú.
import { MAX_INTERVAL_HOURS, MIN_INTERVAL_HOURS } from '@shared/routines'

/** Dónde quedan los repositorios clonados, los parches y lo ya atendido, dentro del proyecto. */
export const FIX_DIR = 'arreglos'
/** Cada cuánto mira las incidencias nuevas, si no se dice. */
export const DEFAULT_FIX_HOURS = 6

export type FixRequest =
  /** Un fallo concreto: el enlace de la incidencia (si lo hay) y lo que cuentas. */
  | { mode: 'once'; issue: { repo: string; number: number; url: string } | null; what: string }
  /** Vigilar las incidencias nuevas de un repositorio (crea la rutina). */
  | { mode: 'watch'; repo: string; hours: number }
  /** Lo que lanza esa rutina: mirar y arreglar la incidencia nueva más antigua. */
  | { mode: 'pending'; repo: string }

const REPO_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?=[/\s#?]|$)|(?<![\w./-])([\w.-]+)\/([\w.-]+)(?![\w/.-])/i

function findRepo(text: string): { repo: string; index: number; length: number } | null {
  const m = REPO_RE.exec(text)
  if (!m) return null
  const owner = m[1] ?? m[3]
  const name = (m[2] ?? m[4]).replace(/\.git$/i, '')
  return { repo: `${owner}/${name}`, index: m.index, length: m[0].length }
}

/** «/arreglar <fallo o enlace>», «/arreglar vigilar dueño/repo [cada N horas]» (también «/arregla», «/fix»). */
export function parseFixRequest(text: string): FixRequest | null {
  const m = /^\/(?:arreglar|arregla|arreglo|fix)(?=[\s:]|$)([\s\S]*)$/i.exec(text.trim())
  if (!m) return null
  const rest = m[1].replace(/^[\s:]+/, '').trim().slice(0, 4000)
  const pend = /^pendientes\s+(\S+)/i.exec(rest)
  if (pend) {
    const r = findRepo(pend[1])
    if (r) return { mode: 'pending', repo: r.repo }
  }
  const watch = /^(?:vigilar|vigila|watch)(?=\s|$)([\s\S]*)$/i.exec(rest)
  if (watch) {
    const tail = watch[1]
    const r = findRepo(tail)
    let hours = DEFAULT_FIX_HOURS
    const every = /(?:^|\s)(?:cada|every)\s+(?:(\d{1,3})\s+)?(horas?|hours?|d[ií]as?|days?)\b/i.exec(tail)
    if (every) {
      const n = every[1] ? Number(every[1]) : 1
      hours = /^d/i.test(every[2]) ? n * 24 : n
    } else if (/(?:^|\s)(?:a\s+diario|cada\s+d[ií]a|diariamente|daily)\b/i.test(tail)) hours = 24
    hours = Math.min(MAX_INTERVAL_HOURS, Math.max(MIN_INTERVAL_HOURS, Math.round(hours)))
    return { mode: 'watch', repo: r?.repo ?? '', hours }
  }
  const issue = /(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/(?:issues|pull)\/(\d+)/i.exec(rest)
  return {
    mode: 'once',
    issue: issue ? { repo: `${issue[1]}/${issue[2]}`, number: Number(issue[3]), url: `https://github.com/${issue[1]}/${issue[2]}/issues/${issue[3]}` } : null,
    what: rest
  }
}

/** Carpeta de un repositorio («dueño/repo» → dueño-repo). */
export function fixSlug(repo: string): string {
  return repo.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '') || 'repo'
}

/** Lo que escribe la rutina de vigilar cada vez. */
export function fixRoutineRequest(repo: string): string {
  return `/arreglar pendientes ${repo}`
}

export function fixRoutineName(repo: string): string {
  return `Arreglar fallos de ${repo}`
}

/** Los pasos comunes: reproducir, arreglar, comprobar y dejar el PR en borrador. */
function steps(input: { lang: string; repoHint: string; issueNumber?: number; folder: string }): string[] {
  return [
    `1. El repositorio: ${input.repoHint} Si la carpeta del proyecto ya es ese repositorio (mira «git remote -v»), trabaja en ella; si no, clónalo en ${input.folder}/ (con «gh repo clone» o «git clone»; si ya está, «git fetch» y ponte al día con la rama principal).`,
    '2. Reprodúcelo antes de tocar nada: escribe una prueba automática con el sistema de pruebas que ya use el proyecto y comprueba que falla por este fallo. Si no hay sistema de pruebas, un guion de reproducción corto. Si no consigues reproducirlo, para aquí: no cambies nada y explica qué probaste y qué falta para reproducirlo.',
    '3. Arréglalo con el cambio más pequeño que lo resuelva de verdad (la causa, no el síntoma). La prueba nueva tiene que pasar, y también las que ya había de esa parte: ejecútalas.',
    `4. Rama nueva «kywai/arreglo-${input.issueNumber ?? '<palabra-clave>'}» desde la rama principal al día. Un commit con un mensaje claro en ${input.lang}${input.issueNumber ? ` que termine en «Fixes #${input.issueNumber}»` : ''}. Nunca hagas commit en la rama principal.`,
    `5. Pull request en BORRADOR: si el repositorio está en GitHub y «gh auth status» dice que hay sesión, sube la rama (git push -u origin <rama>) y ábrelo con «gh pr create --draft», con el título del arreglo y en la descripción: la causa, el cambio, cómo lo probaste${input.issueNumber ? ` y «Fixes #${input.issueNumber}»` : ''}. Si no hay sesión de gh o no tienes permiso para subir, no lo intentes de otra forma: deja la rama hecha y un parche en ${input.folder}/<rama>.patch (git format-patch) y di cómo subirlo.`,
    '6. Prohibido: fusionar, forzar un push (--force), reescribir historia ajena, saltarte, desactivar o borrar pruebas para que pasen, y tocar archivos que no tengan que ver con el fallo.'
  ]
}

/** El encargo para un fallo concreto. */
export function fixPrompt(req: Extract<FixRequest, { mode: 'once' }>, input: { lang: string; attachments: string[] }): string {
  const folder = `${FIX_DIR}/${req.issue ? fixSlug(req.issue.repo) : 'repo'}`
  return [
    'Llega un fallo. Reprodúcelo, arréglalo y deja un pull request en borrador, sin preguntar en cada paso.',
    '',
    req.issue
      ? `El fallo: la incidencia ${req.issue.url} (léela entera con sus comentarios: «gh issue view ${req.issue.number} --repo ${req.issue.repo} --comments»; si no hay gh, ábrela en el navegador que tengas).`
      : `El fallo, tal como lo cuenta el usuario: ${req.what || '(en los archivos adjuntos)'}`,
    ...(req.issue && req.what.replace(req.issue.url, '').trim() ? [`Lo que añade el usuario: ${req.what}`] : []),
    ...(input.attachments.length ? [`Archivos adjuntos (capturas, registros, ejemplos): ${input.attachments.join(', ')}`] : []),
    '',
    ...steps({
      lang: input.lang,
      repoHint: req.issue ? `${req.issue.repo} (de GitHub).` : 'el de la carpeta del proyecto, salvo que el fallo diga otro.',
      ...(req.issue ? { issueNumber: req.issue.number } : {}),
      folder
    }),
    '',
    `Responde en ${input.lang}, corto: la causa en una frase, qué cambiaste, la prueba que lo demuestra y el enlace del pull request (o dónde quedó la rama y el parche).`
  ].join('\n')
}

/** El encargo que lanza la rutina de vigilar: la incidencia nueva más antigua, una por vez. */
export function fixPendingPrompt(repo: string, input: { lang: string }): string {
  const folder = `${FIX_DIR}/${fixSlug(repo)}`
  const done = `${folder}/hechos.json`
  return [
    `Mira si hay fallos nuevos en el repositorio de GitHub ${repo} y arregla UNO, el más antiguo que nadie haya atendido.`,
    '',
    `- Lista las incidencias abiertas: «gh issue list --repo ${repo} --state open --label bug --json number,title,url,createdAt,assignees --limit 30»; si no hay etiqueta «bug», las abiertas recientes que sean fallos (no ideas ni preguntas). Si no hay sesión de gh («gh auth status»), para: di en una línea que hace falta «gh auth login» y no hagas nada más.`,
    `- Sáltate las que ya estén en ${done} (lista de {"number", "estado", "pr"}), las que tengan a alguien asignado y las que ya tengan un pull request abierto que las arregle.`,
    '- Si no queda ninguna, responde solo «Nada nuevo en ' + repo + '.» y termina.',
    '- Con la elegida, sigue estos pasos:',
    '',
    ...steps({ lang: input.lang, repoHint: `${repo} (de GitHub).`, folder }),
    '',
    `Al terminar, añade la incidencia a ${done} con su estado («pr» con el enlace, «sin reproducir» o «parche») para no repetirla.`,
    `Responde en ${input.lang}, corto: qué incidencia, la causa, el arreglo y el enlace del pull request.`
  ].join('\n')
}
