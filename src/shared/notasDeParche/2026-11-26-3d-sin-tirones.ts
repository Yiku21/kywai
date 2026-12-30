import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-3d-sin-tirones',
  fecha: '2026-11-26',
  tipo: 'destacado',
  titulo: {
    es: 'El espacio 3D ya no da tirones',
    en: 'The 3D space no longer stutters',
    pt: 'O espaço 3D já não dá solavancos',
    fr: 'L’espace 3D ne saccade plus',
    zh: '3D 空间不再卡顿',
    hi: '3D स्पेस अब अटकता नहीं'
  },
  texto: {
    es: 'Cuando un archivo viajaba entre agentes o llegaba un becario, el 3D volvía a preparar piezas de su dibujo y la app entera se paraba un instante. Ahora las reutiliza. Además, en calidad Normal los efectos de brillo y de bordes suaves gastan bastante menos tarjeta gráfica con el mismo aspecto, así que el chat y los menús responden mejor con el 3D abierto.',
    en: 'When a file travelled between agents or an intern arrived, the 3D space rebuilt parts of its drawing and the whole app froze for a moment. Now it reuses them. On top of that, in Normal quality the glow and smooth-edge effects use much less of the graphics card with the same look, so the chat and menus respond better with the 3D open.',
    pt: 'Quando um arquivo viajava entre agentes ou chegava um estagiário, o 3D voltava a preparar peças do desenho e o app inteiro travava por um instante. Agora ele as reutiliza. Além disso, na qualidade Normal os efeitos de brilho e de bordas suaves gastam bem menos placa de vídeo com o mesmo visual, então o chat e os menus respondem melhor com o 3D aberto.',
    fr: 'Quand un fichier passait d’un agent à l’autre ou qu’un stagiaire arrivait, la 3D préparait à nouveau des morceaux de son dessin et toute l’app se figeait un instant. Elle les réutilise maintenant. En plus, en qualité Normale, les effets de lueur et de bords lissés sollicitent beaucoup moins la carte graphique pour le même rendu : le chat et les menus répondent mieux avec la 3D ouverte.',
    zh: '以前文件在智能体之间传递或有实习生加入时，3D 会重新准备部分画面，整个应用会卡一下。现在会直接复用。另外，在“普通”画质下，光晕和边缘平滑效果占用的显卡少了很多，外观不变，所以打开 3D 时聊天和菜单反应更快。',
    hi: 'जब कोई फ़ाइल एजेंटों के बीच जाती थी या कोई इंटर्न आता था, तो 3D अपनी तस्वीर के हिस्से फिर से तैयार करता था और पूरा ऐप एक पल के लिए रुक जाता था। अब वह उन्हें दोबारा इस्तेमाल करता है। साथ ही, सामान्य क्वालिटी में चमक और चिकने किनारों वाले इफ़ेक्ट उसी रूप के साथ ग्राफ़िक्स कार्ड का काफ़ी कम इस्तेमाल करते हैं, इसलिए 3D खुला रहने पर भी चैट और मेनू बेहतर जवाब देते हैं।'
  },
  abrir: 'ajustes:general'
} satisfies PatchNote
