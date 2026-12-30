import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-ordenes-firman-kywai',
  fecha: '2026-11-26',
  tipo: 'mejora',
  titulo: {
    es: 'Las órdenes de kywai salen firmadas «kywai»',
    en: 'kywai’s orders are now signed “kywai”',
    pt: 'As ordens do kywai saem assinadas «kywai»',
    fr: 'Les ordres de kywai sont signés « kywai »',
    zh: 'kywai 的命令现在署名为“kywai”',
    hi: 'kywai के आदेश अब “kywai” के नाम से दिखते हैं'
  },
  texto: {
    es: 'Al lanzar «/crecer», «/video», «/seo», «/marketing» o «/instagram», el chat firma el trabajo como «kywai · con Claude» (o el agente que lo haga), con la cotorra de kywai, en vez de solo «Claude».',
    en: 'When you launch “/crecer”, “/video”, “/seo”, “/marketing” or “/instagram”, the chat signs the work as “kywai · with Claude” (or whichever agent does it), with kywai’s parrot, instead of just “Claude”.',
    pt: 'Ao lançar «/crecer», «/video», «/seo», «/marketing» ou «/instagram», o chat assina o trabalho como «kywai · com Claude» (ou o agente que o fizer), com a cotorra do kywai, em vez de só «Claude».',
    fr: 'Quand tu lances « /crecer », « /video », « /seo », « /marketing » ou « /instagram », le chat signe le travail « kywai · avec Claude » (ou l’agent qui le fait), avec la perruche de kywai, au lieu de seulement « Claude ».',
    zh: '启动“/crecer”“/video”“/seo”“/marketing”或“/instagram”时，聊天里的工作会署名为“kywai · 由 Claude 执行”（或实际执行的代理），并配上 kywai 的鹦鹉头像，而不是只写“Claude”。',
    hi: '“/crecer”, “/video”, “/seo”, “/marketing” या “/instagram” चलाने पर चैट काम को “kywai · Claude के साथ” (या जो एजेंट करे) नाम से, kywai के तोते के साथ दिखाती है, सिर्फ़ “Claude” नहीं।'
  }
} satisfies PatchNote
