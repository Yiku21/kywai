import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-nia-voz',
  fecha: '2026-12-21',
  tipo: 'arreglo',
  titulo: {
    es: 'Nia evita preparar audio de frases que ya han cambiado y puede reutilizar su voz cuando repite una frase breve en la misma conversación.',
    en: 'Nia avoids preparing audio for outdated drafts and can reuse audio when repeating a short phrase in the same conversation.',
    pt: 'A Nia evita preparar áudio de frases que já mudaram e pode reutilizar a voz ao repetir uma frase curta na mesma conversa.',
    fr: 'Nia évite de préparer le son de phrases qui ont déjà changé et peut réutiliser l’audio d’une courte phrase répétée dans la même conversation.',
    zh: 'Nia 会避免为已过时的草稿生成语音，并可在同一次对话中重复短句时复用音频。',
    hi: 'Nia अब बदल चुके वाक्यों के लिए आवाज़ तैयार करने से बचती है और उसी बातचीत में छोटा वाक्य दोहराते समय उसका ऑडियो फिर से इस्तेमाल कर सकती है।'
  }
} satisfies PatchNote
