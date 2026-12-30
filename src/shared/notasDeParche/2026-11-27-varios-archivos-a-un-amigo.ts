import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-varios-archivos-a-un-amigo',
  fecha: '2026-11-27',
  tipo: 'mejora',
  titulo: {
    es: 'Manda varios archivos a un amigo de una vez',
    en: 'Send several files to a friend at once',
    pt: 'Envie vários arquivos a um amigo de uma vez',
    fr: 'Envoyez plusieurs fichiers à un ami d’un coup',
    zh: '一次给好友发送多个文件',
    hi: 'दोस्त को एक साथ कई फ़ाइलें भेजें'
  },
  texto: {
    es: 'En el chat de Amigos, el clip ahora deja elegir varios archivos a la vez (o pegarlos). Los ves todos junto al mensaje, puedes quitar los que no quieras y se mandan seguidos con un solo envío (hasta 10, de 100 MB cada uno). El texto va con el primero.',
    en: 'In the Friends chat, the paperclip now lets you pick several files at once (or paste them). You see them all next to the message, can remove the ones you don’t want, and they go out one after another with a single send (up to 10, 100 MB each). The text goes with the first.',
    pt: 'No chat de Amigos, o clipe agora permite escolher vários arquivos de uma vez (ou colá-los). Você os vê todos junto da mensagem, pode tirar os que não quiser e eles saem em sequência com um único envio (até 10, de 100 MB cada). O texto vai com o primeiro.',
    fr: 'Dans le chat Amis, le trombone permet maintenant de choisir plusieurs fichiers à la fois (ou de les coller). Vous les voyez tous à côté du message, pouvez retirer ceux dont vous ne voulez pas, et ils partent à la suite d’un seul envoi (jusqu’à 10, de 100 Mo chacun). Le texte accompagne le premier.',
    zh: '在“好友”聊天中，回形针现在可以一次选择多个文件（也可以粘贴）。它们会一起显示在输入框旁，可以去掉不想发的，点一次发送就会依次发出（最多 10 个，每个最大 100 MB）。文字会跟第一个文件一起发送。',
    hi: '«दोस्त» चैट में अब क्लिप से एक साथ कई फ़ाइलें चुन सकते हैं (या पेस्ट कर सकते हैं)। वे सब संदेश के पास दिखती हैं, जो नहीं चाहिए उन्हें हटा सकते हैं, और एक बार भेजने पर वे एक-एक करके चली जाती हैं (अधिकतम 10, हर एक 100 MB तक)। टेक्स्ट पहली फ़ाइल के साथ जाता है।'
  }
} satisfies PatchNote
