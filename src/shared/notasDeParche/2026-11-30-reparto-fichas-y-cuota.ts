import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-reparto-fichas-y-cuota',
  fecha: '2026-11-30',
  tipo: 'mejora',
  titulo: {
    es: 'Reparto más equilibrado entre tus agentes',
    en: 'More balanced work across your agents',
    pt: 'Divisão mais equilibrada entre os seus agentes',
    fr: 'Répartition plus équilibrée entre vos agents',
    zh: '更均衡地分配给你的代理',
    hi: 'आपके एजेंटों में काम का बेहतर संतुलन'
  },
  texto: {
    es: 'Las fichas ya no dicen que Claude es el mejor en casi todo, la cuota sin medir cuenta como suficiente y la consulta rápida mira primero al agente libre con más cuota.',
    en: 'Agent profiles no longer say Claude is the best at almost everything, an unmeasured quota counts as enough, and quick questions go first to the free agent with the most quota.',
    pt: 'As fichas já não dizem que o Claude é o melhor em quase tudo, a cota não medida conta como suficiente e a consulta rápida vai primeiro ao agente livre com mais cota.',
    fr: 'Les fiches ne disent plus que Claude est le meilleur en presque tout, un quota non mesuré compte comme suffisant, et les consultations rapides vont d’abord à l’agent libre qui a le plus de quota.',
    zh: '代理档案不再说 Claude 几乎什么都最强，未测量的配额视为足够，快速询问会先交给空闲且配额最多的代理。',
    hi: 'एजेंट प्रोफ़ाइल अब नहीं कहतीं कि Claude लगभग हर चीज़ में सबसे अच्छा है, जिसकी कोटा नहीं मापी जाती वह पर्याप्त माना जाता है, और त्वरित सवाल पहले सबसे ज़्यादा कोटा वाले खाली एजेंट के पास जाते हैं।'
  }
} satisfies PatchNote
