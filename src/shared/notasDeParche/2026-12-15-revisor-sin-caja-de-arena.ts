import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-revisor-sin-caja-de-arena',
  fecha: '2026-12-15',
  tipo: 'arreglo',
  titulo: {
    es: 'Codex ya funciona en kywai Cloud aunque su caja de arena (bwrap) no arranque. Y si al revisar no puede leer los archivos, kywai lo repite con otra caja y, si aun así no puede, revisa otro agente: ya no lo cuenta como fallo de la tarea ni la pasa a otro.',
    en: "Codex now works in kywai Cloud even when its sandbox (bwrap) can't start. And if Codex can't read the files because of its sandbox (bwrap) while reviewing, kywai retries with another sandbox and, if it still can't, another agent reviews: it no longer counts it as a task failure or hands the task over.",
    pt: 'O Codex já funciona no kywai Cloud mesmo quando sua sandbox (bwrap) não inicia. E se o Codex não consegue ler os arquivos por causa da sua sandbox (bwrap) ao revisar, o kywai repete com outra sandbox e, se ainda não der, outro agente revisa: não conta mais como falha da tarefa nem a passa a outro.',
    fr: "Codex fonctionne désormais dans kywai Cloud même si son bac à sable (bwrap) ne démarre pas. Et si Codex ne peut pas lire les fichiers à cause de son bac à sable (bwrap) pendant la vérification, kywai relance avec un autre et, si ça ne marche toujours pas, un autre agent vérifie : ce n'est plus compté comme un échec de la tâche ni transmis à un autre.",
    zh: '即使沙箱（bwrap）无法启动，Codex 现在也能在 kywai Cloud 中使用。如果 Codex 在审查时因沙箱（bwrap）无法读取文件，kywai 会换一个沙箱重试；仍然不行就由其他智能体审查：不再算作任务失败，也不会把任务转给别人。',
    hi: 'अब Codex kywai Cloud में काम करता है, भले ही उसका सैंडबॉक्स (bwrap) शुरू न हो। और अगर समीक्षा करते समय Codex अपने सैंडबॉक्स (bwrap) की वजह से फ़ाइलें नहीं पढ़ पाता, तो kywai दूसरे सैंडबॉक्स से दोबारा करता है और फिर भी न हो तो कोई दूसरा एजेंट समीक्षा करता है: इसे अब काम की गलती नहीं गिना जाता, न काम किसी और को दिया जाता है।'
  }
} satisfies PatchNote
