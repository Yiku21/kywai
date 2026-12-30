import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-esperar-la-cuota',
  fecha: '2026-12-15',
  tipo: 'destacado',
  titulo: {
    es: 'Sin cuota, la tarea sigue donde se quedó',
    en: 'Out of quota, the task carries on where it stopped',
    pt: 'Sem quota, a tarefa continua onde ficou',
    fr: 'Sans quota, la tâche reprend là où elle s’est arrêtée',
    zh: '配额用完时，任务会从中断处继续',
    hi: 'कोटा खत्म होने पर काम वहीं से आगे बढ़ता है'
  },
  texto: {
    es: 'Si un agente se queda sin cuota a mitad de una tarea y no hay otro libre para seguirla, kywai ya no la da por fallida: espera a que su cuota se renueve (hasta 6 horas) y el mismo agente sigue en su misma conversación y carpeta, sin repetir lo hecho. Si quieres que siga antes, pulsa «Reiniciar agente».',
    en: 'If an agent runs out of quota mid-task and no other agent is free to take over, kywai no longer marks it as failed: it waits for the quota to renew (up to 6 hours) and the same agent continues in the same conversation and folder, without redoing what was done. If you want it to continue sooner, press “Restart agent”.',
    pt: 'Se um agente ficar sem quota a meio de uma tarefa e não houver outro livre para a continuar, o kywai já não a dá como falhada: espera que a quota renove (até 6 horas) e o mesmo agente continua na mesma conversa e pasta, sem repetir o que já fez. Se quiseres que continue antes, carrega em «Reiniciar agente».',
    fr: 'Si un agent n’a plus de quota au milieu d’une tâche et qu’aucun autre n’est libre pour la reprendre, kywai ne la marque plus comme échouée : il attend que le quota se renouvelle (jusqu’à 6 heures) et le même agent reprend dans la même conversation et le même dossier, sans refaire ce qui est fait. Pour qu’il reprenne plus tôt, appuyez sur « Redémarrer l’agent ».',
    zh: '如果某个智能体在任务中途配额用完，且没有其他空闲智能体接手，kywai 不再把任务标为失败：它会等配额续期（最多 6 小时），然后由同一个智能体在同一对话和文件夹中继续，不重复已完成的部分。想让它早点继续，请点“重启智能体”。',
    hi: 'अगर किसी एजेंट का कोटा काम के बीच में खत्म हो जाए और उसे आगे बढ़ाने के लिए कोई दूसरा एजेंट खाली न हो, तो kywai अब उसे विफल नहीं मानता: वह कोटा के नए होने का इंतज़ार करता है (6 घंटे तक) और वही एजेंट उसी बातचीत और फ़ोल्डर में बिना किया हुआ दोहराए आगे बढ़ता है। पहले आगे बढ़ाना हो तो «एजेंट फिर से शुरू करें» दबाएँ।'
  }
} satisfies PatchNote
