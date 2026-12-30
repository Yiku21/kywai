import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-07-modo-vivo-terminales',
  fecha: '2026-12-07',
  tipo: 'destacado',
  titulo: {
    es: 'El modo en vivo, como una pared de terminales',
    en: 'Live mode as a wall of terminals',
    pt: 'O modo ao vivo como uma parede de terminais',
    fr: 'Le mode en direct, comme un mur de terminaux',
    zh: '实时模式变成一面终端墙',
    hi: 'लाइव मोड अब टर्मिनलों की दीवार जैसा'
  },
  texto: {
    es: 'La pestaña «En vivo» enseña ahora una cuadrícula con una tarjeta por agente: arriba su nombre y lo que hace, en medio su terminal con lo que escribe y ejecuta, y abajo su estado y cuándo hizo lo último. Salen todos los agentes del equipo, también los que no están haciendo nada, y quien te espera se marca en ámbar.',
    en: 'The “Live” tab now shows a grid with one card per agent: its name and what it is doing on top, its terminal with what it writes and runs in the middle, and its status and last activity at the bottom. Every agent on the team appears, even idle ones, and anyone waiting on you is marked in amber.',
    pt: 'A aba «Ao vivo» agora mostra uma grade com um cartão por agente: em cima o nome e o que está fazendo, no meio o terminal com o que escreve e executa, e embaixo o estado e quando fez algo pela última vez. Aparecem todos os agentes da equipe, inclusive os parados, e quem espera por você fica marcado em âmbar.',
    fr: 'L’onglet « En direct » affiche désormais une grille avec une carte par agent : en haut son nom et ce qu’il fait, au milieu son terminal avec ce qu’il écrit et exécute, en bas son état et sa dernière activité. Tous les agents de l’équipe y figurent, même inactifs, et celui qui vous attend est marqué en ambre.',
    zh: '“实时”标签页现在以网格显示，每个智能体一张卡片：上方是名字和正在做的事，中间是它的终端，显示它写的内容和运行的命令，下方是状态和最后活动时间。团队里所有智能体都会出现，包括空闲的；在等你的会用琥珀色标出。',
    hi: '«लाइव» टैब अब हर एजेंट के लिए एक कार्ड वाली ग्रिड दिखाता है: ऊपर उसका नाम और वह क्या कर रहा है, बीच में उसका टर्मिनल जिसमें वह जो लिखता और चलाता है, और नीचे उसकी स्थिति और आख़िरी गतिविधि। टीम के सभी एजेंट दिखते हैं, खाली बैठे भी, और जो आपका इंतज़ार कर रहा है वह एम्बर रंग में दिखता है।'
  }
} satisfies PatchNote
