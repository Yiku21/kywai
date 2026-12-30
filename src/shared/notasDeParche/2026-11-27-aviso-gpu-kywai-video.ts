import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-aviso-gpu-kywai-video',
  fecha: '2026-11-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Ajustes ya no dice «Próximamente» en el vídeo con GPU de kywai',
    en: 'Settings no longer says “Coming soon” for kywai GPU video',
    pt: 'Ajustes não diz mais «Em breve» no vídeo com GPU da kywai',
    fr: 'Les réglages n’affichent plus « Bientôt » pour la vidéo sur GPU kywai',
    zh: '设置里的 kywai GPU 视频不再显示“即将推出”',
    hi: 'सेटिंग्स में kywai GPU वीडियो पर अब «जल्द आ रहा है» नहीं दिखता'
  },
  texto: {
    es: 'En Ajustes → Multimedia, la línea «GPU de kywai · Próximamente» sobraba: el vídeo con IA en la nube ya existe con créditos. En kywai Cloud, ahora te dice dónde elegirlo (Estudio de vídeo → Cine IA); fuera de la nube, la línea desaparece.',
    en: 'In Settings → Multimedia, the “kywai GPU · Coming soon” line was out of date: cloud AI video already exists with credits. On kywai Cloud it now tells you where to choose it (Video Studio → AI Cinema); outside the cloud the line is gone.',
    pt: 'Em Ajustes → Multimídia, a linha «GPU da kywai · Em breve» estava desatualizada: o vídeo com IA na nuvem já existe com créditos. No kywai Cloud, agora diz onde escolher (Estúdio de vídeo → Cine IA); fora da nuvem, a linha some.',
    fr: 'Dans Réglages → Multimédia, la ligne « GPU kywai · Bientôt » était périmée : la vidéo IA dans le cloud existe déjà avec des crédits. Sur kywai Cloud, elle indique maintenant où la choisir (Studio vidéo → Cine IA) ; hors du cloud, la ligne disparaît.',
    zh: '在“设置 → 多媒体”中，“kywai GPU · 即将推出”这一行已经过时：云端 AI 视频现在可用积分使用。在 kywai Cloud 中，它现在会告诉你在哪里选择（视频工作室 → Cine IA）；不在云端时，这一行不再显示。',
    hi: 'सेटिंग्स → मल्टीमीडिया में “kywai GPU · जल्द आ रहा है” वाली पंक्ति पुरानी थी: क्लाउड में AI वीडियो अब क्रेडिट से उपलब्ध है। kywai Cloud में अब यह बताती है कि इसे कहाँ चुनना है (वीडियो स्टूडियो → Cine IA); क्लाउड के बाहर यह पंक्ति नहीं दिखती।'
  }
} satisfies PatchNote
