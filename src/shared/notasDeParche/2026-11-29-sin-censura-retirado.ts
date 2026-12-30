import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-sin-censura-retirado',
  fecha: '2026-11-29',
  tipo: 'mejora',
  titulo: {
    es: 'Se retira el Agente sin censura',
    en: 'The Uncensored agent is retired',
    pt: 'O Agente sem censura foi retirado',
    fr: 'L’Agent sans censure est retiré',
    zh: '无审查智能体已下线',
    hi: 'बिना सेंसर वाला एजेंट हटा दिया गया'
  },
  texto: {
    es: 'El Agente sin censura, que solo tenían las cuentas de administración, ya no existe: lo usaban muy pocas personas y costaba más de lo que aportaba. Si lo tenías en tu equipo, desaparece solo al actualizar; el resto de tus agentes y tus créditos no cambian.',
    en: 'The Uncensored agent, which only admin accounts had, is gone: very few people used it and it cost more than it gave back. If you had it on your team, it disappears by itself when you update; the rest of your agents and your credits are unchanged.',
    pt: 'O Agente sem censura, que só as contas de administração tinham, deixou de existir: muito poucas pessoas o usavam e custava mais do que dava. Se você o tinha na sua equipe, ele some sozinho ao atualizar; o resto dos seus agentes e seus créditos não mudam.',
    fr: 'L’Agent sans censure, que seuls les comptes d’administration avaient, n’existe plus : très peu de personnes l’utilisaient et il coûtait plus qu’il ne rapportait. Si vous l’aviez dans votre équipe, il disparaît tout seul à la mise à jour ; le reste de vos agents et vos crédits ne changent pas.',
    zh: '仅管理员账号拥有的无审查智能体已不复存在：用的人很少，成本高于收益。如果你的团队里有它，更新后会自动消失；其他智能体和你的积分都不会变。',
    hi: 'बिना सेंसर वाला एजेंट, जो सिर्फ़ एडमिन खातों के पास था, अब नहीं रहा: इसे बहुत कम लोग इस्तेमाल करते थे और यह कमाई से ज़्यादा खर्च कराता था। अगर यह आपकी टीम में था, तो अपडेट करने पर अपने आप हट जाएगा; आपके बाकी एजेंट और क्रेडिट वैसे ही रहेंगे।'
  }
} satisfies PatchNote
