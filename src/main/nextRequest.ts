// «Lo siguiente que pedirías»: al acabar una respuesta, el coordinador adivina por el hilo de la conversación cuál
// será tu próxima petición y sale en gris dentro del cuadro de escribir (como las predicciones del cuadro de Codex).
// Tab la pone como borrador para editarla o enviarla; si escribes otra cosa, desaparece. Se calcula con una llamada
// corta al modelo rápido de quien coordina, en segundo plano, sin retrasar la respuesta.

/** Tope de la sugerencia: una línea que quepa en el cuadro. */
export const NEXT_MAX = 110

export function nextPrompt(opts: { name: string; language: string; soul: string; conversation: string[] }): string {
  return [
    `Eres ${opts.name}, el coordinador de kywai. Mira el hilo de abajo y adivina cuál será el PRÓXIMO mensaje que escribirá el usuario.`,
    '',
    '## Reglas',
    `- Escríbelo como lo escribiría él (en primera persona, en ${opts.language}, con su forma de pedir), no como una pregunta tuya.`,
    `- Una sola línea corta (como mucho ${NEXT_MAX} caracteres), concreta y que siga de verdad lo último: el siguiente paso lógico, probar lo hecho, pedir un cambio que se ve venir.`,
    '- Nada genérico («gracias», «vale», «¿algo más?») ni que repita lo que ya pidió.',
    '- Si no se ve venir nada claro, responde solo «NADA».',
    '- Solo el mensaje (o «NADA»), sin comillas ni explicación.',
    ...(opts.soul ? ['', '## Cómo es el usuario', opts.soul] : []),
    '',
    '## Conversación (lo último al final)',
    ...opts.conversation
  ].join('\n')
}

/** La primera línea, sin comillas ni prefijos. '' si no sirve («NADA», vacía, demasiado larga o genérica). */
export function cleanNext(raw: string): string {
  const line = (raw ?? '')
    .replace(/```[a-z]*|```/gi, '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0)
  if (!line) return ''
  const t = line
    .replace(/^(usuario|user|próximo mensaje|siguiente|next)\s*:\s*/i, '')
    .replace(/^[«"'“‘]+|[»"'”’]+$/g, '')
    .trim()
  if (!t || /^nada\b|^none\b|^n\/a$/i.test(t)) return ''
  if (t.length > NEXT_MAX + 20) return ''
  if (/^(gracias|vale|ok|perfecto|genial|thanks|thank you)[.!]*$/i.test(t)) return ''
  return t.length > NEXT_MAX ? `${t.slice(0, NEXT_MAX).replace(/\s+\S*$/, '')}…` : t
}
