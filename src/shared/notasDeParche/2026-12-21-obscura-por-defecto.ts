import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-obscura-por-defecto',
  fecha: '2026-12-21',
  tipo: 'destacado',
  titulo: {
    es: 'Tus agentes leen mejor las webs, con Obscura de serie',
    en: 'Your agents read websites better, with Obscura built in',
    pt: 'Seus agentes leem melhor os sites, com o Obscura de série',
    fr: 'Vos agents lisent mieux les sites web, avec Obscura fourni d’office',
    zh: '内置 Obscura，智能体读网页更顺畅',
    hi: 'Obscura अब पहले से मौजूद, आपके एजेंट वेबसाइटें बेहतर पढ़ते हैं'
  },
  texto: {
    es: 'Obscura es un navegador ligero y sin ventana. Ahora kywai lo instala solo y lo usa cuando una página se dibuja con JavaScript y antes salía vacía. No tienes que encender nada. Se presenta sin disfraz: si una web no quiere robots, el agente te lo dice y busca otra fuente. En Windows con procesador ARM todavía no está disponible.',
    en: 'Obscura is a lightweight, windowless browser. kywai now installs it by itself and uses it when a page is drawn with JavaScript and used to come out empty. There is nothing to turn on. It doesn’t disguise itself: if a site doesn’t want bots, the agent tells you and looks for another source. Not yet available on Windows with an ARM processor.',
    pt: 'O Obscura é um navegador leve e sem janela. Agora o kywai o instala sozinho e o usa quando uma página é desenhada com JavaScript e antes saía vazia. Você não precisa ativar nada. Ele não se disfarça: se um site não quer robôs, o agente avisa e procura outra fonte. Ainda não está disponível no Windows com processador ARM.',
    fr: 'Obscura est un navigateur léger et sans fenêtre. kywai l’installe désormais tout seul et l’utilise quand une page est dessinée en JavaScript et sortait vide auparavant. Vous n’avez rien à activer. Il ne se déguise pas : si un site ne veut pas de robots, l’agent vous le dit et cherche une autre source. Pas encore disponible sous Windows avec un processeur ARM.',
    zh: 'Obscura 是一款轻量的无窗口浏览器。kywai 现在会自动安装它，并在页面由 JavaScript 绘制、以前读出来是空白时使用它。你无需开启任何设置。它不会伪装自己：如果网站不欢迎机器人，智能体会告诉你并寻找其他来源。暂不支持 ARM 处理器的 Windows。',
    hi: 'Obscura एक हल्का, बिना विंडो वाला ब्राउज़र है। अब kywai इसे अपने आप इंस्टॉल करता है और तब इस्तेमाल करता है जब कोई पेज JavaScript से बनता है और पहले खाली आता था। आपको कुछ चालू नहीं करना है। यह अपनी पहचान नहीं छिपाता: अगर कोई साइट बॉट नहीं चाहती, तो एजेंट आपको बताता है और दूसरा स्रोत ढूँढता है। ARM प्रोसेसर वाले Windows पर अभी उपलब्ध नहीं है।'
  }
} satisfies PatchNote
