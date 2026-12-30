import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-rutinas-sin-rama-principal',
  fecha: '2026-12-15',
  tipo: 'destacado',
  titulo: {
    es: 'Las rutinas ya no publican en la rama principal',
    en: 'Routines no longer publish to the main branch',
    pt: 'As rotinas já não publicam no branch principal',
    fr: 'Les routines ne publient plus sur la branche principale',
    zh: '例行任务不再发布到主分支',
    hi: 'रूटीन अब मुख्य ब्रांच पर प्रकाशित नहीं करतीं'
  },
  texto: {
    es: 'Lo que lanza una rutina trabaja sin nadie delante, así que sus agentes ya no pueden hacer push a main o master ni subir etiquetas o versiones: dejan los cambios en una rama con su PR para que lo revises. Si una rutina sí debe publicar, marca «Puede publicar en la rama principal» al editarla.',
    en: 'What a routine starts runs with nobody watching, so its agents can no longer push to main or master or push tags or releases: they leave the changes on a branch with a PR for you to review. If a routine should publish, tick “Can publish to the main branch” when editing it.',
    pt: 'O que uma rotina inicia trabalha sem ninguém a ver, por isso os seus agentes já não podem fazer push para main ou master nem subir tags ou versões: deixam as mudanças num branch com um PR para reveres. Se uma rotina deve publicar, marca «Pode publicar no branch principal» ao editá-la.',
    fr: 'Ce qu’une routine lance travaille sans personne pour regarder : ses agents ne peuvent plus faire de push vers main ou master ni envoyer de tags ou de versions. Ils laissent les changements sur une branche avec une PR à relire. Si une routine doit publier, cochez « Peut publier sur la branche principale » en la modifiant.',
    zh: '例行任务启动的工作没有人看着，所以它的智能体不能再推送到 main 或 master，也不能推送标签或版本：改动会留在一个分支上并附上 PR 供你审查。如果某个例行任务确实需要发布，编辑时勾选“可以发布到主分支”。',
    hi: 'रूटीन जो काम शुरू करती है वह बिना किसी के देखे चलता है, इसलिए उसके एजेंट अब main या master पर push नहीं कर सकते और न ही टैग या वर्ज़न भेज सकते हैं: वे बदलाव PR के साथ एक ब्रांच पर छोड़ देते हैं ताकि आप देख सकें। अगर किसी रूटीन को प्रकाशित करना ही है, तो उसे बदलते समय «मुख्य ब्रांच पर प्रकाशित कर सकती है» चुनें।'
  }
} satisfies PatchNote
