import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-permitir-siempre-tras-leer-de-fuera',
  fecha: '2026-12-30',
  tipo: 'mejora',
  titulo: {
    es: 'Si un agente lee una web o un correo, kywai te confirma una vez más lo que ya habías permitido «siempre», solo cuando pueda hacer daño o sacar datos.',
    en: 'After an agent reads a web page or an email, kywai confirms once more what you had “always” allowed, only when it could do harm or leak data.',
    pt: 'Depois que um agente lê uma página ou um e-mail, o kywai confirma mais uma vez o que você já tinha permitido «sempre», só quando pode causar danos ou expor dados.',
    fr: 'Quand un agent lit une page web ou un e-mail, kywai te fait confirmer une fois de plus ce que tu avais « toujours » autorisé, seulement si cela peut causer des dégâts ou faire sortir des données.',
    zh: '智能体读取网页或邮件后，对于你曾“始终允许”的操作，只有在可能造成损害或泄露数据时，kywai 才会再向你确认一次。',
    hi: 'जब कोई एजेंट वेब पेज या ईमेल पढ़ता है, तो kywai “हमेशा” अनुमत की गई चीज़ की एक बार फिर पुष्टि कराता है, केवल तब जब उससे नुकसान हो सकता हो या डेटा बाहर जा सकता हो।'
  }
} satisfies PatchNote
