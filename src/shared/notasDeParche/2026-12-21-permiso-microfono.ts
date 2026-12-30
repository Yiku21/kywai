import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-permiso-microfono',
  fecha: '2026-12-21',
  tipo: 'destacado',
  titulo: {
    es: 'El micrófono ya funciona en Mac, y kywai te guía para darle permiso',
    en: 'The microphone now works on Mac, and kywai guides you to allow it',
    pt: 'O microfone já funciona no Mac, e o kywai guia você para permiti-lo',
    fr: 'Le micro fonctionne enfin sur Mac, et kywai vous guide pour l’autoriser',
    zh: 'Mac 上的麦克风现在可以用了，kywai 会引导你授予权限',
    hi: 'Mac पर माइक्रोफ़ोन अब चलता है, और kywai अनुमति देने में मदद करता है'
  },
  texto: {
    es: 'En Mac, «Hablar con kywai» fallaba con un error en inglés porque la app no pedía el micrófono al sistema. Ahora sí lo pide, y la primera vez que abres kywai en Mac o Windows sale «Permisos de kywai»: pulsa «Probar el micrófono» y, si el sistema no deja, te explica paso a paso dónde activarlo con un botón que abre el ajuste justo. Si alguna vez falla al hablar, salen los mismos pasos. También está en Ajustes → Sonido y voz.',
    en: 'On Mac, “Talk to kywai” failed with an error because the app did not ask the system for the microphone. Now it does, and the first time you open kywai on Mac or Windows you get “kywai permissions”: click “Test the microphone” and, if the system blocks it, it explains step by step where to turn it on, with a button that opens the right setting. If talking ever fails, the same steps appear. It is also in Settings → Sound and voice.',
    pt: 'No Mac, “Falar com o kywai” falhava com um erro porque a app não pedia o microfone ao sistema. Agora pede, e na primeira vez que você abre o kywai no Mac ou no Windows aparece “Permissões do kywai”: clique em “Testar o microfone” e, se o sistema bloquear, ele explica passo a passo onde ativar, com um botão que abre o ajuste certo. Se falhar ao falar, aparecem os mesmos passos. Também está em Ajustes → Som e voz.',
    fr: 'Sur Mac, « Parler à kywai » échouait avec une erreur car l’app ne demandait pas le micro au système. C’est corrigé, et la première fois que vous ouvrez kywai sur Mac ou Windows, « Autorisations de kywai » s’affiche : cliquez sur « Tester le micro » et, si le système bloque, il explique pas à pas où l’activer, avec un bouton qui ouvre le bon réglage. Si la voix échoue un jour, les mêmes étapes apparaissent. C’est aussi dans Réglages → Son et voix.',
    zh: '在 Mac 上，「和 kywai 对话」会报错，因为应用没有向系统申请麦克风。现在会申请了；第一次在 Mac 或 Windows 上打开 kywai 时会出现「kywai 的权限」：点击「测试麦克风」，如果系统阻止，它会一步步说明在哪里开启，并提供直接打开对应设置的按钮。以后对话失败时也会显示同样的步骤。也可在「设置 → 声音与语音」中找到。',
    hi: 'Mac पर “kywai से बात करें” एक त्रुटि के साथ विफल हो जाता था क्योंकि ऐप सिस्टम से माइक्रोफ़ोन नहीं माँगता था। अब माँगता है, और Mac या Windows पर पहली बार kywai खोलने पर “kywai की अनुमतियाँ” दिखता है: “माइक्रोफ़ोन जाँचें” दबाएँ और अगर सिस्टम रोके, तो यह कदम-दर-कदम बताता है कि कहाँ चालू करना है, सही सेटिंग खोलने वाले बटन के साथ। बात करते समय कभी विफल हो, तो यही कदम दिखते हैं। यह Settings → Sound and voice में भी है।'
  }
} satisfies PatchNote
