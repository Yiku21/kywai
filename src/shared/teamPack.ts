// Paquetes de equipo en Markdown (1.103.0; idea de Mausbot, que instala equipos desde un solo archivo .md con cabecera
// YAML, y de los subagentes en Markdown de PI-Desktop: solo la idea, sin copiar código).
//
// Un paquete es UN archivo de texto con este aspecto:
//
//   ---
//   nombre: Equipo de contenido
//   descripcion: Redacta, revisa y publica
//   ---
//   ## Rol: Redactor
//   orden: redactor
//   agente: claude
//   plan: sí
//   Eres el redactor del equipo. Escribe sobre {tema}…
//
//   ## Rutina: Resumen del lunes
//   cuando: lunes a las 9:00
//   Resume lo que se hizo la semana pasada.
//
// - «Rol» = una plantilla de tareas con su orden «/redactor», quizá fija a un agente y con tu visto bueno al plan.
// - «Rutina» = una rutina que se crea APAGADA y con visto bueno al plan: la enciendes tú en la pestaña Rutinas.
// - Nada de claves ni contraseñas: si el archivo parece traer alguna, se rechaza entero.
// - Esto parte el trabajo con lo que kywai ya tiene (plantillas y rutinas); no da permisos nuevos a nadie.
import { tr } from './i18n'
import { parseRoutineCommand } from './routines'
import type { RoutineTrigger } from './types'
import { MAX_TEMPLATE_NAME, MAX_TEMPLATE_PROMPT, RESERVED_TEMPLATE_COMMANDS } from './templates'

export const MAX_PACK_CHARS = 40_000
export const MAX_PACK_ROLES = 12
export const MAX_PACK_ROUTINES = 6

export interface PackRole {
  name: string
  command: string
  prompt: string
  icon?: string
  /** Agente que pidió el archivo («claude», «Codex»…): se comprueba al instalar. */
  agent?: string
  askPlan: boolean
}

export interface PackRoutine {
  name: string
  request: string
  trigger: RoutineTrigger
}

export interface TeamPack {
  name: string
  description: string
  roles: PackRole[]
  routines: PackRoutine[]
  /** Secciones «##» que no son un rol ni una rutina (se ignoran, solo se avisa). */
  ignored: string[]
}

/** Lo que parece una clave o una contraseña: el paquete se rechaza entero. */
const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'clave privada'],
  [/\b(?:sk|pk|rk)[-_](?:live|test|ant|proj)?[-_]?[A-Za-z0-9]{20,}/, 'clave de API'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'token de GitHub'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'token de Slack'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'clave de AWS'],
  [/\bAIza[0-9A-Za-z_-]{30,}/, 'clave de Google'],
  [/\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, 'token JWT'],
  [/\b(?:password|contrase(?:ñ|n)a|passwd|api[_ -]?key|secret|token)\s*[:=]\s*["']?[^\s"'{<][^\s"']{5,}/i, 'contraseña o clave escrita en el texto']
]

/** Qué clase de secreto parece traer el texto (o null). */
export function findSecret(text: string): string | null {
  for (const [re, what] of SECRET_PATTERNS) if (re.test(text)) return what
  return null
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const KEYS: Record<string, string> = {
  orden: 'command', command: 'command', comando: 'command',
  agente: 'agent', agent: 'agent',
  plan: 'plan', aprobacion: 'plan', approval: 'plan',
  icono: 'icon', icon: 'icon',
  cuando: 'when', when: 'when',
  nombre: 'name', name: 'name',
  descripcion: 'description', description: 'description'
}

/** «clave: valor» seguidas al principio de un bloque → sus valores y el texto que queda. */
function metaOf(lines: string[]): { meta: Record<string, string>; body: string } {
  const meta: Record<string, string> = {}
  let i = 0
  for (; i < lines.length; i++) {
    const m = /^\s*([\p{L}_-]{2,16})\s*:\s*(.*)$/u.exec(lines[i])
    const key = m ? KEYS[fold(m[1])] : undefined
    if (!m || !key) break
    meta[key] = m[2].trim()
  }
  return { meta, body: lines.slice(i).join('\n').trim() }
}

const yes = (v: string | undefined): boolean => /^(s[ií]|si|true|yes|y|1|pedir|preguntar)$/i.test((v ?? '').trim())

/** «Redactor de blogs» → «redactor-de-blogs». */
export function slugCommand(name: string): string {
  return fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)
}

/**
 * El texto del paquete → lo que crearía, o los errores que impiden crearlo (todos juntos, para arreglarlos de una vez).
 */
export function parseTeamPack(input: string, now = Date.now()): { pack: TeamPack } | { errors: string[] } {
  const text = input.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  if (!text.trim()) return { errors: [tr('El archivo está vacío.')] }
  if (text.length > MAX_PACK_CHARS) return { errors: [tr('El archivo es demasiado grande (máximo {n} caracteres).', { n: MAX_PACK_CHARS })] }
  const secret = findSecret(text)
  if (secret) return { errors: [tr('El archivo parece traer una {what}. Un paquete no puede llevar claves ni contraseñas: quítala y vuelve a intentarlo.', { what: secret })] }

  let rest = text
  let head: Record<string, string> = {}
  const fm = /^---\s*\n([\s\S]*?)\n---\s*(?:\n|$)/.exec(text)
  if (fm) {
    head = metaOf(fm[1].split('\n')).meta
    rest = text.slice(fm[0].length)
  }

  const errors: string[] = []
  const roles: PackRole[] = []
  const routines: PackRoutine[] = []
  const ignored: string[] = []
  let first = ''
  // Cada sección empieza en una línea «## Título» (la primera línea también cuenta).
  const parts = `\n${rest}`.split(/\n##[ \t]+/).slice(1)
  for (const part of parts) {
    const nl = part.indexOf('\n')
    const title = (nl < 0 ? part : part.slice(0, nl)).trim()
    const { meta, body } = metaOf((nl < 0 ? '' : part.slice(nl + 1)).split('\n'))
    const kind = /^(rol|role|agente|agent)\s*[:：]\s*(.+)$/i.exec(title)
    const rut = /^(rutina|routine)\s*[:：]\s*(.+)$/i.exec(title)
    if (kind) {
      const name = kind[2].trim().slice(0, MAX_TEMPLATE_NAME)
      const command = (meta.command ? slugCommand(meta.command) : slugCommand(name)) || ''
      if (!body) errors.push(tr('El rol «{name}» no tiene texto: escribe debajo lo que tiene que hacer.', { name }))
      else if (body.length > MAX_TEMPLATE_PROMPT) errors.push(tr('El rol «{name}» es demasiado largo (máximo {n} caracteres).', { name, n: MAX_TEMPLATE_PROMPT }))
      else if (!command) errors.push(tr('El rol «{name}» necesita un nombre con letras o cifras para su orden.', { name }))
      else if (RESERVED_TEMPLATE_COMMANDS.includes(command)) errors.push(tr('«/{command}» ya es una orden de kywai (rol «{name}»): ponle otra con «orden:».', { command, name }))
      else if (roles.some((r) => r.command === command)) errors.push(tr('Dos roles usan la orden «/{command}».', { command }))
      else roles.push({ name, command, prompt: body, askPlan: yes(meta.plan), ...(meta.icon ? { icon: [...meta.icon][0] } : {}), ...(meta.agent ? { agent: meta.agent.slice(0, 40) } : {}) })
    } else if (rut) {
      const name = rut[2].trim().slice(0, 60)
      if (!meta.when) errors.push(tr('La rutina «{name}» necesita una línea «cuando: …» (por ejemplo «cuando: lunes a las 9:00»).', { name }))
      else if (body.length < 3) errors.push(tr('La rutina «{name}» no tiene texto: escribe debajo lo que tiene que hacer.', { name }))
      else {
        const cmd = parseRoutineCommand(`/rutina ${meta.when}: ${body}`, now)
        if ('error' in cmd) errors.push(tr('Rutina «{name}»: {error}', { name, error: cmd.error }))
        else routines.push({ name, request: cmd.request, trigger: cmd.trigger })
      }
    } else if (title) ignored.push(title.slice(0, 60))
    if (!first) first = title
  }
  if (roles.length > MAX_PACK_ROLES) errors.push(tr('Como mucho {n} roles por paquete.', { n: MAX_PACK_ROLES }))
  if (routines.length > MAX_PACK_ROUTINES) errors.push(tr('Como mucho {n} rutinas por paquete.', { n: MAX_PACK_ROUTINES }))
  if (!roles.length && !routines.length && !errors.length) errors.push(tr('El paquete no trae ningún «## Rol: …» ni «## Rutina: …».'))
  if (errors.length) return { errors }
  return { pack: { name: (head.name || 'Equipo').slice(0, 60), description: (head.description || '').slice(0, 300), roles, routines, ignored } }
}

/** «/paquete …»: qué se pide. */
export type PackCommand = { action: 'help' } | { action: 'confirm' } | { action: 'cancel' } | { action: 'load'; source: string }

export function parsePackCommand(text: string): PackCommand | null {
  const m = /^\s*\/(paquete|paquetes|package|pack)(?=\s|$)([\s\S]*)$/i.exec(text)
  if (!m) return null
  const arg = m[2].trim()
  if (!arg) return { action: 'help' }
  if (/^(confirmar|confirma|crear|crea|si|sí|ok|confirm|yes)$/i.test(arg)) return { action: 'confirm' }
  if (/^(cancelar|cancela|no|descartar|cancel)$/i.test(arg)) return { action: 'cancel' }
  return { action: 'load', source: arg.split(/\s+/)[0] }
}
