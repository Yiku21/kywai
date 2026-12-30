// «Novedades»: la primera vez que kywai se abre después de actualizarse, enseña una ventana con las notas de parche de
// lo nuevo (src/shared/patchNotes.ts): arriba y en grande lo destacado con su explicación, y al final en pequeño las
// mejoras y los arreglos. Las notas van DENTRO de la app, así que salen igual en el self host, en la app descargada,
// en kywai cloud (que corre sin empaquetar y sin git) y en la web: no hace falta leer GitHub ni el clon de git.
//
// Qué se enseña: las notas que este equipo aún no ha visto. La app apunta los id de las notas vistas en
// novedades-vistas.json (carpeta de datos) al cerrar la ventana.
// - Primera vez que se abre en este equipo (no hay novedades-vistas.json): se dan todas por vistas y no sale nada,
//   aunque kywai ya venga configurado (la app nueva de Tauri, o al iniciar sesión por primera vez).
// - Archivo de la versión que enseñaba commits (sin lista de notas): salen las de la última semana.
// La web, el cliente de escritorio (también el de kywai cloud) y Órbita piden latestWhatsNew al servidor y apuntan en su
// navegador o móvil lo que vieron.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { WhatsNew } from '@shared/types'
import { PATCH_NOTES, type PatchNote } from '@shared/patchNotes'
import { noteText, notesFor, recentNotes, sortForDisplay, unseenNotes } from '@shared/patchNotesUtil'
import type { Lang } from '@shared/i18n'
import { loadConfig } from './config'
import { plataforma } from './plataforma'

/** Notas que se mandan a los dispositivos (cada uno elige las que no ha visto). */
const MAX_NOTES = 60
/** Cuántas notas vistas se apuntan: más que todas las que hay (con 400 la más antigua volvía a salir como nueva). */
const MAX_SEEN = 2000

declare const __BUILD_COMMIT__: string | undefined

const CLOUD = (): boolean => process.env.KYWAI_CLOUD === '1'

/**
 * kywai 2.0 instalado: el núcleo corre con el Node que trae el instalador de Tauri (KYWAI_TAURI=1).  Tauri pone
 * KYWAI_INSTALADA=1 al núcleo instalado; las versiones de antes solo ponían KYWAI_REPO (la carpeta de la app instalada).
 */
export function esKywai2Instalado(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.KYWAI_TAURI === '1' && (env.KYWAI_INSTALADA === '1' || !!env.KYWAI_REPO)
}

/**
 * Si se enseñan las novedades: en la app instalada y en kywai cloud.
 * En desarrollo no (salvo con AICW_WHATS_NEW=1).
 */
export function novedadesActivas(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.KYWAI_CLOUD === '1' || esKywai2Instalado(env) || env['AICW_WHATS_NEW'] === '1'
}

function enabled(): boolean {
  return novedadesActivas()
}

function stateFile(): string {
  return join(plataforma().rutaDe('userData'), 'novedades-vistas.json')
}

/** null: no hay archivo. notas null: el archivo es de la versión anterior (sin lista de notas). */
function readState(): { notas: string[] | null } | null {
  try {
    const data = JSON.parse(readFileSync(stateFile(), 'utf8')) as { notas?: unknown }
    return { notas: Array.isArray(data.notas) ? data.notas.filter((x): x is string => typeof x === 'string') : null }
  } catch {
    return null
  }
}

function writeSeen(notes: PatchNote[], previous: string[] | null): void {
  // Se guardan también las vistas antes que ya no estén en la lista, por si una nota vuelve a aparecer.
  const ids = [...new Set([...notes.map((n) => n.id), ...(previous ?? [])])].slice(0, MAX_SEEN)
  try {
    writeFileSync(stateFile(), JSON.stringify({ notas: ids }))
  } catch (e) {
    console.error('[novedades] No se pudieron guardar las notas vistas:', e)
  }
}

/** Las notas que existen aquí (en la nube o en la app instalada). */
function localNotes(): PatchNote[] {
  return notesFor(PATCH_NOTES, CLOUD())
}

/** La versión para enseñar: el número (instalada), el commit corto (compilada en el equipo) o nada (la nube). */
function versionLabel(): string {
  if (esKywai2Instalado()) return plataforma().version()
  return typeof __BUILD_COMMIT__ === 'string' && __BUILD_COMMIT__ ? __BUILD_COMMIT__.slice(0, 7) : ''
}

function serverLang(): Lang {
  try {
    return loadConfig().language ?? 'es'
  } catch {
    return 'es'
  }
}

function toNews(notes: PatchNote[], all: PatchNote[]): WhatsNew {
  const l = serverLang()
  return {
    from: '',
    // Lo que cada dispositivo antiguo (Órbita) apunta como visto: la nota más nueva.
    to: all[0]?.id ?? '',
    version: versionLabel(),
    // Para Órbita y las versiones que aún no saben de notas: los títulos en el idioma de la cuenta.
    items: sortForDisplay(notes).map((n) => noteText(n.titulo, l)),
    more: 0,
    failed: false,
    url: null,
    notes: all
  }
}

/**
 * Si hay notas que este equipo no ha visto, las novedades que hay que enseñar; si no, null.
 * No marca nada como visto: eso lo hace markWhatsNewSeen al cerrar la ventana.
 */
export async function getWhatsNew(): Promise<WhatsNew | null> {
  if (!enabled()) return null
  const notes = localNotes()
  if (!notes.length) return null
  const state = readState()
  // Primera vez en este equipo (descarga nueva o primer inicio de sesión): se apunta todo como visto y no se enseña
  // nada. Antes solo se hacía si kywai no estaba configurado, y la app nueva llega configurada: salían todas.
  if (!state) {
    writeSeen(notes, null)
    return null
  }
  const fresh = unseenNotes(notes, state?.notas ?? null)
  if (!fresh.length) return null
  return toNews(fresh, fresh)
}

/**
 * Las notas de este servidor para los dispositivos conectados (la web, el cliente de escritorio y Órbita): cada uno
 * apunta por su cuenta cuáles vio y las enseña una vez. items trae las de la última semana (para Órbita).
 * null si no hay notas (o en desarrollo sin AICW_WHATS_NEW).
 */
export async function latestWhatsNew(): Promise<WhatsNew | null> {
  if (!enabled()) return null
  const notes = localNotes()
  if (!notes.length) return null
  return toNews(recentNotes(notes), notes.slice(0, MAX_NOTES))
}

/** Se cerró la ventana de novedades: sus notas no vuelven a salir. */
export function markWhatsNewSeen(): void {
  if (!enabled()) return
  writeSeen(localNotes(), readState()?.notas ?? null)
}
