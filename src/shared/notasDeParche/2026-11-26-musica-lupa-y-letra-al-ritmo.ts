import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-musica-lupa-y-letra-al-ritmo',
  fecha: '2026-11-26',
  tipo: 'arreglo',
  titulo: {
    es: 'La letra de ytm-rs va al ritmo y el buscador se recoge',
    en: 'ytm-rs lyrics keep the beat and the search bar folds away',
    pt: 'A letra do ytm-rs acompanha o ritmo e a busca se recolhe',
    fr: 'Les paroles de ytm-rs suivent le rythme et la recherche se replie',
    zh: 'ytm-rs 歌词跟上节奏，搜索栏可以收起',
    hi: 'ytm-rs के बोल ताल पर चलते हैं और खोज बार छिप जाता है'
  },
  texto: {
    es: 'La letra ya no va y viene ni se va a otra parte: la línea que suena se queda en el centro. En Música, la lupa junto a la fuente abre y recoge el buscador, y la cabecera deja solo la nota musical.',
    en: 'The lyrics no longer jump back and forth or scroll somewhere else: the current line stays in the middle. In Music, the magnifier next to the source opens and folds the search bar, and the header keeps just the music note.',
    pt: 'A letra não vai mais e volta nem pula para outra parte: a linha que toca fica no centro. Em Música, a lupa ao lado da fonte abre e recolhe a busca, e o cabeçalho fica só com a nota musical.',
    fr: 'Les paroles ne font plus d’allers-retours et ne partent plus ailleurs : la ligne en cours reste au centre. Dans Musique, la loupe à côté de la source ouvre et replie la recherche, et l’en-tête ne garde que la note de musique.',
    zh: '歌词不再来回跳动或滚到别处：正在唱的那一行保持在中间。在音乐中，来源旁边的放大镜可以打开和收起搜索栏，标题只保留音符图标。',
    hi: 'बोल अब आगे-पीछे नहीं होते और कहीं और नहीं चले जाते: चल रही पंक्ति बीच में रहती है। संगीत में, स्रोत के पास वाला आवर्धक लेंस खोज बार खोलता और छिपाता है, और ऊपर सिर्फ़ संगीत का निशान रहता है।'
  }
} satisfies PatchNote
