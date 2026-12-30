import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-20-voz-continua',
  fecha: '2026-12-20',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai pocket empieza a reproducir la voz antes en conexiones estables y evita cortes cuando el audio llega antes que el texto.',
    en: 'kywai pocket starts playing speech sooner on stable connections and avoids cutouts when audio arrives before the text.',
    pt: 'O kywai pocket começa a reproduzir a voz mais cedo em conexões estáveis e evita cortes quando o áudio chega antes do texto.',
    fr: 'kywai pocket lance la lecture plus tôt sur les connexions stables et évite les coupures quand le son arrive avant le texte.',
    zh: '当连接稳定时，kywai pocket 会更早开始播放语音，并避免音频先于文字到达时出现中断。',
    hi: 'स्थिर कनेक्शन पर kywai pocket आवाज़ जल्दी सुनाता है और टेक्स्ट से पहले ऑडियो आने पर आवाज़ बीच में कटने से बचाता है।'
  }
} satisfies PatchNote
