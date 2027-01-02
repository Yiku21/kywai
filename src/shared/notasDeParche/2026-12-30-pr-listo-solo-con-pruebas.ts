import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-pr-listo-solo-con-pruebas',
  fecha: '2026-12-30',
  tipo: 'mejora',
  titulo: {
    es: 'kywai solo dice que un pull request está listo para fusionar si sus pruebas se ejecutaron y pasaron, y la segunda revisión la hace siempre otro agente.',
    en: 'kywai only says a pull request is ready to merge if its tests were run and passed, and the second review is always done by another agent.',
    pt: 'O kywai só diz que um pull request está pronto para merge se os testes foram executados e passaram, e a segunda revisão é sempre feita por outro agente.',
    fr: 'kywai ne dit qu’une pull request est prête à fusionner que si ses tests ont été exécutés et réussis, et la deuxième revue est toujours faite par un autre agent.',
    zh: '只有在测试已运行并通过时，kywai 才会说拉取请求可以合并；第二次审查始终由另一个智能体完成。',
    hi: 'kywai किसी pull request को मर्ज के लिए तैयार तभी बताता है जब उसके परीक्षण चलाए गए हों और पास हुए हों, और दूसरी समीक्षा हमेशा कोई दूसरा एजेंट करता है।'
  }
} satisfies PatchNote
