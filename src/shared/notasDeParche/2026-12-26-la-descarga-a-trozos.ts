import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-26-la-descarga-a-trozos',
  fecha: '2026-12-26',
  tipo: 'arreglo',
  titulo: {
    es: 'Si la conexión va y viene, kywai baja la versión nueva por varias conexiones y cambia la que vaya lenta sin perder lo bajado.',
    en: 'If your connection comes and goes, kywai downloads the new version over several connections and swaps any slow one without losing progress.',
    pt: 'Se a conexão vai e volta, o kywai baixa a nova versão por várias conexões e troca a que estiver lenta sem perder o que já baixou.',
    fr: 'Si la connexion va et vient, kywai télécharge la nouvelle version par plusieurs connexions et remplace celle qui est lente sans rien perdre.',
    zh: '网络时好时坏时，kywai 会用多个连接下载新版本，并替换较慢的连接，已下载的部分不会丢失。',
    hi: 'कनेक्शन आता-जाता रहे तो kywai नया वर्शन कई कनेक्शनों से डाउनलोड करता है और धीमे कनेक्शन को बदल देता है, डाउनलोड हुआ हिस्सा खोए बिना।'
  }
} satisfies PatchNote
