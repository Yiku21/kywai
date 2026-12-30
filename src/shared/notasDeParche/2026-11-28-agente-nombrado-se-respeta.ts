import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-agente-nombrado-se-respeta',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Si pides que una tarea la haga un agente concreto («@Agentekywai», «que lo haga Codex»), Hermes se la deja a él y, si falla, te pregunta en «Te necesita» en vez de pasarla a otro',
    en: 'If you ask a specific agent to do a task (“@Agentekywai”, “have Codex do it”), Hermes leaves it with that agent and, if it fails, asks you in “Needs you” instead of handing it to another',
    pt: 'Se você pede que uma tarefa seja feita por um agente específico («@Agentekywai», «que o Codex faça»), o Hermes a deixa com ele e, se falhar, pergunta em «Precisa de você» em vez de passá-la a outro',
    fr: 'Si vous demandez qu’un agent précis fasse une tâche (« @Agentekywai », « que Codex le fasse »), Hermes la lui laisse et, en cas d’échec, vous demande dans « A besoin de vous » au lieu de la passer à un autre',
    zh: '如果你指定某个智能体来做任务（「@Agentekywai」「让 Codex 来做」），Hermes 会把任务留给它；失败时会在「需要你」里问你，而不是自动交给别的智能体',
    hi: 'अगर आप किसी खास एजेंट से काम करवाने को कहते हैं («@Agentekywai», «Codex करे»), तो Hermes काम उसी के पास रखता है और फेल होने पर किसी और को देने के बजाय «आपकी ज़रूरत» में आपसे पूछता है'
  }
} satisfies PatchNote
