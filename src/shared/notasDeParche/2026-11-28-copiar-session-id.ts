import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-copiar-session-id',
  fecha: '2026-11-28',
  tipo: 'destacado',
  titulo: {
    es: 'Cada conversación tiene su ID de sesión: «Copiar session id»',
    en: 'Every conversation has its session ID: “Copy session ID”',
    pt: 'Cada conversa tem seu ID de sessão: “Copiar ID da sessão”',
    fr: 'Chaque conversation a son ID de session : « Copier l’ID de session »',
    zh: '每个对话都有自己的会话 ID：“复制会话 ID”',
    hi: 'हर बातचीत का अपना सेशन ID: “सेशन ID कॉपी करें”'
  },
  texto: {
    es: 'En el menú ⋯ de cada conversación de la barra lateral (y al mantener pulsado un chat en Órbita) está «Copiar session id». Ese ID no cambia nunca, aunque renombres o muevas el chat, y va también en «Reportar un problema»: pégalo al contar un fallo y sabremos qué sesión mirar. Las conversaciones de antes reciben el suyo al abrirse.',
    en: 'The ⋯ menu of every conversation in the sidebar (and a long press on a chat in Órbita) now has “Copy session ID”. That ID never changes, even if you rename or move the chat, and it is also included in “Report a problem”: paste it when you report a bug and we will know which session to look at. Older conversations get theirs when they are opened.',
    pt: 'No menu ⋯ de cada conversa da barra lateral (e ao manter pressionado um chat no Órbita) há “Copiar ID da sessão”. Esse ID nunca muda, mesmo se você renomear ou mover o chat, e também vai em “Reportar um problema”: cole-o ao contar uma falha e saberemos qual sessão olhar. As conversas antigas recebem o seu ao serem abertas.',
    fr: 'Le menu ⋯ de chaque conversation de la barre latérale (et un appui long sur un chat dans Órbita) propose « Copier l’ID de session ». Cet ID ne change jamais, même si vous renommez ou déplacez le chat, et il accompagne aussi « Signaler un problème » : collez-le en décrivant un bug et nous saurons quelle session examiner. Les anciennes conversations reçoivent le leur à l’ouverture.',
    zh: '侧边栏中每个对话的 ⋯ 菜单（以及在 Órbita 中长按聊天）现在有“复制会话 ID”。这个 ID 永远不会变，即使重命名或移动聊天也一样，“报告问题”中也会附上它：报告故障时粘贴它，我们就知道要查看哪个会话。以前的对话在打开时会获得自己的 ID。',
    hi: 'साइडबार में हर बातचीत के ⋯ मेनू में (और Órbita में किसी चैट को दबाए रखने पर) अब «सेशन ID कॉपी करें» है। यह ID कभी नहीं बदलता, चाहे आप चैट का नाम बदलें या उसे दूसरी जगह ले जाएँ, और यह «समस्या की रिपोर्ट करें» में भी जाता है: कोई गड़बड़ी बताते समय इसे चिपकाएँ, हमें पता चल जाएगा कि कौन-सा सेशन देखना है। पुरानी बातचीतों को खुलने पर अपना ID मिल जाता है।'
  }
} satisfies PatchNote
