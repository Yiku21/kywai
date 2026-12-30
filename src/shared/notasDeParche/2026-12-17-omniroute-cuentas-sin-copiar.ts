import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-17-omniroute-cuentas-sin-copiar',
  fecha: '2026-12-17',
  tipo: 'destacado',
  solo: 'nube',
  titulo: {
    es: 'OmniRoute: conecta Codex sin copiar direcciones',
    en: 'OmniRoute: connect Codex without copying addresses',
    pt: 'OmniRoute: ligue o Codex sem copiar endereços',
    fr: 'OmniRoute : connectez Codex sans copier d’adresse',
    zh: 'OmniRoute：连接 Codex 无需复制地址',
    hi: 'OmniRoute: पता कॉपी किए बिना Codex जोड़ें'
  },
  texto: {
    es: 'Al conectar OpenAI Codex (o xAI y Devin) en el panel de OmniRoute de tu espacio ya no ves la página de error de «localhost» ni tienes que copiar nada: inicias sesión, la app de kywai de tu ordenador (o la extensión «kywai para el navegador») recoge la vuelta y el panel termina de conectar la cuenta solo. Solo con la web, Codex se conecta con un código de OpenAI.',
    en: 'When you connect OpenAI Codex (or xAI and Devin) in your space’s OmniRoute panel, there’s no more “localhost” error page and nothing to copy: you sign in, the kywai app on your computer (or the “kywai for the browser” extension) picks up the return and the panel finishes connecting the account by itself. With just the web, Codex connects with an OpenAI code.',
    pt: 'Ao ligar o OpenAI Codex (ou xAI e Devin) no painel do OmniRoute do seu espaço, já não vê a página de erro de «localhost» nem tem de copiar nada: inicia sessão, a app do kywai do seu computador (ou a extensão «kywai para o navegador») recolhe o retorno e o painel termina de ligar a conta sozinho. Só com a web, o Codex liga-se com um código da OpenAI.',
    fr: 'Quand vous connectez OpenAI Codex (ou xAI et Devin) dans le panneau OmniRoute de votre espace, plus de page d’erreur « localhost » ni rien à copier : vous vous connectez, l’app kywai de votre ordinateur (ou l’extension « kywai pour le navigateur ») récupère le retour et le panneau termine seul la connexion du compte. Avec le web seul, Codex se connecte avec un code OpenAI.',
    zh: '在你空间的 OmniRoute 面板中连接 OpenAI Codex（或 xAI、Devin）时，不再出现“localhost”错误页面，也无需复制任何内容：登录后，你电脑上的 kywai 应用（或“kywai 浏览器扩展”）会接收返回信息，面板自动完成账户连接。只用网页时，Codex 可通过 OpenAI 代码连接。',
    hi: 'अपने स्पेस के OmniRoute पैनल में OpenAI Codex (या xAI और Devin) जोड़ते समय अब «localhost» वाला त्रुटि पेज नहीं दिखता और कुछ कॉपी नहीं करना पड़ता: आप साइन इन करते हैं, आपके कंप्यूटर का kywai ऐप (या «kywai ब्राउज़र एक्सटेंशन») वापसी ले लेता है और पैनल खुद खाता जोड़ देता है। सिर्फ़ वेब से, Codex एक OpenAI कोड से जुड़ता है।'
  }
} satisfies PatchNote
