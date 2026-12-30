import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-ytmrs-video',
  fecha: '2026-11-26',
  tipo: 'mejora',
  titulo: {
    es: 'El videoclip en la pestaña ytm-rs',
    en: 'The music video in the ytm-rs tab',
    pt: 'O videoclipe na aba ytm-rs',
    fr: 'Le clip dans l’onglet ytm-rs',
    zh: 'ytm-rs 标签页里可以看音乐视频',
    hi: 'ytm-rs टैब में म्यूज़िक वीडियो'
  },
  texto: {
    es: 'En Música › ytm-rs, «Ver el vídeo» pone el videoclip de lo que suena en el sitio de la carátula, sin sonido y al compás de ytm-rs. «Carátula» lo quita.',
    en: 'In Music › ytm-rs, “Watch the video” shows the music video of what’s playing in place of the cover, muted and in time with ytm-rs. “Cover” removes it.',
    pt: 'Em Música › ytm-rs, «Ver o vídeo» mostra o videoclipe do que está tocando no lugar da capa, sem som e no ritmo do ytm-rs. «Capa» o tira.',
    fr: 'Dans Musique › ytm-rs, « Voir la vidéo » affiche le clip de ce qui joue à la place de la pochette, sans son et calé sur ytm-rs. « Pochette » le retire.',
    zh: '在 音乐 › ytm-rs 中，“看视频”会在封面位置播放当前歌曲的音乐视频，静音并与 ytm-rs 同步。点“封面”即可关闭。',
    hi: 'संगीत › ytm-rs में, “वीडियो देखें” चल रहे गाने का म्यूज़िक वीडियो कवर की जगह दिखाता है, बिना आवाज़ के और ytm-rs के साथ तालमेल में। “कवर” उसे हटा देता है।'
  }
} satisfies PatchNote
