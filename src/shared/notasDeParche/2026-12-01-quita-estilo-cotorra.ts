import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-quita-estilo-cotorra',
  fecha: '2026-12-01',
  tipo: 'mejora',
  titulo: {
    es: 'Ajustes más cortos: se quita «Estilo de la cotorra»',
    en: 'Shorter Settings: «Parrot style» is gone',
    pt: 'Ajustes mais curtos: sai «Estilo do papagaio»',
    fr: 'Réglages plus courts : « Style du perroquet » disparaît',
    zh: '设置更简洁：移除「鹦鹉风格」',
    hi: 'छोटी सेटिंग्स: «तोते की शैली» हटाई गई'
  },
  texto: {
    es: 'En Ajustes → General → Apariencia ya no está «Estilo de la cotorra»: la cotorra dibujada no salía en ningún sitio de kywai, así que el ajuste no cambiaba nada. La app también pesa unos 3,5 MB menos, porque se quitaron las imágenes que ya no se usaban.',
    en: 'Settings → General → Appearance no longer has «Parrot style»: the drawn parrot did not appear anywhere in kywai, so the setting changed nothing. The app is also about 3.5 MB lighter, because the unused images were removed.',
    pt: 'Em Ajustes → Geral → Aparência já não existe «Estilo do papagaio»: o papagaio desenhado não aparecia em lugar nenhum do kywai, então o ajuste não mudava nada. O app também fica cerca de 3,5 MB mais leve, porque as imagens sem uso foram removidas.',
    fr: 'Dans Réglages → Général → Apparence, « Style du perroquet » n’existe plus : le perroquet dessiné n’apparaissait nulle part dans kywai, le réglage ne changeait donc rien. L’app est aussi plus légère d’environ 3,5 Mo, car les images inutilisées ont été retirées.',
    zh: '「设置 → 常规 → 外观」中不再有「鹦鹉风格」：手绘鹦鹉在 kywai 中已不出现在任何地方，这个设置不会改变任何东西。应用也因删掉了不再使用的图片而小了约 3.5 MB。',
    hi: 'सेटिंग्स → सामान्य → दिखावट में अब «तोते की शैली» नहीं है: बनाया हुआ तोता kywai में कहीं दिखता ही नहीं था, इसलिए यह सेटिंग कुछ नहीं बदलती थी। बिना उपयोग की तस्वीरें हटने से ऐप लगभग 3.5 MB हल्का भी हो गया है।'
  }
} satisfies PatchNote
