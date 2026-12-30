import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-el-orquestador-lee-siempre',
  fecha: '2026-12-24',
  tipo: 'mejora',
  titulo: {
    es: 'Quien coordina lee siempre cada mensaje',
    en: 'Your coordinator always reads every message',
    pt: 'Quem coordena sempre lê cada mensagem',
    fr: 'Ton coordinateur lit toujours chaque message',
    zh: '协调者始终会阅读每条消息',
    hi: 'समन्वयक हमेशा हर संदेश पढ़ता है',
  },
  texto: {
    es: 'Ya no es un ajuste: para todos, el agente que coordina lee cada mensaje entero y decide él qué hacer, sin que kywai lo filtre antes por palabras. Cada persona habla a su manera, y así se entiende igual.',
    en: 'It is no longer a setting: for everyone, the coordinating agent reads each whole message and decides what to do, without kywai filtering it by words first. Everyone talks their own way, and this way they are understood all the same.',
    pt: 'Já não é um ajuste: para todos, o agente que coordena lê cada mensagem inteira e decide o que fazer, sem que o kywai a filtre antes por palavras. Cada pessoa fala do seu jeito, e assim é entendida do mesmo modo.',
    fr: 'Ce n’est plus un réglage : pour tout le monde, l’agent qui coordonne lit chaque message en entier et décide quoi faire, sans que kywai le filtre d’abord par mots. Chacun parle à sa façon, et chacun est compris de la même manière.',
    zh: '这不再是一个设置：对所有人来说，协调的智能体都会完整阅读每条消息并自行决定怎么做，kywai 不会先按关键词过滤。每个人说话方式不同，这样都能被同样理解。',
    hi: 'अब यह कोई सेटिंग नहीं है: सबके लिए, समन्वय करने वाला एजेंट हर पूरा संदेश पढ़ता है और खुद तय करता है कि क्या करना है, kywai पहले शब्दों से उसे नहीं छानता। हर व्यक्ति अपने तरीके से बोलता है, और इस तरह सबको एक जैसा समझा जाता है।',
  },
} satisfies PatchNote
