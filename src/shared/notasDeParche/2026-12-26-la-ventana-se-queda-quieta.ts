import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-26-la-ventana-se-queda-quieta',
  fecha: '2026-12-26',
  tipo: 'arreglo',
  titulo: {
    es: 'En Windows, actualizar ya no parece cerrar y abrir kywai',
    en: 'On Windows, updating no longer looks like kywai closing and opening',
    pt: 'No Windows, atualizar já não parece fechar e abrir o kywai',
    fr: 'Sous Windows, une mise à jour ne ressemble plus à une fermeture de kywai',
    zh: '在 Windows 上，更新时不再像是 kywai 关闭又打开',
    hi: 'Windows पर अपडेट के दौरान अब ऐसा नहीं लगता कि kywai बंद होकर खुल रहा है'
  },
  texto: {
    es: 'El cambio a la versión nueva se hace sin la animación de cerrar y abrir ventanas.',
    en: 'The switch to the new version happens without the animation of windows closing and opening.',
    pt: 'A troca para a nova versão acontece sem a animação de fechar e abrir janelas.',
    fr: 'Le passage à la nouvelle version se fait sans l’animation de fermeture et d’ouverture des fenêtres.',
    zh: '切换到新版本时，不再出现窗口关闭和打开的动画。',
    hi: 'नए संस्करण पर जाते समय विंडो बंद होने और खुलने का एनिमेशन नहीं दिखता।'
  }
} satisfies PatchNote
