// Portada con un solo mensaje (14 dic 2026): para desarrolladores que ya pagan Claude Code, Codex o Gemini.
// La cuña: si un agente se queda sin cuota, otro sigue; otro agente revisa cada cambio; tú apruebas o deshaces el diff.
// Lo demás (ofimática, mensajería, amigos…) baja a «Y además», una línea cada cosa con enlace a Funciones.
// 15 dic 2026 (Yil): kywai es para desarrolladores y para llevar los proyectos en un solo lugar. Nada de crear vídeo,
// imagen o sonido ni de redes sociales. Bloque «Tu asistente» (móvil y kywai pocket): solo lo que ya hace; lo que falta va en asisNext.
// Los textos sueltos se mezclan en «home.*» (pisan a presentacion.mjs y auditoria.mjs); las listas las pinta renderPortada.
// %n = número de agentes de la cinta menos los tres que se nombran (Claude Code, Codex, Gemini).

export const PORTADA = {
  es: {
    eyebrow: 'Para quien ya paga Claude Code, Codex o Gemini',
    title: 'Cuando un agente se queda sin cuota,', titleEnd: 'tu equipo sigue trabajando.',
    intro: 'kywai coordina Claude Code, Codex, Gemini y %n agentes más en un solo proyecto: da cada tarea al agente que mejor la hace, pasa el trabajo a otro si uno se agota y hace que otro agente revise cada cambio antes de que lo apruebes. Con tus suscripciones, en tu equipo.',
    start: 'Descargar gratis',
    note: 'Gratis en tu equipo · Con tus propias suscripciones · NVIDIA Inception',
    painEyebrow: '¿Te suena?', painTitle: 'Pagas varios agentes y aun así te quedas a medias.',
    pains: ['Se te acabó la cuota de Claude a mitad de tarea. Otra vez.', 'Tres terminales, tres contextos y copiar y pegar entre agentes.', 'Nadie revisa lo que el agente dice que hizo.'],
    stepsEyebrow: 'Cómo funciona', stepsTitle: 'Pides una vez. kywai reparte, releva y revisa.',
    steps: [
      ['Pides una vez', 'Escribe la tarea en un solo chat, dentro de tu proyecto. Sin copiar contexto de una terminal a otra.'],
      ['kywai reparte y releva', 'Hermes da cada parte al agente que mejor la hace. Si uno se queda sin cuota, el trabajo pasa a otro agente o a otra de tus cuentas.'],
      ['Otro agente revisa, tú decides', 'Un agente de otra familia revisa el cambio. Ves el diff de cada tarea y lo conservas o lo deshaces.'],
    ],
    compare: 'Compara kywai con:', compareAlone: 'Usarlos por separado',
    faq4q: '¿Funciona sin pagar?', faq4a: 'Sí. La app de escritorio es gratis para siempre y puedes usar modelos locales gratis, como Ollama o LM Studio. kywai Cloud solo hace falta si quieres tu kywai encendido las 24 horas sin dejar tu PC encendido.', faq4more: 'Ver los precios',
    proofEyebrow: 'Hecho en público', proofTitle: 'Lo hace una persona, y publica cada cambio.', proofBody: 'Aún no hay testimonios que enseñar, y no vamos a inventarlos. Lo que sí puedes ver es cada versión publicada y quién está detrás.',
    proofUpdates: 'Registro de cambios', proofAbout: 'Quién está detrás', proofGithub: 'Instaladores en GitHub',
    asisEyebrow: "Tu asistente", asisTitle: "Va un paso por delante de ti.", asisBody: "En el móvil o en kywai pocket: mantén pulsado, habla y te contesta con voz. Lo sencillo lo resuelve él; el trabajo de verdad se lo pasa a tu equipo de agentes.",
    asis: [
      ["Te pone al día", "Qué tienes hoy en la agenda, cómo van tus proyectos y qué acaba de terminar el equipo."],
      ["Agenda y recordatorios", "Crea citas en tu Google Calendar u Outlook y te apunta notas y recordatorios."],
      ["Encarga y te avisa", "Pasa el encargo al equipo de agentes y vuelve con la respuesta cuando está lista."],
      ["kywai pocket", "El asistente en una placa con pantalla que cabe en el bolsillo. Funciona con kywai Cloud."],
    ],
    asisNext: "Lo siguiente: que lea tus correos y te avise de lo importante sin que se lo pidas, y que mande mensajes a quien le digas.",
    moreEyebrow: 'Y además', moreTitle: "Todo lo demás de tu proyecto, en el mismo sitio.",
    more: [
      ["Actualizaciones con un botón", "kywai te avisa, descarga con barra de progreso e instala y reinicia sin ventanas."],
      ["kywai Cloud desde la app", "La app de escritorio abre tu espacio de kywai Cloud; con «Este equipo» vuelves a tu PC."],
      ["Ofimática", "Abre y edita Word, Excel, PowerPoint y PDF sin salir de kywai."],
      ["Mensajería", "Habla con tu equipo por Telegram, WhatsApp, Slack o Teams."],
      ["Voz", "Voz en tiempo real que maneja todo kywai."],
      ["Con amigos", "Chats y proyectos compartidos, cada uno con sus agentes."],
      ["Tu ordenador", "Los agentes usan tus programas con tu permiso y un botón «Parar»."],
      ["Órdenes «/» y rutinas", "Más de 50 atajos y tareas que se lanzan solas."],
    ],
    moreLink: 'Ver todas las funciones',
    closing: 'Una tarea. Todo tu equipo de IA.', closingBody: 'Descarga kywai gratis y conecta los agentes que ya pagas. Si quieres tu kywai encendido 24/7, Cloud empieza en 10 $ al mes.', closingCta: 'Descargar gratis', pricing: 'Ver los precios', cancel: 'Cancela cuando quieras, desde tu cuenta.',
  },
  en: {
    eyebrow: 'For developers who already pay for Claude Code, Codex or Gemini',
    title: 'When one agent hits its limit,', titleEnd: 'your team keeps working.',
    intro: 'kywai coordinates Claude Code, Codex, Gemini and %n more agents in a single project: it gives each task to the agent that does it best, hands the work to another one when an agent runs out of quota, and has a different agent review every change before you approve it. Your subscriptions, your machine.',
    start: 'Download free',
    note: 'Free on your machine · With your own subscriptions · NVIDIA Inception',
    painEyebrow: 'Sound familiar?', painTitle: 'You pay for several agents and still get stuck halfway.',
    pains: ['Your Claude quota ran out halfway through a task. Again.', 'Three terminals, three contexts, copy and paste between agents.', 'Nobody checks what the agent says it did.'],
    stepsEyebrow: 'How it works', stepsTitle: 'Ask once. kywai splits, hands over and reviews.',
    steps: [
      ['Ask once', 'Write the task in a single chat, inside your project. No copying context from one terminal to another.'],
      ['kywai splits and hands over', 'Hermes gives each part to the agent that does it best. If one runs out of quota, the work moves to another agent or to another of your accounts.'],
      ['Another agent reviews, you decide', 'An agent from a different family reviews the change. You see the diff of every task and keep it or undo it.'],
    ],
    compare: 'Compare kywai with:', compareAlone: 'Using them separately',
    faq4q: 'Does it work without paying?', faq4a: 'Yes. The desktop app is free forever and you can use free local models such as Ollama or LM Studio. You only need kywai Cloud if you want your kywai running 24/7 without leaving your PC on.', faq4more: 'See pricing',
    proofEyebrow: 'Built in public', proofTitle: 'One person builds it, and ships every change in the open.', proofBody: 'There are no testimonials to show yet, and we will not make them up. What you can see is every release and who is behind it.',
    proofUpdates: 'Changelog', proofAbout: 'Who is behind kywai', proofGithub: 'Installers on GitHub',
    asisEyebrow: "Your assistant", asisTitle: "It stays one step ahead of you.", asisBody: "On your phone or on kywai pocket: press, hold, talk, and it answers out loud. It handles the simple things itself and passes the real work to your team of agents.",
    asis: [
      ["Keeps you up to date", "What is on your calendar today, how your projects are going and what the team just finished."],
      ["Calendar and reminders", "Creates events in your Google Calendar or Outlook and jots down notes and reminders."],
      ["Hands work over and reports back", "Passes the job to the team of agents and comes back with the answer when it is ready."],
      ["kywai pocket", "The assistant on a small board with a screen that fits in your pocket. Works with kywai Cloud."],
    ],
    asisNext: "Coming next: reading your email and telling you what matters without being asked, and sending messages to whoever you say.",
    moreEyebrow: 'And also', moreTitle: "Everything else in your project, in the same place.",
    more: [
      ["One-click updates", "kywai lets you know, downloads with a progress bar, then installs and restarts with no extra windows."],
      ["kywai Cloud from the app", "The desktop app opens your kywai Cloud space; “This computer” takes you back to your PC."],
      ["Office files", "Open and edit Word, Excel, PowerPoint and PDF without leaving kywai."],
      ["Messaging", "Talk to your team on Telegram, WhatsApp, Slack or Teams."],
      ["Voice", "Real-time voice that drives all of kywai."],
      ["With friends", "Shared chats and projects, each person with their own agents."],
      ["Your computer", "Agents use your programs with your permission and a “Stop” button."],
      ["“/” commands and routines", "More than 50 shortcuts and tasks that run on their own."],
    ],
    moreLink: 'See every feature',
    closing: 'One task. Your whole AI team.', closingBody: 'Download kywai for free and connect the agents you already pay for. If you want kywai running 24/7, Cloud starts at $10 a month.', closingCta: 'Download free', pricing: 'See pricing', cancel: 'Cancel anytime, from your account.',
  },
  pt: {
    eyebrow: 'Para quem já paga Claude Code, Codex ou Gemini',
    title: 'Quando um agente fica sem cota,', titleEnd: 'sua equipe continua trabalhando.',
    intro: 'O kywai coordena Claude Code, Codex, Gemini e mais %n agentes em um só projeto: dá cada tarefa ao agente que a faz melhor, passa o trabalho para outro quando um fica sem cota e faz outro agente revisar cada alteração antes de você aprovar. Com as suas assinaturas, no seu computador.',
    start: 'Baixar grátis',
    note: 'Grátis no seu computador · Com as suas próprias assinaturas · NVIDIA Inception',
    painEyebrow: 'Soa familiar?', painTitle: 'Você paga vários agentes e mesmo assim fica pela metade.',
    pains: ['Sua cota do Claude acabou no meio da tarefa. De novo.', 'Três terminais, três contextos e copiar e colar entre agentes.', 'Ninguém confere o que o agente diz que fez.'],
    stepsEyebrow: 'Como funciona', stepsTitle: 'Peça uma vez. O kywai divide, reveza e revisa.',
    steps: [
      ['Peça uma vez', 'Escreva a tarefa em um só chat, dentro do seu projeto. Sem copiar contexto de um terminal para outro.'],
      ['O kywai divide e reveza', 'O Hermes dá cada parte ao agente que a faz melhor. Se um fica sem cota, o trabalho passa para outro agente ou para outra das suas contas.'],
      ['Outro agente revisa, você decide', 'Um agente de outra família revisa a alteração. Você vê o diff de cada tarefa e o mantém ou desfaz.'],
    ],
    compare: 'Compare o kywai com:', compareAlone: 'Usá-los separadamente',
    faq4q: 'Funciona sem pagar?', faq4a: 'Sim. O app de desktop é grátis para sempre e você pode usar modelos locais gratuitos, como Ollama ou LM Studio. O kywai Cloud só é necessário se você quiser seu kywai ligado 24 horas sem deixar o PC ligado.', faq4more: 'Ver os preços',
    proofEyebrow: 'Feito em público', proofTitle: 'Uma pessoa faz o kywai e publica cada mudança.', proofBody: 'Ainda não há depoimentos para mostrar, e não vamos inventá-los. O que você pode ver é cada versão publicada e quem está por trás.',
    proofUpdates: 'Registro de mudanças', proofAbout: 'Quem está por trás', proofGithub: 'Instaladores no GitHub',
    asisEyebrow: "Seu assistente", asisTitle: "Ele vai um passo à sua frente.", asisBody: "No celular ou no kywai pocket: segure, fale e ele responde em voz alta. O simples ele resolve sozinho; o trabalho de verdade ele passa para a sua equipe de agentes.",
    asis: [
      ["Deixa você em dia", "O que há na sua agenda hoje, como vão seus projetos e o que a equipe acabou de terminar."],
      ["Agenda e lembretes", "Cria compromissos no seu Google Calendar ou Outlook e anota notas e lembretes."],
      ["Delega e avisa", "Passa a tarefa para a equipe de agentes e volta com a resposta quando ela estiver pronta."],
      ["kywai pocket", "O assistente numa plaquinha com tela que cabe no bolso. Funciona com o kywai Cloud."],
    ],
    asisNext: "O próximo passo: ler seus e-mails e avisar o que importa sem você pedir, e mandar mensagens para quem você disser.",
    moreEyebrow: 'E também', moreTitle: "Todo o resto do seu projeto, no mesmo lugar.",
    more: [
      ["Atualizações com um botão", "O kywai avisa, baixa com barra de progresso e instala e reinicia sem janelas."],
      ["kywai Cloud no app", "O app de desktop abre seu espaço do kywai Cloud; com “Este computador” você volta ao seu PC."],
      ["Escritório", "Abra e edite Word, Excel, PowerPoint e PDF sem sair do kywai."],
      ["Mensagens", "Fale com sua equipe pelo Telegram, WhatsApp, Slack ou Teams."],
      ["Voz", "Voz em tempo real que comanda todo o kywai."],
      ["Com amigos", "Chats e projetos compartilhados, cada um com seus agentes."],
      ["Seu computador", "Os agentes usam seus programas com sua permissão e um botão “Parar”."],
      ["Comandos “/” e rotinas", "Mais de 50 atalhos e tarefas que rodam sozinhas."],
    ],
    moreLink: 'Ver todas as funções',
    closing: 'Uma tarefa. Toda a sua equipe de IA.', closingBody: 'Baixe o kywai grátis e conecte os agentes que você já paga. Se quiser seu kywai ligado 24/7, o Cloud começa em US$ 10 por mês.', closingCta: 'Baixar grátis', pricing: 'Ver os preços', cancel: 'Cancele quando quiser, pela sua conta.',
  },
  fr: {
    eyebrow: 'Pour les développeurs qui paient déjà Claude Code, Codex ou Gemini',
    title: 'Quand un agent atteint sa limite,', titleEnd: 'votre équipe continue.',
    intro: 'kywai coordonne Claude Code, Codex, Gemini et %n autres agents dans un seul projet : il confie chaque tâche à l’agent le plus adapté, passe le travail à un autre quand un agent n’a plus de quota et fait relire chaque modification par un autre agent avant que vous l’approuviez. Avec vos abonnements, sur votre machine.',
    start: 'Télécharger gratuitement',
    note: 'Gratuit sur votre machine · Avec vos propres abonnements · NVIDIA Inception',
    painEyebrow: 'Ça vous parle ?', painTitle: 'Vous payez plusieurs agents et restez quand même bloqué à mi-chemin.',
    pains: ['Votre quota Claude s’est épuisé en pleine tâche. Encore.', 'Trois terminaux, trois contextes et du copier-coller entre agents.', 'Personne ne vérifie ce que l’agent dit avoir fait.'],
    stepsEyebrow: 'Comment ça marche', stepsTitle: 'Demandez une fois. kywai répartit, relaie et relit.',
    steps: [
      ['Demandez une fois', 'Écrivez la tâche dans un seul chat, dans votre projet. Plus besoin de copier le contexte d’un terminal à l’autre.'],
      ['kywai répartit et relaie', 'Hermes confie chaque partie à l’agent le plus adapté. Si un agent n’a plus de quota, le travail passe à un autre agent ou à un autre de vos comptes.'],
      ['Un autre agent relit, vous décidez', 'Un agent d’une autre famille relit la modification. Vous voyez le diff de chaque tâche et le gardez ou l’annulez.'],
    ],
    compare: 'Comparer kywai avec :', compareAlone: 'Les utiliser séparément',
    faq4q: 'Est-ce que ça marche sans payer ?', faq4a: 'Oui. L’application de bureau est gratuite pour toujours et vous pouvez utiliser des modèles locaux gratuits comme Ollama ou LM Studio. kywai Cloud n’est utile que si vous voulez kywai allumé 24 h/24 sans laisser votre PC allumé.', faq4more: 'Voir les tarifs',
    proofEyebrow: 'Construit en public', proofTitle: 'Une seule personne le construit et publie chaque changement.', proofBody: 'Il n’y a pas encore de témoignages à montrer, et nous n’allons pas en inventer. Vous pouvez voir chaque version publiée et qui est derrière.',
    proofUpdates: 'Journal des modifications', proofAbout: 'Qui est derrière kywai', proofGithub: 'Installateurs sur GitHub',
    asisEyebrow: "Votre assistant", asisTitle: "Il garde un temps d’avance sur vous.", asisBody: "Sur votre téléphone ou sur kywai pocket : maintenez appuyé, parlez, et il vous répond à voix haute. Il règle lui-même les choses simples et confie le vrai travail à votre équipe d’agents.",
    asis: [
      ["Vous tient au courant", "Ce qu’il y a dans votre agenda aujourd’hui, où en sont vos projets et ce que l’équipe vient de terminer."],
      ["Agenda et rappels", "Crée des rendez-vous dans votre Google Agenda ou Outlook et note vos notes et rappels."],
      ["Délègue et vous prévient", "Confie la tâche à l’équipe d’agents et revient avec la réponse dès qu’elle est prête."],
      ["kywai pocket", "L’assistant sur une petite carte avec écran qui tient dans la poche. Fonctionne avec kywai Cloud."],
    ],
    asisNext: "Prochaine étape : lire vos e-mails et vous signaler l’important sans que vous le demandiez, et envoyer des messages à qui vous voulez.",
    moreEyebrow: 'Et aussi', moreTitle: "Tout le reste de votre projet, au même endroit.",
    more: [
      ["Mises à jour en un clic", "kywai vous prévient, télécharge avec une barre de progression, puis installe et redémarre sans fenêtres."],
      ["kywai Cloud depuis l’app", "L’app de bureau ouvre votre espace kywai Cloud ; « Cet ordinateur » vous ramène à votre PC."],
      ["Bureautique", "Ouvrez et modifiez Word, Excel, PowerPoint et PDF sans quitter kywai."],
      ["Messagerie", "Parlez à votre équipe sur Telegram, WhatsApp, Slack ou Teams."],
      ["Voix", "Une voix en temps réel qui pilote tout kywai."],
      ["Entre amis", "Chats et projets partagés, chacun avec ses agents."],
      ["Votre ordinateur", "Les agents utilisent vos logiciels avec votre accord et un bouton « Arrêter »."],
      ["Commandes « / » et routines", "Plus de 50 raccourcis et des tâches qui se lancent seules."],
    ],
    moreLink: 'Voir toutes les fonctions',
    closing: 'Une tâche. Toute votre équipe IA.', closingBody: 'Téléchargez kywai gratuitement et connectez les agents que vous payez déjà. Pour kywai allumé 24 h/24, Cloud commence à 10 $ par mois.', closingCta: 'Télécharger gratuitement', pricing: 'Voir les tarifs', cancel: 'Résiliez quand vous voulez, depuis votre compte.',
  },
  zh: {
    eyebrow: '写给已经在付费使用 Claude Code、Codex 或 Gemini 的开发者',
    title: '一个智能体额度用完，', titleEnd: '你的团队照常工作。',
    intro: 'kywai 在一个项目里协调 Claude Code、Codex、Gemini 以及另外 %n 个智能体：把每个任务交给最擅长的智能体；某个智能体额度用完时，把工作交给另一个；并让另一个智能体在你批准之前审查每一处改动。用你自己的订阅，在你自己的电脑上。',
    start: '免费下载',
    note: '在你的电脑上免费 · 使用你自己的订阅 · NVIDIA Inception',
    painEyebrow: '是不是很熟悉？', painTitle: '你付费订阅了好几个智能体，工作还是做到一半就卡住。',
    pains: ['Claude 的额度在任务进行到一半时用完了。又一次。', '三个终端、三份上下文，在智能体之间复制粘贴。', '没有人检查智能体说它做了什么。'],
    stepsEyebrow: '工作方式', stepsTitle: '只说一次。kywai 负责分工、接力和审查。',
    steps: [
      ['只说一次', '在项目里的一个聊天中写下任务。不用再把上下文从一个终端复制到另一个终端。'],
      ['kywai 分工并接力', 'Hermes 把每一部分交给最擅长的智能体。某个智能体额度用完时，工作会转给另一个智能体，或你的另一个账号。'],
      ['另一个智能体审查，由你决定', '来自另一家模型的智能体审查改动。你能看到每个任务的 diff，决定保留还是撤销。'],
    ],
    compare: '把 kywai 与这些对比：', compareAlone: '分开使用它们',
    faq4q: '不付费能用吗？', faq4a: '可以。桌面应用永久免费，你还可以使用 Ollama、LM Studio 等免费的本地模型。只有当你想让 kywai 全天候运行、又不想一直开着电脑时，才需要 kywai Cloud。', faq4more: '查看价格',
    proofEyebrow: '公开构建', proofTitle: '由一个人打造，每次更新都公开发布。', proofBody: '目前还没有用户评价可以展示，我们也不会编造。你可以看到每一个发布的版本，以及背后是谁。',
    proofUpdates: '更新日志', proofAbout: '幕后是谁', proofGithub: 'GitHub 上的安装包',
    asisEyebrow: "你的助手", asisTitle: "它总是快你一步。", asisBody: "在手机上或 kywai pocket 上：按住说话，它会用语音回答你。简单的事它自己处理，真正的工作交给你的智能体团队。",
    asis: [
      ["让你随时掌握进度", "今天日程里有什么、项目进展如何、团队刚完成了什么。"],
      ["日程和提醒", "在你的 Google 日历或 Outlook 里建日程，帮你记下笔记和提醒。"],
      ["交代工作并回报", "把任务交给智能体团队，结果出来后再告诉你。"],
      ["kywai pocket", "装在一块带屏幕的小板子上的助手，可以放进口袋。配合 kywai Cloud 使用。"],
    ],
    asisNext: "接下来：不用你开口就读你的邮件、提醒你重要的事，并按你说的给别人发消息。",
    moreEyebrow: '此外', moreTitle: "项目里的其他一切，也都在同一个地方。",
    more: [
      ["一键更新", "kywai 会提醒你，带进度条下载，然后在后台安装并重启，不弹多余窗口。"],
      ["在应用里用 kywai Cloud", "桌面应用可以打开你的 kywai Cloud 空间；点“这台电脑”就回到你的 PC。"],
      ["办公文件", "不离开 kywai 就能打开和编辑 Word、Excel、PowerPoint 和 PDF。"],
      ["消息应用", "通过 Telegram、WhatsApp、Slack 或 Teams 和你的团队对话。"],
      ["语音", "用实时语音操作整个 kywai。"],
      ["和朋友一起", "共享聊天和项目，每个人用自己的智能体。"],
      ["你的电脑", "智能体在你允许后使用你的程序，并随时可以“停止”。"],
      ["“/”命令和例行任务", "50 多个快捷命令，以及自动运行的任务。"],
    ],
    moreLink: '查看全部功能',
    closing: '一个任务。整个 AI 团队。', closingBody: '免费下载 kywai，连接你已经付费的智能体。想让 kywai 全天候运行，Cloud 每月 10 美元起。', closingCta: '免费下载', pricing: '查看价格', cancel: '随时可以在你的账户里取消。',
  },
  hi: {
    eyebrow: 'उन डेवलपर्स के लिए जो पहले से Claude Code, Codex या Gemini के लिए भुगतान करते हैं',
    title: 'जब एक एजेंट की सीमा खत्म हो जाए,', titleEnd: 'आपकी टीम काम करती रहती है।',
    intro: 'kywai एक ही प्रोजेक्ट में Claude Code, Codex, Gemini और %n और एजेंटों का समन्वय करता है: हर काम उस एजेंट को देता है जो उसे सबसे अच्छा करता है, किसी एजेंट का कोटा खत्म होने पर काम दूसरे को दे देता है, और आपकी मंज़ूरी से पहले हर बदलाव की समीक्षा किसी दूसरे एजेंट से करवाता है। आपकी सदस्यताओं के साथ, आपके कंप्यूटर पर।',
    start: 'मुफ़्त डाउनलोड करें',
    note: 'आपके कंप्यूटर पर मुफ़्त · आपकी अपनी सदस्यताओं के साथ · NVIDIA Inception',
    painEyebrow: 'जाना-पहचाना लगता है?', painTitle: 'आप कई एजेंटों का भुगतान करते हैं, फिर भी काम आधे में अटक जाता है।',
    pains: ['काम के बीच में Claude का कोटा खत्म हो गया। फिर से।', 'तीन टर्मिनल, तीन संदर्भ और एजेंटों के बीच कॉपी-पेस्ट।', 'कोई नहीं जाँचता कि एजेंट ने जो कहा, वह सच में किया या नहीं।'],
    stepsEyebrow: 'यह कैसे काम करता है', stepsTitle: 'एक बार कहें। kywai बाँटता है, काम आगे सौंपता है और समीक्षा करता है।',
    steps: [
      ['एक बार कहें', 'अपने प्रोजेक्ट में एक ही चैट में काम लिखें। एक टर्मिनल से दूसरे में संदर्भ कॉपी करने की ज़रूरत नहीं।'],
      ['kywai बाँटता और आगे सौंपता है', 'Hermes हर हिस्सा उस एजेंट को देता है जो उसे सबसे अच्छा करता है। किसी का कोटा खत्म हो जाए तो काम दूसरे एजेंट या आपके दूसरे खाते को चला जाता है।'],
      ['दूसरा एजेंट समीक्षा करता है, फ़ैसला आपका', 'दूसरे परिवार का एजेंट बदलाव की समीक्षा करता है। आप हर काम का diff देखते हैं और उसे रखते हैं या वापस लेते हैं।'],
    ],
    compare: 'kywai की तुलना करें:', compareAlone: 'इन्हें अलग-अलग इस्तेमाल करना',
    faq4q: 'क्या यह बिना भुगतान के चलता है?', faq4a: 'हाँ। डेस्कटॉप ऐप हमेशा मुफ़्त है और आप Ollama या LM Studio जैसे मुफ़्त लोकल मॉडल इस्तेमाल कर सकते हैं। kywai Cloud की ज़रूरत तभी है जब आप अपना PC चालू छोड़े बिना kywai को 24 घंटे चालू रखना चाहें।', faq4more: 'कीमतें देखें',
    proofEyebrow: 'सबके सामने बना', proofTitle: 'इसे एक व्यक्ति बनाता है, और हर बदलाव सार्वजनिक करता है।', proofBody: 'अभी दिखाने के लिए कोई प्रशंसापत्र नहीं है, और हम उन्हें गढ़ेंगे नहीं। आप हर प्रकाशित संस्करण और इसके पीछे कौन है, यह देख सकते हैं।',
    proofUpdates: 'बदलावों का रिकॉर्ड', proofAbout: 'इसके पीछे कौन है', proofGithub: 'GitHub पर इंस्टॉलर',
    asisEyebrow: "आपका सहायक", asisTitle: "यह हमेशा आपसे एक कदम आगे रहता है।", asisBody: "फ़ोन पर या kywai pocket पर: दबाकर रखें, बोलें, और यह आवाज़ में जवाब देता है। आसान काम यह खुद कर लेता है, और असली काम आपकी एजेंट टीम को सौंप देता है।",
    asis: [
      ["आपको अपडेट रखता है", "आज आपके कैलेंडर में क्या है, आपके प्रोजेक्ट कैसे चल रहे हैं और टीम ने अभी क्या पूरा किया।"],
      ["कैलेंडर और रिमाइंडर", "आपके Google Calendar या Outlook में मीटिंग बनाता है और नोट्स व रिमाइंडर लिख लेता है।"],
      ["काम सौंपता है और बताता है", "काम एजेंट टीम को देता है और जवाब तैयार होने पर आपको बताता है।"],
      ["kywai pocket", "स्क्रीन वाले एक छोटे बोर्ड पर सहायक, जो जेब में आ जाता है। kywai Cloud के साथ चलता है।"],
    ],
    asisNext: "आगे क्या: बिना कहे आपके ईमेल पढ़कर ज़रूरी बातें बताना, और आप जिसे कहें उसे संदेश भेजना।",
    moreEyebrow: 'और भी', moreTitle: "आपके प्रोजेक्ट का बाकी सब कुछ, एक ही जगह।",
    more: [
      ["एक बटन से अपडेट", "kywai आपको बताता है, प्रोग्रेस बार के साथ डाउनलोड करता है, फिर बिना अतिरिक्त विंडो के इंस्टॉल और रीस्टार्ट करता है।"],
      ["ऐप से kywai Cloud", "डेस्कटॉप ऐप आपका kywai Cloud स्पेस खोलता है; «यह कंप्यूटर» से आप अपने PC पर लौट आते हैं।"],
      ["ऑफ़िस फ़ाइलें", "kywai छोड़े बिना Word, Excel, PowerPoint और PDF खोलें और बदलें।"],
      ["मैसेजिंग", "Telegram, WhatsApp, Slack या Teams पर अपनी टीम से बात करें।"],
      ["आवाज़", "रीयल-टाइम आवाज़ जो पूरा kywai चलाती है।"],
      ["दोस्तों के साथ", "साझा चैट और प्रोजेक्ट, हर व्यक्ति अपने एजेंटों के साथ।"],
      ["आपका कंप्यूटर", "एजेंट आपकी अनुमति से आपके प्रोग्राम इस्तेमाल करते हैं, और “रोकें” बटन हमेशा पास रहता है।"],
      ["“/” कमांड और रूटीन", "50 से ज़्यादा शॉर्टकट और अपने-आप चलने वाले काम।"],
    ],
    moreLink: 'सभी सुविधाएँ देखें',
    closing: 'एक काम। आपकी पूरी AI टीम।', closingBody: 'kywai मुफ़्त डाउनलोड करें और उन एजेंटों को जोड़ें जिनका आप पहले से भुगतान करते हैं। kywai को 24/7 चालू रखना हो तो Cloud 10 $ प्रति माह से शुरू होता है।', closingCta: 'मुफ़्त डाउनलोड करें', pricing: 'कीमतें देखें', cancel: 'जब चाहें, अपने खाते से रद्द करें।',
  },
}

// Que ningún idioma se quede sin un texto o con listas de otro tamaño (el build se para).
for (const [lang, p] of Object.entries(PORTADA)) {
  for (const [k, v] of Object.entries(PORTADA.es)) {
    if (!(k in p)) throw Error(`Portada: falta «${k}» en ${lang}`)
    if (Array.isArray(v) && (!Array.isArray(p[k]) || p[k].length !== v.length)) throw Error(`Portada: lista «${k}» incompleta en ${lang}`)
  }
}

/** Textos sueltos para «home.*», con %n ya puesto. */
export function textosPortada(lang, agentes) {
  const p = PORTADA[lang] || PORTADA.en
  return Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, v.replace('%n', String(agentes - 3))]))
}

const ICONOS = [
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7v5l3 2"/><path d="m17 3 4 4m0-4-4 4"/></svg>',
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="7" height="16" rx="2"/><rect x="14" y="4" width="7" height="16" rx="2"/><path d="M10 12h4"/></svg>',
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5M9 11h4"/></svg>',
]

/** Bloques de la portada: dolor, pasos, comparativa, prueba, asistente y «Y además». urls: {funciones, actualizaciones, acerca (vacío si no hay página),  vs:{conductor,paradev,cursor}, separado}. */
export function renderPortada({ lang, esc, urls }) {
  const p = PORTADA[lang] || PORTADA.en
  const dolor = `<section class="section cuna-dolor" id="problema"><div class="wrap"><div class="section-head"><p class="eyebrow">${esc(p.painEyebrow)}</p><h2>${esc(p.painTitle)}</h2></div>`
    + `<ul class="cuna-dolores">${p.pains.map((t, i) => `<li><span class="fx-ico">${ICONOS[i]}</span><p>${esc(t)}</p></li>`).join('')}</ul></div></section>`
  const pasos = `<section class="section cuna-pasos" id="como-funciona"><div class="wrap"><div class="section-head"><p class="eyebrow">${esc(p.stepsEyebrow)}</p><h2>${esc(p.stepsTitle)}</h2></div>`
    + `<ol class="cuna-lista">${p.steps.map(([t, d], i) => `<li><span class="cuna-num" aria-hidden="true">${i + 1}</span><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('')}</ol>`
    + `<p class="cuna-compara"><span>${esc(p.compare)}</span><a href="${urls.separado}">${esc(p.compareAlone)}</a><a href="${urls.vs.cursor}">Cursor</a><a href="${urls.vs.conductor}">Conductor</a><a href="${urls.vs.paradev}">Paradev</a></p></div></section>`
  const prueba = `<section class="section cuna-prueba"><div class="wrap"><div class="cuna-prueba-card"><p class="eyebrow">${esc(p.proofEyebrow)}</p><h2>${esc(p.proofTitle)}</h2><p class="lede">${esc(p.proofBody)}</p>`
    + `<p class="cuna-prueba-links"><a class="text-link" href="${urls.actualizaciones}">${esc(p.proofUpdates)} <span aria-hidden="true">→</span></a>${urls.acerca ? `<a class="text-link" href="${urls.acerca}">${esc(p.proofAbout)} <span aria-hidden="true">→</span></a>` : ''}<a class="text-link" href="https://github.com/Yiku21/kywai" rel="noopener">${esc(p.proofGithub)} <span aria-hidden="true">↗</span></a></p></div></div></section>`
  const ademas = `<section class="section cuna-ademas" id="ademas"><div class="wrap"><div class="section-head"><p class="eyebrow">${esc(p.moreEyebrow)}</p><h2>${esc(p.moreTitle)}</h2></div>`
    + `<ul class="cuna-ademas-lista">${p.more.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ul>`
    + `<a class="text-link" href="${urls.funciones}">${esc(p.moreLink)} <span aria-hidden="true">→</span></a></div></section>`
  const asistente = `<section class="section cuna-asistente" id="asistente"><div class="wrap"><div class="section-head"><p class="eyebrow">${esc(p.asisEyebrow)}</p><h2>${esc(p.asisTitle)}</h2><p class="lede">${esc(p.asisBody)}</p></div>`
    + `<ul class="cuna-asis-lista">${p.asis.map(([t, d]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('')}</ul>`
    + `<p class="cuna-asis-next">${esc(p.asisNext)}</p></div></section>`
  return { dolor, pasos, prueba, ademas, asistente }
}
