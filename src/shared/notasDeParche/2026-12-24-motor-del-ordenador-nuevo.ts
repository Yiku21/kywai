import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-motor-del-ordenador-nuevo',
  fecha: '2026-12-24',
  tipo: 'mejora',
  titulo: {
    es: 'Motor nuevo para usar tu ordenador',
    en: 'New engine for using your computer',
    pt: 'Novo motor para usar o seu computador',
    fr: 'Nouveau moteur pour utiliser votre ordinateur',
    zh: '操作电脑的新引擎',
    hi: 'आपका कंप्यूटर चलाने के लिए नया इंजन'
  },
  texto: {
    es: 'Los agentes manejan tus programas con una versión más nueva del motor, que reconoce botones y campos en ventanas donde la anterior no veía ninguno. Se descarga sola la primera vez.',
    en: 'Agents operate your programs with a newer version of the engine, which recognizes buttons and fields in windows where the previous one saw none. It downloads by itself the first time.',
    pt: 'Os agentes usam os seus programas com uma versão mais nova do motor, que reconhece botões e campos em janelas onde a anterior não via nenhum. Ela é baixada sozinha na primeira vez.',
    fr: 'Les agents utilisent vos programmes avec une version plus récente du moteur, qui reconnaît des boutons et des champs dans des fenêtres où l’ancienne n’en voyait aucun. Elle se télécharge toute seule la première fois.',
    zh: '智能体使用更新版本的引擎操作你的程序，它能在旧版本识别不到任何内容的窗口中识别按钮和输入框。首次使用时会自动下载。',
    hi: 'एजेंट अब इंजन के नए संस्करण से आपके प्रोग्राम चलाते हैं, जो उन विंडो में भी बटन और फ़ील्ड पहचानता है जहाँ पिछला कुछ नहीं देख पाता था। पहली बार यह अपने आप डाउनलोड होता है।'
  }
} satisfies PatchNote
