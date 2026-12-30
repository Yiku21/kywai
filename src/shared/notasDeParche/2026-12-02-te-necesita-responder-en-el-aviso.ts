import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-02-te-necesita-responder-en-el-aviso',
  fecha: '2026-12-02',
  tipo: 'destacado',
  titulo: {
    es: '«Te necesita»: resuelve cada aviso ahí mismo, sin ir al chat',
    en: '“Needs you”: settle each notice right there, without going to the chat',
    pt: '«Precisa de você»: resolva cada aviso ali mesmo, sem ir ao chat',
    fr: '« A besoin de vous » : règle chaque avis sur place, sans passer par le chat',
    zh: '“需要你”：直接在通知里解决，不用再去聊天',
    hi: '«आपकी ज़रूरत»: हर सूचना वहीं सुलझाओ, चैट में जाए बिना'
  },
  texto: {
    es: 'Las preguntas del equipo se contestan con sus opciones o escribiendo; a una tarea bloqueada o fallida le contestas «Contestarle aquí» y la retoma con tu respuesta; los fallos se reintentan o se pasan a otro agente; a un agente callado lo paras o lo dejas esperar; y a quien no corrigió lo que fallaba le dices qué corregir. Cada botón dice qué hizo y los textos largos se abren con «Ver el detalle».',
    en: 'Team questions are answered with their options or by typing; a blocked or failed task gets your reply with “Reply here” and picks up again with your answer; failures can be retried or handed to another agent; a silent agent can be stopped or left waiting; and whoever did not fix what failed gets told what to fix. Every button says what it did, and long texts open with “Show details”.',
    pt: 'As perguntas da equipe são respondidas com as opções ou escrevendo; uma tarefa bloqueada ou que falhou recebe a sua resposta em «Responder aqui» e retoma com ela; as falhas podem ser tentadas de novo ou passadas a outro agente; um agente calado pode ser parado ou deixado esperando; e a quem não corrigiu o que falhou você diz o que corrigir. Cada botão diz o que fez e os textos longos abrem em «Ver o detalhe».',
    fr: 'Les questions de l’équipe se répondent avec leurs options ou en écrivant ; une tâche bloquée ou en échec reçoit ta réponse via « Répondre ici » et reprend avec elle ; les échecs se relancent ou passent à un autre agent ; un agent silencieux se stoppe ou se laisse attendre ; et à celui qui n’a pas corrigé ce qui échouait, tu dis quoi corriger. Chaque bouton dit ce qu’il a fait et les longs textes s’ouvrent avec « Voir le détail ».',
    zh: '团队的提问可以直接选选项或手写回答；被阻塞或失败的任务点“在这里回复”，它会带着你的回答继续；失败的任务可以重试或交给另一个智能体；安静太久的智能体可以停止或继续等待；没改好问题的智能体，你可以告诉它要改什么。每个按钮都会说明做了什么，较长的文字用“查看详情”展开。',
    hi: 'टीम के सवालों का जवाब विकल्प चुनकर या लिखकर दो; रुके या फेल हुए काम को «यहीं जवाब दें» से तुम्हारा जवाब मिलता है और वह उसी के साथ आगे बढ़ता है; फेल हुए काम दोबारा चलाओ या दूसरे एजेंट को दो; चुप एजेंट को रोको या इंतज़ार करने दो; और जिसने गड़बड़ नहीं सुधारी उसे बताओ क्या सुधारना है। हर बटन बताता है कि उसने क्या किया, और लंबे पाठ «विवरण देखें» से खुलते हैं।'
  }
} satisfies PatchNote
