import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-codex-terminado-sin-esperas',
  fecha: '2026-12-29',
  tipo: 'arreglo',
  titulo: {
    es: 'Cuando Codex termina una tarea pero su programa no se cierra, kywai ya no espera 8 minutos ni la repite.',
    en: 'When Codex finishes a task but its program doesn’t close, kywai no longer waits 8 minutes or redoes it.',
    pt: 'Quando o Codex termina uma tarefa mas o programa não fecha, o kywai já não espera 8 minutos nem a repete.',
    fr: 'Quand Codex termine une tâche sans que son programme se ferme, kywai n’attend plus 8 minutes et ne la refait plus.',
    zh: '当 Codex 完成任务但程序没有关闭时，kywai 不再等待 8 分钟，也不再重做该任务。',
    hi: 'जब Codex काम पूरा कर ले पर उसका प्रोग्राम बंद न हो, तो kywai अब 8 मिनट इंतज़ार नहीं करता और काम दोबारा नहीं करता।'
  }
} satisfies PatchNote
