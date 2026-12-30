import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-aviso-version-sin-morado',
  fecha: '2026-11-26',
  tipo: 'mejora',
  titulo: {
    es: 'El aviso de versión nueva ya no es morado',
    en: 'The new-version notice is no longer purple',
    pt: 'O aviso de versão nova não é mais roxo',
    fr: 'L’avis de nouvelle version n’est plus violet',
    zh: '新版本提示不再是紫色',
    hi: 'नए संस्करण की सूचना अब बैंगनी नहीं है'
  },
  texto: {
    es: 'En «Hay una versión nueva de kywai», el icono, su fondo y el borde del aviso pasan del morado al azul de kywai.',
    en: 'In “There is a new version of kywai”, the icon, its background and the notice border go from purple to kywai blue.',
    pt: 'Em «Há uma versão nova do kywai», o ícone, o fundo dele e a borda do aviso passam do roxo para o azul do kywai.',
    fr: 'Dans « Il y a une nouvelle version de kywai », l’icône, son fond et la bordure de l’avis passent du violet au bleu de kywai.',
    zh: '在“kywai 有新版本”提示中，图标、图标背景和提示边框由紫色改为 kywai 蓝色。',
    hi: '«kywai का नया संस्करण उपलब्ध है» में आइकन, उसकी पृष्ठभूमि और सूचना की सीमा बैंगनी से kywai के नीले रंग में बदल गई हैं।'
  }
} satisfies PatchNote
