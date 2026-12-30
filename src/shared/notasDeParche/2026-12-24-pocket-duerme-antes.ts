import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-pocket-duerme-antes',
  fecha: '2026-12-24',
  tipo: 'mejora',
  titulo: {
    es: 'Pocket gasta menos batería: duerme también cuando la pantalla se apaga sola, y antes al bloquearlo.',
    en: 'Pocket uses less battery: it now also sleeps when the screen turns off by itself, and sooner when locked.',
    pt: 'O Pocket gasta menos bateria: também dorme quando a tela se apaga sozinha e mais cedo ao ser bloqueado.',
    fr: 'Pocket consomme moins : il se met aussi en veille quand l’écran s’éteint seul, et plus vite une fois verrouillé.',
    zh: 'Pocket 更省电：屏幕自动熄灭后也会休眠，锁定后休眠更快。',
    hi: 'Pocket कम बैटरी खर्च करता है: स्क्रीन अपने आप बंद होने पर भी सोता है, और लॉक करने पर जल्दी सोता है।'
  }
} satisfies PatchNote
