import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-abrir-la-tarea-que-fallo',
  fecha: '2026-12-30',
  tipo: 'arreglo',
  titulo: {
    es: 'Al pulsar «1 tarea falló hoy» se abre la tarea, con el motivo del fallo y un botón para ir a su chat.',
    en: 'Clicking “1 task failed today” now opens the task, with the reason it failed and a button to go to its chat.',
    pt: 'Ao clicar em «1 tarefa falhou hoje» abre-se a tarefa, com o motivo da falha e um botão para ir ao seu chat.',
    fr: 'Un clic sur « 1 tâche a échoué aujourd’hui » ouvre la tâche, avec la raison de l’échec et un bouton pour aller à son chat.',
    zh: '点击“今天有 1 个任务失败”会打开该任务，显示失败原因，并有按钮前往它的聊天。',
    hi: '«आज 1 काम विफल हुआ» दबाने पर अब वह काम खुलता है, विफल होने का कारण और उसकी चैट पर जाने का बटन दिखता है।'
  }
} satisfies PatchNote
