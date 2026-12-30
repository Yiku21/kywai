import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-archivo-encima-de-amigos',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Los archivos se abren limpios con Amigos abierto',
    en: 'Files open cleanly while Friends is open',
    pt: 'Os arquivos abrem limpos com Amigos aberto',
    fr: 'Les fichiers s’ouvrent proprement avec Amis ouvert',
    zh: '打开“好友”时，文件也能干净地打开',
    hi: 'दोस्त खुले होने पर भी फ़ाइलें साफ़ खुलती हैं'
  },
  texto: {
    es: 'Si tenías Amigos o Chats abierto a la derecha y abrías un archivo (un vídeo, un documento…), el visor y la lista de amigos se veían mezclados. Ahora el archivo se muestra solo, encima, y al cerrarlo vuelves a Amigos.',
    en: 'If you had Friends or Chats open on the right and opened a file (a video, a document…), the viewer and the friends list showed up mixed together. Now the file shows on its own, on top, and when you close it you are back in Friends.',
    pt: 'Se você tinha Amigos ou Chats aberto à direita e abria um arquivo (um vídeo, um documento…), o visor e a lista de amigos apareciam misturados. Agora o arquivo aparece sozinho, por cima, e ao fechá-lo você volta a Amigos.',
    fr: 'Si Amis ou Chats était ouvert à droite et que vous ouvriez un fichier (une vidéo, un document…), la visionneuse et la liste d’amis s’affichaient mélangées. Désormais le fichier s’affiche seul, au-dessus, et en le fermant vous revenez à Amis.',
    zh: '以前如果右侧开着“好友”或“聊天”，再打开文件（视频、文档等），查看器和好友列表会混在一起。现在文件会单独显示在最上层，关闭后回到“好友”。',
    hi: 'अगर दाईं ओर दोस्त या चैट खुले हों और आप कोई फ़ाइल (वीडियो, दस्तावेज़…) खोलते थे, तो व्यूअर और दोस्तों की सूची आपस में मिली दिखती थी। अब फ़ाइल अकेली, सबसे ऊपर दिखती है और बंद करने पर आप फिर दोस्तों में लौट आते हैं।'
  }
} satisfies PatchNote
