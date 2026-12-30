// «/repasar-habilidades»: el repaso de las habilidades del equipo (idea de las skills que se mejoran solas de Hermes
// Agent y del «dreaming» de los rivales). kywai mira las tareas de la última semana de todos los proyectos: qué
// habilidades se usaron y en cuáles salió algo mal (falló, se bloqueó, el verificador pidió corregir o le diste 👎).
// Si ninguna dio problemas, no despierta a ningún agente. Si alguna sí, un agente reescribe esas (hasta 3) para que no
// vuelva a pasar y kywai guarda cada versión como «<nombre>-mejora», provisional: la revisas en Memoria y, al
// confirmarla, sustituye a la que había (la anterior queda en SKILL.anterior.md). Nunca pisa nada sin tu visto bueno.
//
// Lecciones (15 dic 2026: «que kywai se mejore solo, siempre busque cómo mejorarse y encontrar fallos y
// corregirlos»): en el mismo repaso, de cada proyecto con tareas que fallaron, que el verificador mandó corregir o que
// marcaste con 👎, el agente saca hasta 3 lecciones para la memoria de ESE proyecto («Ya probado» o un hecho), y así el
// siguiente encargo no repite el fallo. Quedan provisionales hasta que las confirmes, y nunca pasan de un proyecto a otro.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ChatMessage, Routine, Task } from '@shared/types'
import { parseTaskSkill, type TaskSkill } from './skills'
import { parseMemoryNotes, type MemoryNote } from './memory'

export const TUNEUP_COMMAND = '/repasar-habilidades'
/** La rutina que lo repite: los domingos de madrugada, cuando nadie usa el equipo. */
export const TUNEUP_ROUTINE = { name: 'Repaso de habilidades', request: TUNEUP_COMMAND, trigger: { type: 'weekly' as const, days: [0], time: '03:30' } }
/** Carpeta de cada repaso, relativa a la carpeta de trabajo del proyecto. */
export const TUNEUP_DIR = '.ai-cowork/repaso-habilidades'
const WEEK = 7 * 86_400_000
/** Como mucho, las que se reescriben en un repaso (las que más problemas dieron). */
export const TUNEUP_MAX = 3
const MAX_PROBLEMS = 6
const MAX_SKILL_TEXT = 12_000

/** «/repasar-habilidades [nota]» (o «/mejorar-habilidades», «/pulir-habilidades»). null si no es esa orden. */
export function parseSkillTuneUp(text: string): { note: string } | null {
  const m = /^\/(?:repasar-habilidades|repaso-habilidades|mejorar-habilidades|pulir-habilidades)(?=\s|$)([\s\S]*)$/i.exec(text.trim())
  return m ? { note: m[1].trim().slice(0, 2000) } : null
}

export interface SkillWeek {
  name: string
  /** Tareas de la semana que la recibieron. */
  uses: number
  /** Lo que salió mal en esas tareas, en una línea cada cosa. */
  problems: string[]
}

const line = (s: string | undefined, n = 300): string => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

/** Qué tal les fue esta semana a las habilidades que se usaron. Solo las que tuvieron algún problema, la peor primero. */
export function skillWeek(tasks: Task[], messages: ChatMessage[], now = Date.now()): SkillWeek[] {
  const since = now - WEEK
  const disliked = new Set(messages.filter((m) => m.rating === 'down' && m.runId).map((m) => m.runId!))
  const by = new Map<string, SkillWeek>()
  for (const t of tasks) {
    if (!t.skills?.length || (t.finishedAt ?? t.createdAt) < since) continue
    if (t.status !== 'done' && t.status !== 'failed') continue
    const issues: string[] = []
    if (t.status === 'failed') issues.push(t.needsYou ? `Se bloqueó en «${line(t.title, 80)}»: ${line(t.blockedNote?.text ?? t.error)}` : `Falló «${line(t.title, 80)}»: ${line(t.error) || 'sin detalle'}`)
    const v = t.verification
    if (v && (!v.ok || v.fixes > 0)) issues.push(`El verificador pidió corregir «${line(t.title, 80)}»: ${line(v.notes) || 'sin detalle'}`)
    if (disliked.has(t.runId)) issues.push(`El usuario marcó con 👎 el resultado de «${line(t.title, 80)}»`)
    for (const name of t.skills) {
      const s = by.get(name) ?? { name, uses: 0, problems: [] }
      s.uses++
      for (const i of issues) if (s.problems.length < MAX_PROBLEMS && !s.problems.includes(i)) s.problems.push(i)
      by.set(name, s)
    }
  }
  return [...by.values()].filter((s) => s.problems.length).sort((a, b) => b.problems.length - a.problems.length || b.uses - a.uses)
}

/** Lo que salió mal esta semana en UN proyecto, para sacar lecciones (con o sin habilidades). */
export interface ProjectWeek {
  projectId: string
  name: string
  problems: string[]
}

/** Como mucho, los proyectos que se repasan de una vez (los que más problemas tuvieron) y las lecciones de cada uno. */
export const LESSONS_MAX_PROJECTS = 5
export const LESSONS_PER_PROJECT = 3

/** Los problemas de la semana de un proyecto: tareas que fallaron, que el verificador mandó corregir o con 👎. */
export function projectWeek(project: { id: string; name: string }, tasks: Task[], messages: ChatMessage[], now = Date.now()): ProjectWeek | null {
  const since = now - WEEK
  const problems: string[] = []
  const add = (p: string): void => {
    if (problems.length < MAX_PROBLEMS && !problems.includes(p)) problems.push(p)
  }
  const disliked = new Set(messages.filter((m) => m.rating === 'down' && m.runId && m.createdAt >= since).map((m) => m.runId!))
  const seenRuns = new Set<string>()
  for (const t of tasks) {
    if ((t.finishedAt ?? t.createdAt) < since || (t.status !== 'done' && t.status !== 'failed')) continue
    if (t.status === 'failed') add(t.needsYou ? `Se bloqueó «${line(t.title, 80)}»: ${line(t.blockedNote?.text ?? t.error)}` : `Falló «${line(t.title, 80)}»: ${line(t.error) || 'sin detalle'}`)
    const v = t.verification
    if (v && (!v.ok || v.fixes > 0)) add(`El verificador mandó corregir «${line(t.title, 80)}»: ${line(v.notes) || 'sin detalle'}`)
    if (disliked.has(t.runId) && !seenRuns.has(t.runId)) {
      seenRuns.add(t.runId)
      add(`El usuario marcó con 👎 el resultado de «${line(t.title, 80)}»`)
    }
  }
  // 👎 a una respuesta sin tareas (un mensaje directo): lo que se contestó, en una línea.
  for (const m of messages) {
    if (m.rating !== 'down' || m.createdAt < since || (m.runId && seenRuns.has(m.runId))) continue
    if (m.runId) seenRuns.add(m.runId)
    add(`El usuario marcó con 👎 esta respuesta: «${line(m.text, 160)}»`)
  }
  return problems.length ? { projectId: project.id, name: line(project.name, 80), problems } : null
}

/** Archivo de las lecciones de un proyecto dentro de la carpeta del repaso. */
export const lessonsFile = (dir: string, projectId: string): string => join(dir, 'lecciones', `${projectId.replace(/[^\w-]/g, '_')}.md`)

/** El encargo de las lecciones: una sección más del repaso (o el repaso entero si ninguna habilidad dio problemas). */
function lessonsSection(projects: ProjectWeek[], dir: string): string[] {
  if (!projects.length) return []
  return [
    '',
    '# Lecciones por proyecto',
    `Además, de cada proyecto de abajo saca como mucho ${LESSONS_PER_PROJECT} lecciones para que el próximo agente que trabaje en ÉL no repita lo que salió mal. Una lección vale si es concreta y sirve otra vez («los tests se corren con npm run test:unit, no con npm test»; «la API de pagos pide la fecha en UTC»). No vale si el fallo fue de la red, de una cuenta sin sesión o un límite de uso: eso no se aprende.`,
    `Guárdalas en el archivo que se indica en cada proyecto, con este formato exacto y nada más:`,
    '## Para la memoria',
    '- descartado: <lo que se probó y no sirvió, y por qué>',
    '- hecho: <lo que hay que saber o hacer en este proyecto>',
    'Nunca mezcles proyectos: cada lección va SOLO al archivo de su proyecto. Sin nombres de personas, correos, teléfonos, claves ni rutas personales. Si un proyecto no deja ninguna lección que valga, no crees su archivo.',
    ...projects.flatMap((p) => ['', `## Proyecto «${p.name}» (archivo: ${lessonsFile(dir, p.projectId)})`, 'Lo que salió mal esta semana:', ...p.problems.map((x) => `- ${x}`)])
  ]
}

/** Las lecciones que dejó el agente para un proyecto: solo «Ya probado» y hechos, como mucho LESSONS_PER_PROJECT. */
export function readLessons(dir: string, projectId: string): MemoryNote[] {
  let text = ''
  try {
    text = readFileSync(lessonsFile(dir, projectId), 'utf8')
  } catch {
    return []
  }
  return parseMemoryNotes(text)
    .filter((n) => n.kind === 'ruled_out' || n.kind === 'fact')
    .map(({ kind, text }) => ({ kind, text }))
    .slice(0, LESSONS_PER_PROJECT)
}

/** El encargo: reescribir cada habilidad para que no vuelva a pasar lo de esta semana, un archivo por habilidad. */
export function tuneUpPrompt(input: { items: (SkillWeek & { file: string; text: string })[]; dir: string; note: string; lang: string; projects?: ProjectWeek[] }): string {
  const lessons = lessonsSection(input.projects ?? [], input.dir)
  if (!input.items.length) {
    return [
      `Repaso semanal de kywai: esta semana algunas tareas salieron mal. Aprende de ellas para que no vuelva a pasar. Responde en ${input.lang}.`,
      ...(input.note ? ['', `Lo que pide el usuario: ${input.note}`] : []),
      ...lessons,
      '',
      'No crees ni cambies ningún otro archivo. Al final, una línea por proyecto: «<proyecto>: N lecciones — cuáles» o «<proyecto>: ninguna — por qué».'
    ].join('\n')
  }
  return [
    `Repaso semanal de las habilidades del equipo de kywai. Esta semana, en las tareas que usaron estas habilidades, algo salió mal. Mejóralas para que no vuelva a pasar. Responde en ${input.lang}.`,
    ...(input.note ? ['', `Lo que pide el usuario: ${input.note}`] : []),
    '',
    'Para cada una:',
    '1. Lee la habilidad y lo que salió mal. Decide si el fallo vino de la habilidad (un paso que falta, una regla confusa o equivocada, una descripción que hace que se use donde no toca) o de otra cosa (la red, una cuenta sin sesión, el agente). Si no vino de ella, no la toques.',
    '2. Si vino de ella, escríbela entera mejorada: corrige solo lo que causó el problema, mantén lo que funciona, explica el porqué de cada regla nueva en media frase y añade al final de «## Cómo comprobarlo» un punto que lo habría detectado.',
    `3. Guárdala en ${input.dir}/<nombre>.md con el SKILL.md completo: «---», «name: <el mismo nombre>», «description: …», «---» y el cuerpo. Sin el nombre igual no se guarda.`,
    '',
    'No crees ni cambies ningún otro archivo (las habilidades de verdad no se tocan: kywai guarda tu versión como propuesta y el usuario decide). Al final, una línea por habilidad: «<nombre>: mejorada — qué cambiaste» o «<nombre>: sin cambios — por qué».',
    ...input.items.flatMap((s) => [
      '',
      `## ${s.name} (usada en ${s.uses} ${s.uses === 1 ? 'tarea' : 'tareas'} esta semana; archivo: ${s.file})`,
      'Lo que salió mal:',
      ...s.problems.map((p) => `- ${p}`),
      '',
      'La habilidad ahora:',
      '"""',
      s.text.slice(0, MAX_SKILL_TEXT),
      '"""'
    ]),
    ...lessons
  ].join('\n')
}

/** Las versiones mejoradas que dejó el agente (solo de las habilidades que se le pidieron, y que se entienden). */
export function readTunedSkills(dir: string, expected: string[]): TaskSkill[] {
  if (!existsSync(dir)) return []
  const want = new Map(expected.map((n) => [n.toLowerCase(), n]))
  const out: TaskSkill[] = []
  let files: string[] = []
  try {
    files = readdirSync(dir).filter((f) => /\.md$/i.test(f)).sort()
  } catch {
    return []
  }
  for (const f of files) {
    let text = ''
    try {
      text = readFileSync(join(dir, f), 'utf8')
    } catch {
      continue
    }
    const { skill } = parseTaskSkill(`## Habilidad nueva\n${text.replace(/^﻿/, '')}`)
    const name = skill ? want.get(skill.name.toLowerCase()) : undefined
    if (!skill || !name || out.some((s) => s.name === name)) continue
    out.push({ ...skill, name })
  }
  return out
}

const isReview = (r: Pick<Routine, 'request'>): boolean => r.request.trim().toLowerCase() === TUNEUP_ROUTINE.request

/**
 * Dónde dejar sola la rutina del repaso (mejoraContinua.ts): nada si ya hay una en algún proyecto; si no, el proyecto
 * usado más hace poco (el repaso mira todos los proyectos, así que da igual en cuál viva: es donde sale su mensaje).
 */
export function reviewHome(projects: { id: string; updatedAt: number; routines: Pick<Routine, 'request'>[] }[]): { already: boolean; projectId: string | null } {
  if (projects.some((p) => p.routines.some(isReview))) return { already: true, projectId: null }
  const best = [...projects].sort((a, b) => b.updatedAt - a.updatedAt)[0]
  return { already: false, projectId: best?.id ?? null }
}
