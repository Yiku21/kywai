import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-colab-rueda-siempre-zoom',
  fecha: '2026-12-01',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai Colab: la rueda siempre hace zoom',
    en: 'kywai Colab: the wheel always zooms',
    pt: 'kywai Colab: a roda faz sempre zoom',
    fr: 'kywai Colab : la molette fait toujours zoom',
    zh: 'kywai Colab：滚轮始终缩放',
    hi: 'kywai Colab: व्हील हमेशा ज़ूम करता है'
  },
  texto: {
    es: 'En la app y en la web, la rueda acerca y aleja la pizarra en el punto del cursor, sea cual sea tu ratón. Con Mayús + rueda te mueves de lado y arrastrando el fondo también. Antes se intentaba adivinar si era ratón o trackpad y con algunos ratones la pizarra subía y bajaba en vez de hacer zoom. «Auto» sigue disponible en Mi vista.',
    en: 'In the app and on the web, the wheel zooms the board in and out at the cursor, whatever mouse you use. Shift + wheel moves sideways, and so does dragging the background. Before, it tried to guess mouse or trackpad and with some mice the board moved up and down instead of zooming. «Auto» is still available in My view.',
    pt: 'Na app e na web, a roda aproxima e afasta o quadro no ponto do cursor, seja qual for o teu rato. Com Shift + roda moves-te para o lado, e arrastando o fundo também. Antes tentava-se adivinhar se era rato ou trackpad e com alguns ratos o quadro subia e descia em vez de fazer zoom. «Auto» continua disponível em A minha vista.',
    fr: 'Dans l’app et sur le web, la molette zoome avant et arrière sur le tableau à l’endroit du curseur, quelle que soit ta souris. Maj + molette déplace sur le côté, tout comme glisser le fond. Avant, on essayait de deviner souris ou trackpad et, avec certaines souris, le tableau montait et descendait au lieu de zoomer. « Auto » reste disponible dans Ma vue.',
    zh: '在应用和网页里，无论你用什么鼠标，滚轮都会以光标为中心缩放白板。按住 Shift 再滚动可左右移动，拖动背景也可以。以前会去猜是鼠标还是触控板，有些鼠标会让白板上下移动而不是缩放。“自动”仍可在“我的视图”中选择。',
    hi: 'ऐप और वेब में, तुम्हारा माउस जो भी हो, व्हील कर्सर वाली जगह पर बोर्ड को ज़ूम इन-आउट करता है। Shift + व्हील से बगल में खिसकता है, और बैकग्राउंड को खींचने से भी। पहले यह अंदाज़ा लगाया जाता था कि माउस है या ट्रैकपैड, और कुछ माउस के साथ बोर्ड ज़ूम की जगह ऊपर-नीचे खिसकता था। «Auto» अब भी मेरा व्यू में मिलता है।'
  }
} satisfies PatchNote
