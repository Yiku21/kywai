// Notas y recordatorios del calendario (shared/calendario.ts): crear, cambiar y borrar (desde la interfaz o desde un
// agente con las herramientas calendario_*), y el aviso de cada recordatorio a su hora en «Te necesita» (que llega
// también al móvil). Se guardan en el project.json de cada proyecto. Las tareas que terminan no salen sueltas: se apuntan
// en el diario y, al acabar el día, se vuelven una sola nota «Resumen del día» (resumirDias): unas frases en palabras
// normales en la nota y el detalle de todo en un informe .md (y PDF) en la carpeta del proyecto.
import { enReposo } from './reposo'
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { lang, tl, tr } from '@shared/i18n'
import {
  CARPETA_RESUMENES,
  MAX_DIARIO,
  MAX_NOTAS_CALENDARIO,
  MAX_RESULTADO_DIARIO,
  bloqueTarea,
  diaDe,
  fechaLargaDia,
  informeDelDia,
  informeHtml,
  leerCuando,
  limpiarNota,
  limpiarRedaccion,
  pedidoResumen,
  recordatoriosPendientes,
  resumenEnPalabras,
  zonaValida,
  type NotaCalendario,
  type NotaCalendarioInput,
  type TareaDelDia
} from '@shared/calendario'
import type { Task } from '@shared/types'
import { emit, tapEvents } from './events'
import { addInbox } from './inbox'
import * as store from './projects'

/** Cada cuánto se mira si toca avisar algún recordatorio. */
export const TICK_MS = 30_000
/** Una tarea cuenta para el diario si terminó hace menos de esto (no las viejas que se vuelven a enviar). */
const RECIENTE_MS = 10 * 60_000

const conRecordatorios = new Set<string>()
const conDiario = new Set<string>()
let timer: ReturnType<typeof setInterval> | null = null
let untap: (() => void) | null = null
let cerrando = false

/** Lo que pone index.ts al arrancar (así este archivo no depende del orquestador ). */
export interface AyudasResumen {
  /** Pide a quien coordina que redacte la vista rápida; null si no hay quien pueda ahora. */
  redactar?: (pedido: string) => Promise<string | null>
  /** Un archivo HTML → PDF; false si no se pudo. */
  aPdf?: (html: string, pdf: string) => Promise<boolean>
  /** El nombre del agente para el informe. */
  nombreAgente?: (id: string) => string
}
let ayudas: AyudasResumen = {}

function notasDe(projectId: string): NotaCalendario[] {
  const st = store.getProject(projectId)
  st.calendario ??= []
  return st.calendario
}

export function notasCalendario(projectId: string): NotaCalendario[] {
  return [...notasDe(projectId)].sort((a, b) => a.at - b.at)
}

/** La zona horaria del usuario en ese proyecto (la última que mandó la interfaz), o null. */
export function zonaCalendario(projectId: string): string | null {
  return zonaValida(store.getProject(projectId).calendarioZona)
}

/** Guarda la zona horaria del usuario (solo si cambia: no reescribe el proyecto en cada arranque). */
export function guardarZona(projectId: string, zona: unknown): void {
  const z = zonaValida(zona)
  if (!z) return
  const st = store.getProject(projectId)
  if (st.calendarioZona === z) return
  st.calendarioZona = z
  store.scheduleSave(projectId)
}

function cambiado(projectId: string): void {
  store.scheduleSave(projectId)
  if (notasDe(projectId).some((n) => n.tipo === 'recordatorio' && !n.avisado)) conRecordatorios.add(projectId)
  else conRecordatorios.delete(projectId)
  emit({ kind: 'calendario.updated', projectId, notas: notasCalendario(projectId) })
}

function validada(input: unknown): NotaCalendarioInput {
  try {
    return limpiarNota(input)
  } catch (e) {
    const campo = (e as Error).message
    throw new Error(campo === 'titulo' ? tr('Escribe un título') : campo === 'at' ? tr('Esa fecha no es válida') : tr('Nota no válida'))
  }
}

export function crearNota(projectId: string, input: unknown, extra: { agente?: string; googleId?: string; zona?: unknown; resumen?: string; informe?: string; informePdf?: string } = {}, now = Date.now()): NotaCalendario {
  const i = validada(input)
  const st = store.getProject(projectId)
  const zona = zonaValida(extra.zona)
  if (zona) st.calendarioZona = zona
  const lista = notasDe(projectId)
  // De Google Calendar: si ya estaba (mismo id allí), se actualiza en vez de repetirse.
  const previa = extra.googleId ? lista.find((n) => n.googleId === extra.googleId) : undefined
  if (previa) {
    Object.assign(previa, { tipo: i.tipo, at: i.at, titulo: i.titulo, texto: i.texto })
    if (!i.texto) delete previa.texto
    if (previa.at > now) delete previa.avisado
    cambiado(projectId)
    return { ...previa }
  }
  if (lista.length >= MAX_NOTAS_CALENDARIO) {
    // Se caen las más viejas que ya pasaron; si todas están por llegar, no cabe más.
    const vieja = lista.filter((n) => n.at < now).sort((a, b) => a.at - b.at)[0]
    if (!vieja) throw new Error(tr('El calendario está lleno: borra alguna nota.'))
    lista.splice(lista.indexOf(vieja), 1)
  }
  const nota: NotaCalendario = {
    id: randomUUID(),
    ...i,
    ...(extra.agente ? { agente: extra.agente.slice(0, 60) } : {}),
    ...(extra.googleId ? { googleId: extra.googleId.slice(0, 200) } : {}),
    ...(extra.resumen ? { resumen: extra.resumen.slice(0, 10) } : {}),
    ...(extra.informe ? { informe: extra.informe } : {}),
    ...(extra.informePdf ? { informePdf: extra.informePdf } : {}),
    // Un recordatorio para una hora que ya pasó no avisa: se da por visto.
    ...(i.tipo === 'recordatorio' && i.at <= now ? { avisado: now } : {}),
    createdAt: now
  }
  lista.push(nota)
  cambiado(projectId)
  return { ...nota }
}

export function cambiarNota(projectId: string, id: string, input: unknown, now = Date.now()): NotaCalendario {
  const n = notasDe(projectId).find((x) => x.id === id)
  if (!n) throw new Error(tr('Esa nota ya no existe'))
  const i = validada(input)
  Object.assign(n, { tipo: i.tipo, at: i.at, titulo: i.titulo })
  if (i.texto) n.texto = i.texto
  else delete n.texto
  if (n.tipo === 'recordatorio' && n.at > now) delete n.avisado
  cambiado(projectId)
  return { ...n }
}

/** Borra una nota. `soloAgentes`: un agente no puede borrar lo que apuntó la persona. */
export function borrarNota(projectId: string, id: string, opts: { soloAgentes?: boolean } = {}): void {
  const lista = notasDe(projectId)
  const i = lista.findIndex((x) => x.id === id)
  if (i < 0) throw new Error(tr('Esa nota ya no existe'))
  if (opts.soloAgentes && !lista[i]!.agente && !lista[i]!.googleId) throw new Error('Esa nota la apuntó el usuario: solo él puede borrarla.')
  lista.splice(i, 1)
  cambiado(projectId)
}

/** Avisa los recordatorios a los que les llegó la hora. */
export function avisarRecordatorios(now = Date.now()): number {
  let n = 0
  for (const projectId of [...conRecordatorios]) {
    let lista: NotaCalendario[]
    try {
      lista = notasDe(projectId)
    } catch {
      conRecordatorios.delete(projectId)
      continue
    }
    const toca = recordatoriosPendientes(lista, now)
    for (const r of toca) {
      r.avisado = now
      addInbox({
        kind: 'reminder',
        title: tl('Recordatorio: {titulo}', { titulo: r.titulo }),
        ...(r.texto ? { detail: r.texto } : {}),
        projectId,
        key: `recordatorio-${r.id}`
      })
      n++
    }
    // Los que se pasaron hace demasiado (app cerrada mucho tiempo) ya no avisan.
    for (const r of lista) if (r.tipo === 'recordatorio' && !r.avisado && r.at <= now && !toca.includes(r)) r.avisado = now
    if (toca.length || lista.some((r) => r.tipo === 'recordatorio' && r.avisado === now)) cambiado(projectId)
  }
  return n
}

/** Apunta en el diario una tarea que acaba de terminar (o fallar). Las canceladas y las repetidas no cuentan. */
export function apuntarTarea(t: Task, now = Date.now()): boolean {
  if (t.status !== 'done' && t.status !== 'failed') return false
  let st: ReturnType<typeof store.getProject>
  try {
    st = store.getProject(t.projectId)
  } catch {
    return false
  }
  const diario = (st.calendarioDiario ??= [])
  const at = t.finishedAt ?? now
  // Solo lo que acaba de terminar: al reabrir un chat se vuelven a enviar tareas viejas, y esas ya tuvieron su resumen.
  if (now - at > RECIENTE_MS) return false
  const entrada: TareaDelDia = {
    id: t.id,
    ...(t.seq ? { seq: t.seq } : {}),
    titulo: (t.title || '').replace(/\s+/g, ' ').trim().slice(0, 200) || '—',
    at,
    ...(t.status === 'failed' ? { fallo: true } : {}),
    ...(t.startedAt && at > t.startedAt ? { ms: at - t.startedAt } : {}),
    ...(t.agentId ? { agente: (ayudas.nombreAgente?.(t.agentId) ?? t.agentId).slice(0, 60) } : {}),
    ...resultadoDe(t),
    ...(t.trail?.length ? { archivos: t.trail.slice(0, 8).map((f) => f.path.slice(0, 200)) } : {}),
    ...(t.changes?.files && !t.changes.undoneAt ? { cambios: { files: t.changes.files, add: t.changes.add, del: t.changes.del } } : {})
  }
  const previa = diario.findIndex((x) => x.id === t.id)
  if (previa >= 0) {
    // Una tarea que se repite: cuenta una vez, con su último resultado.
    const p = diario[previa]!
    if (p.fallo === entrada.fallo && p.at === entrada.at) return false
    diario[previa] = entrada
  } else {
    diario.push(entrada)
    if (diario.length > MAX_DIARIO) diario.splice(0, diario.length - MAX_DIARIO)
  }
  conDiario.add(t.projectId)
  store.scheduleSave(t.projectId, false)
  return true
}

/** Lo que contestó la tarea (o por qué falló), recortado para el diario. */
function resultadoDe(t: Task): { resultado?: string } {
  const r = (t.status === 'failed' ? t.error || t.result : t.result || '')?.trim()
  if (!r) return {}
  return { resultado: r.length > MAX_RESULTADO_DIARIO ? `${r.slice(0, MAX_RESULTADO_DIARIO - 1).trimEnd()}…` : r }
}

/** Unas frases de lo que se hizo: las redacta quien coordina y, si no puede, salen sin IA. */
async function redactarResumen(tareas: TareaDelDia[], fecha: string): Promise<string> {
  if (ayudas.redactar) {
    try {
      const texto = await ayudas.redactar(pedidoResumen(tareas, fecha, lang()))
      const limpio = texto ? limpiarRedaccion(texto) : null
      if (limpio) return limpio
    } catch {
      // Sin quien redacte: el plan B.
    }
  }
  return resumenEnPalabras(tareas, tr)
}

/**
 * Escribe el informe del día en la carpeta del proyecto (resumenes-del-dia/AAAA-MM-DD.md) y, si se puede, su PDF.
 * Devuelve las rutas dentro del proyecto, o {} si no se pudo escribir.
 */
async function escribirInforme(projectId: string, dia: string, md: string): Promise<{ informe?: string; informePdf?: string }> {
  let raiz: string
  try {
    raiz = store.workRoot(projectId)
    mkdirSync(join(raiz, CARPETA_RESUMENES), { recursive: true })
    writeFileSync(join(raiz, CARPETA_RESUMENES, `${dia}.md`), md, 'utf8')
  } catch (e) {
    console.error('[cowork] no se pudo escribir el informe del día', projectId, dia, e)
    return {}
  }
  const informe = `${CARPETA_RESUMENES}/${dia}.md`
  return { informe, ...(await hacerPdf(raiz, dia, md)) }
}

async function hacerPdf(raiz: string, dia: string, md: string): Promise<{ informePdf?: string }> {
  if (!ayudas.aPdf) return {}
  const tmp = mkdtempSync(join(tmpdir(), 'kywai-resumen-'))
  try {
    const html = join(tmp, `${dia}.html`)
    writeFileSync(html, informeHtml(md, lang()), 'utf8')
    const ok = await ayudas.aPdf(html, join(raiz, CARPETA_RESUMENES, `${dia}.pdf`))
    return ok ? { informePdf: `${CARPETA_RESUMENES}/${dia}.pdf` } : {}
  } catch {
    return {}
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

/**
 * Cierra los días que ya acabaron (en la hora del usuario): con las tareas de cada día escribe una sola nota
 * «Resumen del día» a las 23:59 de ese día (unas frases en palabras normales) y su informe detallado, y las quita del
 * diario. Lo de hoy espera a que acabe el día.
 */
export async function resumirDias(now = Date.now()): Promise<number> {
  if (cerrando) return 0
  cerrando = true
  try {
    let n = 0
    for (const projectId of [...conDiario]) n += await resumirProyecto(projectId, now)
    return n
  } finally {
    cerrando = false
  }
}

async function resumirProyecto(projectId: string, now: number): Promise<number> {
  let st: ReturnType<typeof store.getProject>
  try {
    st = store.getProject(projectId)
  } catch {
    conDiario.delete(projectId)
    return 0
  }
  const zona = zonaValida(st.calendarioZona)
  const hoy = diaDe(now, zona)
  const porDia = new Map<string, TareaDelDia[]>()
  for (const x of st.calendarioDiario ?? []) {
    const d = diaDe(x.at, zona)
    if (d < hoy) porDia.set(d, [...(porDia.get(d) ?? []), x])
  }
  if (!porDia.size) {
    if (!st.calendarioDiario?.length) conDiario.delete(projectId)
    return 0
  }
  let n = 0
  const hechos = new Set<string>()
  for (const [dia, tareas] of [...porDia].sort(([a], [b]) => a.localeCompare(b))) {
    try {
      const fecha = fechaLargaDia(dia, lang())
      const ya = notasDe(projectId).find((x) => x.resumen === dia)
      if (ya) {
        // El día ya tenía resumen (tareas que terminaron tarde): se añade lo nuevo a la misma nota y a su informe.
        const mas = resumenEnPalabras(tareas, tr, { sinCierre: true })
        cambiarNota(projectId, ya.id, { tipo: 'nota', at: ya.at, titulo: ya.titulo, texto: `${ya.texto ? `${ya.texto}\n\n` : ''}${tr('Más tarde:')} ${mas}` }, now)
        if (ya.informe) await anadirAlInforme(projectId, ya, dia, tareas, zona)
      } else {
        const resumen = await redactarResumen(tareas, fecha)
        const archivos = await escribirInforme(projectId, dia, informeDelDia(tareas, { fecha, resumen, tr, zona }))
        const at = leerCuando(`${dia}T23:59`, zona) ?? Math.max(...tareas.map((x) => x.at))
        crearNota(projectId, { tipo: 'nota', at, titulo: tr('Resumen del día'), texto: resumen }, { agente: 'kywai', resumen: dia, ...archivos }, now)
      }
      n++
    } catch (e) {
      console.error('[cowork] no se pudo escribir el resumen del día', projectId, dia, e)
    }
    for (const x of tareas) hechos.add(x.id)
  }
  // Se quitan las de los días cerrados que se miraron (mientras se redactaba pudo llegar otra: esa espera).
  st.calendarioDiario = (st.calendarioDiario ?? []).filter((x) => !hechos.has(x.id))
  if (!st.calendarioDiario.length) conDiario.delete(projectId)
  store.scheduleSave(projectId, false)
  return n
}

async function anadirAlInforme(projectId: string, nota: NotaCalendario, dia: string, tareas: TareaDelDia[], zona: string | null): Promise<void> {
  try {
    const raiz = store.workRoot(projectId)
    const md = join(raiz, nota.informe!)
    if (!existsSync(md)) return
    appendFileSync(md, `\n${tareas.map((x) => bloqueTarea(x, tr, zona)).join('\n\n')}\n`, 'utf8')
    if (nota.informePdf) await hacerPdf(raiz, dia, readFileSync(md, 'utf8'))
  } catch (e) {
    console.error('[cowork] no se pudo completar el informe del día', projectId, dia, e)
  }
}

function tick(): void {
  if (enReposo()) return
  avisarRecordatorios()
  void resumirDias()
}

export function initCalendario(opts: { firstCheckMs?: number } & AyudasResumen = {}): void {
  stopCalendario()
  ayudas = { redactar: opts.redactar, aPdf: opts.aPdf, nombreAgente: opts.nombreAgente }
  for (const p of store.listProjects()) {
    if (store.projectHasReminders(p.id)) conRecordatorios.add(p.id)
    if (store.projectHasDiario(p.id)) conDiario.add(p.id)
  }
  untap = tapEvents((e) => {
    if (e.kind === 'task.upsert' && !e.demo) apuntarTarea(e.task)
  })
  timer = setInterval(tick, TICK_MS)
  timer.unref?.()
  const first = setTimeout(tick, opts.firstCheckMs ?? 10_000)
  first.unref?.()
}

export function stopCalendario(): void {
  if (timer) clearInterval(timer)
  timer = null
  untap?.()
  untap = null
  conRecordatorios.clear()
  conDiario.clear()
  ayudas = {}
}
