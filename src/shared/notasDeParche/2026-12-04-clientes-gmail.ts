import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-04-clientes-gmail',
  fecha: '2026-12-04',
  tipo: 'destacado',
  titulo: {
    es: 'Clientes nuevos: envía con tu Gmail y mira quién respondió',
    en: 'New clients: send with your Gmail and see who replied',
    pt: 'Clientes novos: envie com seu Gmail e veja quem respondeu',
    fr: 'Nouveaux clients : envoyez avec votre Gmail et voyez qui a répondu',
    zh: '新客户：用你的 Gmail 发送，并查看谁回复了',
    hi: 'नए ग्राहक: अपने Gmail से भेजें और देखें किसने जवाब दिया'
  },
  texto: {
    es: 'Si conectas tu Gmail en Ajustes → Conectores, kywai envía desde tu correo cada mensaje que apruebas, uno a uno, sin abrir nada más. Con «Mirar respuestas en Gmail» ves quién te contestó: pasa a «Respondieron» con su respuesta en la ficha, y quien dice «no» ya no recibe más mensajes.',
    en: 'If you connect your Gmail in Settings → Connectors, kywai sends each message you approve from your email, one by one, without opening anything else. With “Check replies in Gmail” you see who answered: they move to “Replied” with their reply on their card, and anyone who says “no” gets no more messages.',
    pt: 'Se você conectar seu Gmail em Configurações → Conectores, o kywai envia do seu e-mail cada mensagem que você aprova, uma por uma, sem abrir mais nada. Com «Ver respostas no Gmail» você vê quem respondeu: passa para «Responderam» com a resposta na ficha, e quem diz «não» não recebe mais mensagens.',
    fr: 'Si vous connectez votre Gmail dans Réglages → Connecteurs, kywai envoie depuis votre adresse chaque message que vous approuvez, un par un, sans rien ouvrir d’autre. Avec « Voir les réponses dans Gmail », vous voyez qui a répondu : il passe dans « Ont répondu » avec sa réponse dans sa fiche, et celui qui dit « non » ne reçoit plus de messages.',
    zh: '在 设置 → 连接器 中连接你的 Gmail 后，kywai 会用你的邮箱逐条发送你批准的消息，无需再打开别的应用。点「在 Gmail 中查看回复」即可看到谁回复了：对方会进入「已回复」，回复内容显示在卡片上；回答「不」的人不会再收到消息。',
    hi: 'सेटिंग्स → कनेक्टर में अपना Gmail जोड़ें, तो kywai आपके हर मंज़ूर संदेश को आपके ईमेल से एक-एक करके भेज देता है, कुछ और खोले बिना। «Gmail में जवाब देखें» से पता चलता है कि किसने जवाब दिया: वे जवाब के साथ «जवाब दिया» में चले जाते हैं, और जो «नहीं» कहे उसे आगे संदेश नहीं जाते।'
  }
} satisfies PatchNote
