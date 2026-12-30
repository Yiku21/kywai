import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-18-pocket-no-corta-respuestas-largas',
  fecha: '2026-12-18',
  tipo: 'arreglo',
  solo: 'nube',
  titulo: {
    es: 'kywai pocket ya no se calla a mitad de una respuesta larga',
    en: 'kywai pocket no longer stops in the middle of a long answer',
    pt: 'O kywai pocket não para mais no meio de uma resposta longa',
    fr: 'kywai pocket ne s’arrête plus au milieu d’une longue réponse',
    zh: 'kywai pocket 不会再在长回答中途停下',
    hi: 'kywai pocket अब लंबे जवाब के बीच में चुप नहीं होता'
  },
  texto: {
    es: 'Al leerte varios correos o contarte algo largo, el pocket colgaba a los 20 segundos como si no hablaras. Ahora espera a terminar de hablar.',
    en: 'When reading you several emails or telling you something long, the pocket hung up after 20 seconds as if you weren’t talking. Now it waits until it has finished speaking.',
    pt: 'Ao ler vários e-mails ou contar algo longo, o pocket desligava aos 20 segundos como se você não estivesse falando. Agora espera terminar de falar.',
    fr: 'En vous lisant plusieurs e-mails ou en racontant quelque chose de long, le pocket raccrochait au bout de 20 secondes comme si vous ne parliez pas. Il attend maintenant d’avoir fini de parler.',
    zh: '读多封邮件或讲较长内容时，pocket 会在 20 秒后像你没说话一样挂断。现在它会等自己说完。',
    hi: 'कई ईमेल पढ़ते या कोई लंबी बात बताते समय pocket 20 सेकंड बाद ऐसे कॉल काट देता था जैसे आप बोल नहीं रहे। अब यह अपनी बात पूरी होने तक रुकता है।'
  }
} satisfies PatchNote
