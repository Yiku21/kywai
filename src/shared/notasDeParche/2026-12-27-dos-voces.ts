import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-dos-voces',
  fecha: '2026-12-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Nia ya no confunde a dos personas',
    en: 'Nia no longer mixes up two people',
    pt: 'A Nia não confunde mais duas pessoas',
    fr: 'Nia ne confond plus deux personnes',
    zh: 'Nia 不再把两个人当成同一个人',
    hi: 'Nia अब दो लोगों को एक नहीं समझती'
  },
  texto: {
    es: 'Nota que ha cambiado quien habla aunque no le hayas enseñado ninguna voz, también con frases cortas. Le pregunta su nombre a la persona nueva y, si quiere, aprende su voz con lo que ya ha dicho.',
    en: 'She notices when someone else is talking even if you haven’t taught her any voice, and with short phrases too. She asks the new person’s name and, if they agree, learns their voice from what they’ve already said.',
    pt: 'Ela percebe quando outra pessoa fala mesmo que você não tenha ensinado nenhuma voz, também em frases curtas. Pergunta o nome da pessoa nova e, se ela quiser, aprende a voz com o que já foi dito.',
    fr: 'Elle remarque que quelqu’un d’autre parle même si tu ne lui as appris aucune voix, y compris sur des phrases courtes. Elle demande son nom à la nouvelle personne et, si elle est d’accord, apprend sa voix avec ce qu’elle a déjà dit.',
    zh: '即使你没有教过她任何声音，她也能察觉说话的人变了，短句也可以。她会询问新说话人的名字，对方同意后，就用已经说过的话记住声音。',
    hi: 'कोई और बोले तो वह पहचान लेती है, चाहे आपने उसे कोई आवाज़ न सिखाई हो, छोटे वाक्यों में भी। वह नए व्यक्ति का नाम पूछती है और उसकी सहमति हो तो कही जा चुकी बातों से उसकी आवाज़ सीख लेती है।'
  }
} satisfies PatchNote
