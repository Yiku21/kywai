import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-pocket-continuidad',
  fecha: '2026-12-21',
  tipo: 'arreglo',
  titulo: {
    es: 'Pocket amortigua los retrasos breves del audio por Wi-Fi y suaviza la vuelta de la voz cuando se corta la conexión.',
    en: 'Pocket buffers brief Wi-Fi audio delays and softens the return of speech after a dropout.',
    pt: 'O Pocket compensa pequenos atrasos no áudio por Wi-Fi e suaviza a volta da voz após uma interrupção.',
    fr: 'Pocket compense les brefs retards audio en Wi-Fi et adoucit la reprise de la voix après une coupure.',
    zh: 'Pocket 可缓冲 Wi-Fi 音频的短暂延迟，并在中断后让语音更平滑地恢复。',
    hi: 'Pocket वाई-फ़ाई पर ऑडियो की छोटी देरी संभालता है और रुकावट के बाद आवाज़ धीरे से वापस लाता है।'
  }
} satisfies PatchNote
