import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-ytmrs-minimizar-barra',
  fecha: '2026-11-26',
  tipo: 'mejora',
  titulo: {
    es: 'ytm-rs se minimiza a una barra',
    en: 'ytm-rs minimizes to a bar',
    pt: 'O ytm-rs se minimiza em uma barra',
    fr: 'ytm-rs se réduit en une barre',
    zh: 'ytm-rs 可以最小化为一个控制条',
    hi: 'ytm-rs अब एक बार में छोटा हो जाता है'
  },
  texto: {
    es: 'En Música › ytm-rs, el botón de minimizar junto a la × deja la música en una barra abajo, con atrás, pausa, adelante, me gusta y el volumen, y sigue sonando.',
    en: 'In Music › ytm-rs, the minimize button next to the × leaves the music in a bar at the bottom, with back, pause, next, like and volume, and it keeps playing.',
    pt: 'Em Música › ytm-rs, o botão de minimizar ao lado do × deixa a música em uma barra embaixo, com voltar, pausar, avançar, curtir e volume, e ela continua tocando.',
    fr: 'Dans Musique › ytm-rs, le bouton réduire à côté du × place la musique dans une barre en bas, avec précédent, pause, suivant, j’aime et volume, et elle continue de jouer.',
    zh: '在 音乐 › ytm-rs 中，× 旁边的最小化按钮会把音乐收成底部的一个控制条，带有上一首、暂停、下一首、喜欢和音量，音乐继续播放。',
    hi: 'संगीत › ytm-rs में, × के पास वाला छोटा करने का बटन संगीत को नीचे एक बार में रखता है, जिसमें पिछला, रोकें, अगला, पसंद और आवाज़ है, और संगीत चलता रहता है।'
  }
} satisfies PatchNote
