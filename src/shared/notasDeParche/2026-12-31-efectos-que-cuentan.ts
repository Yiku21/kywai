import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-31-efectos-que-cuentan',
  fecha: '2026-12-31',
  tipo: 'mejora',
  titulo: {
    es: 'Ves cómo va cada agente sin leer',
    en: 'See how each agent is doing without reading',
    pt: 'Veja como está cada agente sem ler',
    fr: 'Voyez où en est chaque agent sans lire',
    zh: '不用看文字也能知道每个智能体的状态',
    hi: 'बिना पढ़े देखें कि हर एजेंट क्या कर रहा है'
  },
  texto: {
    es: 'Una luz recorre el borde del agente que trabaja y se para en ámbar si espera tu decisión. En la llamada, el brillo sigue tu voz y la de kywai, y el botón de enviar tiene un reflejo de metal. Con «Reducir movimiento» todo queda quieto e igual de claro.',
    en: 'A light travels around the working agent and stops in amber when it needs your decision. On a call, the glow follows your voice and kywai’s, and the send button has a metal sheen. With reduced motion everything stays still and just as clear.',
    pt: 'Uma luz percorre a borda do agente que trabalha e para em âmbar se ele espera a sua decisão. Na chamada, o brilho segue a sua voz e a do kywai, e o botão de enviar tem um reflexo de metal. Com movimento reduzido, tudo fica parado e igualmente claro.',
    fr: 'Une lumière parcourt le bord de l’agent qui travaille et s’arrête en ambre s’il attend votre décision. En appel, la lueur suit votre voix et celle de kywai, et le bouton d’envoi a un reflet métallique. Avec les animations réduites, tout reste immobile et aussi clair.',
    zh: '正在工作的智能体边框会有一道光缓缓移动；需要你决定时会停下并变成琥珀色。通话时，光晕会随你和 kywai 的声音变化，发送按钮也有金属光泽。开启“减少动态效果”后，一切静止但同样清楚。',
    hi: 'काम कर रहे एजेंट के किनारे पर एक रोशनी घूमती है और आपके फ़ैसले की ज़रूरत होने पर पीली होकर रुक जाती है। कॉल में चमक आपकी और kywai की आवाज़ के साथ चलती है, और भेजें बटन पर धातु जैसी झलक है। कम गति चुनने पर सब कुछ स्थिर पर उतना ही साफ़ रहता है।'
  }
} satisfies PatchNote
