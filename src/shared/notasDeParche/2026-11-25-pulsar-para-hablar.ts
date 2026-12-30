import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-25-pulsar-para-hablar',
  fecha: '2026-11-25',
  tipo: 'destacado',
  titulo: {
    es: 'Pulsar para hablar en «Hablar con kywai»',
    en: 'Push to talk in “Talk to kywai”',
    pt: 'Pressionar para falar em «Falar com o kywai»',
    fr: 'Appuyer pour parler dans « Parler à kywai »',
    zh: "“和 kywai 对话”支持按键说话",
    hi: '«kywai से बात करें» में बोलने के लिए दबाएँ'
  },
  texto: {
    es: 'Elige «Pulsar para hablar» y kywai solo te oye mientras mantienes F8 (o la tecla que quieras), también con kywai en segundo plano: el ruido de fondo ya no la corta. Si nadie habla, la llamada se pone en pausa y no gasta minutos.',
    en: 'Choose “Push to talk” and kywai only hears you while you hold F8 (or any key you like), even with kywai in the background: background noise no longer cuts it off. If nobody talks, the call pauses and uses no minutes.',
    pt: 'Escolha «Pressionar para falar» e o kywai só te ouve enquanto você segura F8 (ou a tecla que quiser), também com o kywai em segundo plano: o ruído de fundo já não a interrompe. Se ninguém fala, a chamada entra em pausa e não gasta minutos.',
    fr: 'Choisis « Appuyer pour parler » et kywai ne t’entend que pendant que tu maintiens F8 (ou la touche de ton choix), même avec kywai en arrière-plan : le bruit de fond ne la coupe plus. Si personne ne parle, l’appel se met en pause et ne consomme pas de minutes.',
    zh: '选择“按键说话”后，只有按住 F8（或你选的任意键）时 kywai 才会听你说话，kywai 在后台时也一样：背景噪音不会再打断它。没人说话时通话会暂停，不消耗分钟数。',
    hi: '«बोलने के लिए दबाएँ» चुनें और kywai आपको सिर्फ़ तब सुनेगा जब आप F8 (या अपनी पसंद की कोई कुंजी) दबाए रखेंगे, kywai बैकग्राउंड में हो तब भी: पीछे का शोर अब इसे नहीं रोकता। अगर कोई नहीं बोलता, तो कॉल रुक जाती है और मिनट खर्च नहीं होते।'
  },
  abrir: 'ajustes:general'
} satisfies PatchNote
