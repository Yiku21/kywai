import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-comprobar-actualizaciones',
  fecha: '2026-12-21',
  tipo: 'arreglo',
  titulo: {
    es: 'Al abrir Actualizaciones en kywai Cloud, la app de escritorio comprueba su versión y la de tu espacio sin esperar al siguiente aviso.',
    en: 'When you open Updates in kywai Cloud, the desktop app checks both its version and your workspace’s without waiting for the next notification.',
    pt: 'Ao abrir Atualizações no kywai Cloud, o aplicativo verifica a própria versão e a do seu espaço sem esperar pelo próximo aviso.',
    fr: 'Quand vous ouvrez les mises à jour dans kywai Cloud, l’application de bureau vérifie sa version et celle de votre espace sans attendre le prochain avis.',
    zh: '在 kywai Cloud 中打开更新窗口时，桌面应用会立即检查应用和空间的版本，无需等待下次通知。',
    hi: 'kywai Cloud में अपडेट खोलते ही डेस्कटॉप ऐप अपने और आपके स्पेस के संस्करण की जाँच करता है। अब अगली सूचना का इंतज़ार नहीं करना पड़ता।'
  }
} satisfies PatchNote
