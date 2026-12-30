import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-pocket-codigo-bluetooth',
  fecha: '2026-12-21',
  tipo: 'arreglo',
  titulo: {
    es: 'El Pocket inicia el emparejamiento con el panel Bluetooth abierto. Órbita indica dónde se interrumpió el enlace y permite reintentarlo desde Android.',
    en: 'Pocket starts pairing when the Bluetooth panel is open. Órbita shows where the connection failed and lets you retry through Android.',
    pt: 'O Pocket inicia o emparelhamento com o painel Bluetooth aberto. O Órbita indica onde a ligação falhou e permite tentar novamente pelo Android.',
    fr: 'Le Pocket lance l’appairage quand le panneau Bluetooth est ouvert. Órbita indique où la connexion a échoué et permet de réessayer depuis Android.',
    zh: '蓝牙面板打开时，Pocket 会发起配对。Órbita 会显示连接失败的步骤，并允许通过 Android 重试。',
    hi: 'ब्लूटूथ पैनल खुला होने पर Pocket पेयरिंग शुरू करता है। Órbita बताता है कि कनेक्शन किस चरण पर रुका और Android से फिर कोशिश करने देता है।'
  }
} satisfies PatchNote
