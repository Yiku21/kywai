import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-16-agente-kywai-sin-notas-internas',
  fecha: '2026-12-16',
  tipo: 'arreglo',
  titulo: {
    es: 'El Agente kywai ya no deja en su respuesta notas internas suyas como «<human_state>…».',
    en: 'The kywai Agent no longer leaves its own internal notes such as “<human_state>…” in its replies.',
    pt: 'O Agente kywai não deixa mais notas internas suas, como «<human_state>…», na resposta.',
    fr: 'L’Agent kywai ne laisse plus ses notes internes, comme « <human_state>… », dans ses réponses.',
    zh: 'kywai 智能体不再在回复中留下“<human_state>…”之类的内部笔记。',
    hi: 'kywai एजेंट अब अपने जवाब में “<human_state>…” जैसे अपने अंदरूनी नोट नहीं छोड़ता।'
  }
} satisfies PatchNote
