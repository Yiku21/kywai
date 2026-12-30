import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-ytmrs-un-solo-reproductor',
  fecha: '2026-12-01',
  tipo: 'arreglo',
  titulo: {
    es: 'En ytm-rs ya sale un solo reproductor',
    en: 'ytm-rs now shows a single player',
    pt: 'No ytm-rs agora aparece um só reprodutor',
    fr: 'Dans ytm-rs, un seul lecteur s’affiche désormais',
    zh: 'ytm-rs 现在只显示一个播放器',
    hi: 'ytm-rs में अब सिर्फ़ एक ही प्लेयर दिखता है'
  },
  texto: {
    es: 'En Música › ytm-rs se veían dos reproductores a la vez: el de ytm-rs y, debajo, el vídeo de YouTube con su cola que quedó de la otra pestaña. Ahora en ytm-rs solo sale ytm-rs; al pasar a ella lo de YouTube se pausa, y al volver a la pestaña YouTube sigue donde iba.',
    en: 'In Music › ytm-rs two players showed at once: ytm-rs and, below it, the YouTube video with its queue left over from the other tab. Now ytm-rs shows only ytm-rs; switching to it pauses the YouTube one, and going back to the YouTube tab picks up where it was.',
    pt: 'Em Música › ytm-rs apareciam dois reprodutores ao mesmo tempo: o do ytm-rs e, abaixo, o vídeo do YouTube com sua fila que sobrou da outra aba. Agora no ytm-rs só aparece o ytm-rs; ao passar para ele o do YouTube é pausado, e ao voltar para a aba YouTube continua de onde estava.',
    fr: 'Dans Musique › ytm-rs, deux lecteurs s’affichaient en même temps : celui de ytm-rs et, dessous, la vidéo YouTube avec sa file restée de l’autre onglet. Maintenant, dans ytm-rs, seul ytm-rs s’affiche ; en y passant, celui de YouTube se met en pause, et en revenant à l’onglet YouTube il reprend où il en était.',
    zh: '在 音乐 › ytm-rs 中，同时出现了两个播放器：ytm-rs，以及它下面从另一个标签页留下的 YouTube 视频和队列。现在在 ytm-rs 中只显示 ytm-rs；切换过去时 YouTube 的播放会暂停，回到 YouTube 标签页后会从原来的位置继续。',
    hi: 'संगीत › ytm-rs में एक साथ दो प्लेयर दिखते थे: ytm-rs और उसके नीचे दूसरे टैब से बचा YouTube वीडियो अपनी कतार के साथ। अब ytm-rs में सिर्फ़ ytm-rs दिखता है; उस पर आते ही YouTube वाला रुक जाता है और YouTube टैब पर लौटने पर वह जहाँ था वहीं से चलता है।'
  }
} satisfies PatchNote
