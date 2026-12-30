import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-sin-archivos-de-proceso',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Los agentes ya no llenan tu proyecto de archivos .md: lo que hicieron te lo cuentan en el chat y solo crean archivos cuando son el resultado',
    en: 'Agents no longer fill your project with .md files: they tell you what they did in the chat and only create files when those are the result',
    pt: 'Os agentes já não enchem o seu projeto de arquivos .md: contam o que fizeram no chat e só criam arquivos quando são o resultado',
    fr: 'Les agents ne remplissent plus ton projet de fichiers .md : ils racontent ce qu’ils ont fait dans le chat et ne créent des fichiers que s’ils sont le résultat',
    zh: '智能体不再往你的项目里塞满 .md 文件：做了什么会在聊天里告诉你，只有成果本身才会建成文件',
    hi: 'एजेंट अब आपके प्रोजेक्ट को .md फ़ाइलों से नहीं भरते: क्या किया यह चैट में बताते हैं और फ़ाइल तभी बनाते हैं जब वही नतीजा हो'
  }
} satisfies PatchNote
