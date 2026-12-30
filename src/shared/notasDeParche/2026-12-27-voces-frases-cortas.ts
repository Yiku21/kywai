import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-voces-frases-cortas',
  fecha: '2026-12-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Nia reconoce mejor las frases cortas',
    en: 'Nia recognises short phrases better',
    pt: 'A Nia reconhece melhor as frases curtas',
    fr: 'Nia reconnaît mieux les phrases courtes',
    zh: 'Nia 更能听出短句是谁说的',
    hi: 'Nia छोटे वाक्यों में बोलने वाले को बेहतर पहचानती है'
  },
  texto: {
    es: 'Si sueltas el botón muy pronto, Nia termina de mirar quién ha hablado antes de contestar. Y cuando alguien le enseña su voz, lo que dijo antes en esa charla también queda a su nombre.',
    en: 'If you release the button very quickly, Nia finishes checking who spoke before she answers. And when someone teaches her their voice, what they said earlier in that chat is also credited to them.',
    pt: 'Se você soltar o botão muito cedo, a Nia termina de verificar quem falou antes de responder. E quando alguém ensina a própria voz, o que disse antes nessa conversa também fica no nome dessa pessoa.',
    fr: 'Si tu relâches le bouton très vite, Nia finit de vérifier qui a parlé avant de répondre. Et quand quelqu’un lui apprend sa voix, ce qu’il a dit plus tôt dans la conversation est aussi mis à son nom.',
    zh: '如果你很快松开按钮，Nia 会先确认是谁在说话再回答。有人教会她自己的声音后，这次聊天中此人之前说过的话也会记在其名下。',
    hi: 'अगर आप बटन बहुत जल्दी छोड़ दें, तो Nia जवाब देने से पहले जाँच लेती है कि कौन बोला। और जब कोई उसे अपनी आवाज़ सिखाता है, तो उस बातचीत में उसकी पहले कही बातें भी उसी के नाम हो जाती हैं।'
  }
} satisfies PatchNote
