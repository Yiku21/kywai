import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-encargo-parado-por-un-complemento',
  fecha: '2026-12-29',
  tipo: 'arreglo',
  titulo: {
    es: 'Si un complemento de tu Claude Code bloquea una tarea, kywai te lo dice y ya no la da por terminada.',
    en: 'If a plugin in your Claude Code blocks a task, kywai tells you and no longer marks it as done.',
    pt: 'Se um complemento do seu Claude Code bloquear uma tarefa, o kywai avisa e já não a dá por terminada.',
    fr: 'Si un module de votre Claude Code bloque une tâche, kywai vous le dit et ne la marque plus comme terminée.',
    zh: '如果你的 Claude Code 插件拦截了某项任务，kywai 会告诉你，不再将其标记为已完成。',
    hi: 'अगर आपके Claude Code का कोई प्लगइन किसी काम को रोकता है, तो kywai आपको बताता है और उसे पूरा हुआ नहीं मानता।'
  }
} satisfies PatchNote
