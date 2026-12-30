import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-08-reloj-deslizar-derecha-atras',
  fecha: '2026-12-08',
  tipo: 'mejora',
  titulo: {
    es: 'Reloj: deslizar a la derecha también es «atrás»',
    en: 'Watch: swiping right also goes back',
    pt: 'Relógio: deslizar para a direita também volta',
    fr: 'Montre : glisser vers la droite revient aussi en arrière',
    zh: '手表：向右滑动也可返回',
    hi: 'घड़ी: दाईं ओर स्वाइप करना भी «वापस» है'
  },
  texto: {
    es: 'Como en el resto del reloj, deslizar de izquierda a derecha vuelve atrás en cualquier pantalla de kywai, salvo la del robotito, donde abre los agentes.',
    en: 'Like the rest of the watch, swiping from left to right goes back on any kywai screen, except the robot screen, where it opens your agents.',
    pt: 'Como no resto do relógio, deslizar da esquerda para a direita volta em qualquer tela do kywai, menos na do robozinho, onde abre os agentes.',
    fr: 'Comme ailleurs sur la montre, glisser de gauche à droite revient en arrière sur tout écran de kywai, sauf celui du petit robot, où cela ouvre les agents.',
    zh: '和手表其他地方一样，在 kywai 的任何界面从左向右滑动即可返回；小机器人界面除外，在那里会打开智能体。',
    hi: 'घड़ी के बाकी हिस्सों की तरह, kywai की किसी भी स्क्रीन पर बाएँ से दाएँ स्वाइप करने से वापस जाते हैं, सिवाय रोबोट वाली स्क्रीन के, जहाँ इससे एजेंट खुलते हैं।'
  }
} satisfies PatchNote
