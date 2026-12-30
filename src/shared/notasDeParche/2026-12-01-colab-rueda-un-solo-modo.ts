import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-colab-rueda-un-solo-modo',
  fecha: '2026-12-01',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai Colab: la rueda ya no mezcla zoom y movimiento',
    en: 'kywai Colab: the wheel no longer mixes zoom and panning',
    pt: 'kywai Colab: a roda já não mistura zoom e movimento',
    fr: 'kywai Colab : la molette ne mélange plus zoom et déplacement',
    zh: 'kywai Colab：滚轮不再同时缩放和平移',
    hi: 'kywai Colab: अब व्हील ज़ूम और खिसकाना एक साथ नहीं करता'
  },
  texto: {
    es: 'Con un trackpad (sobre todo en Mac) un mismo gesto podía acercar y mover la pizarra a la vez. Ahora cada gesto de la rueda mantiene un solo modo, el que decide su primer movimiento, hasta que haces una pausa.',
    en: 'With a trackpad (especially on a Mac) one gesture could zoom and move the board at the same time. Now each wheel gesture keeps a single mode, the one its first movement decides, until you pause.',
    pt: 'Com um trackpad (sobretudo no Mac) um mesmo gesto podia aproximar e mover o quadro ao mesmo tempo. Agora cada gesto da roda mantém um só modo, o que o primeiro movimento decide, até fazer uma pausa.',
    fr: 'Avec un trackpad (surtout sur Mac), un même geste pouvait zoomer et déplacer le tableau en même temps. Désormais chaque geste de la molette garde un seul mode, celui que décide son premier mouvement, jusqu’à une pause.',
    zh: '用触控板（尤其是 Mac）时，同一个手势可能同时缩放并移动白板。现在每次滚轮手势只保持一种模式，由第一下动作决定，直到你停顿为止。',
    hi: 'ट्रैकपैड (खासकर Mac) पर एक ही इशारा बोर्ड को ज़ूम भी कर सकता था और खिसका भी। अब हर व्हील इशारा एक ही मोड में रहता है, जो उसकी पहली हरकत तय करती है, जब तक तुम रुकते नहीं।'
  }
} satisfies PatchNote
