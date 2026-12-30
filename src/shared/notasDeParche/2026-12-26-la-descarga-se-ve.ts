import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-26-la-descarga-se-ve',
  fecha: '2026-12-26',
  tipo: 'arreglo',
  titulo: {
    es: '«Actualizar ahora» enseña cómo va la descarga y, si se corta, la reintenta sola en vez de quedarse parada.',
    en: '“Update now” shows how the download is going and, if it drops, retries by itself instead of getting stuck.',
    pt: '«Atualizar agora» mostra como vai o download e, se ele cair, tenta de novo sozinho em vez de ficar parado.',
    fr: '« Mettre à jour maintenant » montre l’avancée du téléchargement et, s’il se coupe, le relance tout seul au lieu de rester bloqué.',
    zh: '“立即更新”会显示下载进度；如果下载中断，会自动重试，而不会卡住。',
    hi: '«अभी अपडेट करें» अब दिखाता है कि डाउनलोड कहाँ तक पहुँचा और रुकने पर अटकने के बजाय खुद दोबारा कोशिश करता है।'
  }
} satisfies PatchNote
