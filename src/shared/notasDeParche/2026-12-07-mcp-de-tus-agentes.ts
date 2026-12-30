import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-07-mcp-de-tus-agentes',
  fecha: '2026-12-07',
  tipo: 'destacado',
  titulo: {
    es: 'Trae a kywai los MCP que ya tienes en tus agentes',
    en: 'Bring the MCP servers you already have in your agents into kywai',
    pt: 'Traga para o kywai os MCP que você já tem nos seus agentes',
    fr: 'Importez dans kywai les MCP que vous avez déjà dans vos agents',
    zh: '把代理里已有的 MCP 导入 kywai',
    hi: 'अपने एजेंटों में पहले से लगे MCP को kywai में लाएँ'
  },
  texto: {
    es: 'En Ajustes → Extensiones, «En tus agentes» enseña los servidores MCP que pusiste por tu cuenta en Claude Code, Codex o Gemini CLI. Con «Traer a kywai» se guarda con sus claves cifradas, se prueba y, si responde, queda encendido para esos agentes. Los archivos de tus agentes no se tocan.',
    en: 'In Settings → Extensions, “In your agents” lists the MCP servers you set up yourself in Claude Code, Codex or Gemini CLI. “Bring into kywai” saves it with its keys encrypted, tests it and, if it answers, turns it on for those agents. Your agents’ files are left untouched.',
    pt: 'Em Ajustes → Extensões, «Nos seus agentes» mostra os servidores MCP que você configurou no Claude Code, Codex ou Gemini CLI. «Trazer para o kywai» o salva com as chaves criptografadas, testa e, se responder, deixa ligado para esses agentes. Os arquivos dos seus agentes não são alterados.',
    fr: 'Dans Réglages → Extensions, « Dans vos agents » liste les serveurs MCP que vous avez configurés dans Claude Code, Codex ou Gemini CLI. « Importer dans kywai » l’enregistre avec ses clés chiffrées, le teste et, s’il répond, l’active pour ces agents. Les fichiers de vos agents ne sont pas modifiés.',
    zh: '在“设置 → 扩展”中，“在你的代理中”会列出你自己在 Claude Code、Codex 或 Gemini CLI 里配置的 MCP 服务器。点击“导入 kywai”会加密保存其密钥并测试，若能响应，就为这些代理开启。不会改动代理自身的文件。',
    hi: 'सेटिंग्स → एक्सटेंशन में «आपके एजेंटों में» वे MCP सर्वर दिखते हैं जो आपने Claude Code, Codex या Gemini CLI में खुद लगाए हैं। «kywai में लाएँ» उसे एन्क्रिप्ट की गई कुंजियों के साथ सहेजता है, जाँचता है और जवाब मिलने पर उन एजेंटों के लिए चालू कर देता है। एजेंटों की फ़ाइलें नहीं बदलतीं।'
  }
} satisfies PatchNote
