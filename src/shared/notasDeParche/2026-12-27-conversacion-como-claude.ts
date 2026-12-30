import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-conversacion-como-claude',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Un chat más limpio: cada hilo sale una vez y kywai te contesta en tu idioma',
    en: 'A cleaner chat: each thread shows up once and kywai answers in your language',
    pt: 'Um chat mais limpo: cada thread aparece uma vez e o kywai responde no seu idioma',
    fr: 'Un chat plus clair : chaque fil apparaît une fois et kywai te répond dans ta langue',
    zh: '更清爽的聊天：每个线程只出现一次，kywai 用你的语言回答',
    hi: 'साफ़ चैट: हर थ्रेड एक बार दिखता है और kywai आपकी भाषा में जवाब देता है'
  },
  texto: {
    es: 'La tarjeta de un hilo sale una sola vez en el chat principal y su estado cambia ahí mismo, sin repetir tu mensaje. Cuando un hilo termina, falla o te necesita, quien coordina te lo cuenta con sus palabras en el chat principal, con un enlace para abrirlo. Dentro del hilo ya no salen el nombre técnico de la rama ni la caja con el encargo, y los botones de cambios aparecen al abrir la línea de archivos. Y kywai contesta en el idioma en que le escribes, aunque la app esté en otro.',
    en: 'A thread’s card shows up only once in the main chat and its status updates right there, without repeating your message. When a thread finishes, fails or needs you, the coordinator tells you in its own words in the main chat, with a link to open it. Inside the thread, the technical branch name and the brief box are gone, and the change buttons appear when you open the files line. And kywai answers in the language you write in, even if the app is set to another one.',
    pt: 'O cartão de um thread aparece uma única vez no chat principal e o status muda ali mesmo, sem repetir sua mensagem. Quando um thread termina, falha ou precisa de você, quem coordena conta com as próprias palavras no chat principal, com um link para abri-lo. Dentro do thread não aparecem mais o nome técnico do branch nem a caixa com o pedido, e os botões de mudanças aparecem ao abrir a linha de arquivos. E o kywai responde no idioma em que você escreve, mesmo que o app esteja em outro.',
    fr: 'La carte d’un fil n’apparaît qu’une fois dans le chat principal et son état change au même endroit, sans répéter ton message. Quand un fil se termine, échoue ou a besoin de toi, le coordinateur te le dit avec ses mots dans le chat principal, avec un lien pour l’ouvrir. Dans le fil, le nom technique de la branche et l’encadré de la demande disparaissent, et les boutons de modifications apparaissent en ouvrant la ligne des fichiers. Et kywai répond dans la langue dans laquelle tu écris, même si l’app est dans une autre.',
    zh: '线程卡片在主聊天中只出现一次，状态就在那里更新，不再重复你的消息。线程完成、失败或需要你时，协调者会在主聊天中用自己的话告诉你，并附上打开它的链接。线程里不再显示分支的技术名称和任务框，打开文件那一行时才会出现修改按钮。kywai 会用你写的语言回答，即使应用设置的是另一种语言。',
    hi: 'मुख्य चैट में किसी थ्रेड का कार्ड सिर्फ़ एक बार दिखता है और उसकी स्थिति वहीं बदलती है, आपका संदेश दोहराए बिना। जब कोई थ्रेड पूरा होता है, विफल होता है या उसे आपकी ज़रूरत होती है, तो समन्वयक मुख्य चैट में अपने शब्दों में बताता है, उसे खोलने के लिंक के साथ। थ्रेड के अंदर ब्रांच का तकनीकी नाम और काम वाला बॉक्स अब नहीं दिखते, और बदलाव के बटन फ़ाइलों वाली पंक्ति खोलने पर दिखते हैं। और kywai उसी भाषा में जवाब देता है जिसमें आप लिखते हैं, भले ही ऐप दूसरी भाषा में हो।'
  }
} satisfies PatchNote
