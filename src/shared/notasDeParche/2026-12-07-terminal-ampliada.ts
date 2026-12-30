import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-07-terminal-ampliada',
  fecha: '2026-12-07',
  tipo: 'mejora',
  titulo: {
    es: 'Amplía la terminal de un agente y escríbele',
    en: 'Expand an agent’s terminal and write to it',
    pt: 'Amplie o terminal de um agente e escreva para ele',
    fr: 'Agrandissez le terminal d’un agent et écrivez-lui',
    zh: '放大智能体的终端并直接给它写消息',
    hi: 'किसी एजेंट का टर्मिनल बड़ा करें और उसे लिखें'
  },
  texto: {
    es: 'En el modo en vivo, el botón de ampliar de cada tarjeta pone la terminal de ese agente en grande, delante de todo y con el resto difuminado. Abajo tiene una línea para escribirle: lo que pongas le llega solo a él en el chat abierto. Esc o clic fuera la cierra.',
    en: 'In live mode, each card’s expand button brings that agent’s terminal to the front, large, with everything else blurred. At the bottom there’s a line to write to it: what you type goes only to that agent in the open chat. Esc or clicking outside closes it.',
    pt: 'No modo ao vivo, o botão de ampliar de cada cartão traz o terminal desse agente para a frente, em grande, com o resto desfocado. Embaixo há uma linha para escrever para ele: o que você digitar vai só para esse agente no chat aberto. Esc ou clique fora fecha.',
    fr: 'En mode direct, le bouton d’agrandissement de chaque carte met le terminal de cet agent au premier plan, en grand, le reste flouté. En bas, une ligne pour lui écrire : ce que vous tapez ne va qu’à cet agent dans le chat ouvert. Échap ou un clic à l’extérieur le ferme.',
    zh: '在实时模式中，每张卡片的放大按钮会把该智能体的终端放大到最前面，其余内容模糊。底部有一行可以给它写消息：你输入的内容只会在当前聊天中发给这个智能体。按 Esc 或点击外部即可关闭。',
    hi: 'लाइव मोड में हर कार्ड का बड़ा करने वाला बटन उस एजेंट का टर्मिनल बड़ा करके सबसे आगे लाता है, बाकी सब धुंधला। नीचे उसे लिखने की एक लाइन है: जो आप लिखें वह खुले चैट में सिर्फ़ उसी एजेंट को जाता है। Esc या बाहर क्लिक करने से बंद होता है।'
  }
} satisfies PatchNote
