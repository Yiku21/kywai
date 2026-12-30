import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-ganchos-en-rust',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Los agentes esperan menos entre paso y paso, las carpetas grandes se abren antes y kywai no deja archivos suyos en tu repositorio',
    en: 'Agents wait less between steps, large folders open faster and kywai leaves none of its files in your repository',
    pt: 'Os agentes esperam menos entre um passo e outro, as pastas grandes abrem mais depressa e o kywai não deixa arquivos seus no seu repositório',
    fr: 'Les agents attendent moins entre deux étapes, les gros dossiers s’ouvrent plus vite et kywai ne laisse aucun de ses fichiers dans votre dépôt',
    zh: '智能体在步骤之间等待更短，大文件夹打开更快，kywai 不会在你的仓库里留下自己的文件',
    hi: 'एजेंट हर कदम के बीच कम रुकते हैं, बड़े फ़ोल्डर जल्दी खुलते हैं और kywai आपके रिपॉज़िटरी में अपनी कोई फ़ाइल नहीं छोड़ता'
  }
} satisfies PatchNote
