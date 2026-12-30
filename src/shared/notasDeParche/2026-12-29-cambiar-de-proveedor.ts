import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-cambiar-de-proveedor',
  fecha: '2026-12-29',
  tipo: 'destacado',
  titulo: {
    es: 'Cambia de proveedor de IA con un clic',
    en: 'Switch AI provider with one click',
    pt: 'Troque de provedor de IA com um clique',
    fr: 'Changez de fournisseur d’IA en un clic',
    zh: '一键切换 AI 提供商',
    hi: 'एक क्लिक में AI प्रदाता बदलें'
  },
  texto: {
    es: 'En «Uso y modelos» → «Proveedores» guardas varios proveedores para Qwen Code, Aider, Goose y gptme, y cambias sin volver a pegar la clave. Si uno falla, el agente sigue con el siguiente que hayas dejado de reserva.',
    en: 'In “Usage and models” → “Providers” you can save several providers for Qwen Code, Aider, Goose and gptme, and switch without pasting the key again. If one fails, the agent continues with the next one you left as a backup.',
    pt: 'Em «Uso e modelos» → «Provedores» você guarda vários provedores para Qwen Code, Aider, Goose e gptme e troca sem colar a chave de novo. Se um falhar, o agente continua com o próximo que você deixou de reserva.',
    fr: 'Dans « Usage et modèles » → « Fournisseurs », enregistrez plusieurs fournisseurs pour Qwen Code, Aider, Goose et gptme et changez sans recoller la clé. Si l’un échoue, l’agent continue avec le suivant laissé en réserve.',
    zh: '在“用量与模型”→“提供商”中，可以为 Qwen Code、Aider、Goose 和 gptme 保存多个提供商，切换时无需重新粘贴密钥。如果一个出错，智能体会改用你设为备用的下一个。',
    hi: '«उपयोग और मॉडल» → «प्रदाता» में Qwen Code, Aider, Goose और gptme के लिए कई प्रदाता सहेजें और कुंजी दोबारा चिपकाए बिना बदलें। एक विफल हो तो एजेंट आपके रखे अगले बैकअप के साथ जारी रहता है।'
  }
} satisfies PatchNote
