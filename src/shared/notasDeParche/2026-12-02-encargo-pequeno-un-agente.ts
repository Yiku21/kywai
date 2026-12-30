import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-02-encargo-pequeno-un-agente',
  fecha: '2026-12-02',
  tipo: 'destacado',
  titulo: {
    es: 'Los encargos pequeños gastan la mitad: un solo agente, en tu idioma y con imágenes de verdad',
    en: 'Small jobs cost half: one agent, in your language and with real images',
    pt: 'Pedidos pequenos gastam metade: um só agente, no seu idioma e com imagens de verdade',
    fr: 'Les petites demandes coûtent moitié moins : un seul agent, dans votre langue et avec de vraies images',
    zh: '小任务用量减半：一个智能体完成，用你的语言，配真实图片',
    hi: 'छोटे काम अब आधा खर्च करते हैं: एक ही एजेंट, आपकी भाषा में और असली तस्वीरों के साथ'
  },
  texto: {
    es: 'Un encargo corto de crear algo (una web de una pantalla, unos textos, una landing) ya no pasa por el plan del coordinador, el reparto entre agentes y la revisión de otro agente: lo hace entero el agente que mejor encaja, y kywai sigue comprobando que lo entregado existe. Así gasta más o menos la mitad. Lo que entregan los agentes va en el idioma en que escribiste el encargo, y si lleva imágenes (la portada de una web, la foto de un post) las generan de verdad, hasta 3, en vez de poner una animación o un hueco. Si quieres el equipo completo con revisión, pídelo «a fondo» o elige «Máximo».',
    en: 'A short request to create something (a one-screen website, some copy, a landing page) no longer goes through the coordinator’s plan, splitting between agents and another agent’s review: the best-suited agent does all of it, and kywai still checks that what it delivers exists. That spends roughly half. What agents deliver is in the language you wrote the request in, and if it needs images (a website cover, a post photo) they generate real ones, up to 3, instead of an animation or a placeholder. If you want the full team with review, ask «a fondo» (in depth) or pick «Maximum».',
    pt: 'Um pedido curto para criar algo (um site de uma tela, alguns textos, uma landing) já não passa pelo plano do coordenador, pela divisão entre agentes e pela revisão de outro agente: o agente mais adequado faz tudo, e o kywai continua conferindo que o que foi entregue existe. Assim gasta mais ou menos a metade. O que os agentes entregam sai no idioma em que você escreveu o pedido e, se leva imagens (a capa de um site, a foto de um post), eles geram imagens de verdade, até 3, em vez de uma animação ou um espaço vazio. Se quiser a equipe completa com revisão, peça «a fondo» (a fundo) ou escolha «Máximo».',
    fr: 'Une courte demande de création (un site d’une page, quelques textes, une landing) ne passe plus par le plan du coordinateur, la répartition entre agents et la relecture d’un autre agent : l’agent le plus adapté fait tout, et kywai vérifie toujours que ce qui est livré existe. Cela coûte environ moitié moins. Ce que livrent les agents est dans la langue de votre demande, et s’il faut des images (la couverture d’un site, la photo d’un post), ils en génèrent de vraies, jusqu’à 3, au lieu d’une animation ou d’un espace vide. Pour toute l’équipe avec relecture, demandez « a fondo » (en profondeur) ou choisissez « Maximum ».',
    zh: '简短的创作请求（单页网站、几段文案、落地页）不再经过协调者的计划、智能体之间的拆分和另一个智能体的审查：由最合适的智能体独自完成，kywai 仍会检查交付的文件确实存在。这样用量大约减半。智能体交付的内容使用你写请求时的语言；如果需要图片（网站封面、帖子配图），它们会真正生成图片，最多 3 张，而不是用动画或占位符代替。如果想要整个团队并经过审查，请说「a fondo」（深入）或选择「最大」。',
    hi: 'कुछ बनाने का छोटा अनुरोध (एक स्क्रीन की वेबसाइट, कुछ टेक्स्ट, एक लैंडिंग पेज) अब समन्वयक की योजना, एजेंटों में बँटवारे और दूसरे एजेंट की समीक्षा से नहीं गुज़रता: सबसे उपयुक्त एजेंट पूरा काम करता है, और kywai फिर भी जाँचता है कि सौंपी गई चीज़ मौजूद है। इससे लगभग आधा खर्च होता है। एजेंट जो सौंपते हैं वह उसी भाषा में होता है जिसमें आपने अनुरोध लिखा, और अगर तस्वीरें चाहिए (वेबसाइट का कवर, पोस्ट की फ़ोटो) तो वे असली तस्वीरें बनाते हैं, अधिकतम 3, एनिमेशन या खाली जगह की बजाय। पूरी टीम और समीक्षा चाहिए तो «a fondo» (गहराई से) कहें या «अधिकतम» चुनें।'
  }
} satisfies PatchNote
