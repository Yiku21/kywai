import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-17-pocket-bluetooth-al-arrancar',
  fecha: '2026-12-17',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai pocket ya no se reinicia con «Fallo 4, paso 8» al encender el Bluetooth mientras busca tu Wi-Fi.',
    en: 'kywai pocket no longer restarts with “Fallo 4, paso 8” when it turns on Bluetooth while looking for your Wi-Fi.',
    pt: 'O kywai pocket não reinicia mais com “Fallo 4, paso 8” ao ligar o Bluetooth enquanto procura o seu Wi-Fi.',
    fr: 'kywai pocket ne redémarre plus avec « Fallo 4, paso 8 » quand il active le Bluetooth en cherchant votre Wi-Fi.',
    zh: 'kywai pocket 在寻找你的 Wi-Fi 时开启蓝牙，不会再显示“Fallo 4, paso 8”并重启。',
    hi: 'kywai pocket अब आपका Wi-Fi ढूंढते समय Bluetooth चालू करने पर «Fallo 4, paso 8» के साथ रीस्टार्ट नहीं होता।'
  }
} satisfies PatchNote
