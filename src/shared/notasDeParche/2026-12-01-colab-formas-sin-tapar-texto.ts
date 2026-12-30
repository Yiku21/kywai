import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-colab-formas-sin-tapar-texto',
  fecha: '2026-12-01',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai Colab: kywai ya no dibuja un punto o un círculo encima de un texto; si se van a pisar, no lo crea y lo pone al lado.',
    en: 'kywai Colab: kywai no longer draws a dot or circle on top of text; if they would overlap, it doesn’t create it and puts it beside the text instead.',
    pt: 'kywai Colab: o kywai já não desenha um ponto ou círculo por cima de um texto; se fossem sobrepor-se, não o cria e põe-no ao lado.',
    fr: 'kywai Colab : kywai ne dessine plus un point ou un cercle par-dessus un texte ; s’ils se chevauchent, il ne le crée pas et le place à côté.',
    zh: 'kywai Colab：kywai 不再把圆点或圆圈画在文字上面；如果会重叠，就不创建，而是放到文字旁边。',
    hi: 'kywai Colab: kywai अब किसी टेक्स्ट के ऊपर बिंदु या गोला नहीं बनाता; टकराने वाले हों तो उसे बनाता नहीं और टेक्स्ट के बगल में रखता है।'
  }
} satisfies PatchNote
