import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-18-pocket-espera-2-minutos',
  fecha: '2026-12-18',
  tipo: 'mejora',
  solo: 'nube',
  titulo: {
    es: 'kywai pocket sigue en la llamada 2 minutos',
    en: 'kywai pocket stays on the call for 2 minutes',
    pt: 'O kywai pocket fica na chamada por 2 minutos',
    fr: 'kywai pocket reste en ligne 2 minutes',
    zh: 'kywai pocket 会保持通话 2 分钟',
    hi: 'kywai pocket अब 2 मिनट तक कॉल पर रहता है'
  },
  texto: {
    es: 'Tras su última frase, el pocket espera 2 minutos (antes 20 segundos) antes de colgar solo. Si vuelves a preguntar en ese rato, contesta al momento, sin volver a conectar.',
    en: 'After its last sentence, the pocket waits 2 minutes (previously 20 seconds) before hanging up on its own. If you ask again in that time, it answers right away without reconnecting.',
    pt: 'Depois da última frase, o pocket espera 2 minutos (antes 20 segundos) antes de desligar sozinho. Se você perguntar de novo nesse tempo, ele responde na hora, sem reconectar.',
    fr: 'Après sa dernière phrase, le pocket attend 2 minutes (avant 20 secondes) avant de raccrocher tout seul. Si vous reposez une question pendant ce temps, il répond tout de suite, sans se reconnecter.',
    zh: '说完最后一句后，pocket 会等 2 分钟（以前是 20 秒）才自动挂断。在这段时间内再提问，它会立即回答，无需重新连接。',
    hi: 'अपने आखिरी वाक्य के बाद pocket खुद कॉल काटने से पहले 2 मिनट (पहले 20 सेकंड) इंतज़ार करता है। इस दौरान फिर पूछें तो बिना दोबारा जुड़े तुरंत जवाब देता है।'
  }
} satisfies PatchNote
