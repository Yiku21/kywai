import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-una-tarea-un-pr',
  fecha: '2026-12-30',
  tipo: 'mejora',
  titulo: {
    es: 'Cada tarea trabaja en un solo pull request: lo que se ve en otro sale como una tarea aparte que tú apruebas.',
    en: 'Each task works on a single pull request: anything seen in another one comes up as a separate task for you to approve.',
    pt: 'Cada tarefa trabalha num só pull request: o que se vê noutro sai como uma tarefa à parte que você aprova.',
    fr: 'Chaque tâche travaille sur une seule pull request : ce qui est vu dans une autre devient une tâche à part que vous approuvez.',
    zh: '每个任务只处理一个拉取请求：在其他拉取请求中发现的问题会作为单独任务由你批准。',
    hi: 'हर कार्य एक ही pull request पर काम करता है: दूसरे में जो दिखे, वह अलग कार्य के रूप में आता है जिसे आप मंज़ूर करते हैं।'
  }
} satisfies PatchNote
