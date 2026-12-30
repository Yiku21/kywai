import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-hasta-el-final',
  fecha: '2026-12-24',
  tipo: 'destacado',
  titulo: {
    es: 'kywai sigue hasta cumplir lo que pediste',
    en: 'kywai keeps going until your request is done',
    pt: 'O kywai continua até cumprir o que você pediu',
    fr: 'kywai continue jusqu’à ce que votre demande soit accomplie',
    zh: 'kywai 会一直做到完成你的要求为止',
    hi: 'kywai आपकी माँग पूरी होने तक काम जारी रखता है',
  },
  texto: {
    es: 'Si un agente se atasca, prueba otro camino antes de preguntarte. Y al terminar las tareas, kywai comprueba que lo que pediste está conseguido de verdad: si falta algo que puede hacer, sigue solo.',
    en: 'If an agent gets stuck, it tries another way before asking you. And when the tasks are finished, kywai checks that what you asked for is really achieved: if something it can do is missing, it carries on by itself.',
    pt: 'Se um agente travar, ele tenta outro caminho antes de perguntar a você. E, ao terminar as tarefas, o kywai verifica se o que você pediu foi mesmo alcançado: se faltar algo que ele pode fazer, continua sozinho.',
    fr: 'Si un agent est bloqué, il essaie une autre voie avant de vous interroger. Et une fois les tâches finies, kywai vérifie que votre demande est vraiment accomplie : s’il manque quelque chose qu’il peut faire, il continue seul.',
    zh: '代理卡住时，会先尝试其他办法再来问你。任务完成后，kywai 会检查你的要求是否真正达成：如果还缺它能做的事，就会自行继续。',
    hi: 'कोई एजेंट अटक जाए तो आपसे पूछने से पहले दूसरा तरीका आज़माता है। काम खत्म होने पर kywai जाँचता है कि आपकी माँग सच में पूरी हुई या नहीं: जो वह कर सकता है वह बाकी हो, तो खुद आगे बढ़ता है।',
  },
} satisfies PatchNote
