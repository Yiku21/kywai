import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-pulsar-para-hablar-hilos',
  fecha: '2026-12-29',
  tipo: 'arreglo',
  titulo: {
    es: 'Las llamadas de los hilos respetan «Pulsar para hablar» y la tecla elegida, también si cambias Ajustes con el hilo abierto.',
    en: 'Thread calls respect push-to-talk and your chosen key, even when you change Settings with the thread open.',
    pt: 'As chamadas dos tópicos respeitam «Premir para falar» e a tecla escolhida, mesmo ao alterar as Definições com o tópico aberto.',
    fr: 'Les appels des fils respectent «Appuyer pour parler» et la touche choisie, même si vous modifiez les Réglages avec le fil ouvert.',
    zh: '对话分支中的通话会遵循“按键说话”和所选快捷键，即使在分支已打开时更改设置也会生效。',
    hi: 'थ्रेड की कॉल में «बोलने के लिए दबाएँ» और चुनी हुई कुंजी लागू होती है, भले ही थ्रेड खुला रहते हुए सेटिंग बदलें।'
  }
} satisfies PatchNote
