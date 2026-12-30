import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-dictado-entiende-mejor',
  fecha: '2026-12-29',
  tipo: 'arreglo',
  titulo: {
    es: 'El dictado del chat ya no pierde trozos de tu voz cuando kywai está ocupado, corrige antes lo escrito y no enseña lo que no ha entendido bien',
    en: 'Chat dictation no longer loses bits of your voice while kywai is busy, corrects the text sooner and does not show what it did not understand well',
    pt: 'O ditado do chat já não perde partes da sua voz quando o kywai está ocupado, corrige o texto mais cedo e não mostra o que não entendeu bem',
    fr: 'La dictée du chat ne perd plus de morceaux de votre voix quand kywai est occupé, corrige le texte plus tôt et n’affiche pas ce qu’elle a mal compris',
    zh: '聊天听写在 kywai 忙碌时不再丢失语音片段，更早修正文字，也不再显示没听清的内容',
    hi: 'kywai व्यस्त होने पर भी चैट डिक्टेशन अब आपकी आवाज़ के हिस्से नहीं खोता, लिखा हुआ जल्दी सुधारता है और जो ठीक से समझ नहीं आया उसे नहीं दिखाता'
  }
} satisfies PatchNote
