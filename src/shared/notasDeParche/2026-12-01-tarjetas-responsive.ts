import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-tarjetas-responsive',
  fecha: '2026-12-01',
  tipo: 'destacado',
  titulo: {
    es: 'Las tarjetas del chat se reparten en horizontal cuando hay sitio',
    en: 'Chat cards spread out horizontally when there is room',
    pt: 'Os cartões do chat se distribuem na horizontal quando há espaço',
    fr: 'Les cartes du chat s’étalent à l’horizontale quand il y a de la place',
    zh: '聊天里的卡片在空间足够时会横向排开',
    hi: 'जगह होने पर चैट के कार्ड आड़े (क्षैतिज) फैल जाते हैं'
  },
  texto: {
    es: 'Planes, preguntas, habilidades, guiones y publicaciones usan dos columnas en pantallas de ordenador (y en el chat ensanchado a mano) en vez de una torre larga. En el móvil y con el chat estrecho se ven como siempre. En pantallas grandes el chat también es algo más ancho.',
    en: 'Plans, questions, skills, scripts and posts use two columns on computer screens (and when you widen the chat by hand) instead of one long tower. On phones and with a narrow chat they look as before. On big screens the chat is also a bit wider.',
    pt: 'Planos, perguntas, habilidades, roteiros e publicações usam duas colunas em telas de computador (e com o chat alargado à mão) em vez de uma torre longa. No celular e com o chat estreito ficam como sempre. Em telas grandes o chat também fica um pouco mais largo.',
    fr: 'Plans, questions, compétences, scripts et publications passent sur deux colonnes sur les écrans d’ordinateur (et quand vous élargissez le chat à la main) au lieu d’une longue tour. Sur mobile et avec un chat étroit, rien ne change. Sur grand écran, le chat est aussi un peu plus large.',
    zh: '计划、提问、技能、脚本和发布卡片在电脑屏幕上（以及手动拉宽聊天时）会分成两列，不再是一长条。手机和窄聊天里和以前一样。大屏幕上聊天区也会稍宽一些。',
    hi: 'कंप्यूटर स्क्रीन पर (और चैट को हाथ से चौड़ा करने पर) प्लान, सवाल, स्किल, स्क्रिप्ट और पोस्ट एक लंबी मीनार की जगह दो कॉलम में दिखते हैं। फ़ोन और संकरी चैट में सब पहले जैसा रहता है। बड़ी स्क्रीन पर चैट थोड़ी चौड़ी भी होती है।'
  }
} satisfies PatchNote
