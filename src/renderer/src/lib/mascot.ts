import type { TaskPhase, TaskStatus } from '@shared/types'
import { t } from '@/lib/i18n'
import type { ReplyTone } from '@/lib/replyTone'

/**
 * Emociones de la cotorra de kywai: la cara del coordinador en el chat. Cada una dice en qué está (etapa) o cómo
 * se siente (emoción). Desde la 1.26.4 se dibuja como el peluche verde (lib/plush.ts); ya no hay imágenes sueltas.
 */
export type MascotMood =
  | 'saluda'
  | 'reposo'
  | 'piensa'
  | 'pulgar'
  | 'coordina'
  | 'revisa'
  | 'entrega'
  | 'celebra'
  | 'te-necesita'
  | 'duerme'
  | 'escucha'
  | 'asoma'
  /** Mala noticia o disculpa («todavía no», «no pude»): suspira en vez de celebrar. */
  | 'lo-siento'

/** Texto para lectores de pantalla y para el aviso al pasar el ratón. */
export function mascotLabel(mood: MascotMood): string {
  switch (mood) {
    case 'saluda':
      return t('kywai te saluda')
    case 'piensa':
      return t('kywai prepara el plan')
    case 'pulgar':
      return t('kywai espera tu visto bueno')
    case 'coordina':
      return t('kywai coordina al equipo')
    case 'revisa':
      return t('kywai revisa el trabajo')
    case 'entrega':
      return t('kywai entrega el trabajo comprobado')
    case 'celebra':
      return t('kywai celebra el resultado')
    case 'te-necesita':
      return t('kywai te necesita')
    case 'duerme':
      return t('kywai espera a que siga el trabajo')
    case 'escucha':
      return t('kywai te escucha')
    case 'lo-siento':
      return t('kywai trae una mala noticia')
    default:
      return 'kywai'
  }
}

export interface MascotTask {
  status: TaskStatus
  phase?: TaskPhase
  needsYou?: boolean
}

export interface MascotMessage {
  error?: boolean
  /** Escribiendo y aún sin texto. */
  typing?: boolean
  /** Plan propuesto que espera tu visto bueno. */
  proposalPending?: boolean
  /** Preguntas o un permiso sin contestar. */
  asksYou?: boolean
  /** Las tareas del plan de este mensaje (vacío si no tiene plan). */
  tasks: MascotTask[]
  /** Respuesta final del plan (el texto que llega cuando terminan las tareas). */
  finalAnswer?: boolean
  /** Primera respuesta de la conversación. */
  first?: boolean
  /** Última respuesta del coordinador y llega después de un plan que terminó entero (el resumen final). */
  afterFinishedPlan?: boolean
  /** El tono del texto (ver replyTone.ts): una respuesta negativa nunca celebra. */
  tone?: ReplyTone
}

/** Caras que solo dicen «todo va bien»: con una respuesta negativa pasan a «lo siento». */
const CHEERFUL: MascotMood[] = ['celebra', 'entrega', 'reposo', 'saluda']

/** Qué pegatina lleva un mensaje del coordinador según en qué va su trabajo. */
export function mascotMoodFor(m: MascotMessage): MascotMood {
  const mood = moodByWork(m)
  return m.tone === 'negativa' && CHEERFUL.includes(mood) ? 'lo-siento' : mood
}

/** La cara según en qué va el trabajo, sin mirar lo que dice el texto. */
function moodByWork(m: MascotMessage): MascotMood {
  if (m.error) return 'te-necesita'
  if (m.asksYou) return 'te-necesita'
  if (m.proposalPending) return 'pulgar'
  if (m.typing && m.tasks.length === 0) return 'piensa'
  if (m.tasks.length > 0) {
    if (m.tasks.some((x) => x.needsYou)) return 'te-necesita'
    const active = m.tasks.filter((x) => x.status === 'running' || x.status === 'pending' || x.status === 'blocked')
    if (active.length > 0) {
      const running = active.filter((x) => x.status === 'running')
      if (running.length === 0) return 'duerme'
      return running.every((x) => x.phase === 'verify' || x.phase === 'tests') ? 'revisa' : 'coordina'
    }
    if (m.tasks.every((x) => x.status === 'done')) return m.finalAnswer ? 'celebra' : 'entrega'
    return 'te-necesita'
  }
  if (m.afterFinishedPlan) return 'celebra'
  if (m.first) return 'saluda'
  return 'reposo'
}
