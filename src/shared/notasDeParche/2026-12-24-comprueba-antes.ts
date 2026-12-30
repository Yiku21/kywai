import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-comprueba-antes',
  fecha: '2026-12-24',
  tipo: 'mejora',
  titulo: {
    es: 'kywai comprueba antes de darlo por hecho',
    en: 'kywai checks before calling it done',
    pt: 'O kywai verifica antes de dar por concluído',
    fr: 'kywai vérifie avant de dire que c’est fini',
    zh: 'kywai 先核实，再算完成',
    hi: 'kywai पूरा मानने से पहले जाँचता है',
  },
  texto: {
    es: 'Si una prueba falla, kywai mira si ya fallaba antes de la tarea, y te avisa si un agente la borró o la aflojó para que saliera bien. Si un agente se para diciendo lo que iba a hacer, le hace seguir. Si repite lo mismo sin avanzar, le busca otra vía. Y si le queda poca cuota, empieza otro con cuota de sobra.',
    en: 'If a test fails, kywai checks whether it was already failing before the task, and flags it if an agent deleted or loosened a test to make it pass. If an agent stops after saying what it was about to do, kywai has it carry on. If it repeats the same thing without progress, it is sent another way. And if its quota is nearly used up, another agent with plenty left starts instead.',
    pt: 'Se um teste falha, o kywai vê se já falhava antes da tarefa e avisa se um agente o apagou ou afrouxou para que passasse. Se um agente para dizendo o que ia fazer, o kywai o faz continuar. Se repete a mesma coisa sem avançar, busca outro caminho. E se resta pouca cota, começa outro com cota de sobra.',
    fr: 'Si un test échoue, kywai regarde s’il échouait déjà avant la tâche, et vous prévient si un agent l’a supprimé ou assoupli pour qu’il passe. Si un agent s’arrête en annonçant ce qu’il allait faire, kywai le fait continuer. S’il répète la même chose sans avancer, il lui fait essayer une autre voie. Et s’il lui reste peu de quota, un autre agent qui en a assez commence à sa place.',
    zh: '如果测试失败，kywai 会检查它在任务之前是否就已失败；如果代理为了通过而删除或放宽了测试，也会提醒你。如果代理只说了要做什么就停下，kywai 会让它继续。如果它反复做同样的事而没有进展，就让它换个方法。如果配额所剩不多，则由配额充足的代理来开始。',
    hi: 'अगर कोई टेस्ट विफल हो, तो kywai देखता है कि वह काम से पहले भी विफल था या नहीं, और अगर किसी एजेंट ने पास कराने के लिए टेस्ट हटाया या ढीला किया हो तो बताता है। अगर एजेंट सिर्फ़ यह बताकर रुक जाए कि क्या करने वाला है, तो उसे जारी रखवाता है। बिना आगे बढ़े वही दोहराए, तो दूसरा तरीका आज़मवाता है। और कोटा कम बचा हो, तो ज़्यादा कोटे वाला दूसरा एजेंट शुरू करता है।',
  },
} satisfies PatchNote
