import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-importacion-rutas-de-otro-equipo',
  fecha: '2026-11-29',
  tipo: 'arreglo',
  titulo: {
    es: 'Al importar conversaciones de otro equipo, las rutas de Windows ya no se confunden con carpetas internas de kywai.',
    en: 'When importing conversations from another computer, Windows paths are no longer mistaken for internal kywai folders.',
    pt: 'Ao importar conversas de outro computador, os caminhos do Windows não são mais confundidos com pastas internas do kywai.',
    fr: 'Lors de l’importation de conversations d’un autre ordinateur, les chemins Windows ne sont plus confondus avec les dossiers internes de kywai.',
    zh: '从其他电脑导入对话时，Windows 路径不再被误认为 kywai 的内部文件夹。',
    hi: 'दूसरे कंप्यूटर से बातचीत आयात करते समय Windows के पथ अब kywai के आंतरिक फ़ोल्डर समझकर छोड़े नहीं जाते।'
  }
} satisfies PatchNote
