/**
 * Vigilar los pull requests que abre kywai y arreglarlos solo si falla una comprobación (idea de T3 Code, Orca y
 * Friday; nada de su código está copiado). Hasta ahora había que ir al Tablero y pulsar «Arreglar el CI».
 *
 * Solo mira los PR que abrió el equipo: su enlace salió en un mensaje de un agente, se crearon durante esa petición, son
 * de la cuenta con la que está dentro `gh` y no vienen de una copia ajena (fork). Los demás ni se tocan.
 *
 * Cuando las comprobaciones acaban y alguna falla, lee el registro sin gastar cuota (diagnosticoPr.ts) y deja en «Te
 * necesita» qué falló y dónde, con «Hacerlo» (27 dic 2026: los agentes no se lanzan sin que lo pidas). Solo si la
 * persona enciende «Arreglar solo los PR que fallan», el encargo (ciFixText) va directo al Tablero: un intento por commit
 * y tres por PR; después avisa. Si GitHub ni arrancó las comprobaciones, solo lo cuenta. Nunca fusiona. Los comentarios
 * de revisión no se atienden solos: los puede escribir cualquiera en un repositorio público, así que siguen con su botón.
 */
import { enReposo } from './reposo'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CoworkEvent } from '@shared/types'
import { diagnosticarPr, diagnosticoParaEncargo, type DiagnosticoPr } from './diagnosticoPr'
import { tapEvents } from './events'
import { githubRepo } from './gitPr'
import { checksOf, ciFixText, realExec, type Exec } from './repoTareas'

export const VIGIA_PR_CADA_MS = 3 * 60_000
export const VIGIA_PR_INTENTOS = 3
/** Un PR se deja de mirar pasado este tiempo. */
export const VIGIA_PR_DIAS_MS = 7 * 24 * 60 * 60_000
/** El reloj de GitHub y el de este equipo pueden no coincidir del todo. */
const MARGEN_MS = 2 * 60_000

export interface PrVigilado {
  projectId: string
  repo: string
  number: number
  /** Cuándo empezó la petición que lo nombró: un PR creado antes no es de esa petición. */
  desde: number
  /** Cuándo se empezó a mirar. */
  at: number
  intentos: number
  /** El commit del último intento: no se repite sobre el mismo. */
  sha?: string
  /** El commit del último aviso: tampoco se repite. */
  avisado?: string
  /** El encargo que espera «Hacerlo». */
  propuesta?: string
}

/** Un PR en rojo, para contarlo. */
export interface PrEnRojo {
  number: number
  title: string
  url: string
  diagnostico: DiagnosticoPr
}

export interface VigiaPrDeps {
  /** ¿Lo arregla solo? Si no, pregunta antes. */
  solo(): boolean
  /** Carpeta del proyecto, o null si ya no existe. */
  carpeta(projectId: string): string | null
  /** Cuándo empezó una petición (el mensaje del usuario). */
  empezo(projectId: string, runId: string): number | null
  /** Deja el encargo en marcha (una tarjeta del Tablero). */
  encargar(projectId: string, texto: string): void
  /** ¿Se ocupa ya de él el piloto automático (pilotoPr.ts)? */
  otroLoLleva?(repo: string, number: number): boolean
  /** Cuenta qué falla y ofrece arreglarlo; si no es cosa del código (diagnostico.ajeno), solo lo cuenta. */
  preguntar(projectId: string, pr: PrEnRojo): void
  /** Lo que se preguntó ya no hace falta (hay otro commit, está en verde o se cerró). */
  yaNo(projectId: string, number: number): void
  /** Se acabaron los intentos. */
  rendirse(projectId: string, pr: { number: number; title: string; url: string }): void
}

const URL_PR = /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/g

export function enlacesDePr(texto: string): { repo: string; number: number }[] {
  const out = new Map<string, { repo: string; number: number }>()
  for (const m of texto.matchAll(URL_PR)) out.set(`${m[1].toLowerCase()}#${m[2]}`, { repo: m[1], number: Number(m[2]) })
  return [...out.values()]
}

let archivo = ''
let lista: PrVigilado[] = []
let deps: VigiaPrDeps | null = null
let exec: Exec = realExec
let quitar: (() => void) | null = null
let reloj: NodeJS.Timeout | null = null
let mirando = false

function guardar(): void {
  try {
    mkdirSync(join(archivo, '..'), { recursive: true })
    writeFileSync(`${archivo}.tmp`, JSON.stringify({ prs: lista }, null, 1), 'utf8')
    renameSync(`${archivo}.tmp`, archivo)
  } catch (e) {
    console.warn('[cowork] vigia-pr.json no se pudo guardar', e)
  }
}

function leer(): void {
  lista = []
  try {
    const d = JSON.parse(readFileSync(archivo, 'utf8')) as { prs?: PrVigilado[] }
    lista = (Array.isArray(d.prs) ? d.prs : []).filter((p) => p && typeof p.projectId === 'string' && typeof p.repo === 'string' && Number.isInteger(p.number) && Number.isFinite(p.desde) && Number.isFinite(p.at)).map((p) => ({ ...p, intentos: Number(p.intentos) || 0 }))
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code !== 'ENOENT') console.warn('[cowork] vigia-pr.json no se pudo leer', e)
  }
}

/** Un agente nombró un PR: se apunta. Si es de verdad suyo se mira al preguntar a GitHub. */
export function apuntarPr(e: CoworkEvent, now = Date.now()): void {
  if (e.kind !== 'message.upsert' || e.message.author.type !== 'agent' || !e.message.runId || !deps) return
  const { projectId, runId, text } = e.message
  let nuevo = false
  for (const pr of enlacesDePr(text)) {
    if (lista.some((p) => p.projectId === projectId && p.number === pr.number && p.repo.toLowerCase() === pr.repo.toLowerCase())) continue
    const desde = deps.empezo(projectId, runId)
    if (desde === null) continue
    lista.push({ projectId, ...pr, desde, at: now, intentos: 0 })
    nuevo = true
  }
  if (nuevo) guardar()
}

/** «Cancelada» o «pide una acción» no es un fallo del código: suele ser un commit más nuevo o una aprobación pendiente. */
function soloFallos(rollup: unknown): unknown[] {
  const list = Array.isArray(rollup) ? (rollup as Record<string, unknown>[]) : []
  return list.filter((c) => !['CANCELLED', 'ACTION_REQUIRED'].includes(String(c?.conclusion ?? '').toUpperCase()))
}

export async function mirarPrs(now = Date.now()): Promise<void> {
  if (!deps || mirando || !lista.length) return
  mirando = true
  try {
    for (const p of [...lista]) {
      const olvidar = (): void => {
        lista = lista.filter((x) => x !== p)
        if (p.avisado) deps?.yaNo(p.projectId, p.number)
      }
      if (deps.otroLoLleva?.(p.repo, p.number)) continue
      const dir = deps.carpeta(p.projectId)
      if (!dir || now - p.at > VIGIA_PR_DIAS_MS) {
        olvidar()
        continue
      }
      let d: Record<string, unknown>
      try {
        // Solo el repositorio de la carpeta: un enlace a otro no hace trabajar aquí.
        const remoto = githubRepo(await exec('git', ['remote', 'get-url', 'origin'], dir))
        if (remoto?.toLowerCase() !== p.repo.toLowerCase()) {
          olvidar()
          continue
        }
        const yo = (await exec('gh', ['api', 'user', '--jq', '.login'], dir)).trim().toLowerCase()
        d = JSON.parse(await exec('gh', ['pr', 'view', String(p.number), '--repo', p.repo, '--json', 'title,url,state,author,createdAt,headRefName,headRefOid,isCrossRepository,statusCheckRollup'], dir)) as Record<string, unknown>
        const autor = String((d.author as { login?: unknown } | undefined)?.login ?? '').toLowerCase()
        const creado = Date.parse(String(d.createdAt))
        if (d.state !== 'OPEN' || d.isCrossRepository !== false || !yo || autor !== yo || !(creado >= p.desde - MARGEN_MS)) {
          olvidar()
          continue
        }
      } catch {
        // Sin `gh`, sin sesión o sin red: se vuelve a mirar más tarde.
        continue
      }
      const sha = String(d.headRefOid ?? '')
      const { failing, pending } = checksOf(soloFallos(d.statusCheckRollup))
      if (p.avisado && sha && (sha !== p.avisado || (!failing.length && !pending))) {
        deps.yaNo(p.projectId, p.number)
        delete p.avisado
        delete p.propuesta
      }
      if (!failing.length || pending || !sha || sha === p.sha || (sha === p.avisado && (!deps.solo() || !p.propuesta))) continue
      const pr = { number: p.number, title: String(d.title ?? ''), url: String(d.url ?? ''), branch: String(d.headRefName ?? '') }
      const diagnostico = await diagnosticarPr(p.repo, failing, dir, exec)
      if (!deps) return
      const encargo = ciFixText({ ...pr, failing, comments: [] }) + diagnosticoParaEncargo(diagnostico)
      if (diagnostico.ajeno || !deps.solo()) {
        deps.preguntar(p.projectId, { number: pr.number, title: pr.title, url: pr.url, diagnostico })
        p.avisado = sha
        if (!diagnostico.ajeno) p.propuesta = encargo
        continue
      }
      if (p.intentos >= VIGIA_PR_INTENTOS) {
        deps.rendirse(p.projectId, pr)
        olvidar()
        continue
      }
      // Antes de encargarlo: si el Tablero está lleno o falla, se reintenta en la próxima vuelta sin gastar el intento.
      try {
        deps.encargar(p.projectId, encargo)
      } catch (e) {
        console.warn('[cowork] no se pudo encargar el arreglo del PR', e)
        continue
      }
      p.intentos++
      p.sha = sha
      if (p.avisado) deps.yaNo(p.projectId, p.number)
      delete p.avisado
      delete p.propuesta
    }
    guardar()
  } finally {
    mirando = false
  }
}

/** «Hacerlo»: deja en marcha el encargo que se preparó. Falso si ya no espera nada (otro commit, en verde o cerrado). */
export function hacerArreglo(projectId: string, number: number): boolean {
  const p = lista.find((x) => x.projectId === projectId && x.number === number && x.propuesta)
  if (!p || !deps) return false
  deps.encargar(projectId, p.propuesta!)
  p.intentos++
  p.sha = p.avisado
  delete p.avisado
  delete p.propuesta
  guardar()
  return true
}

export function startVigiaPr(dir: string, d: VigiaPrDeps, run: Exec = realExec): void {
  stopVigiaPr()
  archivo = join(dir, 'vigia-pr.json')
  deps = d
  exec = run
  leer()
  quitar = tapEvents((e) => apuntarPr(e))
  reloj = setInterval(() => void (enReposo() || mirarPrs()), VIGIA_PR_CADA_MS)
  reloj.unref?.()
}

export function stopVigiaPr(): void {
  quitar?.()
  quitar = null
  if (reloj) clearInterval(reloj)
  reloj = null
  deps = null
}

export const prsVigilados = (): PrVigilado[] => lista.map((p) => ({ ...p }))
