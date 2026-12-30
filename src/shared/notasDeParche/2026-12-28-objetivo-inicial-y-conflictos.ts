import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-28-objetivo-inicial-y-conflictos',
  fecha: '2026-12-28',
  tipo: 'mejora',
  titulo: {
    es: 'En chats largos el equipo mantiene fijo tu objetivo inicial al resumir y devuelve al momento cualquier tarea que deje conflictos de Git sin resolver',
    en: 'In long chats the team keeps your original goal pinned when summarising and immediately returns any task that leaves unresolved Git conflicts',
    pt: 'Em chats longos a equipe mantém fixo o seu objetivo inicial ao resumir e devolve na hora qualquer tarefa que deixe conflitos de Git sem resolver',
    fr: 'Dans les longs chats, l’équipe garde ton objectif initial épinglé lors des résumés et renvoie aussitôt toute tâche laissant des conflits Git non résolus',
    zh: '长对话总结时团队会始终保留你的初始目标，并在任务留下未解决的 Git 冲突时立即退回修正',
    hi: 'लंबी चैट में सारांश बनाते समय टीम आपका शुरुआती लक्ष्य हमेशा याद रखती है और Git के अनसुलझे विवाद छोड़ने वाला कोई भी काम तुरंत लौटा देती है'
  }
} satisfies PatchNote
