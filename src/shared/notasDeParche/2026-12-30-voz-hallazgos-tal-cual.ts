import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-voz-hallazgos-tal-cual',
  fecha: '2026-12-30',
  tipo: 'arreglo',
  titulo: {
    es: 'Al hablar con kywai, los fallos de una revisión se leen del informe tal cual y el estado del equipo se mira cada vez que preguntas.',
    en: 'When you talk to kywai, review findings are read from the report exactly as written and the team status is checked every time you ask.',
    pt: 'Ao falar com o kywai, as falhas de uma revisão são lidas do relatório tal como estão e o estado da equipa é verificado sempre que pergunta.',
    fr: 'Quand vous parlez à kywai, les problèmes d’une revue sont lus tels quels dans le rapport et l’état de l’équipe est vérifié à chaque question.',
    zh: '与 kywai 通话时，审查发现会按报告原文读出，并且每次询问都会查看团队的最新状态。',
    hi: 'kywai से बात करते समय समीक्षा की कमियाँ रिपोर्ट से ज्यों की त्यों पढ़ी जाती हैं और हर बार पूछने पर टीम की स्थिति देखी जाती है।'
  }
} satisfies PatchNote
