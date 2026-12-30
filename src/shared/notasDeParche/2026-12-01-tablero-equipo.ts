import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-tablero-equipo',
  fecha: '2026-12-01',
  tipo: 'destacado',
  solo: 'nube',
  titulo: {
    es: 'Tablero del equipo en proyectos compartidos',
    en: 'Team board in shared projects',
    pt: 'Quadro da equipa em projetos compartilhados',
    fr: 'Tableau d’équipe dans les projets partagés',
    zh: '共享项目里的团队看板',
    hi: 'साझा प्रोजेक्ट में टीम बोर्ड'
  },
  texto: {
    es: 'En «Colaboradores en vivo…» hay una pestaña «Tablero» con Por hacer, En marcha, Para revisar y Hecho. Quien colabora crea tarjetas y las toma: la tarea queda reservada 10 minutos para esa persona y su agente, y si el agente se apaga vuelve sola a «Por hacer», así dos agentes no hacen lo mismo. Los agentes lo usan con equipo_tareas_listar, equipo_tarea_tomar y equipo_tarea_terminar. No gasta créditos y nunca sale una clave. También está en Órbita (Android e iPhone), dentro de «Colaboradores en vivo».',
    en: 'In “Live collaborators…” there is a “Board” tab with To do, In progress, To review and Done. Collaborators create cards and take them: the task is reserved for that person and their agent for 10 minutes, and if the agent shuts off it goes back to “To do” by itself, so two agents never do the same thing. Agents use it with equipo_tareas_listar, equipo_tarea_tomar and equipo_tarea_terminar. It costs no credits and never sends a key. It is also in Órbita (Android and iPhone), inside “Live collaborators”.',
    pt: 'Em “Colaboradores ao vivo…” há uma aba “Quadro” com A fazer, Em andamento, Para revisar e Concluído. Quem colabora cria cartões e os assume: a tarefa fica reservada por 10 minutos para essa pessoa e seu agente, e se o agente se desligar volta sozinha para “A fazer”, assim dois agentes não fazem a mesma coisa. Os agentes usam com equipo_tareas_listar, equipo_tarea_tomar e equipo_tarea_terminar. Não gasta créditos e nunca sai uma chave. Também está no Órbita (Android e iPhone), dentro de “Colaboradores ao vivo”.',
    fr: 'Dans « Collaborateurs en direct… » il y a un onglet « Tableau » avec À faire, En cours, À relire et Terminé. Les collaborateurs créent des cartes et les prennent : la tâche est réservée 10 minutes pour cette personne et son agent, et si l’agent s’éteint elle retourne seule dans « À faire », donc deux agents ne font jamais la même chose. Les agents l’utilisent avec equipo_tareas_listar, equipo_tarea_tomar et equipo_tarea_terminar. Ça ne coûte aucun crédit et aucune clé ne sort. Il est aussi dans Órbita (Android et iPhone), dans « Collaborateurs en direct ».',
    zh: '在“实时协作者…”里有一个“看板”标签，分为待办、进行中、待审核和已完成。协作者创建卡片并领取：任务会为这个人和他的智能体预留 10 分钟，智能体一旦关闭，任务会自动回到“待办”，因此两个智能体不会做同一件事。智能体通过 equipo_tareas_listar、equipo_tarea_tomar 和 equipo_tarea_terminar 使用它。不消耗积分，也绝不会发出密钥。Órbita（Android 和 iPhone）的“实时协作者”里也有。',
    hi: '“लाइव सहयोगी…” में एक “बोर्ड” टैब है: करना है, चल रहा है, समीक्षा के लिए और पूरा हुआ। सहयोगी कार्ड बनाते और उन्हें लेते हैं: कार्य उस व्यक्ति और उसके एजेंट के लिए 10 मिनट आरक्षित रहता है, और एजेंट बंद हो जाए तो वह अपने आप “करना है” में लौट जाता है, इसलिए दो एजेंट एक ही काम नहीं करते। एजेंट इसे equipo_tareas_listar, equipo_tarea_tomar और equipo_tarea_terminar से इस्तेमाल करते हैं। इसमें क्रेडिट नहीं लगते और कोई कुंजी बाहर नहीं जाती। यह Órbita (Android और iPhone) में “लाइव सहयोगी” के अंदर भी है।'
  }
} satisfies PatchNote
