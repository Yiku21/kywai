import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-agente-ya-no-repite-el-encargo',
  fecha: '2026-11-29',
  tipo: 'arreglo',
  titulo: {
    es: 'Si un agente repetía el encargo sin hacerlo, ahora lo hace o te dice por qué no',
    en: 'If an agent kept repeating the task without doing it, it now does it or tells you why not',
    pt: 'Se um agente repetia a tarefa sem fazê-la, agora ele a faz ou diz por que não',
    fr: 'Si un agent répétait la tâche sans la faire, il la fait maintenant ou explique pourquoi il ne peut pas',
    zh: '如果智能体一直重复任务却不去做，现在它会去做，或告诉你为什么做不了',
    hi: 'अगर कोई एजेंट काम किए बिना बस वही काम दोहराता रहता था, तो अब वह उसे करता है या बताता है कि क्यों नहीं कर सका'
  },
  texto: {
    es: 'En un mensaje directo, tras un «sí, procede», un agente podía devolver una y otra vez «ACTUAR: …» sin ejecutar nada. Ahora kywai se lo devuelve una vez, con lo hablado delante, para que lo haga de verdad; si insiste, se para y te dice que no lo ha hecho en lugar de pedirte la misma confirmación.',
    en: 'In a direct message, after a “yes, go ahead”, an agent could hand back “ACTUAR: …” over and over without running anything. Now kywai gives it back once, with the conversation in front of it, so it really does it; if it insists, it stops and tells you it didn’t do it instead of asking you for the same confirmation.',
    pt: 'Em uma mensagem direta, depois de um «sim, prossiga», um agente podia devolver «ACTUAR: …» repetidas vezes sem executar nada. Agora o kywai o devolve uma vez, com a conversa à frente, para que ele faça de verdade; se insistir, para e diz que não fez, em vez de pedir a mesma confirmação.',
    fr: 'Dans un message direct, après un « oui, vas-y », un agent pouvait renvoyer « ACTUAR : … » en boucle sans rien exécuter. Désormais kywai le lui renvoie une fois, avec la conversation devant lui, pour qu’il le fasse vraiment ; s’il insiste, il s’arrête et te dit qu’il ne l’a pas fait au lieu de te redemander la même confirmation.',
    zh: '在私信中说了“好，去做吧”之后，智能体可能一遍又一遍地回复“ACTUAR: …”却什么也不执行。现在 kywai 会把任务连同之前的对话一起退还给它一次，让它真正去做；如果它仍然坚持，就会停下并告诉你没有完成，而不是再让你确认同样的事。',
    hi: 'सीधे संदेश में “हाँ, आगे बढ़ो” कहने के बाद भी एजेंट बिना कुछ चलाए बार-बार “ACTUAR: …” लौटा सकता था। अब kywai उसे बातचीत के साथ एक बार वापस देता है ताकि वह सच में करे; अगर वह फिर भी वही करे तो रुककर बताता है कि काम नहीं हुआ, और वही पुष्टि दोबारा नहीं माँगता।'
  }
} satisfies PatchNote
