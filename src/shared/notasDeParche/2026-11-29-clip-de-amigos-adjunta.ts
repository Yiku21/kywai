import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-clip-de-amigos-adjunta',
  fecha: '2026-11-29',
  tipo: 'arreglo',
  titulo: {
    es: 'El clip del chat de Amigos vuelve a adjuntar archivos',
    en: 'The paperclip in the Friends chat attaches files again',
    pt: 'O clipe do chat de Amigos volta a anexar arquivos',
    fr: 'Le trombone du chat Amis joint de nouveau les fichiers',
    zh: '“好友”聊天里的回形针又能添加附件了',
    hi: 'मित्रों की चैट का क्लिप फिर से फ़ाइलें जोड़ता है'
  },
  texto: {
    es: 'Al elegir uno o varios archivos con el clip, no aparecía ninguno junto al mensaje y no había nada que enviar. Ahora salen como siempre, listos para quitarlos o mandarlos.',
    en: 'Picking one or more files with the paperclip showed nothing next to the message, so there was nothing to send. They now appear as usual, ready to remove or send.',
    pt: 'Ao escolher um ou vários arquivos com o clipe, nenhum aparecia junto da mensagem e não havia o que enviar. Agora aparecem como sempre, prontos para remover ou enviar.',
    fr: 'En choisissant un ou plusieurs fichiers avec le trombone, rien n’apparaissait à côté du message et il n’y avait rien à envoyer. Ils s’affichent de nouveau comme avant, prêts à être retirés ou envoyés.',
    zh: '用回形针选择一个或多个文件后，消息旁边什么也没出现，也就没有可发送的内容。现在它们会像以前一样显示出来，可以移除或发送。',
    hi: 'क्लिप से एक या कई फ़ाइलें चुनने पर संदेश के पास कुछ भी नहीं दिखता था और भेजने को कुछ नहीं बचता था। अब वे पहले की तरह दिखती हैं, हटाने या भेजने के लिए तैयार।'
  }
} satisfies PatchNote
