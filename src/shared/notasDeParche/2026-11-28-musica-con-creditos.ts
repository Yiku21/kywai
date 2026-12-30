import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-musica-con-creditos',
  fecha: '2026-11-28',
  tipo: 'mejora',
  titulo: {
    es: 'Música kywai en kywai Cloud con créditos, sin clave de Gemini',
    en: 'Music kywai in kywai Cloud with credits, no Gemini key needed',
    pt: 'Música kywai no kywai Cloud com créditos, sem chave do Gemini',
    fr: 'Musique kywai dans kywai Cloud avec des crédits, sans clé Gemini',
    zh: 'kywai Cloud 中的 Music kywai 使用积分，无需 Gemini 密钥',
    hi: 'kywai Cloud में Music kywai क्रेडिट से, Gemini कुंजी की ज़रूरत नहीं'
  },
  texto: {
    es: 'En kywai Cloud, «/musica» y Música kywai ya no necesitan tu clave de Gemini: la música la hace kywai y se paga con créditos kywai (16 una canción y 8 un clip de 30 s). Si no sale, no se cobra nada; si no tienes créditos, el chat te lo dice. Fuera de la nube sigue usando tu clave de Gemini.',
    en: 'In kywai Cloud, “/musica” and Music kywai no longer need your Gemini key: kywai makes the music and it is paid with kywai credits (16 for a song and 8 for a 30 s clip). If it fails nothing is charged; if you have no credits, the chat tells you. Outside the cloud it still uses your Gemini key.',
    pt: 'No kywai Cloud, «/musica» e a Música kywai já não precisam da tua chave do Gemini: a música é feita pelo kywai e paga-se com créditos kywai (16 uma canção e 8 um clipe de 30 s). Se não sair, não se cobra nada; se não tiveres créditos, o chat avisa. Fora da nuvem continua a usar a tua chave do Gemini.',
    fr: 'Dans kywai Cloud, « /musica » et Musique kywai n’ont plus besoin de ta clé Gemini : kywai fait la musique et elle se paie avec des crédits kywai (16 une chanson et 8 un clip de 30 s). Si elle ne sort pas, rien n’est facturé ; si tu n’as plus de crédits, le chat te le dit. Hors du cloud, ta clé Gemini reste utilisée.',
    zh: '在 kywai Cloud 中，“/musica” 和 Music kywai 不再需要你的 Gemini 密钥：音乐由 kywai 制作，用 kywai 积分支付（一首歌 16 积分，30 秒片段 8 积分）。如果没有生成成功，不会扣费；积分不足时聊天会提示你。在云之外仍使用你的 Gemini 密钥。',
    hi: 'kywai Cloud में «/musica» और Music kywai को अब आपकी Gemini कुंजी नहीं चाहिए: संगीत kywai बनाता है और उसका भुगतान kywai क्रेडिट से होता है (गाना 16 और 30 सेकंड की क्लिप 8)। न बने तो कुछ नहीं कटता; क्रेडिट न हों तो चैट बता देता है। क्लाउड के बाहर आपकी Gemini कुंजी ही इस्तेमाल होती है।'
  }
} satisfies PatchNote
