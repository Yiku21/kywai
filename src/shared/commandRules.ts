// Reglas de comandos de terminal (⚙ → Agentes → Reglas de comandos): bloquear, preguntar o avisar antes de que un
// agente ejecute algo. El motor de verdad está en Rust (rust/reglas-comandos, binario `kywai-reglas`): aquí solo lo que
// comparten la interfaz y el núcleo (limpiar lo guardado y contar en el chat lo que pasó).
import type { CommandRule, CommandRuleAction } from './types'
import { tr } from './i18n'

export const COMMAND_RULE_ACTIONS: readonly CommandRuleAction[] = ['permitir', 'avisar', 'preguntar', 'bloquear']

const isAction = (v: unknown): v is CommandRuleAction => typeof v === 'string' && (COMMAND_RULE_ACTIONS as readonly string[]).includes(v)

/** Lo guardado, limpio: reglas con programa y acción válidos; textos recortados; como mucho 200 reglas. */
export function cleanCommandRules(v: unknown): CommandRule[] {
  if (!Array.isArray(v)) return []
  const out: CommandRule[] = []
  for (const r of v) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    const programa = typeof o.programa === 'string' ? o.programa.trim().slice(0, 80) : ''
    if (!programa || !isAction(o.accion)) continue
    const contiene = Array.isArray(o.contiene) ? o.contiene.filter((c): c is string => typeof c === 'string' && c.trim() !== '').map((c) => c.trim().slice(0, 200)).slice(0, 10) : []
    const nota = typeof o.nota === 'string' && o.nota.trim() ? o.nota.trim().slice(0, 200) : undefined
    out.push({
      programa,
      ...(contiene.length ? { contiene } : {}),
      ...(o.trasTubo === true ? { trasTubo: true } : {}),
      accion: o.accion,
      ...(nota ? { nota } : {}),
      ...(o.activa === false ? { activa: false } : {})
    })
    if (out.length >= 200) break
  }
  return out
}

/**
 * ¿Alguna regla encendida pregunta? Sin reglas guardadas valen las de fábrica, que sí preguntan. Con eso, Claude Code
 * lleva la herramienta de pedir permiso aunque el agente tenga acceso completo (si no, «preguntar» sería «denegar»).
 */
export function rulesAsk(rules: CommandRule[] | undefined): boolean {
  return rules === undefined || rules.some((r) => r.activa !== false && r.accion === 'preguntar')
}

/** Una línea del archivo de avisos que escribe `kywai-reglas`. */
export interface RuleNotice {
  accion: CommandRuleAction
  nota?: string
  programa?: string
  comando: string
}

/** Las líneas del archivo de avisos (las rotas se saltan). */
export function parseRuleNotices(text: string): RuleNotice[] {
  const out: RuleNotice[] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    try {
      const o = JSON.parse(line) as Record<string, unknown>
      if (!isAction(o.accion) || typeof o.comando !== 'string') continue
      out.push({
        accion: o.accion,
        comando: o.comando,
        ...(typeof o.nota === 'string' && o.nota ? { nota: o.nota } : {}),
        ...(typeof o.programa === 'string' && o.programa ? { programa: o.programa } : {})
      })
    } catch {
      /* línea rota */
    }
  }
  return out
}

function clip(s: string, max: number): string {
  const one = s.replace(/\s+/g, ' ').trim()
  return one.length > max ? `${one.slice(0, max - 1)}…` : one
}

/** Lo que se cuenta en el chat al acabar la llamada: una línea por comando (máximo 8), lo más fuerte primero. */
export function ruleNoticesText(list: RuleNotice[]): string {
  if (!list.length) return ''
  const rank = (a: CommandRuleAction) => COMMAND_RULE_ACTIONS.indexOf(a)
  const sorted = [...list].sort((a, b) => rank(b.accion) - rank(a.accion))
  const lines = sorted.slice(0, 8).map((n) => {
    const why = n.nota ? ` (${n.nota})` : ''
    const cmd = clip(n.comando, 160)
    return n.accion === 'bloquear'
      ? tr('Bloqueado: «{cmd}»{why}', { cmd, why })
      : n.accion === 'preguntar'
        ? tr('Pidió permiso: «{cmd}»{why}', { cmd, why })
        : tr('Aviso: «{cmd}»{why}', { cmd, why })
  })
  if (list.length > 8) lines.push(tr('…y {n} más', { n: list.length - 8 }))
  return [tr('Reglas de comandos:'), ...lines.map((l) => `- ${l}`)].join('\n')
}
