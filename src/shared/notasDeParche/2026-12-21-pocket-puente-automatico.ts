import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-pocket-puente-automatico',
  fecha: '2026-12-21',
  tipo: 'arreglo',
  titulo: {
    es: 'Abre Bluetooth en el Pocket y activa el puente en Órbita. Si hay un solo Pocket disponible, se conectan automáticamente. La primera vez, introduce el código si Android lo pide.',
    en: 'Open Bluetooth on Pocket and turn on the bridge in Órbita. If only one Pocket is available, it connects automatically. Enter the code if Android asks the first time.',
    pt: 'Abra o Bluetooth no Pocket e ative a ponte no Órbita. Se houver um único Pocket disponível, a conexão é automática. Na primeira vez, digite o código se o Android solicitar.',
    fr: 'Ouvrez Bluetooth sur le Pocket et activez le relais dans Órbita. Si un seul Pocket est disponible, il se connecte automatiquement. La première fois, saisissez le code si Android le demande.',
    zh: '打开 Pocket 上的蓝牙并在 Órbita 中启用桥接。只有一台可用的 Pocket 时会自动连接。首次连接时，请按 Android 提示输入配对码。',
    hi: 'Pocket पर ब्लूटूथ खोलें और Órbita में ब्रिज चालू करें। एक ही Pocket उपलब्ध हो तो वह अपने आप जुड़ जाएगा। पहली बार Android के पूछने पर कोड डालें।'
  }
} satisfies PatchNote
