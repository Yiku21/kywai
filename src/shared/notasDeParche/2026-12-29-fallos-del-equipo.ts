import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-fallos-del-equipo',
  fecha: '2026-12-29',
  tipo: 'arreglo',
  titulo: {
    es: 'Aider ya no se atasca con archivos enormes, kywai retoma solo las tareas que no pasan la revisión en vez de pedirte que decidas y no repite el resumen que acaba de darte',
    en: 'Aider no longer gets stuck on huge files, kywai retries tasks that fail review by itself instead of asking you to decide, and it doesn’t repeat the summary it just gave you',
    pt: 'O Aider não trava mais com arquivos enormes, o kywai retoma sozinho as tarefas que não passam na revisão em vez de pedir que você decida e não repete o resumo que acabou de dar',
    fr: 'Aider ne se bloque plus sur les fichiers énormes, kywai reprend seul les tâches qui échouent à la revue au lieu de vous demander de décider et ne répète pas le résumé qu’il vient de donner',
    zh: 'Aider 不再被超大文件卡住，未通过审阅的任务由 kywai 自动重试，不再让你做决定，也不会重复刚刚给出的总结',
    hi: 'Aider अब बहुत बड़ी फ़ाइलों पर नहीं अटकता, समीक्षा में विफल काम kywai खुद दोबारा करता है, आपसे फ़ैसला नहीं माँगता, और अभी दिया सारांश नहीं दोहराता'
  }
} satisfies PatchNote
