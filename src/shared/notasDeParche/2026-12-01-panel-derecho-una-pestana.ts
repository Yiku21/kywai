import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-panel-derecho-una-pestana',
  fecha: '2026-12-01',
  tipo: 'arreglo',
  titulo: {
    es: 'Panel derecho: una sola cosa a la vez (Espacio, Amigos, kywai Colab o Música)',
    en: 'Right panel: one thing at a time (Space, Friends, kywai Colab or Music)',
    pt: 'Painel direito: uma coisa de cada vez (Espaço, Amigos, kywai Colab ou Música)',
    fr: 'Panneau de droite : une seule chose à la fois (Espace, Amis, kywai Colab ou Musique)',
    zh: '右侧面板：一次只显示一项（空间、好友、kywai Colab 或音乐）',
    hi: 'दायाँ पैनल: एक बार में एक ही चीज़ (स्पेस, दोस्त, kywai Colab या संगीत)'
  },
  texto: {
    es: 'Antes, con kywai Colab abierto el botón de música no mostraba nada, y desde Amigos la música se encimaba al panel. Ahora, al pulsar una de esas burbujas se cierra la anterior y solo sale la que pulsaste. Si hay una canción sonando, no se corta: se queda en la barra pequeña (carátula y botones) abajo a la izquierda y sigue sonando; sin canción, el panel de música se cierra.',
    en: 'Before, with kywai Colab open the music button showed nothing, and from Friends the music panel piled on top. Now pressing one of those bubbles closes the previous one and shows only the one you pressed. If a song is playing it is not cut off: it stays in the small bar (cover and buttons) at the bottom left and keeps playing; with no song, the music panel just closes.',
    pt: 'Antes, com o kywai Colab aberto o botão de música não mostrava nada, e a partir de Amigos a música ficava sobreposta ao painel. Agora, ao tocar numa dessas bolhas, a anterior fecha e só aparece a que tocou. Se houver uma música a tocar, não é cortada: fica na barra pequena (capa e botões) em baixo à esquerda e continua a tocar; sem música, o painel de música fecha.',
    fr: 'Avant, avec kywai Colab ouvert, le bouton musique n’affichait rien, et depuis Amis la musique se superposait au panneau. Désormais, toucher l’une de ces bulles ferme la précédente et n’affiche que celle touchée. Si un morceau est en cours, il n’est pas coupé : il reste dans la petite barre (pochette et boutons) en bas à gauche et continue de jouer ; sans morceau, le panneau musique se ferme.',
    zh: '以前，打开 kywai Colab 时点音乐按钮没有任何反应，而在好友页打开音乐会叠在面板上。现在点其中一个按钮会关闭上一个，只显示你点的那个。如果正在播放歌曲，不会被中断：它会缩成左下角的小栏（封面和按钮）继续播放；没有歌曲时，音乐面板直接关闭。',
    hi: 'पहले kywai Colab खुला होने पर संगीत बटन कुछ नहीं दिखाता था, और दोस्त वाले पैनल पर संगीत ऊपर चढ़ जाता था। अब इनमें से किसी बटन को दबाने पर पिछला बंद हो जाता है और सिर्फ़ दबाया हुआ दिखता है। अगर गाना चल रहा हो तो वह रुकता नहीं: नीचे बाईं ओर छोटी पट्टी (कवर और बटन) में चलता रहता है; गाना न हो तो संगीत पैनल बंद हो जाता है।'
  }
} satisfies PatchNote
