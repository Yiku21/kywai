import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-26-tu-trabajo-no-se-pierde',
  fecha: '2026-12-26',
  tipo: 'arreglo',
  titulo: {
    es: 'El trabajo hecho ya no se pierde',
    en: 'Finished work no longer gets lost',
    pt: 'O trabalho feito já não se perde',
    fr: 'Le travail fait ne se perd plus',
    zh: '完成的工作不再丢失',
    hi: 'किया हुआ काम अब नहीं खोता'
  },
  texto: {
    es: 'Si los cambios de una tarea no se pueden pasar a tu proyecto, kywai los guarda y te deja un botón para volver a intentarlo. «/explorar» solo se queda con intentos que pasan la comprobación. Una rutina conserva sus permisos al aprobar su plan. Y al sincronizar carpetas no se pisa lo que acabas de escribir ni se borra lo que no se pudo leer.',
    en: 'If the changes of a task cannot be moved to your project, kywai keeps them and gives you a button to try again. “/explorar” only keeps attempts that pass the check. A routine keeps its permissions when you approve its plan. And folder sync no longer overwrites what you just wrote or deletes what could not be read.',
    pt: 'Se as mudanças de uma tarefa não podem ser passadas para o seu projeto, o kywai as guarda e deixa um botão para tentar de novo. «/explorar» só fica com tentativas que passam na verificação. Uma rotina mantém suas permissões ao aprovar o plano. E ao sincronizar pastas não se sobrescreve o que você acabou de escrever nem se apaga o que não pôde ser lido.',
    fr: 'Si les changements d’une tâche ne peuvent pas être mis dans ton projet, kywai les garde et te laisse un bouton pour réessayer. « /explorar » ne garde que les essais qui passent la vérification. Une routine conserve ses permissions quand tu approuves son plan. Et la synchronisation n’écrase plus ce que tu viens d’écrire et n’efface plus ce qui n’a pas pu être lu.',
    zh: '如果任务的更改无法放入你的项目，kywai 会保存它们，并提供按钮让你重试。“/explorar”只保留通过检查的尝试。批准例行任务的计划后，其权限保持不变。同步文件夹时，不会覆盖你刚写的内容，也不会删除无法读取的内容。',
    hi: 'अगर किसी काम के बदलाव आपके प्रोजेक्ट में नहीं डाले जा सकते, तो kywai उन्हें सहेजता है और फिर कोशिश करने का बटन देता है। «/explorar» सिर्फ़ जाँच में पास होने वाली कोशिशें रखता है। रूटीन का प्लान मंज़ूर करने पर उसकी अनुमतियाँ बनी रहती हैं। और फ़ोल्डर सिंक आपका अभी लिखा हुआ नहीं मिटाता, न ही वह जो पढ़ा नहीं जा सका।'
  }
} satisfies PatchNote
