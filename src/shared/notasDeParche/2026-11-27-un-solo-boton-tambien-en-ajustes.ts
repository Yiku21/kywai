import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-un-solo-boton-tambien-en-ajustes',
  fecha: '2026-11-27',
  tipo: 'mejora',
  titulo: {
    es: 'Un solo botón de actualizar también en Ajustes',
    en: 'One update button in Settings too',
    pt: 'Um só botão de atualizar também em Ajustes',
    fr: 'Un seul bouton de mise à jour aussi dans les Réglages',
    zh: '设置里也只有一个更新按钮',
    hi: 'सेटिंग्स में भी एक ही अपडेट बटन'
  },
  texto: {
    es: 'En la app de escritorio conectada a kywai Cloud, Ajustes → Acerca de ya no tiene dos filas para actualizar: queda una sola, «Buscar actualizaciones…», que abre la pantalla de actualizaciones. Ahí se ve todo junto: si tu espacio y este ordenador tienen lista la misma versión, «Actualizar ahora» actualiza los dos; si solo falta este ordenador, sale «Actualizar este equipo»; y si la versión aún se está preparando en tu espacio, te dice que esperes.',
    en: 'In the desktop app connected to kywai Cloud, Settings → About no longer has two rows for updating: there is just one, “Check for updates…”, which opens the updates screen. There you see everything together: if your space and this computer have the same version ready, “Update now” updates both; if only this computer is missing it, “Update this device” appears; and if the version is still being prepared in your space, it tells you to wait.',
    pt: 'No app de desktop conectado ao kywai Cloud, Ajustes → Sobre não tem mais duas linhas para atualizar: fica uma só, «Procurar atualizações…», que abre a tela de atualizações. Lá se vê tudo junto: se o seu espaço e este computador têm pronta a mesma versão, «Atualizar agora» atualiza os dois; se só falta este computador, aparece «Atualizar este equipamento»; e se a versão ainda está sendo preparada no seu espaço, ele diz para esperar.',
    fr: 'Dans l’app de bureau connectée à kywai Cloud, Réglages → À propos n’a plus deux lignes pour mettre à jour : il n’en reste qu’une, « Rechercher des mises à jour… », qui ouvre l’écran des mises à jour. On y voit tout ensemble : si ton espace et cet ordinateur ont prête la même version, « Mettre à jour maintenant » met à jour les deux ; s’il ne manque que cet ordinateur, « Mettre à jour cet appareil » apparaît ; et si la version est encore en préparation dans ton espace, il te dit d’attendre.',
    zh: '在连接 kywai Cloud 的桌面应用里，设置 → 关于 不再有两行更新入口：只剩一行“检查更新…”，会打开更新页面。在那里一目了然：如果你的空间和这台电脑都准备好同一个版本，“立即更新”会同时更新两者；如果只差这台电脑，会出现“更新此设备”；如果版本还在你的空间里准备，会提示你等待。',
    hi: 'kywai Cloud से जुड़े डेस्कटॉप ऐप में सेटिंग्स → बारे में अब अपडेट के लिए दो पंक्तियाँ नहीं हैं: सिर्फ़ एक है, «अपडेट खोजें…», जो अपडेट स्क्रीन खोलती है। वहाँ सब कुछ एक साथ दिखता है: अगर आपके स्पेस और इस कंप्यूटर के पास एक ही वर्ज़न तैयार है तो «अभी अपडेट करें» दोनों को अपडेट करता है; अगर सिर्फ़ यह कंप्यूटर बाकी है तो «इस डिवाइस को अपडेट करें» दिखता है; और अगर वर्ज़न अभी आपके स्पेस में तैयार हो रहा है तो वह इंतज़ार करने को कहता है।'
  }
} satisfies PatchNote
