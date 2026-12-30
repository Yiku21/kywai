import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-13-colab-fichas-con-color',
  fecha: '2026-12-13',
  tipo: 'destacado',
  titulo: {
    es: 'kywai Colab: tableros con color, como Miro',
    en: 'kywai Colab: colorful boards, like Miro',
    pt: 'kywai Colab: quadros com cor, como o Miro',
    fr: 'kywai Colab : des tableaux en couleur, comme Miro',
    zh: 'kywai Colab：像 Miro 一样有颜色的看板',
    hi: 'kywai Colab: Miro जैसे रंगीन बोर्ड'
  },
  texto: {
    es: 'Las fichas ya no son un cuadro blanco con todo en negro: el estado sale como una etiqueta de su color (hecho verde, en marcha azul, esperando ámbar, fallo rojo, idea violeta) con una franja arriba de la ficha, lo pendiente o una nota sale como un pósit amarillo, los enlaces se pueden pulsar y los marcos de estado llevan su color. Y si le pides a kywai que ponga algo en Colab o le pasas un archivo, decide él solo la mejor forma de colocarlo.',
    en: 'Cards are no longer a white box with everything in black: the status shows as a colored label (done green, in progress blue, waiting amber, failure red, idea purple) with a stripe on top of the card, pending items or notes show as a yellow sticky note, links are clickable and status frames get their color. And if you ask kywai to put something in Colab or give it a file, it decides on its own the best way to lay it out.',
    pt: 'As fichas já não são um quadro branco com tudo a preto: o estado aparece como uma etiqueta da sua cor (feito verde, em curso azul, à espera âmbar, falha vermelho, ideia violeta) com uma faixa no topo da ficha, o pendente ou uma nota aparece como um post-it amarelo, as ligações podem ser clicadas e as molduras de estado têm a sua cor. E se pedires ao kywai para pôr algo no Colab ou lhe passares um ficheiro, ele decide sozinho a melhor forma de o organizar.',
    fr: 'Les fiches ne sont plus un carré blanc tout en noir : l’état s’affiche comme une étiquette de sa couleur (fait vert, en cours bleu, en attente ambre, échec rouge, idée violet) avec une bande en haut de la fiche, ce qui reste à faire ou une note s’affiche comme un post-it jaune, les liens sont cliquables et les cadres d’état prennent leur couleur. Et si tu demandes à kywai de mettre quelque chose dans Colab ou que tu lui donnes un fichier, il choisit tout seul la meilleure mise en page.',
    zh: '卡片不再是全黑字的白框：状态显示为对应颜色的标签（完成绿色、进行中蓝色、等待琥珀色、失败红色、想法紫色），卡片顶部有一条色带；待办或备注显示为黄色便利贴，链接可以点击，状态框也有各自的颜色。如果你让 kywai 把内容放进 Colab 或给它一个文件，它会自己决定最好的排版方式。',
    hi: 'कार्ड अब काले अक्षरों वाला सफ़ेद डिब्बा नहीं हैं: स्थिति अपने रंग के लेबल में दिखती है (हो गया हरा, चल रहा नीला, इंतज़ार अंबर, गड़बड़ी लाल, आइडिया बैंगनी) और कार्ड के ऊपर उसी रंग की पट्टी होती है, बाकी काम या नोट पीले स्टिकी नोट की तरह दिखता है, लिंक पर क्लिक किया जा सकता है और स्थिति वाले फ़्रेम अपने रंग में होते हैं। और अगर तुम kywai से Colab में कुछ रखने को कहो या उसे कोई फ़ाइल दो, तो वह खुद तय करता है कि उसे सबसे अच्छे तरीके से कैसे सजाना है।'
  }
} satisfies PatchNote
