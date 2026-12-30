import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-17-avisos-de-mensajes-nuevos',
  fecha: '2026-12-17',
  tipo: 'destacado',
  titulo: {
    es: 'kywai te avisa cuando te escriben por Teams, correo y tus otras apps',
    en: 'kywai tells you when someone writes to you on Teams, email and your other apps',
    pt: 'O kywai avisa quando lhe escrevem pelo Teams, e-mail e as suas outras apps',
    fr: 'kywai vous prévient quand on vous écrit sur Teams, par e-mail et dans vos autres apps',
    zh: '有人通过 Teams、邮件和你的其他应用给你写信时，kywai 会提醒你',
    hi: 'जब कोई Teams, ईमेल या आपके दूसरे ऐप्स पर लिखता है, kywai आपको बताता है'
  },
  texto: {
    es: 'Si te responden por Teams, te llega un correo o te comparten un documento en una app conectada, el Agente kywai lo lee y, si es para ti, te avisa en «Te necesita», en el móvil y en kywai pocket. Está encendido para todos; se ve y se apaga en Ajustes → Conectores.',
    en: 'If someone replies on Teams, an email arrives or a document is shared with you in a connected app, the kywai Agent reads it and, if it is for you, tells you in “Needs you”, on your phone and on kywai pocket. It is on for everyone; see it or turn it off in Settings → Connectors.',
    pt: 'Se lhe respondem pelo Teams, chega um e-mail ou partilham um documento numa app conectada, o Agente kywai lê e, se for para si, avisa em «Precisa de si», no telemóvel e no kywai pocket. Está ligado para todos; veja-o ou desligue-o em Ajustes → Conectores.',
    fr: 'Si on vous répond sur Teams, qu’un e-mail arrive ou qu’on vous partage un document dans une app connectée, l’Agent kywai le lit et, si c’est pour vous, vous prévient dans « Vous attend », sur votre téléphone et sur kywai pocket. C’est activé pour tous ; à voir ou désactiver dans Réglages → Connecteurs.',
    zh: '如果有人在 Teams 上回复你、收到邮件，或在已连接的应用中与你共享文档，kywai 智能体会阅读它；如果与你有关，就在“需要你”、手机和 kywai pocket 上提醒你。默认对所有人开启，可在 设置 → 连接器 中查看或关闭。',
    hi: 'अगर कोई Teams पर जवाब दे, ईमेल आए या किसी जुड़े ऐप में दस्तावेज़ साझा हो, तो kywai एजेंट उसे पढ़ता है और अगर वह आपके लिए है तो «आपकी ज़रूरत है», फ़ोन और kywai pocket पर बताता है। यह सबके लिए चालू है; सेटिंग्स → कनेक्टर्स में देखें या बंद करें।'
  }
} satisfies PatchNote
