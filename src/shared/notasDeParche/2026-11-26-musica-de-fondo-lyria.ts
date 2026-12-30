import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-musica-de-fondo-lyria',
  fecha: '2026-11-26',
  tipo: 'mejora',
  titulo: {
    es: 'Música de fondo con IA en tus vídeos',
    en: 'AI background music in your videos',
    pt: 'Música de fundo com IA nos teus vídeos',
    fr: 'Musique de fond par IA dans tes vidéos',
    zh: '视频可用 AI 背景音乐',
    hi: 'आपके वीडियो में AI बैकग्राउंड म्यूज़िक'
  },
  texto: {
    es: 'En Ajustes → Multimedia → Imágenes y vídeos, activa «Música de fondo con IA» y /video pone una pieza de Lyria hecha para tu vídeo en vez de la sintetizada. Gasta de tu clave de Gemini (unos 0,04 USD hasta 30 s, 0,08 USD si dura más); si falla, el vídeo lleva la de siempre.',
    en: 'In Settings → Multimedia → Images and videos, turn on “AI background music” and /video uses a Lyria track made for your video instead of the synthesized one. It uses your Gemini key (about 0.04 USD up to 30 s, 0.08 USD if longer); if it fails, the video keeps the usual music.',
    pt: 'Em Definições → Multimédia → Imagens e vídeos, ativa «Música de fundo com IA» e o /video usa uma peça do Lyria feita para o teu vídeo em vez da sintetizada. Gasta da tua chave do Gemini (cerca de 0,04 USD até 30 s, 0,08 USD se durar mais); se falhar, o vídeo leva a de sempre.',
    fr: 'Dans Réglages → Multimédia → Images et vidéos, active « Musique de fond par IA » et /video utilise un morceau de Lyria fait pour ta vidéo à la place de la musique synthétisée. Il utilise ta clé Gemini (environ 0,04 USD jusqu’à 30 s, 0,08 USD au-delà) ; en cas d’échec, la vidéo garde la musique habituelle.',
    zh: '在 设置 → 多媒体 → 图片和视频 中打开“AI 背景音乐”，/video 就会用 Lyria 为你的视频专门生成的音乐，代替合成音乐。会消耗你的 Gemini 密钥额度（30 秒内约 0.04 美元，更长约 0.08 美元）；失败时视频仍用原来的音乐。',
    hi: 'सेटिंग → मल्टीमीडिया → इमेज और वीडियो में “AI बैकग्राउंड म्यूज़िक” चालू करें और /video सिंथेसाइज़्ड संगीत की जगह आपके वीडियो के लिए बना Lyria का संगीत लगाता है। यह आपकी Gemini कुंजी से खर्च करता है (30 s तक लगभग 0.04 USD, उससे लंबे पर 0.08 USD); असफल होने पर वीडियो में हमेशा वाला संगीत रहता है।'
  }
} satisfies PatchNote
