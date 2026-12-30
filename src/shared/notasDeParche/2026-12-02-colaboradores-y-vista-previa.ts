import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-02-colaboradores-y-vista-previa',
  fecha: '2026-12-02',
  tipo: 'destacado',
  titulo: {
    es: 'Amigos ahora se llama Colaboradores, y sus archivos se ven sin descargarlos',
    en: 'Friends is now called Collaborators, and its files open without downloading',
    pt: 'Amigos agora se chama Colaboradores, e os arquivos abrem sem baixar',
    fr: 'Amis s’appelle maintenant Collaborateurs, et ses fichiers s’ouvrent sans les télécharger',
    zh: '“好友”改名为“协作者”，聊天里的文件无需下载即可查看',
    hi: 'दोस्त का नाम अब सहयोगी है, और इसकी फ़ाइलें डाउनलोड किए बिना खुलती हैं'
  },
  texto: {
    es: 'El panel de Amigos pasa a llamarse Colaboradores en toda la app y en Mi cuenta. En su chat, pulsar un archivo enviado ya no abre «Guardar como»: se ve dentro de kywai (Markdown, texto, PDF, vídeo, hojas, Word, fotos…), y la flecha de la tarjeta es la que lo descarga. Además, al adjuntar un archivo de nombre largo ya no tapa el micrófono ni el botón de enviar.',
    en: 'The Friends panel is now called Collaborators across the app and My account. In its chat, clicking a sent file no longer opens “Save as”: it opens inside kywai (Markdown, text, PDF, video, sheets, Word, photos…), and the arrow on the card is what downloads it. Also, attaching a file with a long name no longer covers the microphone or the send button.',
    pt: 'O painel Amigos passa a se chamar Colaboradores em todo o app e em Minha conta. No chat, tocar em um arquivo enviado já não abre «Salvar como»: ele abre dentro do kywai (Markdown, texto, PDF, vídeo, planilhas, Word, fotos…), e a seta do cartão é que baixa. Além disso, anexar um arquivo de nome longo já não cobre o microfone nem o botão de enviar.',
    fr: 'Le panneau Amis s’appelle maintenant Collaborateurs dans toute l’app et dans Mon compte. Dans sa discussion, cliquer sur un fichier envoyé n’ouvre plus « Enregistrer sous » : il s’ouvre dans kywai (Markdown, texte, PDF, vidéo, tableurs, Word, photos…), et c’est la flèche de la carte qui le télécharge. De plus, un fichier joint au nom long ne cache plus le micro ni le bouton d’envoi.',
    zh: '“好友”面板在整个应用和“我的账户”中改名为“协作者”。在聊天里点击已发送的文件，不再弹出“另存为”，而是直接在 kywai 里查看（Markdown、文本、PDF、视频、表格、Word、图片等），卡片上的箭头才是下载。另外，附加长文件名的文件时，不会再挡住麦克风和发送按钮。',
    hi: 'दोस्त पैनल का नाम अब पूरे ऐप और मेरा खाता में सहयोगी है। इसकी चैट में भेजी गई फ़ाइल पर क्लिक करने से अब «इस रूप में सहेजें» नहीं खुलता: वह kywai के अंदर ही खुलती है (Markdown, टेक्स्ट, PDF, वीडियो, शीट, Word, फ़ोटो…), और कार्ड का तीर उसे डाउनलोड करता है। साथ ही, लंबे नाम वाली फ़ाइल जोड़ने पर अब वह माइक्रोफ़ोन और भेजें बटन को नहीं ढकती।'
  }
} satisfies PatchNote
