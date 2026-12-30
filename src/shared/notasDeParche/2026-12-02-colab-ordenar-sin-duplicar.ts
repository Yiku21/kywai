import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-02-colab-ordenar-sin-duplicar',
  fecha: '2026-12-02',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai Colab: al pedir que ordene o arregle un tablero, el agente sustituye el marco viejo del mismo tema en su sitio (con su fondo), pasa a fichas lo que solo estaba allí y borra lo viejo, en vez de poner fichas nuevas encima o duplicadas; y ya no puede llenar un marco de notas sueltas.',
    en: 'kywai Colab: when you ask an agent to tidy or fix a board, it replaces the old frame of the same topic in place (with its background), turns whatever was only there into cards and removes the old ones, instead of stacking new cards on top or duplicating them; and it can no longer fill a frame with loose notes.',
    pt: 'kywai Colab: ao pedir que arrume ou corrija um quadro, o agente substitui o marco antigo do mesmo tema no seu lugar (com o fundo), passa a fichas o que só estava lá e apaga o antigo, em vez de pôr fichas novas por cima ou duplicadas; e já não pode encher um marco de notas soltas.',
    fr: 'kywai Colab : quand tu demandes de ranger ou corriger un tableau, l’agent remplace l’ancien cadre du même thème à sa place (avec son fond), transforme en fiches ce qui n’était que là et supprime l’ancien, au lieu d’empiler de nouvelles fiches par-dessus ou en double ; et il ne peut plus remplir un cadre de notes isolées.',
    zh: 'kywai Colab：当你让智能体整理或修复看板时，它会在原位置替换同一主题的旧框架（带背景），把只在那里出现的内容转成卡片并删除旧的，而不是把新卡片叠在上面或重复；它也不能再往框架里塞零散便签。',
    hi: 'kywai Colab: जब तुम एजेंट से बोर्ड सजाने या ठीक करने को कहते हो, तो वह उसी विषय के पुराने फ़्रेम को उसी जगह (पृष्ठभूमि के साथ) बदल देता है, जो सिर्फ़ वहीं था उसे कार्ड बनाता है और पुराना हटा देता है, नए कार्ड ऊपर रखने या दोहराने के बजाय; और अब वह किसी फ़्रेम को अलग-अलग नोट्स से नहीं भर सकता।'
  }
} satisfies PatchNote
