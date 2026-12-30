import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-17-ideas-de-orca',
  fecha: '2026-12-17',
  tipo: 'destacado',
  titulo: {
    es: 'Arreglar el CI, Linear, modo diseño y seguir en el terminal',
    en: 'Fix the CI, Linear, design mode and continue in the terminal',
    pt: 'Corrigir o CI, Linear, modo design e continuar no terminal',
    fr: 'Corriger la CI, Linear, mode design et continuer dans le terminal',
    zh: '修复 CI、Linear、设计模式和在终端中继续',
    hi: 'CI ठीक करें, Linear, डिज़ाइन मोड और टर्मिनल में जारी रखें'
  },
  texto: {
    es: 'En el Tablero, «GitHub y Linear» enseña los PR abiertos con sus comprobaciones y comentarios: «Arreglar el CI» deja el encargo en «Por hacer» y el equipo lo coge solo. Tus incidencias de GitHub y de Linear pasan al tablero con un botón. En el navegador de kywai, el modo diseño pega en el chat el elemento que pulses, con su HTML y sus estilos. Y en una tarea de Claude o Codex, «Seguir en el terminal» abre su misma sesión para continuar tú a mano; al volver, el chat la retoma.',
    en: 'On the Board, “GitHub and Linear” shows open PRs with their checks and comments: “Fix the CI” puts the task in “To do” and the team picks it up on its own. Your GitHub and Linear issues go to the board with one button. In the kywai browser, design mode pastes the element you click into the chat, with its HTML and styles. And on a Claude or Codex task, “Continue in the terminal” opens the same session so you can carry on by hand; when you come back, the chat picks it up again.',
    pt: 'No Quadro, «GitHub e Linear» mostra os PR abertos com as verificações e os comentários: «Corrigir o CI» deixa a tarefa em «Por fazer» e a equipa pega nela sozinha. As tuas issues do GitHub e do Linear passam para o quadro com um botão. No navegador do kywai, o modo design cola no chat o elemento em que carregares, com o HTML e os estilos. E numa tarefa do Claude ou do Codex, «Continuar no terminal» abre a mesma sessão para continuares à mão; ao voltares, o chat retoma-a.',
    fr: 'Dans le Tableau, « GitHub et Linear » affiche les PR ouvertes avec leurs vérifications et commentaires : « Corriger la CI » dépose la tâche dans « À faire » et l’équipe la prend toute seule. Vos tickets GitHub et Linear passent au tableau d’un clic. Dans le navigateur de kywai, le mode design colle dans le chat l’élément cliqué, avec son HTML et ses styles. Et sur une tâche de Claude ou Codex, « Continuer dans le terminal » ouvre la même session pour continuer à la main ; à votre retour, le chat la reprend.',
    zh: '在看板中，“GitHub 与 Linear”会显示打开的 PR 及其检查和评论：“修复 CI”会把任务放进“待办”，团队会自动接手。你的 GitHub 和 Linear 问题一键即可加入看板。在 kywai 浏览器中，设计模式会把你点击的元素连同 HTML 和样式粘贴到聊天中。在 Claude 或 Codex 的任务上，“在终端中继续”会打开同一个会话让你手动继续；回来后，聊天会接着这个会话。',
    hi: 'बोर्ड में «GitHub और Linear» खुले PR उनकी जाँचों और टिप्पणियों के साथ दिखाता है: «CI ठीक करें» काम को «करना है» में डालता है और टीम उसे अपने-आप उठा लेती है। आपके GitHub और Linear इश्यू एक बटन से बोर्ड पर आ जाते हैं। kywai ब्राउज़र में डिज़ाइन मोड आपके क्लिक किए एलिमेंट को उसके HTML और स्टाइल के साथ चैट में चिपका देता है। और Claude या Codex के काम पर «टर्मिनल में जारी रखें» वही सेशन खोलता है ताकि आप हाथ से आगे बढ़ें; लौटने पर चैट उसे फिर से जारी रखती है।'
  }
} satisfies PatchNote
