import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-claves-siempre-cifradas',
  fecha: '2026-12-15',
  tipo: 'mejora',
  titulo: {
    es: 'Las claves de API y los secretos de los proyectos ya nunca se guardan sin cifrar: en un Linux sin llavero se cifran con una clave propia de kywai, y las que una versión anterior dejó en claro se cifran solas.',
    en: 'API keys and project secrets are never stored unencrypted anymore: on Linux without a keyring they are encrypted with kywai’s own key, and any an earlier version left in plain text are encrypted automatically.',
    pt: 'As chaves de API e os segredos dos projetos nunca mais são guardados sem criptografia: num Linux sem chaveiro são criptografados com uma chave própria do kywai, e os que uma versão anterior deixou em texto simples são criptografados sozinhos.',
    fr: 'Les clés d’API et les secrets des projets ne sont plus jamais enregistrés en clair : sur un Linux sans trousseau, ils sont chiffrés avec une clé propre à kywai, et ceux qu’une version précédente avait laissés en clair sont chiffrés automatiquement.',
    zh: 'API 密钥和项目机密不再以明文保存：在没有密钥环的 Linux 上会用 kywai 自己的密钥加密，旧版本留下的明文也会自动加密。',
    hi: 'API कुंजियाँ और प्रोजेक्ट के सीक्रेट अब कभी बिना एन्क्रिप्शन के नहीं सहेजे जाते: बिना कीरिंग वाले Linux पर ये kywai की अपनी कुंजी से एन्क्रिप्ट होते हैं, और पिछले संस्करण ने जो सादे पाठ में छोड़े थे वे अपने आप एन्क्रिप्ट हो जाते हैं।'
  }
} satisfies PatchNote
