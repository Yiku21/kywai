import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-28-calendarios-al-dia',
  fecha: '2026-12-28',
  tipo: 'mejora',
  titulo: {
    es: 'El Calendario te avisa si tus cuentas llevan más de una hora sin sincronizar',
    en: 'Calendar tells you when your accounts haven’t synced for over an hour',
    pt: 'O Calendário avisa se suas contas estão há mais de uma hora sem sincronizar',
    fr: 'Le Calendrier vous prévient si vos comptes n’ont pas été synchronisés depuis plus d’une heure',
    zh: '账户超过一小时未同步时，日历会提醒你',
    hi: 'खाते एक घंटे से ज़्यादा सिंक न हुए हों तो कैलेंडर बताता है'
  },
  texto: {
    es: 'El aviso sale en «Mis calendarios», dice si alguna cuenta falló y trae el botón «Sincronizar ahora». Los calendarios por enlace iCal se ponen al día solos al abrir el Calendario.',
    en: 'The notice appears in “My calendars”, says if an account failed and includes a “Sync now” button. Calendars added by iCal link update on their own when you open Calendar.',
    pt: 'O aviso aparece em «Meus calendários», diz se alguma conta falhou e traz o botão «Sincronizar agora». Os calendários por link iCal se atualizam sozinhos ao abrir o Calendário.',
    fr: 'L’avis s’affiche dans « Mes calendriers », indique si un compte a échoué et propose le bouton « Synchroniser maintenant ». Les calendriers ajoutés par lien iCal se mettent à jour seuls à l’ouverture du Calendrier.',
    zh: '提醒显示在“我的日历”中，会说明哪个账户同步失败，并提供“立即同步”按钮。通过 iCal 链接添加的日历会在打开日历时自动更新。',
    hi: 'सूचना “मेरे कैलेंडर” में दिखती है, बताती है कि कौन सा खाता सिंक नहीं हुआ और “अभी सिंक करें” बटन देती है। iCal लिंक वाले कैलेंडर, कैलेंडर खोलते ही अपने आप अपडेट होते हैं।'
  }
} satisfies PatchNote
