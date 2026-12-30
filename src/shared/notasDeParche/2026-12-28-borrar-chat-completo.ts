import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-28-borrar-chat-completo',
  fecha: '2026-12-28',
  tipo: 'mejora',
  titulo: {
    es: 'Al borrar un chat se borra también lo que entregó, y un chat nuevo ya no recibe los archivos de otros',
    en: 'Deleting a chat also deletes what it delivered, and a new chat no longer receives files from others',
    pt: 'Excluir um chat também exclui o que ele entregou, e um chat novo já não recebe os arquivos de outros',
    fr: 'Supprimer un chat supprime aussi ce qu’il a livré, et un nouveau chat ne reçoit plus les fichiers des autres',
    zh: '删除聊天时会一并删除它交付的内容，新聊天也不再收到其他聊天的文件',
    hi: 'चैट मिटाने पर उसका दिया सब कुछ भी मिटता है, और नई चैट को दूसरी चैट की फ़ाइलें नहीं मिलतीं'
  },
  texto: {
    es: 'Los archivos van a la Papelera. No se toca tu propio código ni lo que otro chat también usa.',
    en: 'Files go to the Trash. Your own code and anything another chat also uses are left alone.',
    pt: 'Os arquivos vão para a Lixeira. O seu próprio código e o que outro chat também usa não são tocados.',
    fr: 'Les fichiers vont à la corbeille. Votre propre code et ce qu’un autre chat utilise aussi restent en place.',
    zh: '文件会移到回收站。你自己的代码以及其他聊天也在使用的内容不会受影响。',
    hi: 'फ़ाइलें ट्रैश में जाती हैं। आपका अपना कोड और जो दूसरी चैट भी इस्तेमाल करती है, उसे नहीं छुआ जाता।'
  }
} satisfies PatchNote
