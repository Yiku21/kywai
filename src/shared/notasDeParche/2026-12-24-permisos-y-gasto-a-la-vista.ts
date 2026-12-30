import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-permisos-y-gasto-a-la-vista',
  fecha: '2026-12-24',
  tipo: 'mejora',
  titulo: {
    es: 'Permisos y gasto, a la vista en el chat',
    en: 'Permissions and usage, in view in the chat',
    pt: 'Permissões e gasto, à vista no chat',
    fr: 'Permissions et consommation, visibles dans le chat',
    zh: '聊天中直接查看权限和消耗',
    hi: 'चैट में ही अनुमतियाँ और खर्च'
  },
  texto: {
    es: 'Junto al cuadro de escribir hay un botón para elegir qué pueden hacer los agentes en ese proyecto. Y el selector de esfuerzo dice cuánto gasta cada modo comparado con Automático, según tus propias peticiones.',
    en: 'Next to the message box there is a button to choose what agents can do in that project. And the effort selector tells you how much each mode uses compared with Automatic, based on your own requests.',
    pt: 'Ao lado da caixa de escrever há um botão para escolher o que os agentes podem fazer nesse projeto. E o seletor de esforço diz quanto cada modo gasta em comparação com o Automático, segundo os seus próprios pedidos.',
    fr: 'À côté de la zone de saisie, un bouton permet de choisir ce que les agents peuvent faire dans ce projet. Et le sélecteur d’effort indique la consommation de chaque mode par rapport à Automatique, d’après vos propres demandes.',
    zh: '输入框旁边有一个按钮，可选择智能体在该项目中能做什么。强度选择器还会根据你自己的请求，显示每种模式与“自动”相比的消耗。',
    hi: 'लिखने के बॉक्स के पास एक बटन है जिससे चुनें कि उस प्रोजेक्ट में एजेंट क्या कर सकते हैं। और एफ़र्ट चयनकर्ता आपके अपने अनुरोधों के आधार पर बताता है कि ऑटोमैटिक की तुलना में हर मोड कितना खर्च करता है।'
  }
} satisfies PatchNote
