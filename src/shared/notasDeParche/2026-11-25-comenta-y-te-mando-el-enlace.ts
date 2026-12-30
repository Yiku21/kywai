import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-25-comenta-y-te-mando-el-enlace',
  fecha: '2026-11-25',
  tipo: 'destacado',
  titulo: {
    es: '«Comenta la palabra y te mando el enlace» en Instagram',
    en: '“Comment the word and I’ll send you the link” on Instagram',
    pt: '“Comente a palavra e eu te mando o link” no Instagram',
    fr: '« Commente le mot et je t’envoie le lien » sur Instagram',
    zh: 'Instagram 上的“评论关键词，我把链接发给你”',
    hi: 'Instagram पर “शब्द कमेंट करो, मैं लिंक भेजूँगा”'
  },
  texto: {
    es: 'Escribe «/instagram palabra KYWAI https://tu-enlace» y, a quien comente esa palabra en tus publicaciones, kywai le manda el enlace por privado, una vez por comentario. «/instagram palabra» dice cuántos lleva y «/instagram palabra quitar» lo apaga. Necesita la cuenta conectada con el token de Meta.',
    en: 'Type “/instagram palabra KYWAI https://your-link” and kywai sends the link by direct message to anyone who comments that word on your posts, once per comment. “/instagram palabra” shows how many it has sent and “/instagram palabra quitar” turns it off. It needs the account connected with a Meta token.',
    pt: 'Escreva “/instagram palabra KYWAI https://seu-link” e o kywai envia o link por mensagem privada a quem comentar essa palavra nas suas publicações, uma vez por comentário. “/instagram palabra” mostra quantos já enviou e “/instagram palabra quitar” desliga. Precisa da conta conectada com o token da Meta.',
    fr: 'Écris « /instagram palabra KYWAI https://ton-lien » et kywai envoie le lien en message privé à toute personne qui commente ce mot sous tes publications, une fois par commentaire. « /instagram palabra » indique combien il en a envoyé et « /instagram palabra quitar » le désactive. Il faut le compte connecté avec un jeton Meta.',
    zh: '输入“/instagram palabra KYWAI https://你的链接”，凡是在你的帖子下评论这个词的人，kywai 都会私信发送链接，每条评论一次。“/instagram palabra”显示已发送数量，“/instagram palabra quitar”可关闭。需要用 Meta 令牌连接账号。',
    hi: '“/instagram palabra KYWAI https://आपका-लिंक” लिखें, और जो भी आपकी पोस्ट पर वह शब्द कमेंट करेगा, kywai उसे लिंक निजी संदेश में भेजेगा, हर कमेंट पर एक बार। “/instagram palabra” बताता है कितने भेजे और “/instagram palabra quitar” इसे बंद करता है। इसके लिए खाता Meta टोकन से जुड़ा होना चाहिए।'
  }
} satisfies PatchNote
