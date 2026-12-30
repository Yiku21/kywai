import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-hilo-sin-repetir',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'En un hilo, el resultado sale una sola vez',
    en: 'In a thread, the result shows up only once',
    pt: 'Num thread, o resultado aparece uma vez só',
    fr: 'Dans un fil, le résultat n’apparaît qu’une fois',
    zh: '在线程里，结果只出现一次',
    hi: 'थ्रेड में नतीजा सिर्फ़ एक बार आता है'
  },
  texto: {
    es: 'Cuando un hilo tiene una sola tarea, el resultado lo da quien hizo el trabajo, y sus preguntas van solo en su tarjeta. Quien coordina ya no lo repite en el hilo: comprueba si falta algo y te avisa en el chat principal en pocas frases. Y una sola tarea bien hecha ya no lleva debajo la lista «Resumen del trabajo».',
    en: 'When a thread has a single task, the result comes from whoever did the work, and their questions go only in their card. The coordinator no longer repeats it in the thread: it checks whether anything is missing and tells you in the main chat in a few sentences. And a single task done well no longer has the «Work summary» list below it.',
    pt: 'Quando um thread tem uma só tarefa, o resultado vem de quem fez o trabalho, e as perguntas ficam só no cartão dele. Quem coordena não repete mais no thread: confere se falta algo e avisa você no chat principal em poucas frases. E uma só tarefa bem feita não traz mais a lista «Resumo do trabalho» embaixo.',
    fr: 'Quand un fil n’a qu’une tâche, le résultat vient de celui qui a fait le travail, et ses questions restent dans sa carte. Le coordinateur ne le répète plus dans le fil : il vérifie s’il manque quelque chose et vous prévient dans le chat principal en quelques phrases. Et une seule tâche bien faite n’a plus la liste « Résumé du travail » en dessous.',
    zh: '线程只有一个任务时，结果由完成工作的人给出，问题只放在其卡片里。协调者不再在线程里重复：它检查是否还缺什么，并在主聊天里用几句话告诉你。只有一个任务且顺利完成时，下面也不再附「工作总结」列表。',
    hi: 'जब किसी थ्रेड में एक ही काम होता है, तो नतीजा वही देता है जिसने काम किया, और उसके सवाल सिर्फ़ उसके कार्ड में रहते हैं। समन्वयक अब उसे थ्रेड में नहीं दोहराता: वह देखता है कि कुछ बाकी तो नहीं, और मुख्य चैट में कुछ वाक्यों में बताता है। और ठीक से हुए एक ही काम के नीचे अब «काम का सारांश» सूची नहीं आती।'
  }
} satisfies PatchNote
