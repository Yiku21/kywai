import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-28-nia-no-piensa-en-voz-alta',
  fecha: '2026-12-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Nia ya no piensa en voz alta',
    en: 'Nia no longer thinks out loud',
    pt: 'A Nia não pensa mais em voz alta',
    fr: 'Nia ne réfléchit plus à voix haute',
    zh: 'Nia 不再把心里想的说出来',
    hi: 'Nia अब अपनी सोच बोलकर नहीं सुनाती'
  },
  texto: {
    es: 'A veces Nia contaba lo que iba a hacer («el usuario pidió…») antes de contestarte, y al colgar repetía la despedida. Ahora solo dice la respuesta, una vez.',
    en: 'Sometimes Nia described what she was about to do (“the user asked…”) before answering, and repeated her goodbye when hanging up. Now she only says the answer, once.',
    pt: 'Às vezes a Nia contava o que ia fazer («o usuário pediu…») antes de responder, e repetia a despedida ao desligar. Agora ela só diz a resposta, uma vez.',
    fr: 'Parfois, Nia racontait ce qu’elle allait faire (« l’utilisateur a demandé… ») avant de répondre, et répétait son au revoir en raccrochant. Maintenant, elle ne dit que la réponse, une seule fois.',
    zh: '以前 Nia 有时会先说出自己打算做什么（“用户要求……”）再回答，挂断时还会重复道别。现在她只说答案，而且只说一次。',
    hi: 'कभी-कभी Nia जवाब देने से पहले बताती थी कि वह क्या करने वाली है («यूज़र ने कहा…»), और कॉल काटते समय विदाई दोहराती थी। अब वह सिर्फ़ जवाब देती है, एक ही बार।'
  }
} satisfies PatchNote
