import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-13-puerta-de-terminado',
  fecha: '2026-12-13',
  tipo: 'destacado',
  titulo: {
    es: 'Nada se da por hecho con las pruebas en rojo',
    en: 'Nothing counts as done while tests are failing',
    pt: 'Nada fica concluído com os testes a falhar',
    fr: 'Rien n’est terminé tant que les tests échouent',
    zh: '测试失败时，任务不算完成',
    hi: 'परीक्षण विफल हों तो कुछ भी पूरा नहीं माना जाता'
  },
  texto: {
    es: 'Cuando un agente cambia código y nadie revisa su trabajo (esfuerzo bajo, un solo agente o ninguno libre para revisar), kywai pasa él mismo las pruebas del proyecto, sin gastar tokens. Si fallan, la tarea vuelve al agente para que lo arregle. En Memoria hay un tipo nuevo, «Ya probado»: lo que se intentó y no sirvió, para que el siguiente agente no lo repita.',
    en: 'When an agent changes code and nobody reviews its work (low effort, a single agent or nobody free to review), kywai runs the project tests itself, without spending tokens. If they fail, the task goes back to the agent to fix it. Memory has a new type, “Already tried”: what was attempted and did not work, so the next agent does not repeat it.',
    pt: 'Quando um agente muda código e ninguém revê o trabalho (esforço baixo, um só agente ou nenhum livre para rever), o kywai corre ele próprio os testes do projeto, sem gastar tokens. Se falharem, a tarefa volta ao agente para a corrigir. Na Memória há um tipo novo, «Já testado»: o que se tentou e não serviu, para o agente seguinte não o repetir.',
    fr: 'Quand un agent modifie du code et que personne ne relit son travail (effort faible, un seul agent ou personne de libre), kywai lance lui-même les tests du projet, sans dépenser de jetons. S’ils échouent, la tâche retourne à l’agent pour qu’il corrige. La Mémoire a un nouveau type, « Déjà essayé » : ce qui a été tenté sans succès, pour que l’agent suivant ne le refasse pas.',
    zh: '当智能体修改了代码却没人审查（低投入、只有一个智能体或没人有空审查）时，kywai 会自己运行项目测试，不消耗 token。测试失败时，任务会退回给智能体修复。记忆里新增“已试过”类型：记录尝试过但无效的做法，避免下一个智能体重复。',
    hi: 'जब कोई एजेंट कोड बदलता है और कोई उसका काम नहीं जाँचता (कम मेहनत, एक ही एजेंट या कोई खाली नहीं), तो kywai खुद प्रोजेक्ट के परीक्षण चलाता है, बिना टोकन खर्च किए। अगर वे विफल हों, तो काम सुधार के लिए एजेंट को वापस जाता है। मेमोरी में नया प्रकार है, «पहले आज़माया»: जो आज़माया गया और काम नहीं आया, ताकि अगला एजेंट उसे न दोहराए।'
  }
} satisfies PatchNote
