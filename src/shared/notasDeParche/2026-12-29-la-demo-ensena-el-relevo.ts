import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-la-demo-ensena-el-relevo',
  fecha: '2026-12-29',
  tipo: 'mejora',
  titulo: {
    es: 'El modo demo enseña cómo otro agente sigue el trabajo cuando uno se queda sin cuota, y cómo se revisa antes de entregarlo',
    en: 'Demo mode now shows how another agent carries on when one runs out of quota, and how the work is reviewed before delivery',
    pt: 'O modo demo mostra como outro agente continua o trabalho quando um fica sem cota e como tudo é revisado antes da entrega',
    fr: 'Le mode démo montre comment un autre agent prend la suite quand le quota est épuisé, et comment le travail est vérifié avant la livraison',
    zh: '演示模式现在会展示：某个智能体额度用完时由另一个接着做，并在交付前进行审查',
    hi: 'डेमो मोड अब दिखाता है कि किसी एजेंट का कोटा ख़त्म होने पर दूसरा काम कैसे जारी रखता है, और सौंपने से पहले काम की जाँच कैसे होती है'
  }
} satisfies PatchNote
