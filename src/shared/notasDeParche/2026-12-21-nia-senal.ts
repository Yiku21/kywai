import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-nia-senal',
  fecha: '2026-12-21',
  tipo: 'arreglo',
  titulo: {
    es: 'Nia descarta mejor el ruido constante y evita repetir el reconocimiento de una misma grabación al soltar el botón del Pocket.',
    en: 'Nia filters out steady noise more reliably and avoids transcribing the same recording again when you release the Pocket button.',
    pt: 'A Nia filtra melhor o ruído constante e evita transcrever a mesma gravação de novo quando você solta o botão do Pocket.',
    fr: 'Nia filtre mieux les bruits continus et évite de retranscrire le même enregistrement quand vous relâchez le bouton du Pocket.',
    zh: 'Nia 能更好地过滤持续噪声，并在松开 Pocket 按钮时避免重复转录同一段录音。',
    hi: 'Nia लगातार आने वाले शोर को बेहतर ढंग से फ़िल्टर करती है और Pocket का बटन छोड़ने पर उसी रिकॉर्डिंग को दोबारा लिखने से बचती है।'
  }
} satisfies PatchNote
