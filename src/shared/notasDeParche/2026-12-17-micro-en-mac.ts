import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-17-micro-en-mac',
  fecha: '2026-12-17',
  tipo: 'arreglo',
  titulo: {
    es: 'En la app de Mac vuelve «Hablar con kywai»',
    en: '“Talk to kywai” is back in the Mac app',
    pt: '«Falar com o kywai» volta ao app de Mac',
    fr: '« Parler avec kywai » revient dans l’app Mac',
    zh: 'Mac 应用中重新出现“与 kywai 对话”',
    hi: 'Mac ऐप में «kywai से बात करें» वापस आ गया'
  },
  texto: {
    es: 'La app de kywai 2.0 en Mac no pedía permiso para el micrófono, y por eso no salía «Hablar con kywai» en Ajustes → Sonido y voz. Ahora lo pide la primera vez que hablas.',
    en: 'The kywai 2.0 Mac app didn’t ask for microphone permission, so “Talk to kywai” didn’t show in Settings → Sound and voice. Now it asks the first time you talk.',
    pt: 'O app kywai 2.0 no Mac não pedia permissão para o microfone, por isso «Falar com o kywai» não aparecia em Ajustes → Som e voz. Agora pede na primeira vez que você fala.',
    fr: 'L’app kywai 2.0 sur Mac ne demandait pas l’accès au micro, donc « Parler avec kywai » n’apparaissait pas dans Réglages → Son et voix. Elle le demande maintenant la première fois que vous parlez.',
    zh: 'Mac 上的 kywai 2.0 应用之前不请求麦克风权限，所以“设置 → 声音与语音”里没有“与 kywai 对话”。现在第一次说话时会请求权限。',
    hi: 'Mac पर kywai 2.0 ऐप माइक्रोफ़ोन की अनुमति नहीं माँगता था, इसलिए सेटिंग्स → ध्वनि और आवाज़ में «kywai से बात करें» नहीं दिखता था। अब पहली बार बोलने पर अनुमति माँगता है।'
  }
} satisfies PatchNote
