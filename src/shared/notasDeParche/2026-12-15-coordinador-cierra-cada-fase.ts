import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-coordinador-cierra-cada-fase',
  fecha: '2026-12-15',
  tipo: 'arreglo',
  titulo: {
    es: 'Quien coordina avisa al terminar cada fase, aunque la haya hecho un solo agente: dice qué quedó hecho, cuál es la siguiente fase y te pregunta si sigue. Y si preguntas por ese trabajo, te contesta él y no el Agente kywai.',
    en: 'The coordinator now speaks up when each phase ends, even if a single agent did it: it says what was done, what the next phase is, and asks whether to continue. And if you ask about that work, it answers instead of the kywai Agent.',
    pt: 'Quem coordena avisa ao terminar cada fase, mesmo que um só agente a tenha feito: diz o que ficou pronto, qual é a próxima fase e pergunta se continua. E se você perguntar sobre esse trabalho, quem responde é ele e não o Agente kywai.',
    fr: 'Le coordinateur prévient à la fin de chaque phase, même si un seul agent l’a faite : il dit ce qui est fait, quelle est la phase suivante et vous demande s’il continue. Et si vous posez une question sur ce travail, c’est lui qui répond, pas l’Agent kywai.',
    zh: '协调者会在每个阶段结束时告诉你，即使只由一个智能体完成：说明完成了什么、下一阶段是什么，并问你是否继续。你询问这项工作时，也由它回答，而不是 kywai 智能体。',
    hi: 'समन्वयक अब हर चरण खत्म होने पर बताता है, भले ही उसे एक ही एजेंट ने किया हो: क्या हुआ, अगला चरण क्या है, और पूछता है कि आगे बढ़े या नहीं। और उस काम के बारे में पूछने पर जवाब वही देता है, kywai एजेंट नहीं।'
  }
} satisfies PatchNote
