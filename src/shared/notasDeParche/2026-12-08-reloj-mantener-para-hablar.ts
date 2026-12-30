import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-08-reloj-mantener-para-hablar',
  fecha: '2026-12-08',
  tipo: 'mejora',
  titulo: {
    es: 'Reloj: mantén pulsado para hablar',
    en: 'Watch: press and hold to talk',
    pt: 'Relógio: mantenha pressionado para falar',
    fr: 'Montre : appuie longuement pour parler',
    zh: '手表：长按说话',
    hi: 'घड़ी: बात करने के लिए दबाकर रखें'
  },
  texto: {
    es: 'En la app del reloj ya no se empieza a hablar con un toque sin querer: mantén el dedo sobre el robotito. Las opciones siguen deslizando hacia arriba.',
    en: 'In the watch app a stray tap no longer starts talking: hold your finger on the robot. Options are still a swipe up away.',
    pt: 'No app do relógio um toque sem querer já não começa a falar: mantenha o dedo sobre o robozinho. As opções continuam deslizando para cima.',
    fr: 'Dans l’app de la montre, un toucher involontaire ne lance plus la conversation : garde le doigt sur le petit robot. Les options s’ouvrent toujours en glissant vers le haut.',
    zh: '在手表应用中，误触不会再开始对话：请长按小机器人。向上滑动仍可打开选项。',
    hi: 'घड़ी के ऐप में गलती से छूने पर अब बातचीत शुरू नहीं होती: रोबोट पर उंगली दबाकर रखें। विकल्प अब भी ऊपर स्वाइप करके खुलते हैं।'
  }
} satisfies PatchNote
