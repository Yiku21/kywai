import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-17-voz-tres-opciones-con-precio',
  fecha: '2026-12-17',
  tipo: 'mejora',
  solo: 'nube',
  titulo: {
    es: '«Hablar con kywai»: tres opciones con su precio',
    en: '“Talk to kywai”: three options with their price',
    pt: '«Falar com o kywai»: três opções com o seu preço',
    fr: '« Parler avec kywai » : trois options avec leur prix',
    zh: '“与 kywai 对话”：三个选项，价格一目了然',
    hi: '«kywai से बात करें»: तीन विकल्प, कीमत के साथ'
  },
  texto: {
    es: 'En Ajustes → «Hablar con kywai» un solo selector: tu propia clave de Gemini (gratis), el Gemini de kywai (5 créditos por minuto) o la voz de kywai (30 minutos gratis al mes y después 2 créditos por minuto). Se usa lo que elijas, aunque tengas una clave guardada.',
    en: 'In Settings → “Talk to kywai”, one picker: your own Gemini key (free), kywai’s Gemini (5 credits per minute) or the kywai voice (30 free minutes a month, then 2 credits per minute). Whatever you pick is used, even if you have a saved key.',
    pt: 'Em Ajustes → «Falar com o kywai», um só seletor: a sua própria chave do Gemini (grátis), o Gemini do kywai (5 créditos por minuto) ou a voz do kywai (30 minutos grátis por mês e depois 2 créditos por minuto). Usa-se o que escolher, mesmo com uma chave guardada.',
    fr: 'Dans Réglages → « Parler avec kywai », un seul sélecteur : votre propre clé Gemini (gratuit), le Gemini de kywai (5 crédits par minute) ou la voix de kywai (30 minutes gratuites par mois, puis 2 crédits par minute). C’est votre choix qui est utilisé, même avec une clé enregistrée.',
    zh: '在“设置 → 与 kywai 对话”中只有一个选择：你自己的 Gemini 密钥（免费）、kywai 的 Gemini（每分钟 5 积分）或 kywai 语音（每月 30 分钟免费，之后每分钟 2 积分）。即使已保存密钥，也按你的选择使用。',
    hi: 'सेटिंग्स → «kywai से बात करें» में एक ही चुनाव: आपकी अपनी Gemini कुंजी (मुफ़्त), kywai का Gemini (हर मिनट 5 क्रेडिट) या kywai की आवाज़ (हर महीने 30 मिनट मुफ़्त, फिर हर मिनट 2 क्रेडिट)। कुंजी सहेजी हो तब भी आपका चुनाव ही इस्तेमाल होता है।'
  }
} satisfies PatchNote
