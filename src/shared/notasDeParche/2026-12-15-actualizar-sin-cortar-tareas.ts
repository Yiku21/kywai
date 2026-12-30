import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-actualizar-sin-cortar-tareas',
  fecha: '2026-12-15',
  tipo: 'mejora',
  titulo: {
    es: '«Instalar y reiniciar» ya no corta el trabajo: si hay agentes trabajando, espera a que acaben e instala sola (o pulsa «Instalar ya»).',
    en: '“Install and restart” no longer cuts work short: if agents are working, it waits for them to finish and installs on its own (or press “Install now”).',
    pt: '«Instalar e reiniciar» já não corta o trabalho: se houver agentes a trabalhar, espera que acabem e instala sozinha (ou carrega em «Instalar já»).',
    fr: '« Installer et redémarrer » n’interrompt plus le travail : si des agents travaillent, il attend qu’ils finissent et installe tout seul (ou appuyez sur « Installer maintenant »).',
    zh: '“安装并重启”不再打断工作：如果有智能体正在工作，会等它们完成后自动安装（或点“立即安装”）。',
    hi: '«इंस्टॉल करें और फिर से शुरू करें» अब काम नहीं काटता: अगर एजेंट काम कर रहे हैं, तो उनके खत्म होने का इंतज़ार करके अपने-आप इंस्टॉल होता है (या «अभी इंस्टॉल करें» दबाएँ)।'
  }
} satisfies PatchNote
