import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-18-manual-lo-hago-yo',
  fecha: '2026-12-18',
  tipo: 'destacado',
  titulo: {
    es: 'Manuales que haces tú, con datos difuminados, en Markdown y con su prueba',
    en: 'Manuals you do yourself, with blurred data, in Markdown and with their test',
    pt: 'Manuais feitos por você, com dados desfocados, em Markdown e com o seu teste',
    fr: 'Des manuels que vous faites vous-même, avec données floutées, en Markdown et avec leur test',
    zh: '由你亲自操作的手册：数据自动模糊，提供 Markdown 和配套测试',
    hi: 'आपके खुद बनाए मैनुअल: धुंधला डेटा, Markdown और उनका टेस्ट'
  },
  texto: {
    es: '«/manual yo» (o «graba lo que hago»): haz tú los pasos en la pestaña «Navegador» y kywai graba cada clic y lo que escribes, con su captura marcada; lo que escribas en el chat explica el último paso. En todos los manuales, los correos, teléfonos y tarjetas se difuminan solos, sale también un Markdown con los pasos para reproducir y una prueba que repite los mismos pasos para comprobar que siguen funcionando.',
    en: '“/manual myself” (or “record what I do”): do the steps yourself in the “Browser” tab and kywai records every click and what you type, with its marked screenshot; what you write in the chat explains the last step. In every manual, emails, phone numbers and cards are blurred automatically, and you also get a Markdown file with the steps to reproduce and a test that repeats the same steps to check they still work.',
    pt: '«/manual eu» (ou «grava o que eu faço»): faça você os passos na aba «Navegador» e o kywai grava cada clique e o que você digita, com a captura marcada; o que você escrever no chat explica o último passo. Em todos os manuais, e-mails, telefones e cartões são desfocados automaticamente, e saem também um Markdown com os passos para reproduzir e um teste que repete os mesmos passos para verificar que continuam funcionando.',
    fr: '« /manual moi » (ou « enregistre ce que je fais ») : faites vous-même les étapes dans l’onglet « Navigateur » et kywai enregistre chaque clic et ce que vous tapez, avec sa capture annotée ; ce que vous écrivez dans le chat explique la dernière étape. Dans tous les manuels, les e-mails, téléphones et cartes sont floutés automatiquement, et vous obtenez aussi un Markdown avec les étapes pour reproduire et un test qui répète les mêmes étapes pour vérifier qu’elles fonctionnent toujours.',
    zh: '「/manual 我」（或「录下我的操作」）：你在「浏览器」标签中亲自操作，kywai 会录下每次点击和输入的内容，并附上标注截图；你在聊天中写的内容会作为上一步的说明。所有手册中的邮箱、电话和银行卡都会自动模糊，还会生成包含复现步骤的 Markdown，以及一个重复同样步骤、检查是否仍然正常的测试。',
    hi: '«/manual मैं» (या «जो मैं करता हूँ उसे रिकॉर्ड करो»): «ब्राउज़र» टैब में चरण आप खुद करें और kywai हर क्लिक और आपका टाइप किया हुआ, चिह्नित कैप्चर के साथ रिकॉर्ड करता है; चैट में जो लिखेंगे वह पिछले चरण को समझाता है। हर मैनुअल में ईमेल, फ़ोन नंबर और कार्ड अपने-आप धुंधले होते हैं, और दोहराने के चरणों वाला Markdown और वही चरण दोहराने वाला टेस्ट भी मिलता है, ताकि पता चले कि सब अब भी काम करता है।'
  }
} satisfies PatchNote
