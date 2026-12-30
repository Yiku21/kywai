import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-20-entendi-solo-largas',
  fecha: '2026-12-20',
  tipo: 'arreglo',
  titulo: {
    es: 'El coordinador ya no empieza cada respuesta con «Entendí:» (solo en peticiones largas) y cuando dice que hay que mirar algo, un agente lo mira de verdad. Hablar con kywai con la voz propia ya no dice «ajá» como Nia.',
    en: 'The coordinator no longer starts every reply with “Entendí:” (only for long requests), and when it says something needs checking, an agent really checks it. Talking to kywai with its own voice no longer says “ajá” like Nia.',
    pt: 'O coordenador já não começa cada resposta com «Entendí:» (só em pedidos longos) e, quando diz que é preciso olhar algo, um agente olha de verdade. Falar com o kywai com a voz própria já não diz «ajá» como a Nia.',
    fr: 'Le coordinateur ne commence plus chaque réponse par « Entendí : » (seulement pour les longues demandes) et, quand il dit qu’il faut vérifier quelque chose, un agent le vérifie vraiment. Parler à kywai avec sa propre voix ne dit plus « ajá » comme Nia.',
    zh: '协调者不再在每条回复开头写“Entendí:”（只在长请求时写）；当它说需要查看某些内容时，会真的由代理去查看。用 kywai 自己的声音对话时，不会再像 Nia 那样说“嗯哼”。',
    hi: 'कोऑर्डिनेटर अब हर जवाब «Entendí:» से शुरू नहीं करता (सिर्फ़ लंबे अनुरोधों में), और जब कहता है कि कुछ देखना है, तो कोई एजेंट सच में उसे देखता है। kywai की अपनी आवाज़ में बात करते समय वह अब Nia की तरह «अहा» नहीं कहता।'
  }
} satisfies PatchNote
