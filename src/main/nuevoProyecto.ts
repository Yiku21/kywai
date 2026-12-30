import { lstatSync, readdirSync, statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { tr } from '@shared/i18n'
import { MAX_REPOS, repoDeGitHub } from '@shared/reposDeProyecto'
import type { ProjectContext, ProjectSummary } from '@shared/types'
import * as store from './projects'
import { instructionsOf, setInstructions } from './memory'
import { anadirRepo } from './reposDeProyecto'
import { privadaAlRecorrer } from './rutasPrivadas'

/** Como mucho, cuántos archivos se copian de lo que se suelta en «Contexto» (igual que un mensaje). */
const MAX_FILES = 30
/** Carpetas que nunca se copian como contexto: pesan mucho y no dicen nada del proyecto. */
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '__pycache__', '.venv', 'venv'])

/**
 * Archivos de las rutas soltadas: los archivos tal cual y, de cada carpeta, sus archivos (hasta 4 niveles, sin ocultos
 * ni carpetas de dependencias), hasta MAX_FILES en total. Los enlaces de dentro no se siguen (llevarían a otro sitio) y
 * lo privado de kywai se salta.
 */
export function expandContextPaths(paths: string[]): string[] {
  const out: string[] = []
  const walk = (p: string, depth: number, privada: (abs: string) => boolean): void => {
    if (out.length >= MAX_FILES || privada(p)) return
    let s
    try {
      s = depth ? lstatSync(p) : statSync(p)
    } catch {
      return
    }
    if (s.isFile()) {
      out.push(p)
      return
    }
    if (!s.isDirectory() || depth > 4) return
    let names: string[] = []
    try {
      names = readdirSync(p).sort()
    } catch {
      return
    }
    for (const n of names) {
      if (out.length >= MAX_FILES) return
      if (n.startsWith('.') || SKIP_DIRS.has(n)) continue
      walk(join(p, n), depth + 1, privada)
    }
  }
  for (const p of paths) if (typeof p === 'string' && p && isAbsolute(p)) walk(resolve(p), 0, privadaAlRecorrer(resolve(p)))
  return [...new Set(out)]
}

/**
 * Ventana «Nuevo proyecto»: crea el proyecto, guarda «de qué trata» como sus instrucciones (se pueden cambiar luego en
 * Memoria e instrucciones), copia los archivos de «Contexto» como documentos de referencia que leen los agentes y trae
 * los repositorios de GitHub elegidos.
 */
export function createProjectWithContext(name: unknown, extra?: unknown): ProjectSummary {
  const e = extra && typeof extra === 'object' ? (extra as Record<string, unknown>) : {}
  // Antes de crear nada: un repositorio mal escrito no deja un proyecto a medias.
  const repos = [...new Set(Array.isArray(e.repos) ? e.repos.map(repoDeGitHub) : [])]
  if (repos.includes(null)) throw new Error(tr('Ese repositorio de GitHub no es válido'))
  if (repos.length > MAX_REPOS) throw new Error(tr('Un proyecto admite hasta {n} repositorios', { n: MAX_REPOS }))
  const p = store.createProject(typeof name === 'string' ? name : '')
  const about = typeof e.about === 'string' ? e.about.trim() : ''
  if (about) setInstructions(p.id, about)
  anadirDocumentos(p.id, e.filePaths)
  if (e.agentAccess === 'full' || e.agentAccess === 'ask' || e.agentAccess === 'project') store.setProjectAccess(p.id, e.agentAccess)
  // Se traen solos en segundo plano; la primera petición los espera (orchestrator.ts).
  for (const repo of repos) anadirRepo(p.id, repo)
  return { ...store.getProject(p.id).project }
}

function anadirDocumentos(id: string, rutas: unknown): void {
  const paths = Array.isArray(rutas) ? expandContextPaths(rutas.filter((x): x is string => typeof x === 'string')) : []
  if (paths.length)
    store.setContextFiles(
      id,
      store.copyAttachments(id, paths).map((a) => a.id)
    )
}

/** El contexto de un proyecto que ya existe, después de añadir o quitar los documentos que se digan. */
export function contextoDeProyecto(id: string, cambio?: unknown): ProjectContext {
  const c = cambio && typeof cambio === 'object' ? (cambio as Record<string, unknown>) : {}
  if (Array.isArray(c.quitar)) store.removeContextFiles(id, c.quitar.filter((x): x is string => typeof x === 'string'))
  anadirDocumentos(id, c.anadir)
  const st = store.getProject(id)
  return { about: instructionsOf(id), documentos: st.attachments.filter((a) => st.contextIds?.includes(a.id)).map((a) => ({ id: a.id, name: a.name })) }
}
