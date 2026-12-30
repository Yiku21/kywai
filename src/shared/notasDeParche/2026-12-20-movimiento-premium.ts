import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-20-movimiento-premium',
  fecha: '2026-12-20',
  tipo: 'destacado',
  titulo: {
    es: 'Movimiento más fino en toda la app',
    en: 'Smoother motion across the app',
    pt: 'Movimento mais fino em toda a app',
    fr: 'Des mouvements plus fins dans toute l’app',
    zh: '整个应用的动效更细腻',
    hi: 'पूरे ऐप में और सधी हुई हलचल'
  },
  texto: {
    es: 'Al cambiar de pestaña, lo de antes se funde con lo nuevo en vez de cortar de golpe; al abrir algo de una lista, su título viaja hasta la cabecera; en las barras de iconos (como la de la pizarra o la barra plegada de proyectos) el icono bajo el ratón crece y sus vecinos lo acompañan; y en las cifras de uso y cuota, al pasar el ratón por una, las demás se desenfocan.',
    en: 'Switching tabs now crossfades the old content into the new one instead of cutting abruptly; opening something from a list makes its title travel up to the header; in icon bars (like the whiteboard toolbar or the collapsed projects bar) the icon under your mouse grows and its neighbours follow; and in the usage and quota figures, hovering one blurs the rest.',
    pt: 'Ao mudar de separador, o conteúdo anterior funde-se com o novo em vez de cortar de repente; ao abrir algo de uma lista, o título viaja até ao cabeçalho; nas barras de ícones (como a do quadro ou a barra recolhida de projetos) o ícone sob o rato cresce e os vizinhos acompanham; e nos números de uso e quota, ao passar o rato por um, os outros desfocam.',
    fr: 'En changeant d’onglet, l’ancien contenu se fond dans le nouveau au lieu de couper net ; en ouvrant un élément d’une liste, son titre voyage jusqu’à l’en-tête ; dans les barres d’icônes (comme celle du tableau blanc ou la barre des projets repliée), l’icône sous la souris grossit et ses voisines suivent ; et dans les chiffres d’usage et de quota, survoler l’un floute les autres.',
    zh: '切换标签时，旧内容会与新内容交叉淡入，而不是突然切换；从列表打开某项时，它的标题会移动到页眉；在图标栏（如白板工具栏或收起的项目栏）中，鼠标下的图标会放大，相邻图标也随之变化；在用量和配额数字中，悬停其中一项时其他项会变模糊。',
    hi: 'टैब बदलने पर पुरानी सामग्री अचानक कटने के बजाय नई में घुल जाती है; किसी सूची से कुछ खोलने पर उसका शीर्षक हेडर तक जाता है; आइकन बार में (जैसे व्हाइटबोर्ड की बार या सिमटी प्रोजेक्ट बार) माउस के नीचे वाला आइकन बड़ा होता है और पड़ोसी भी साथ देते हैं; और उपयोग व कोटा के आँकड़ों में किसी एक पर माउस ले जाने पर बाकी धुंधले हो जाते हैं।'
  }
} satisfies PatchNote
