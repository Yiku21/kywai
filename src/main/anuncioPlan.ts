// El anuncio de quien coordina frente al plan que se va a hacer (26 dic 2026: anunció «Codex y Antigravity en
// paralelo» y trabajaron agentes de Claude; prometió dos tareas a la vez y una esperó a la otra). Él escribe su mensaje
// antes de que kywai ajuste el reparto. Si lo que dice ya no es verdad, se quitan esas frases y se pone el reparto real.
import { tr } from '@shared/i18n'

export interface AnnouncedTask {
  key: string
  title: string
  agent: string
  dependsOn: string[]
}

const PARALLEL = /en paralelo|a la vez|al mismo tiempo|simult[aá]ne|em paralelo|ao mesmo tempo|in parallel|at the same time|simultaneously|en parallèle|en même temps|同时|并行|साथ-साथ|एक साथ|समानांतर/iu

const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function namesAny(text: string, names: string[]): boolean {
  return names.some((n) => n && new RegExp(`(?<![\\p{L}\\p{N}])${escaped(n)}(?![\\p{L}\\p{N}])`, 'iu').test(text))
}

/** Quita las frases que cumplen `bad`, sin tocar los bloques de código ni las preguntas. */
function dropSentences(text: string, bad: (sentence: string) => boolean): string {
  let fence = false
  const out: string[] = []
  for (const line of text.split('\n')) {
    const mark = /^\s*```/.test(line)
    if (mark) fence = !fence
    if (fence || mark || !bad(line)) {
      out.push(line)
      continue
    }
    const kept = line.split(/(?<=[.;!?。！？।])\s*(?=\S)/u).filter((s) => /[?？]\s*$/.test(s) || !bad(s)).join(' ')
    if (/[\p{L}\p{N}]/u.test(kept)) out.push(kept)
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** El reparto de verdad: quién hace qué y a quién espera. */
export function planLines(tasks: AnnouncedTask[]): string {
  const title = new Map(tasks.map((t) => [t.key, t.title]))
  return [
    `**${tr('Así queda el reparto:')}**`,
    ...tasks.map((t) => {
      const deps = t.dependsOn.map((k) => title.get(k)).filter((x): x is string => !!x).map((x) => `«${x}»`)
      const waits = deps.length > 1 ? tr('{list} y {last}', { list: deps.slice(0, -1).join(', '), last: deps[deps.length - 1] }) : deps[0]
      return waits ? tr('- {agent}: «{title}» (espera a {deps})', { agent: t.agent, title: t.title, deps: waits }) : tr('- {agent}: «{title}»', { agent: t.agent, title: t.title })
    })
  ].join('\n')
}

/**
 * El mensaje de quien coordina, con el reparto real si el suyo dejó de ser verdad: kywai cambió a alguien (`moved`),
 * nombra a un agente que no trabaja, o promete a la vez lo que va en cadena. Si coincide, se queda como lo escribió.
 */
export function announcePlan(reply: string, tasks: AnnouncedTask[], team: string[], moved: boolean): string {
  if (!tasks.length) return reply
  const working = new Set(tasks.map((t) => t.agent))
  const chained = tasks.some((t) => t.dependsOn.some((k) => tasks.some((x) => x.key === k)))
  const wrongOrder = chained && PARALLEL.test(reply)
  const names = [...new Set([...team, ...working])]
  const wrongAgents = moved && namesAny(reply, names)
  // Sin cambios de kywai no se borra nada por nombrar a otro («Codex está sin cuota»): solo se añade el reparto.
  const wrongName = !moved && namesAny(reply, team.filter((n) => !working.has(n)))
  if (!wrongOrder && !wrongAgents && !wrongName) return reply
  const text = dropSentences(reply, (s) => (wrongAgents && namesAny(s, names)) || (wrongOrder && PARALLEL.test(s)))
  return [text, planLines(tasks)].filter(Boolean).join('\n\n')
}
