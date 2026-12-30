import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-nube-y-equipo-misma-version',
  fecha: '2026-11-27',
  tipo: 'mejora',
  titulo: {
    es: 'La nube y la app de tu ordenador, siempre en la misma versión',
    en: 'The cloud and the app on your computer, always on the same version',
    pt: 'A nuvem e o app do seu computador, sempre na mesma versão',
    fr: 'Le cloud et l’app de ton ordinateur, toujours dans la même version',
    zh: '云端和你电脑上的应用，始终是同一个版本',
    hi: 'क्लाउड और आपके कंप्यूटर का ऐप, हमेशा एक ही वर्ज़न पर'
  },
  texto: {
    es: 'Tu espacio de kywai Cloud ya no se adelanta a la app de escritorio: se actualiza con el código de la última versión publicada, así que las dos salen a la vez. Y en la app de escritorio, «Actualizar ahora» cambia tu espacio y, si hay una versión nueva para ese ordenador, la instala después y kywai se reabre sola. Ya no hace falta ir a Ajustes → Acerca de → «Actualizar este equipo».',
    en: 'Your kywai Cloud space no longer gets ahead of the desktop app: it updates with the code of the latest published version, so both come out together. And in the desktop app, “Update now” updates your space and, if there is a newer version for that computer, installs it afterwards and kywai reopens by itself. You no longer need to go to Settings → About → “Update this device”.',
    pt: 'O seu espaço no kywai Cloud não se adianta mais ao app de desktop: ele se atualiza com o código da última versão publicada, então os dois saem juntos. E no app de desktop, «Atualizar agora» atualiza o seu espaço e, se houver uma versão nova para esse computador, a instala depois e o kywai reabre sozinho. Não é mais preciso ir a Ajustes → Sobre → «Atualizar este equipamento».',
    fr: 'Ton espace kywai Cloud ne prend plus d’avance sur l’app de bureau : il se met à jour avec le code de la dernière version publiée, donc les deux sortent en même temps. Et dans l’app de bureau, « Mettre à jour maintenant » met à jour ton espace puis, s’il existe une version plus récente pour cet ordinateur, l’installe et kywai se rouvre tout seul. Plus besoin d’aller dans Réglages → À propos → « Mettre à jour cet appareil ».',
    zh: '你的 kywai Cloud 空间不再比桌面应用抢先：它使用最新已发布版本的代码更新，所以两者同时发布。在桌面应用里，“立即更新”会更新你的空间，如果这台电脑有新版本，之后会自动安装，kywai 会自行重新打开。不必再去 设置 → 关于 → “更新此设备”。',
    hi: 'आपका kywai Cloud स्पेस अब डेस्कटॉप ऐप से आगे नहीं निकलता: वह आख़िरी प्रकाशित वर्ज़न के कोड से अपडेट होता है, इसलिए दोनों साथ-साथ आते हैं। और डेस्कटॉप ऐप में «अभी अपडेट करें» आपका स्पेस अपडेट करता है और, अगर उस कंप्यूटर के लिए नया वर्ज़न है, तो उसे बाद में इंस्टॉल करता है और kywai अपने आप दोबारा खुल जाता है। अब सेटिंग्स → बारे में → «इस डिवाइस को अपडेट करें» में जाने की ज़रूरत नहीं।'
  }
} satisfies PatchNote
