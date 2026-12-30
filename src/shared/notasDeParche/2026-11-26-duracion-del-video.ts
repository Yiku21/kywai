import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-duracion-del-video',
  fecha: '2026-11-26',
  tipo: 'destacado',
  titulo: {
    es: 'Vídeos de 2 a 10 minutos con «Duración»',
    en: 'Videos from 2 to 10 minutes with “Length”',
    pt: 'Vídeos de 2 a 10 minutos com «Duração»',
    fr: 'Des vidéos de 2 à 10 minutes avec « Durée »',
    zh: '用“时长”做 2 到 10 分钟的视频',
    hi: '«अवधि» से 2 से 10 मिनट के वीडियो'
  },
  texto: {
    es: 'Al escribir «/video», la primera fila elige Reel (el de siempre), Vídeo (de 2 a 4 minutos) o Largo (de 5 a 10, estilo YouTube) y te dice cuánto tardará. El guion se escribe por capítulos para que no se corte, y las opciones del selector ahora van en desplegables.',
    en: 'When you type “/video”, the first row picks Reel (as always), Video (2 to 4 minutes) or Long (5 to 10, YouTube style) and tells you how long it will take. The script is written chapter by chapter so it never gets cut off, and the picker options now sit in collapsible sections.',
    pt: 'Ao escrever «/video», a primeira linha escolhe Reel (o de sempre), Vídeo (de 2 a 4 minutos) ou Longo (de 5 a 10, estilo YouTube) e diz quanto vai demorar. O roteiro é escrito por capítulos para não ser cortado, e as opções do seletor agora ficam em seções recolhíveis.',
    fr: 'En écrivant « /video », la première ligne choisit Reel (comme toujours), Vidéo (de 2 à 4 minutes) ou Long (de 5 à 10, style YouTube) et indique le temps que ça prendra. Le script s’écrit chapitre par chapitre pour ne jamais être coupé, et les options du sélecteur sont maintenant dans des sections repliables.',
    zh: '输入“/video”时，第一行可选择 Reel（和以前一样）、视频（2 到 4 分钟）或长视频（5 到 10 分钟，YouTube 风格），并告诉你大约需要多久。脚本按章节撰写，不会被截断，选择器的选项现在也放进了可折叠的分区里。',
    hi: '«/video» लिखने पर पहली पंक्ति में रील (पहले जैसी), वीडियो (2 से 4 मिनट) या लंबा (5 से 10 मिनट, YouTube शैली) चुनें, और यह भी दिखेगा कि कितना समय लगेगा। स्क्रिप्ट अध्याय-दर-अध्याय लिखी जाती है ताकि कभी न कटे, और चयनकर्ता के विकल्प अब खुलने-बंद होने वाले हिस्सों में हैं।'
  }
} satisfies PatchNote
