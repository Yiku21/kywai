import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-amigos-foto-en-grande',
  fecha: '2026-12-01',
  tipo: 'arreglo',
  titulo: {
    es: 'Amigos: las fotos se abren en grande dentro de kywai',
    en: 'Friends: photos open large inside kywai',
    pt: 'Amigos: as fotos abrem em tamanho grande dentro do kywai',
    fr: 'Amis : les photos s’ouvrent en grand dans kywai',
    zh: '好友：照片在 kywai 内放大查看',
    hi: 'मित्र: फ़ोटो kywai के अंदर ही बड़ी खुलती हैं'
  },
  texto: {
    es: 'Al pulsar una foto del chat se ve en grande en toda la ventana, con Descargar y Cerrar, en vez de abrir otra página. La tarjeta del archivo ya no se sale de la burbuja.',
    en: 'Tapping a photo in the chat shows it large across the whole window, with Download and Close, instead of opening another page. The file card no longer sticks out of the bubble.',
    pt: 'Ao tocar numa foto do chat, ela aparece grande na janela inteira, com Baixar e Fechar, em vez de abrir outra página. O cartão do arquivo não sai mais da bolha.',
    fr: 'Une photo du chat s’affiche en grand sur toute la fenêtre, avec Télécharger et Fermer, au lieu d’ouvrir une autre page. La carte du fichier ne dépasse plus de la bulle.',
    zh: '点击聊天中的照片，会在整个窗口中放大显示，并提供下载和关闭，而不是打开另一个页面。文件卡片也不再超出气泡。',
    hi: 'चैट की फ़ोटो दबाने पर वह दूसरा पेज खोलने के बजाय पूरी खिड़की में बड़ी दिखती है, डाउनलोड और बंद करने के बटन के साथ। फ़ाइल का कार्ड अब बबल से बाहर नहीं निकलता।'
  }
} satisfies PatchNote
