import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-22-dictado-en-directo',
  fecha: '2026-12-22',
  tipo: 'destacado',
  titulo: {
    es: 'Dicta y míralo escribirse',
    en: 'Dictate and watch it being typed',
    pt: 'Dite e veja o texto aparecer',
    fr: 'Dictez et regardez le texte s’écrire',
    zh: '边说边看文字出现',
    hi: 'बोलिए और लिखते हुए देखिए'
  },
  texto: {
    es: 'El micrófono del chat ya no graba una nota de voz: ahora escribe en directo lo que dices. Lo revisas mientras hablas y, al acabar, lo corriges o le das a Enviar sin tocar nada más.',
    en: 'The chat microphone no longer records a voice note: it now types what you say, live. Check it as you speak and, when you finish, fix it or just press Send.',
    pt: 'O microfone do chat já não grava uma nota de voz: agora escreve ao vivo o que você diz. Confira enquanto fala e, ao terminar, corrija ou simplesmente envie.',
    fr: 'Le micro du chat n’enregistre plus de note vocale : il écrit en direct ce que vous dites. Relisez pendant que vous parlez puis, à la fin, corrigez ou envoyez directement.',
    zh: '聊天里的麦克风不再录制语音笔记，而是实时写出你说的话。边说边检查，说完后可以修改，或直接发送。',
    hi: 'चैट का माइक्रोफ़ोन अब वॉइस नोट रिकॉर्ड नहीं करता: आप जो बोलते हैं उसे साथ-साथ लिखता है। बोलते हुए जाँचें और अंत में सुधारें या सीधे भेज दें।'
  }
} satisfies PatchNote
