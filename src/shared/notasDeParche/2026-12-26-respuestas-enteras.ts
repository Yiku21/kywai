import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-26-respuestas-enteras',
  fecha: '2026-12-26',
  tipo: 'arreglo',
  titulo: {
    es: 'Las respuestas largas llegan enteras',
    en: 'Long answers arrive in full',
    pt: 'As respostas longas chegam inteiras',
    fr: 'Les longues réponses arrivent en entier',
    zh: '长回复会完整送达',
    hi: 'लंबे जवाब पूरे पहुँचते हैं'
  },
  texto: {
    es: 'Lo que entrega un agente se guarda, se enseña y pasa al siguiente sin cortes; si algo no cabe, kywai dice cuánto falta. Además, «archivos cambiados» ya no cuenta tus chats, el anuncio del equipo coincide con quien trabaja de verdad, no salen dos respuestas finales seguidas y un mensaje terminado no se vuelve a escribir al volver a su chat.',
    en: 'What an agent delivers is saved, shown and handed to the next one without cuts; if something does not fit, kywai says how much is missing. Also, “files changed” no longer counts your chats, the team announcement matches who really works, you no longer get two final answers in a row, and a finished message is not typed out again when you return to its chat.',
    pt: 'O que um agente entrega é guardado, mostrado e passado ao seguinte sem cortes; se algo não couber, o kywai diz quanto falta. Além disso, «arquivos alterados» já não conta seus chats, o anúncio da equipe corresponde a quem trabalha de verdade, não aparecem duas respostas finais seguidas e uma mensagem terminada não é escrita de novo ao voltar ao chat.',
    fr: 'Ce qu’un agent livre est enregistré, affiché et transmis au suivant sans coupure ; si quelque chose ne rentre pas, kywai dit combien il manque. De plus, « fichiers modifiés » ne compte plus tes chats, l’annonce de l’équipe correspond à qui travaille vraiment, tu ne reçois plus deux réponses finales de suite et un message terminé ne se réécrit pas quand tu reviens dans son chat.',
    zh: '智能体交付的内容会完整保存、显示并传给下一个智能体；如果放不下，kywai 会说明缺少多少。此外，“已更改的文件”不再计入你的聊天，团队公告与实际工作的智能体一致，不会连续出现两个最终回复，返回聊天时已完成的消息也不会重新逐字显示。',
    hi: 'एजेंट जो देता है वह बिना कटे सहेजा, दिखाया और अगले एजेंट को दिया जाता है; कुछ न समाए तो kywai बताता है कि कितना छूटा। साथ ही, «बदली गई फ़ाइलें» में अब आपकी चैट नहीं गिनी जातीं, टीम की घोषणा असल में काम करने वालों से मेल खाती है, लगातार दो अंतिम जवाब नहीं आते और चैट पर लौटने पर पूरा हो चुका संदेश दोबारा नहीं लिखा जाता।'
  }
} satisfies PatchNote
