import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-actualizar-un-solo-aviso',
  fecha: '2026-11-30',
  tipo: 'destacado',
  titulo: {
    es: 'Actualizar kywai: un solo aviso, un solo reinicio',
    en: 'Updating kywai: one notice, one restart',
    pt: 'Atualizar o kywai: um só aviso, um só reinício',
    fr: 'Mettre à jour kywai : un seul avis, un seul redémarrage',
    zh: '更新 kywai：只有一个提示，只重启一次',
    hi: 'kywai अपडेट: एक ही सूचना, एक ही रीस्टार्ट'
  },
  texto: {
    es: 'Ya no sale el cuadro de Windows que repetía el aviso: solo la tarjeta de kywai, que dice qué está listo (tu espacio y este equipo) y qué falta. kywai se cierra y se abre una sola vez, y si el instalador falla no se repite en bucle.',
    en: 'The Windows pop-up that repeated the notice is gone: only the kywai card remains, saying what is ready (your space and this device) and what is missing. kywai closes and reopens just once, and if the installer fails it no longer retries in a loop.',
    pt: 'O quadro do Windows que repetia o aviso não aparece mais: só o cartão do kywai, que diz o que está pronto (seu espaço e este equipamento) e o que falta. O kywai fecha e abre uma única vez e, se o instalador falhar, não se repete em loop.',
    fr: 'La fenêtre Windows qui répétait l’avis n’apparaît plus : il ne reste que la carte de kywai, qui dit ce qui est prêt (votre espace et cet appareil) et ce qui manque. kywai se ferme et se rouvre une seule fois, et si l’installateur échoue, il ne boucle plus.',
    zh: '重复提示的 Windows 弹窗不再出现：只保留 kywai 的提示卡，说明哪些已就绪（你的空间和此设备）、还缺什么。kywai 只会关闭并重新打开一次；若安装程序失败，也不会再循环重试。',
    hi: 'सूचना दोहराने वाला Windows पॉप-अप अब नहीं आता: सिर्फ़ kywai का कार्ड रहता है, जो बताता है कि क्या तैयार है (आपका स्पेस और यह डिवाइस) और क्या बाकी है। kywai सिर्फ़ एक बार बंद होकर खुलता है, और इंस्टॉलर विफल हो तो बार-बार कोशिश नहीं करता।'
  }
} satisfies PatchNote
