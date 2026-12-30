import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-ytmrs-sin-ventana-negra',
  fecha: '2026-11-26',
  tipo: 'arreglo',
  titulo: {
    es: 'ytm-rs ya no abre una ventana negra',
    en: 'ytm-rs no longer opens a black window',
    pt: 'O ytm-rs não abre mais uma janela preta',
    fr: 'ytm-rs n’ouvre plus de fenêtre noire',
    zh: 'ytm-rs 不再弹出黑色窗口',
    hi: 'ytm-rs अब काली विंडो नहीं खोलता'
  },
  texto: {
    es: 'Al poner música en Música › ytm-rs salía una ventana negra vacía en Windows. Ahora ytm-rs se queda escondida y solo aparece si pulsas «Abrir su ventana».',
    en: 'Playing music in Music › ytm-rs showed an empty black window on Windows. Now ytm-rs stays hidden and only appears if you press “Open its window”.',
    pt: 'Ao tocar música em Música › ytm-rs aparecia uma janela preta vazia no Windows. Agora o ytm-rs fica escondido e só aparece se você tocar em «Abrir a janela dele».',
    fr: 'En lançant de la musique dans Musique › ytm-rs, une fenêtre noire vide apparaissait sous Windows. Désormais ytm-rs reste caché et n’apparaît que si tu appuies sur « Ouvrir sa fenêtre ».',
    zh: '在 Windows 上，在 音乐 › ytm-rs 中播放音乐时会弹出一个空白的黑色窗口。现在 ytm-rs 会保持隐藏，只有点击“打开它的窗口”时才会出现。',
    hi: 'Windows पर संगीत › ytm-rs में संगीत चलाने पर एक खाली काली विंडो खुल जाती थी। अब ytm-rs छिपा रहता है और केवल «इसकी विंडो खोलें» दबाने पर दिखता है।'
  }
} satisfies PatchNote
