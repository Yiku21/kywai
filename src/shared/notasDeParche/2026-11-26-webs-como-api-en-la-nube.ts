import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-webs-como-api-en-la-nube',
  fecha: '2026-11-26',
  tipo: 'destacado',
  solo: 'nube',
  titulo: {
    es: 'Tus agentes leen webs sin API',
    en: 'Your agents read sites without an API',
    pt: 'Seus agentes leem sites sem API',
    fr: 'Vos agents lisent des sites sans API',
    zh: '智能体可读取没有 API 的网站',
    hi: 'आपके एजेंट बिना API वाली साइटें पढ़ते हैं'
  },
  texto: {
    es: 'En Ajustes → Conectores aparece «Webs como API»: enciendes webs concretas (Wikipedia, arXiv, GitHub, Google Flights, Steam, IMDb…) y tus agentes leen sus datos en segundos, sin abrir un navegador. Solo lecturas, con un tope diario, sin tu cuenta ni tus contraseñas. Está apagado de serie, las webs comerciales se encienden una a una y las redes sociales y buscadores no se ofrecen. Funciona con API Anything (licencia MIT).',
    en: 'Settings → Connectors now has “Webs as API”: turn on specific sites (Wikipedia, arXiv, GitHub, Google Flights, Steam, IMDb…) and your agents read their data in seconds, without opening a browser. Read-only, with a daily cap, without your account or passwords. It is off by default, commercial sites are turned on one by one, and social networks and search engines are not offered. Powered by API Anything (MIT licence).',
    pt: 'Em Ajustes → Conectores aparece «Webs como API»: você liga sites específicos (Wikipedia, arXiv, GitHub, Google Flights, Steam, IMDb…) e seus agentes leem os dados em segundos, sem abrir um navegador. Só leituras, com limite diário, sem sua conta nem suas senhas. Vem desligado, os sites comerciais se ligam um a um e redes sociais e buscadores não são oferecidos. Funciona com API Anything (licença MIT).',
    fr: 'Réglages → Connecteurs propose « Webs en API » : activez des sites précis (Wikipedia, arXiv, GitHub, Google Flights, Steam, IMDb…) et vos agents lisent leurs données en quelques secondes, sans ouvrir de navigateur. Lecture seule, avec un plafond quotidien, sans votre compte ni vos mots de passe. Désactivé par défaut, les sites commerciaux s’activent un par un, et les réseaux sociaux et moteurs de recherche ne sont pas proposés. Propulsé par API Anything (licence MIT).',
    zh: '“设置 → 连接器”新增“网站转 API”：开启指定网站（Wikipedia、arXiv、GitHub、Google Flights、Steam、IMDb……），智能体无需打开浏览器，几秒内就能读取其数据。只读，有每日上限，不使用你的账号和密码。默认关闭，商业网站需逐个开启，不提供社交网络和搜索引擎。由 API Anything（MIT 许可）提供支持。',
    hi: 'सेटिंग्स → कनेक्टर में अब «वेब को API की तरह» है: चुनिंदा साइटें (Wikipedia, arXiv, GitHub, Google Flights, Steam, IMDb…) चालू करें और आपके एजेंट बिना ब्राउज़र खोले सेकंडों में उनका डेटा पढ़ लेते हैं। केवल पढ़ना, रोज़ की सीमा के साथ, आपके खाते या पासवर्ड के बिना। यह डिफ़ॉल्ट रूप से बंद है, व्यावसायिक साइटें एक-एक करके चालू होती हैं, और सोशल नेटवर्क व सर्च इंजन नहीं दिए जाते। API Anything (MIT लाइसेंस) से संचालित।'
  }
} satisfies PatchNote
