import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-cristal-sin-panel-espacio',
  fecha: '2026-12-01',
  tipo: 'arreglo',
  titulo: {
    es: 'El cristal no se pierde al ocultar el espacio ni con Amigos, Colab o Música',
    en: 'Hiding the space panel no longer turns the interface solid',
    pt: 'Ao ocultar o espaço, a interface continua de vidro',
    fr: 'En masquant l’espace, l’interface reste en verre',
    zh: '隐藏空间面板后，界面仍保持玻璃质感',
    hi: 'स्पेस पैनल छिपाने पर भी इंटरफ़ेस काँच का रहता है'
  },
  texto: {
    es: 'Con la Interfaz «Vidrio líquido», al esconder el panel del espacio digital (los robots) el cristal se perdía y todo quedaba sólido, porque no había nada detrás que doblar. Ahora, mientras el panel está oculto, un fondo de ondas de cristal ocupa su sitio, con el color y la velocidad que elegiste, y la interfaz sigue siendo de cristal. Lo mismo con Amigos, kywai Colab y Música: llevan el fondo de ondas, y el 3D de los agentes solo se ve en la pestaña «Espacio».',
    en: 'With the «Liquid glass» interface, hiding the digital space panel (the robots) lost the glass and left everything solid, because there was nothing behind to bend. Now, while the panel is hidden, a glass wave background takes its place, with the color and speed you chose, and the interface stays glass. Same for Friends, kywai Colab and Music: they get the wave background, and the 3D of the agents shows only on the «Space» tab.',
    pt: 'Com a Interface «Vidro líquido», ao esconder o painel do espaço digital (os robôs) o vidro se perdia e tudo ficava sólido, porque não havia nada atrás para dobrar. Agora, enquanto o painel está oculto, um fundo de ondas de vidro ocupa o lugar, com a cor e a velocidade que você escolheu, e a interface continua de vidro. O mesmo com Amigos, kywai Colab e Música: ficam com o fundo de ondas, e o 3D dos agentes só aparece na aba «Espaço».',
    fr: 'Avec l’interface « Verre liquide », masquer le panneau de l’espace numérique (les robots) faisait perdre le verre et tout devenait plein, faute de quoi que ce soit derrière à déformer. Désormais, tant que le panneau est masqué, un fond d’ondes de verre prend sa place, avec la couleur et la vitesse choisies, et l’interface reste en verre. Idem pour Amis, kywai Colab et Musique : ils ont le fond d’ondes, et la 3D des agents ne s’affiche que dans l’onglet « Espace ».',
    zh: '使用「液态玻璃」界面时，隐藏数字空间面板（机器人）会让玻璃效果消失、整个界面变成实心，因为后面没有东西可折射。现在面板隐藏期间，会由玻璃波浪背景（使用你选的颜色和速度）顶替，界面仍保持玻璃质感。好友、kywai Colab 和音乐也一样使用波浪背景，智能体的 3D 只在「空间」标签页显示。',
    hi: '«तरल काँच» इंटरफ़ेस में डिजिटल स्पेस पैनल (रोबोट) छिपाने पर काँच चला जाता था और सब कुछ ठोस हो जाता था, क्योंकि पीछे मोड़ने के लिए कुछ नहीं था। अब पैनल छिपा होने पर काँच की लहरों की पृष्ठभूमि उसकी जगह ले लेती है, आपके चुने रंग और गति के साथ, और इंटरफ़ेस काँच का बना रहता है। दोस्त, kywai Colab और संगीत में भी यही लहरों की पृष्ठभूमि रहती है; एजेंटों का 3D केवल «स्पेस» टैब में दिखता है।'
  }
} satisfies PatchNote
