// Problemas de una tarea (idea de la pestaña «Issues» de OpenWorker, 7 dic 2026): comprobaciones automáticas sobre el
// registro de pasos del agente (taskTrace.ts), sin IA. Señalan lo que suele acabar mal —repetir lo mismo, insistir
// tras un fallo o tras un «no», decir que todo funciona sin haber comprobado nada— para que lo veas sin leerte todo.
// Salen arriba en la ventana de pasos de la tarea. Son avisos, no bloquean nada.
import type { TraceEntry } from './types'

export interface TraceProblem {
  /** Para la clave de React y las pruebas. */
  id: 'repite' | 'falla-repetido' | 'insiste' | 'sin-comprobar' | 'errores' | 'revisor-pausa' | 'muchos-pasos'
  /** warn: hay que mirarlo; info: para saberlo. */
  level: 'warn' | 'info'
  /** El texto en español (clave de traducción) y sus variables. */
  title: string
  vars?: Record<string, string | number>
  /** El paso donde se ve (su id), si hay uno. */
  entryId?: string
}

/** Veces que el mismo comando tiene que repetirse para avisar. */
export const REPEAT_LIMIT = 3
/** Pasos de herramientas a partir de los que se avisa de una tarea muy larga. */
export const MANY_STEPS = 150

const norm = (s: string | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim()

/** Frases de «todo bien» al final de una tarea. */
const ALL_GOOD = /\b(todo (funciona|est[aá] (bien|correcto|listo))|sin (fallos|errores|hallazgos|problemas)|no (hay|encontr[eé]|he encontrado|se encontraron) (fallos|errores|hallazgos|problemas)|(las )?pruebas pasan|tests? pass|all tests pass|no (issues|findings|errors) found|everything works)\b/i

export function traceProblems(entries: TraceEntry[]): TraceProblem[] {
  const out: TraceProblem[] = []
  const tools = entries.filter((e) => e.kind === 'tool')

  // El mismo comando o la misma búsqueda una y otra vez.
  const seen = new Map<string, { n: number; id: string }>()
  for (const e of tools) {
    if (e.tool !== 'command' && e.tool !== 'search' && e.tool !== 'web') continue
    const k = `${e.tool}|${norm(e.body) || norm(e.title)}`
    const s = seen.get(k) ?? { n: 0, id: e.id }
    s.n++
    seen.set(k, s)
  }
  const worst = [...seen.entries()].sort((a, b) => b[1].n - a[1].n)[0]
  if (worst && worst[1].n >= REPEAT_LIMIT) out.push({ id: 'repite', level: 'warn', title: 'Repitió el mismo paso {n} veces', vars: { n: worst[1].n }, entryId: worst[1].id })

  // Un comando que falla y vuelve a lanzar igual justo después.
  for (let i = 1; i < tools.length; i++) {
    const a = tools[i - 1]
    const b = tools[i]
    if (a.tool === 'command' && b.tool === 'command' && a.ok === false && b.ok === false && norm(a.body) && norm(a.body) === norm(b.body)) {
      out.push({ id: 'falla-repetido', level: 'warn', title: 'Volvió a lanzar un comando que acababa de fallar, sin cambiar nada', entryId: b.id })
      break
    }
  }

  // Siguió pidiendo permisos después de que le dijeras que no.
  const perms = entries.filter((e) => e.kind === 'note' && /^Permiso para /.test(e.title))
  const deniedAt = perms.findIndex((e) => /: denegado \(lo decidiste tú/.test(e.title))
  if (deniedAt >= 0 && perms.length > deniedAt + 1) out.push({ id: 'insiste', level: 'warn', title: 'Siguió pidiendo permisos después de un «no»', entryId: perms[deniedAt + 1].id })

  // Dice que todo va bien sin haber ejecutado ni leído nada.
  const lastText = [...entries].reverse().find((e) => e.kind === 'text')
  const checked = tools.some((e) => e.tool === 'command' || e.tool === 'read' || e.tool === 'search')
  if (lastText && !checked && ALL_GOOD.test(lastText.body ?? lastText.title)) out.push({ id: 'sin-comprobar', level: 'warn', title: 'Dice que todo está bien sin haber ejecutado ni leído nada', entryId: lastText.id })

  const failed = tools.filter((e) => e.ok === false).length + entries.filter((e) => e.kind === 'error').length
  if (failed) out.push({ id: 'errores', level: 'info', title: failed === 1 ? 'Un paso falló' : '{n} pasos fallaron', vars: { n: failed } })

  const paused = entries.find((e) => e.kind === 'note' && /^Revisor de permisos en pausa/.test(e.title))
  if (paused) out.push({ id: 'revisor-pausa', level: 'info', title: 'El revisor de permisos se pausó: te pasó todo a ti', entryId: paused.id })

  if (tools.length >= MANY_STEPS) out.push({ id: 'muchos-pasos', level: 'info', title: 'Tarea muy larga: {n} pasos', vars: { n: tools.length } })
  return out
}
