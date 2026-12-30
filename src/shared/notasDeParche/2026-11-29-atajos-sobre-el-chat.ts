import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-atajos-sobre-el-chat',
  fecha: '2026-11-29',
  tipo: 'mejora',
  titulo: {
    es: 'Más sitio para el chat: la fila de atajos ya no sale de fábrica',
    en: 'More room for the chat: the shortcuts row is no longer shown by default',
    pt: 'Mais espaço para o chat: a fila de atalhos não aparece mais por padrão',
    fr: 'Plus de place pour le chat : la rangée de raccourcis n’apparaît plus par défaut',
    zh: '聊天区更宽敞：快捷方式行默认不再显示',
    hi: 'चैट के लिए ज़्यादा जगह: शॉर्टकट वाली पंक्ति अब डिफ़ॉल्ट रूप से नहीं दिखती'
  },
  texto: {
    es: 'Quitamos de encima del cuadro de escribir la fila con Revisar PR, Buscar errores y demás. Si la echas de menos, actívala en Ajustes → Apariencia → «Atajos sobre el chat». Tus plantillas siguen funcionando con «/».',
    en: 'We removed the row with Review PR, Find bugs and the rest from above the message box. If you miss it, turn it on in Settings → Appearance → “Shortcuts above the chat”. Your templates still work with “/”.',
    pt: 'Tiramos de cima da caixa de texto a fila com Revisar PR, Buscar erros e as demais. Se sentir falta, ative em Ajustes → Aparência → «Atalhos acima do chat». Seus modelos continuam funcionando com «/».',
    fr: 'Nous avons retiré, au-dessus de la zone de saisie, la rangée avec Revoir une PR, Chercher des bugs et les autres. Si elle vous manque, activez-la dans Réglages → Apparence → « Raccourcis au-dessus du chat ». Vos modèles marchent toujours avec « / ».',
    zh: '我们把输入框上方的“审查 PR”“查找错误”等快捷行默认隐藏了。如果需要，可在 设置 → 外观 → “聊天框上方的快捷方式” 中重新打开。你的模板仍可用“/”调用。',
    hi: 'संदेश बॉक्स के ऊपर से “PR की समीक्षा”, “बग खोजें” आदि वाली पंक्ति हटा दी गई है। चाहिए तो सेटिंग्स → दिखावट → “चैट के ऊपर शॉर्टकट” में चालू करें। आपके टेम्पलेट «/» से पहले की तरह चलते हैं।'
  }
} satisfies PatchNote
