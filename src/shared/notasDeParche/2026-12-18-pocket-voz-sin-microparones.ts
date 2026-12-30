import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-18-pocket-voz-sin-microparones',
  fecha: '2026-12-18',
  tipo: 'arreglo',
  titulo: {
    es: 'La voz de kywai pocket ya no va a trompicones: guarda un poco de margen antes de hablar y, si se queda sin audio, hace una pausa suave en vez de cortes seguidos.',
    en: 'kywai pocket’s voice no longer stutters: it keeps a little buffer before speaking and, if it runs out of audio, makes one smooth pause instead of repeated cuts.',
    pt: 'A voz do kywai pocket não falha mais aos trancos: guarda uma pequena margem antes de falar e, se ficar sem áudio, faz uma pausa suave em vez de cortes seguidos.',
    fr: 'La voix de kywai pocket ne hache plus : elle garde une petite marge avant de parler et, si l’audio manque, fait une pause douce au lieu de coupures répétées.',
    zh: 'kywai pocket 的语音不再断断续续：开口前先缓冲一点，音频不够时平滑停顿一下，而不是连续卡顿。',
    hi: 'kywai pocket की आवाज़ अब अटकती नहीं: बोलने से पहले थोड़ा बफ़र रखती है, और ऑडियो खत्म होने पर बार-बार कटने के बजाय एक नरम ठहराव लेती है।'
  }
} satisfies PatchNote
