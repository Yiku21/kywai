import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-13-calendario-todo-el-dia-proximo',
  fecha: '2026-12-13',
  tipo: 'arreglo',
  titulo: {
    es: 'Calendario: en «Próximo», los eventos de todo el día dicen «Todo el día» en vez de «00:00»',
    en: 'Calendar: in “Upcoming”, all-day events say “All day” instead of “00:00”',
    pt: 'Calendário: em «Próximo», os eventos de dia inteiro dizem «Dia inteiro» em vez de «00:00»',
    fr: 'Calendrier : dans « À venir », les événements de la journée entière indiquent « Toute la journée » au lieu de « 00:00 »',
    zh: '日历：在“即将到来”中，全天事件显示“全天”而不是“00:00”',
    hi: 'कैलेंडर: «आगामी» में पूरे दिन वाले इवेंट «00:00» की जगह «पूरा दिन» दिखाते हैं'
  }
} satisfies PatchNote
