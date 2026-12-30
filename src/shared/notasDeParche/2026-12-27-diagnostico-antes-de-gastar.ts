import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-diagnostico-antes-de-gastar',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Si falla un pull request, kywai te dice qué fue sin gastar cuota y espera tu «Hacerlo». También avisa de los issues nuevos',
    en: 'If a pull request fails, kywai tells you why without using quota and waits for your “Do it”. It also tells you about new issues',
    pt: 'Se um pull request falhar, o kywai diz o motivo sem gastar cota e espera o seu “Fazer”. Também avisa sobre novas issues',
    fr: 'Si une pull request échoue, kywai vous dit pourquoi sans consommer de quota et attend votre « Le faire ». Il signale aussi les nouvelles issues',
    zh: '拉取请求失败时，kywai 不消耗额度就告诉你原因，并等你点击“去做”。有新 issue 时也会提醒你',
    hi: 'पुल रिक्वेस्ट विफल हो तो kywai कोटा खर्च किए बिना कारण बताता है और आपके «कर दो» का इंतज़ार करता है। नए issue की सूचना भी देता है'
  }
} satisfies PatchNote
