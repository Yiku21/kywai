import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-agente-en-vivo',
  fecha: '2026-11-30',
  tipo: 'destacado',
  titulo: {
    es: 'Ves en vivo qué archivo toca el agente',
    en: 'You see live which file the agent is touching',
    pt: 'Vê ao vivo em que ficheiro o agente está a mexer',
    fr: 'Vous voyez en direct quel fichier l’agent touche',
    zh: '实时看到智能体正在处理哪个文件',
    hi: 'देखें कि एजेंट अभी कौन-सी फ़ाइल छू रहा है'
  },
  texto: {
    es: 'Mientras trabaja, el chat y la lista de tareas dicen qué hace y cuánto hace: «Editando src/pagos.ts · hace 8 s». Si se queda callado, el aviso de «sin novedades» ahora nombra su última acción real en vez de ser genérico. Y una tarea «Lista» cuyos archivos vuelve a cambiar otra tarea se ve como «Reabierta», para que no creas que sigue intacta.',
    en: 'While it works, the chat and the task list say what it is doing and how long ago: “Editing src/pagos.ts · 8 s ago”. If it goes quiet, the “nothing new” notice now names its last real action instead of being generic. And a “Done” task whose files another task changes again shows as “Reopened”, so you don’t think it is still untouched.',
    pt: 'Enquanto trabalha, o chat e a lista de tarefas dizem o que faz e há quanto tempo: «A editar src/pagos.ts · há 8 s». Se ficar calado, o aviso de «sem novidades» passa a nomear a sua última ação real em vez de ser genérico. E uma tarefa «Pronta» cujos ficheiros outra tarefa volta a mudar aparece como «Reaberta», para não pensar que continua intacta.',
    fr: 'Pendant qu’il travaille, le chat et la liste des tâches disent ce qu’il fait et depuis quand : « Modification de src/pagos.ts · il y a 8 s ». S’il se tait, l’avis « sans nouvelles » nomme désormais sa dernière vraie action au lieu d’être générique. Et une tâche « Prête » dont les fichiers sont de nouveau modifiés par une autre apparaît comme « Rouverte », pour ne pas la croire intacte.',
    zh: '智能体工作时，聊天和任务列表会显示它在做什么、多久之前：“正在编辑 src/pagos.ts · 8 秒前”。如果它安静下来，“没有动静”的提示现在会写出它最后一步真实动作，而不是泛泛而谈。已“完成”的任务如果其文件又被别的任务改动，会显示为“已重新打开”，避免你以为它原封未动。',
    hi: 'काम के दौरान चैट और कार्य सूची बताती हैं कि एजेंट क्या कर रहा है और कितनी देर पहले: «src/pagos.ts बदल रहा है · 8 s पहले»। अगर वह चुप हो जाए, तो «कोई खबर नहीं» वाली सूचना अब उसका आख़िरी असली काम बताती है। और किसी «तैयार» कार्य की फ़ाइलें कोई दूसरा कार्य फिर बदले तो वह «दोबारा खुला» दिखता है।'
  }
} satisfies PatchNote
