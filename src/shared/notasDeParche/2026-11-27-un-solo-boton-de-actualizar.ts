import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-un-solo-boton-de-actualizar',
  fecha: '2026-11-27',
  tipo: 'mejora',
  titulo: {
    es: 'Un solo botón de actualizar, cuando el espacio y tu ordenador están listos',
    en: 'One update button, when your space and your computer are both ready',
    pt: 'Um só botão de atualizar, quando o espaço e o seu computador estão prontos',
    fr: 'Un seul bouton de mise à jour, quand ton espace et ton ordinateur sont prêts',
    zh: '只有一个更新按钮：空间和你的电脑都就绪时才出现',
    hi: 'एक ही अपडेट बटन, जब आपका स्पेस और आपका कंप्यूटर दोनों तैयार हों'
  },
  texto: {
    es: 'En la app de escritorio conectada a kywai Cloud, el aviso de versión nueva ya no sale a medias: solo aparece cuando tu espacio y este ordenador tienen lista la misma versión. Entonces pulsas «Actualizar ahora» y se actualizan los dos, y kywai se reabre sola. Mientras falte uno de los dos, no hay aviso.',
    en: 'In the desktop app connected to kywai Cloud, the new-version notice no longer shows up half-ready: it only appears when your space and this computer both have the same version ready. Then you press “Update now” and both get updated, and kywai reopens by itself. While one of them is missing, there is no notice.',
    pt: 'No app de desktop conectado ao kywai Cloud, o aviso de versão nova não aparece mais pela metade: só aparece quando o seu espaço e este computador têm pronta a mesma versão. Aí você aperta «Atualizar agora», os dois se atualizam e o kywai reabre sozinho. Enquanto faltar um dos dois, não há aviso.',
    fr: 'Dans l’app de bureau connectée à kywai Cloud, l’avis de nouvelle version n’apparaît plus à moitié : il n’apparaît que lorsque ton espace et cet ordinateur ont prête la même version. Tu appuies alors sur « Mettre à jour maintenant », les deux se mettent à jour et kywai se rouvre tout seul. Tant qu’il en manque un, pas d’avis.',
    zh: '在连接 kywai Cloud 的桌面应用里，新版本提示不再只准备好一半：只有当你的空间和这台电脑都准备好同一个版本时才会出现。这时点“立即更新”，两者一起更新，kywai 会自行重新打开。只要有一方没准备好，就不会提示。',
    hi: 'kywai Cloud से जुड़े डेस्कटॉप ऐप में नए वर्ज़न की सूचना अब आधी-अधूरी नहीं दिखती: वह तभी आती है जब आपके स्पेस और इस कंप्यूटर, दोनों के पास एक ही वर्ज़न तैयार हो। तब आप «अभी अपडेट करें» दबाते हैं, दोनों अपडेट हो जाते हैं और kywai अपने आप दोबारा खुल जाता है। जब तक एक भी कम है, कोई सूचना नहीं।'
  }
} satisfies PatchNote
