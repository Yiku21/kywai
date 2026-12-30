// Qué modelo de Whisper usa kywai en el propio equipo para el dictado y los subtítulos de /video.
// «large-v3-turbo» (MIT, de OpenAI) transcribe bastante mejor que «small», sobre todo en español, y en CPU solo
// tarda algo menos del doble (≈8 s frente a ≈4,5 s para 10 s de audio, contando la carga). Ocupa ≈1,6 GB en disco y
// en memoria, así que solo se elige en equipos con memoria de sobra; en los demás sigue «small».
// KYWAI_WHISPER fuerza uno concreto (p. ej. «small» si prefieres rapidez).

export const WHISPER_TURBO = 'large-v3-turbo'
export const WHISPER_SMALL = 'small'
/** A partir de esta memoria total se usa turbo. */
export const TURBO_MIN_MEMORY = 12 * 1024 ** 3

/** Con esta memoria y estos procesadores, el borrador del dictado en directo va con «small» sin quedarse atrás. */
export const DRAFT_MIN_CPUS = 6

const VALID = /^(tiny|base|small|medium|large-v[123]|large-v3-turbo|turbo|distil-large-v3)(\.en)?$/

export function pickWhisperModel(totalMemory: number, override?: string | null): string {
  const o = override?.trim()
  if (o && VALID.test(o)) return o
  return totalMemory >= TURBO_MIN_MEMORY ? WHISPER_TURBO : WHISPER_SMALL
}

/**
 * El modelo de lo que se ve escrito mientras hablas. «base» falla mucho en español (29 dic 2026: «se inventa cosas y
 * no entiende»): donde el equipo puede, «small». Si alguien eligió otro modelo rápido a mano, se respeta.
 */
export function pickDraftModel(totalMemory: number, cpus: number, fast: string): string {
  return fast === 'base' && totalMemory >= TURBO_MIN_MEMORY && cpus >= DRAFT_MIN_CPUS ? WHISPER_SMALL : fast
}
