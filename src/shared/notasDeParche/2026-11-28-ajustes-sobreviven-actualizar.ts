import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-ajustes-sobreviven-actualizar',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Tus ajustes (idioma, tema, color, sonido, cristal) ya no se pierden al actualizar',
    en: 'Your settings (language, theme, colour, sound, glass) are no longer lost when updating',
    pt: 'Suas configurações (idioma, tema, cor, som, vidro) não se perdem mais ao atualizar',
    fr: 'Vos réglages (langue, thème, couleur, son, verre) ne se perdent plus lors d’une mise à jour',
    zh: '更新后不再丢失你的设置（语言、主题、颜色、声音、玻璃效果）',
    hi: 'अपडेट करने पर अब आपकी सेटिंग (भाषा, थीम, रंग, ध्वनि, ग्लास) नहीं खोतीं'
  },
  texto: {
    es: 'Si al actualizar kywai (en kywai Cloud o en la app de escritorio conectada) se vaciaba el almacén de la página, perdías el idioma, el tema, el color, el sonido o el cristal. Ahora tu espacio guarda una copia y, además, la app de escritorio guarda otra en tu equipo; al abrir, kywai recupera lo que falte antes de pintar nada. Lo que ya habías perdido no vuelve: elígelo una vez más y se queda.',
    en: 'When kywai was updated (on kywai Cloud or in the connected desktop app) and the page storage was emptied, you lost your language, theme, colour, sound or glass settings. Now your space keeps a copy and the desktop app keeps another on your computer; on opening, kywai restores whatever is missing before drawing anything. What you had already lost does not come back: choose it once more and it stays.',
    pt: 'Se ao atualizar o kywai (no kywai Cloud ou no app de desktop conectado) o armazenamento da página era esvaziado, você perdia idioma, tema, cor, som ou vidro. Agora seu espaço guarda uma cópia e o app de desktop guarda outra no seu equipamento; ao abrir, o kywai recupera o que faltar antes de desenhar qualquer coisa. O que você já tinha perdido não volta: escolha uma vez mais e fica.',
    fr: 'Quand kywai était mis à jour (sur kywai Cloud ou dans l’app de bureau connectée) et que le stockage de la page se vidait, vous perdiez langue, thème, couleur, son ou verre. Désormais votre espace garde une copie et l’app de bureau en garde une autre sur votre ordinateur ; à l’ouverture, kywai récupère ce qui manque avant d’afficher quoi que ce soit. Ce que vous aviez déjà perdu ne revient pas : choisissez-le une fois de plus et il reste.',
    zh: '以前在更新 kywai（kywai Cloud 或已连接的桌面应用）时，如果页面存储被清空，你的语言、主题、颜色、声音或玻璃效果设置就会丢失。现在你的空间会保存一份副本，桌面应用也会在你的电脑上保存一份；打开时，kywai 会在绘制任何内容之前恢复缺失的设置。已经丢失的无法找回：再选一次，之后就会一直保留。',
    hi: 'पहले kywai अपडेट होने पर (kywai Cloud या जुड़े हुए डेस्कटॉप ऐप में) अगर पेज का स्टोरेज खाली हो जाता था, तो आपकी भाषा, थीम, रंग, ध्वनि या ग्लास सेटिंग खो जाती थीं। अब आपका स्पेस एक प्रति रखता है और डेस्कटॉप ऐप आपके कंप्यूटर पर दूसरी रखता है; खुलते समय kywai कुछ भी दिखाने से पहले जो कमी हो उसे वापस ले आता है। जो आप पहले खो चुके हैं वह वापस नहीं आएगा: उसे एक बार फिर चुनें, फिर वह बना रहेगा।'
  }
} satisfies PatchNote
