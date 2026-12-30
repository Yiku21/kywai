import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-08-resumen-del-dia',
  fecha: '2026-12-08',
  tipo: 'destacado',
  titulo: {
    es: 'Calendario: un resumen de cada día en vez de una entrada por tarea',
    en: 'Calendar: one summary per day instead of an entry per task',
    pt: 'Calendário: um resumo de cada dia em vez de uma entrada por tarefa',
    fr: 'Calendrier : un résumé par jour au lieu d’une entrée par tâche',
    zh: '日历：每天一条总结，不再每个任务一条',
    hi: 'कैलेंडर: हर काम की अलग प्रविष्टि की जगह हर दिन का एक सारांश'
  },
  texto: {
    es: 'Las tareas del equipo ya no llenan el calendario una a una. Al acabar el día, kywai escribe una sola nota «Resumen del día» con lo que se hizo: cuántas tareas, cuáles fallaron, el tiempo de trabajo y la lista. Las tareas de hoy siguen en Chats → Tareas.',
    en: 'Your team’s tasks no longer fill the calendar one by one. When the day ends, kywai writes a single “Daily summary” note with what got done: how many tasks, which failed, the time worked and the list. Today’s tasks are still in Chats → Tasks.',
    pt: 'As tarefas da equipa já não enchem o calendário uma a uma. Ao fim do dia, o kywai escreve uma única nota «Resumo do dia» com o que foi feito: quantas tarefas, quais falharam, o tempo de trabalho e a lista. As tarefas de hoje continuam em Chats → Tarefas.',
    fr: 'Les tâches de l’équipe ne remplissent plus le calendrier une par une. À la fin de la journée, kywai écrit une seule note « Résumé de la journée » avec ce qui a été fait : combien de tâches, lesquelles ont échoué, le temps de travail et la liste. Les tâches du jour restent dans Chats → Tâches.',
    zh: '团队的任务不再一条条塞满日历。一天结束时，kywai 会写一条“每日总结”笔记，列出完成了什么：任务数量、哪些失败、工作时长和清单。今天的任务仍在 聊天 → 任务 中。',
    hi: 'टीम के काम अब कैलेंडर को एक-एक करके नहीं भरते। दिन खत्म होने पर kywai एक ही «दिन का सारांश» नोट लिखता है: कितने काम हुए, कौन-से विफल रहे, काम का समय और सूची। आज के काम चैट → काम में ही हैं।'
  }
} satisfies PatchNote
