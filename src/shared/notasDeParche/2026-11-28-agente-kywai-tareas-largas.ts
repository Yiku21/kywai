import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-agente-kywai-tareas-largas',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'El Agente kywai ya no se cae con las tareas largas',
    en: 'The kywai agent no longer fails on long tasks',
    pt: 'O Agente kywai já não falha com tarefas longas',
    fr: 'L’Agent kywai n’échoue plus sur les tâches longues',
    zh: 'kywai 智能体不再因任务太长而失败',
    hi: 'kywai एजेंट अब लंबे कार्यों पर विफल नहीं होता'
  },
  texto: {
    es: 'Si una tarea (o los archivos que iba leyendo) no cabía en su memoria, el Agente kywai fallaba con un mensaje en inglés sobre el «context size». Ahora recorta solo lo más antiguo y lo más largo para que quepa, y si aun así no cabe lo vuelve a intentar con menos antes de pasarle la tarea a otro agente.',
    en: 'If a task (or the files it was reading) did not fit in its memory, the kywai agent failed with a “context size” message. It now trims the oldest and longest parts on its own so the request fits, and if it still does not fit it tries again with less before handing the task to another agent.',
    pt: 'Se uma tarefa (ou os arquivos que ia lendo) não cabia na memória, o Agente kywai falhava com uma mensagem em inglês sobre o «context size». Agora ele recorta sozinho o mais antigo e o mais longo para caber e, se mesmo assim não couber, tenta de novo com menos antes de passar a tarefa a outro agente.',
    fr: 'Si une tâche (ou les fichiers qu’il lisait) ne tenait pas dans sa mémoire, l’Agent kywai échouait avec un message en anglais sur le « context size ». Désormais il raccourcit lui-même le plus ancien et le plus long pour que cela tienne, et si cela ne suffit pas il réessaie avec moins avant de confier la tâche à un autre agent.',
    zh: '以前，如果任务（或它读取的文件）放不进内存，kywai 智能体会报出一条关于“context size”的英文错误。现在它会自动裁剪最旧、最长的内容让请求放得下；如果还是放不下，会先用更少的内容重试，再把任务交给其他智能体。',
    hi: 'पहले, अगर कोई कार्य (या जो फ़ाइलें वह पढ़ रहा था) उसकी मेमोरी में नहीं समाता था, तो kywai एजेंट «context size» वाले अंग्रेज़ी संदेश के साथ विफल हो जाता था। अब वह सबसे पुराने और सबसे लंबे हिस्सों को खुद छोटा कर देता है ताकि अनुरोध समा जाए, और फिर भी न समाए तो कार्य किसी दूसरे एजेंट को देने से पहले कम सामग्री के साथ दोबारा कोशिश करता है।'
  }
} satisfies PatchNote
