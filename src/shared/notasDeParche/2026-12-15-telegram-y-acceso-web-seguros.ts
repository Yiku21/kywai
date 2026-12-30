import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-telegram-y-acceso-web-seguros',
  fecha: '2026-12-15',
  tipo: 'destacado',
  titulo: {
    es: 'Telegram y el acceso web, más seguros',
    en: 'Safer Telegram and web access',
    pt: 'Telegram e acesso web mais seguros',
    fr: 'Telegram et l’accès web plus sûrs',
    zh: 'Telegram 和网页访问更安全',
    hi: 'Telegram और वेब एक्सेस अब ज़्यादा सुरक्षित'
  },
  texto: {
    es: 'El código para conectar Telegram caduca a los 10 minutos y se bloquea tras 5 intentos fallidos. Solo se conecta en un chat privado contigo y solo tú puedes darle órdenes, aunque otros escriban en ese chat. El código de acceso web ya no viaja con los ajustes generales.',
    en: 'The Telegram link code expires after 10 minutes and locks after 5 failed attempts. It only links in a private chat with you, and only you can give it orders, even if others write in that chat. The web access code no longer travels with the general settings.',
    pt: 'O código para conectar o Telegram expira em 10 minutos e é bloqueado após 5 tentativas falhas. Só se conecta num chat privado com você e só você pode dar ordens, mesmo que outros escrevam nesse chat. O código de acesso web não viaja mais com os ajustes gerais.',
    fr: 'Le code pour associer Telegram expire au bout de 10 minutes et se bloque après 5 essais ratés. Il ne s’associe que dans une conversation privée avec vous et vous seul pouvez lui donner des ordres, même si d’autres écrivent dans cette conversation. Le code d’accès web ne voyage plus avec les réglages généraux.',
    zh: '连接 Telegram 的代码 10 分钟后过期，失败 5 次后会被锁定。它只在与你的私聊中连接，而且只有你能给它下指令，即使别人也在该聊天中发消息。网页访问代码不再随常规设置一起传送。',
    hi: 'Telegram जोड़ने का कोड 10 मिनट में समाप्त हो जाता है और 5 गलत कोशिशों के बाद रुक जाता है। यह केवल आपके साथ निजी चैट में जुड़ता है और केवल आप इसे आदेश दे सकते हैं, भले ही उस चैट में दूसरे भी लिखें। वेब एक्सेस कोड अब सामान्य सेटिंग्स के साथ नहीं जाता।'
  }
} satisfies PatchNote
