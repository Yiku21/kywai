import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-recuerda-la-conversacion',
  fecha: '2026-12-24',
  tipo: 'destacado',
  titulo: {
    es: 'kywai recuerda lo que hablasteis',
    en: 'kywai remembers what you talked about',
    pt: 'O kywai lembra o que vocês conversaram',
    fr: 'kywai se souvient de ce que vous vous êtes dit',
    zh: 'kywai 会记住你们聊过的内容',
    hi: 'kywai को याद रहता है कि क्या बात हुई थी',
  },
  texto: {
    es: 'Si pides algo relacionado con lo de antes, quien coordina ya sabe qué se habló y qué se hizo, también dentro de los hilos del chat, aunque estén resueltos. También tiene en cuenta los archivos que mandaste y el final de las respuestas largas.',
    en: 'If you ask for something related to what came before, your coordinator already knows what was said and done, including inside the chat’s threads, even resolved ones. It also takes into account the files you sent and the end of long replies.',
    pt: 'Se você pede algo relacionado com o de antes, quem coordena já sabe o que foi dito e feito, também dentro dos fios do chat, mesmo os resolvidos. Também leva em conta os arquivos que você enviou e o final das respostas longas.',
    fr: 'Si tu demandes quelque chose en rapport avec ce qui précède, ton coordinateur sait déjà ce qui a été dit et fait, y compris dans les fils du chat, même résolus. Il tient aussi compte des fichiers envoyés et de la fin des longues réponses.',
    zh: '当你提出与之前相关的请求时，协调者已经知道聊过什么、做过什么，包括聊天的各个话题串，即使已标记为解决。它也会考虑你发送的文件以及长回复的结尾部分。',
    hi: 'अगर आप पहले की बात से जुड़ा कुछ माँगते हैं, तो समन्वयक पहले से जानता है कि क्या कहा और किया गया था, चैट के थ्रेड के अंदर भी, चाहे वे सुलझ चुके हों। वह आपकी भेजी फ़ाइलों और लंबे जवाबों के अंतिम हिस्से का भी ध्यान रखता है।',
  },
} satisfies PatchNote
