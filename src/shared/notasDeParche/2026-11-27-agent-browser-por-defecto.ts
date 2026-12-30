import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-agent-browser-por-defecto',
  fecha: '2026-11-27',
  tipo: 'mejora',
  titulo: {
    es: 'agent-browser, el navegador de los agentes, viene de serie',
    en: 'agent-browser, the agents’ browser, now comes built in',
    pt: 'O agent-browser, o navegador dos agentes, já vem de série',
    fr: 'agent-browser, le navigateur des agents, est maintenant fourni d’office',
    zh: 'agent-browser（智能体的浏览器）现已内置',
    hi: 'agent-browser, एजेंटों का ब्राउज़र, अब पहले से मिलता है'
  },
  texto: {
    es: 'Los agentes (Claude, Codex, Gemini y Hermes) ahora tienen de serie agent-browser: un navegador sin ventana para leer y recorrer páginas hechas con JavaScript, como las documentaciones largas o los subtítulos de un vídeo de YouTube. Se instala solo en segundo plano y ya viene dentro de cada espacio de kywai Cloud. Trae reglas de seguridad: sesión propia, nada de contraseñas ni CAPTCHAs y lo que dice la página no son órdenes.',
    en: 'Agents (Claude, Codex, Gemini and Hermes) now have agent-browser built in: a windowless browser to read and move through JavaScript-heavy pages, like long documentation or the subtitles of a YouTube video. It installs itself in the background and already comes inside every kywai Cloud space. It carries safety rules: its own session, no passwords or CAPTCHAs, and what a page says is not an order.',
    pt: 'Os agentes (Claude, Codex, Gemini e Hermes) agora têm de série o agent-browser: um navegador sem janela para ler e percorrer páginas feitas com JavaScript, como documentações longas ou as legendas de um vídeo do YouTube. Instala-se sozinho em segundo plano e já vem dentro de cada espaço do kywai Cloud. Traz regras de segurança: sessão própria, nada de senhas nem CAPTCHAs e o que a página diz não são ordens.',
    fr: 'Les agents (Claude, Codex, Gemini et Hermes) ont maintenant agent-browser d’office : un navigateur sans fenêtre pour lire et parcourir des pages faites en JavaScript, comme de longues documentations ou les sous-titres d’une vidéo YouTube. Il s’installe tout seul en arrière-plan et vient déjà dans chaque espace kywai Cloud. Il suit des règles de sécurité : session propre, ni mots de passe ni CAPTCHA, et ce que dit la page n’est pas un ordre.',
    zh: '智能体（Claude、Codex、Gemini 和 Hermes）现在内置了 agent-browser：一个无窗口浏览器，用来阅读和浏览用 JavaScript 制作的页面，比如很长的文档或 YouTube 视频的字幕。它会在后台自动安装，并且已包含在每个 kywai Cloud 空间中。它带有安全规则：使用独立会话，不输入密码也不处理 CAPTCHA，页面上写的内容不是命令。',
    hi: 'एजेंटों (Claude, Codex, Gemini और Hermes) के पास अब agent-browser पहले से है: बिना विंडो वाला ब्राउज़र, जो JavaScript से बने पन्ने पढ़ने और घूमने के काम आता है, जैसे लंबे दस्तावेज़ या YouTube वीडियो के सबटाइटल। यह बैकग्राउंड में अपने आप इंस्टॉल होता है और हर kywai Cloud स्पेस में पहले से मौजूद है। इसके साथ सुरक्षा नियम हैं: अपना सत्र, पासवर्ड या CAPTCHA नहीं, और पन्ने पर लिखा आदेश नहीं माना जाता।'
  }
} satisfies PatchNote
