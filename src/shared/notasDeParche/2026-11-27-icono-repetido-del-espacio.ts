import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-icono-repetido-del-espacio',
  fecha: '2026-11-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Sin icono repetido en la cabecera del espacio',
    en: 'No duplicate icon in the space header',
    pt: 'Sem ícone repetido no cabeçalho do espaço',
    fr: 'Plus d’icône en double dans l’en-tête de l’espace',
    zh: '空间顶部不再重复显示图标',
    hi: 'स्पेस के हेडर में दोहराया आइकन हटाया'
  },
  texto: {
    es: 'En la cabecera del panel del espacio, el icono del edificio salía dos veces (uno medio tapado detrás de las pestañas Espacio | Amigos). Ahora solo queda el de la pestaña.',
    en: 'In the space panel header, the building icon showed twice (one half hidden behind the Space | Friends tabs). Now only the tab’s icon remains.',
    pt: 'No cabeçalho do painel do espaço, o ícone do edifício aparecia duas vezes (um meio tapado atrás das abas Espaço | Amigos). Agora fica só o da aba.',
    fr: 'Dans l’en-tête du panneau de l’espace, l’icône du bâtiment apparaissait deux fois (l’une à moitié cachée derrière les onglets Espace | Amis). Il ne reste plus que celle de l’onglet.',
    zh: '空间面板顶部的建筑图标出现了两次（一个被“空间 | 好友”标签挡住一半）。现在只保留标签上的那一个。',
    hi: 'स्पेस पैनल के हेडर में इमारत का आइकन दो बार दिखता था (एक «स्पेस | दोस्त» टैब के पीछे आधा छिपा)। अब सिर्फ़ टैब वाला रहता है।'
  }
} satisfies PatchNote
