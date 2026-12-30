import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-orbita-enlace-pocket',
  fecha: '2026-12-21',
  tipo: 'arreglo',
  titulo: {
    es: 'Órbita muestra el estado del puente Bluetooth, pide el código al conectar por primera vez y vuelve a buscar el Pocket si se corta el enlace.',
    en: 'Órbita shows the Bluetooth bridge status, asks for the code on first connection and looks for Pocket again if the connection drops.',
    pt: 'O Órbita mostra o estado da ponte Bluetooth, pede o código na primeira ligação e volta a procurar o Pocket se a ligação cair.',
    fr: 'Órbita affiche l’état du relais Bluetooth, demande le code à la première connexion et recherche à nouveau le Pocket en cas de coupure.',
    zh: 'Órbita 会显示蓝牙桥接状态，首次连接时提示输入配对码，连接中断后自动重新搜索 Pocket。',
    hi: 'Órbita ब्लूटूथ ब्रिज की स्थिति दिखाता है, पहली बार कनेक्ट करते समय कोड माँगता है और कनेक्शन टूटने पर Pocket को फिर से खोजता है।'
  }
} satisfies PatchNote
