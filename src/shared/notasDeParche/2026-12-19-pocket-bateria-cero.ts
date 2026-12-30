import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-19-pocket-bateria-cero',
  fecha: '2026-12-19',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai pocket: la batería ya no marca 0 % cuando la pila está bien. Si el medidor se equivoca, el porcentaje sale de la tensión de la pila, y en Ajustes → versión ves la tensión y lo que dice el medidor.',
    en: 'kywai pocket: the battery no longer shows 0% when it is fine. If the gauge is wrong, the percentage comes from the battery voltage, and Settings → version shows the voltage and the gauge reading.',
    pt: 'kywai pocket: a bateria não marca mais 0 % quando está boa. Se o medidor errar, a porcentagem vem da tensão da bateria, e em Ajustes → versão você vê a tensão e o que o medidor diz.',
    fr: 'kywai pocket : la batterie n’affiche plus 0 % quand elle va bien. Si la jauge se trompe, le pourcentage vient de la tension de la batterie, et Réglages → version montre la tension et la valeur de la jauge.',
    zh: 'kywai pocket：电池正常时不再显示 0%。如果电量计出错，百分比改由电池电压计算；在 设置 → 版本 中可以看到电压和电量计读数。',
    hi: 'kywai pocket: बैटरी ठीक होने पर अब 0% नहीं दिखाती। अगर मीटर गलत हो, तो प्रतिशत बैटरी के वोल्टेज से निकलता है, और सेटिंग्स → संस्करण में वोल्टेज और मीटर की रीडिंग दिखती है।'
  }
} satisfies PatchNote
