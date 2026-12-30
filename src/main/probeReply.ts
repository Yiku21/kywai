/**
 * «Pruébame»: de lo que devuelve un agente se enseña solo su respuesta final. Algunos CLI mezclan en la salida su
 * cabecera (Aider: versión, modelo, «Repo-map: disabled», separadores) y su razonamiento («► **THINKING**», <think>…).
 */
const HEADER = [
  /^aider v\d/i,
  /^(main |weak |editor )?model:/i,
  /^git repo:/i,
  /^repo-map:/i,
  /^(added|use \/help|https:\/\/aider\.chat)/i,
  /^tokens?:/i,
  /^cost:/i,
  /^warning\b/i,
  /^[-─━=_]{3,}$/,
  /^[►▶>]\s*$/
]

export const PROBE_PHRASE = 'Estoy activo y funcionando.'

export function cleanProbeReply(raw: string): string {
  let text = raw.replace(/\r/g, '')
  // Razonamiento entre etiquetas (DeepSeek, Qwen y otros modelos abiertos).
  text = text.replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '').replace(/<(think|thinking|reasoning)>[\s\S]*$/i, '')
  // Aider con modelos que razonan: «► **THINKING**» … «► **ANSWER**» respuesta. Sin ANSWER, el razonamiento se quita.
  const answer = text.search(/[►▶]?\s*\*{0,2}ANSWER\*{0,2}\s*\n/i)
  if (answer >= 0 && /\*\*ANSWER\*\*|[►▶]\s*ANSWER/i.test(text)) text = text.slice(answer).replace(/^[►▶]?\s*\*{0,2}ANSWER\*{0,2}\s*/i, '')
  else text = text.replace(/[►▶]?\s*\*\*THINKING\*\*[\s\S]*$/i, '')
  const lines = text.split('\n').map((line) => line.trim()).filter((line) => line && !HEADER.some((re) => re.test(line)))
  const clean = lines.join(' ').replace(/[►▶]/g, '').replace(/\s+/g, ' ').trim()
  // Si dijo la frase pedida, basta con ella (sin «Claro, aquí tienes:» ni comillas).
  if (clean.toLowerCase().includes(PROBE_PHRASE.slice(0, -1).toLowerCase())) return PROBE_PHRASE
  return clean
}
