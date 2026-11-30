// Títulos y descripciones de cada página, en los seis idiomas (auditoría SEO de heycatch, 30 nov 2026).
// Reglas de la auditoría: título entre 30 y 60 caracteres ya con « · kywai» (la parte propia, de 22 a 52, con el tema primero),
// único en toda la web y con la frase principal de su H1; descripción entre 110 y 160 caracteres, sin adjetivos de marketing.
// build.mjs se para si una página se sale de esos límites o repite título (ver comprobarSeo).
// La portada lleva el título entero (sin « · kywai» detrás): empieza por la marca y sigue con su H1.
// Cada valor es [parte propia del título, descripción].

export const SEO = {
  en: {
    inicio: ['kywai · One task. Your whole AI team: Claude Code & Codex', 'A Claude Code, Codex and Gemini orchestrator: run parallel agents from one workspace and review every diff. Free desktop app, Cloud from $10 a month.'],
    como: ['How kywai works: from your idea to teamwork', 'Give kywai one task. A coordinator splits it between your agents, they work in parallel, another agent reviews the work and you see every change.'],
    funciones: ['Features: everything your team can do', 'Coordinate agents, create video, documents and designs, talk to your team by voice and automate recurring work, all inside one kywai project.'],
    agentes: ['Agents: choose who works with you', 'Use Claude Code, Codex, Gemini, Cursor, Ollama and dozens more agents with your own accounts, keys or local models. You choose who coordinates.'],
    conectores: ['Connectors: your tools in one workspace', 'Connect services and apps so your agents can research, write code, browse the web and create files, all from one kywai workspace.'],
    dispositivos: ['Devices: your project, wherever you are', 'Start in the kywai desktop app, continue in a browser, or take your team with you in Órbita on your phone. Windows, macOS, Linux and Android.'],
    temas: ['Themes: a workspace that feels like yours', 'Choose a world, colors and scenes for the way you work. A kywai theme changes the look of the whole workspace, from the chat to the 3D space.'],
    descargas: ['Download kywai: Windows, macOS, Linux, Android', 'Download the free kywai desktop app for Windows, macOS or Linux, or the Órbita app for Android. Connect your own AI account or API key to start.'],
    cloud: ['Cloud: your kywai, ready in the browser', 'kywai Cloud keeps your space running 24/7 on a server, so you open your agents and projects from any browser or phone without leaving a computer on.'],
    precios: ['Pricing: choose where your kywai lives', 'The desktop app is free forever. kywai Cloud costs $10, $25 or $50 a month, flat per account and not per seat. Compare credits, agents and backups.'],
    guias: ['Guides: connect a tool, step by step', 'Choose a service and follow its step-by-step guide inside the kywai app to connect it to your agents. The guides are available in six languages.'],
    actualizaciones: ['Updates: everything that has changed in kywai', 'Every kywai improvement from the first day until today, newest first, with the notes of each version of the desktop app and the Órbita phone app.'],
    ayuda: ['Help: a clear next step whenever you need it', 'Install kywai, connect your first agent and choose how to use it: desktop app, browser or phone. Find the manual, the guides and how to contact us.'],
    reembolsos: ['Cancellation and refunds: what you pay and get back', 'How to cancel kywai, what you pay, what is refunded and what happens to your data when you leave. A plain summary of our Terms of service.'],
    'vs-conductor': ['kywai vs Conductor: parallel coding agents compared', 'kywai and Conductor both run coding agents in parallel. Compare platforms, price, how the work is split and how changes are reviewed, as of November 2026.'],
    'vs-paradev': ['kywai vs Paradev: coding agents and pricing compared', 'Compare kywai and Paradev: parallel coding agents, per-seat against flat pricing, review of changes and compliance, from their public pages in November 2026.'],
    'vs-cursor': ['kywai vs Cursor: AI editor or agent workspace?', 'Cursor is an AI code editor. kywai is a workspace that coordinates agents, Cursor included. Compare what each does and when to use one or both.'],
    acerca: ['Who is behind kywai: the person and the project', 'Who builds kywai, why it exists and how often it ships: the person behind the project, with links to the source code and the release notes.'],
  },
  es: {
    inicio: ['kywai · Una tarea. Todo tu equipo de IA: Claude Code y Codex', 'Orquestador de Claude Code, Codex y Gemini: agentes en paralelo desde un espacio y cada diff a tu revisión. App de escritorio gratis, Cloud desde 10 $ al mes.'],
    como: ['Cómo funciona kywai: de tu idea al trabajo en equipo', 'Das una tarea a kywai. Un coordinador la reparte entre tus agentes, que trabajan en paralelo; otro agente revisa el trabajo y tú ves cada cambio.'],
    funciones: ['Funciones: todo lo que tu equipo puede hacer', 'Coordina agentes, crea vídeo, documentos y diseños, habla con tu equipo por voz y automatiza el trabajo repetido, todo dentro de un mismo proyecto de kywai.'],
    agentes: ['Agentes: elige quién trabaja contigo', 'Usa Claude Code, Codex, Gemini, Cursor, Ollama y decenas de agentes más con tus propias cuentas, claves o modelos locales. Tú eliges quién coordina.'],
    conectores: ['Conectores: tus herramientas en un mismo espacio', 'Conecta servicios y aplicaciones para que tus agentes investiguen, programen, naveguen por la web y creen archivos, todo desde un solo espacio de kywai.'],
    dispositivos: ['Dispositivos: tu proyecto, donde estés', 'Empieza en la app de escritorio de kywai, sigue en el navegador o lleva a tu equipo en el móvil con Órbita. Windows, macOS, Linux y Android.'],
    temas: ['Temas: un espacio que se siente tuyo', 'Elige un mundo, los colores y las escenas de tu forma de trabajar. Un tema de kywai cambia el aspecto de todo el espacio, del chat al espacio 3D.'],
    descargas: ['Descarga kywai: Windows, macOS, Linux y Android', 'Descarga la app de escritorio gratis de kywai para Windows, macOS o Linux, o Órbita para Android. Conecta tu cuenta de IA o tu clave de API para empezar.'],
    cloud: ['Cloud: tu kywai, listo en el navegador', 'kywai Cloud mantiene tu espacio en marcha 24/7 en un servidor: abres tus agentes y proyectos desde cualquier navegador o móvil sin dejar un ordenador encendido.'],
    precios: ['Precios: elige dónde vive tu kywai', 'La app de escritorio es gratis para siempre. kywai Cloud cuesta 10, 25 o 50 $ al mes, fijos por cuenta y no por usuario. Compara créditos, agentes y copias.'],
    guias: ['Guías: conecta una herramienta, paso a paso', 'Elige un servicio y sigue su guía paso a paso dentro de la app de kywai para conectarlo a tus agentes. Las guías están disponibles en seis idiomas.'],
    actualizaciones: ['Actualizaciones: todo lo que ha cambiado en kywai', 'Cada mejora de kywai desde el primer día hasta hoy, de la más nueva a la más antigua, con las notas de cada versión de la app de escritorio y de Órbita.'],
    ayuda: ['Ayuda: un siguiente paso claro, cuando lo necesites', 'Instala kywai, conecta tu primer agente y elige cómo usarlo: app de escritorio, navegador o móvil. Encuentra el manual, las guías y cómo contactarnos.'],
    reembolsos: ['Cancelaciones y reembolsos: qué pagas y qué recibes', 'Cómo cancelar kywai, qué pagas, qué se reembolsa y qué pasa con tus datos al irte. Un resumen claro de nuestros Términos del servicio.'],
    'vs-conductor': ['kywai frente a Conductor: agentes en paralelo', 'kywai y Conductor ejecutan agentes de programación en paralelo. Compara plataformas, precio, reparto del trabajo y revisión de cambios, a noviembre de 2026.'],
    'vs-paradev': ['kywai frente a Paradev: agentes de código y precios', 'Compara kywai y Paradev: agentes de programación en paralelo, precio por usuario o fijo, revisión de cambios y cumplimiento, a noviembre de 2026.'],
    'vs-cursor': ['kywai frente a Cursor: editor con IA o agentes', 'Cursor es un editor de código con IA. kywai es un espacio que coordina agentes, Cursor incluido. Compara qué hace cada uno y cuándo usar uno o los dos.'],
    acerca: ['Quién está detrás de kywai: la persona y el proyecto', 'Quién construye kywai, por qué existe y cada cuánto publica: la persona detrás del proyecto, con enlaces al código fuente y a las notas de cada versión.'],
  },
  pt: {
    inicio: ['kywai · Uma tarefa. Toda a sua equipe de IA: Claude Code', 'Orquestrador de Claude Code, Codex e Gemini: agentes em paralelo num espaço e cada diff para revisar. App de desktop grátis, Cloud desde US$ 10 por mês.'],
    como: ['Como funciona: da sua ideia ao trabalho em equipe', 'Você dá uma tarefa ao kywai. Um coordenador a divide entre seus agentes, que trabalham em paralelo; outro agente revisa o trabalho e você vê cada mudança.'],
    funciones: ['Funcionalidades: tudo o que sua equipe pode fazer', 'Coordene agentes, crie vídeo, documentos e designs, fale com sua equipe por voz e automatize o trabalho repetido, tudo dentro de um mesmo projeto do kywai.'],
    agentes: ['Agentes: escolha quem trabalha com você', 'Use Claude Code, Codex, Gemini, Cursor, Ollama e dezenas de outros agentes com suas próprias contas, chaves ou modelos locais. Você escolhe quem coordena.'],
    conectores: ['Conectores: suas ferramentas em um só espaço', 'Conecte serviços e aplicativos para seus agentes pesquisarem, programarem, navegarem na web e criarem arquivos, tudo a partir de um só espaço do kywai.'],
    dispositivos: ['Dispositivos: seu projeto, onde você estiver', 'Comece no app de desktop do kywai, continue no navegador ou leve sua equipe no celular com o Órbita. Windows, macOS, Linux e Android.'],
    temas: ['Temas: um espaço com a sua cara', 'Escolha um mundo, as cores e as cenas do seu jeito de trabalhar. Um tema do kywai muda o visual de todo o espaço, do chat ao espaço 3D.'],
    descargas: ['Baixe o kywai: Windows, macOS, Linux e Android', 'Baixe o app de desktop gratuito do kywai para Windows, macOS ou Linux, ou o app Órbita para Android. Conecte sua conta de IA ou chave de API para começar.'],
    cloud: ['Cloud: seu kywai, pronto no navegador', 'O kywai Cloud mantém seu espaço ligado 24/7 num servidor: você abre seus agentes e projetos em qualquer navegador ou celular, sem deixar um computador ligado.'],
    precios: ['Preços: escolha onde seu kywai vive', 'O app de desktop é grátis para sempre. O kywai Cloud custa US$ 10, 25 ou 50 por mês, fixos por conta e não por usuário. Compare créditos, agentes e backups.'],
    guias: ['Guias: conecte uma ferramenta, passo a passo', 'Escolha um serviço e siga o guia passo a passo dentro do app do kywai para conectá-lo aos seus agentes. Os guias estão disponíveis em seis idiomas.'],
    actualizaciones: ['Atualizações: tudo o que mudou no kywai', 'Cada melhoria do kywai desde o primeiro dia até hoje, da mais nova à mais antiga, com as notas de cada versão do app de desktop e do Órbita.'],
    ayuda: ['Ajuda: um próximo passo claro, sempre que precisar', 'Instale o kywai, conecte seu primeiro agente e escolha como usá-lo: app de desktop, navegador ou celular. Encontre o manual, os guias e como falar conosco.'],
    reembolsos: ['Cancelamento e reembolsos: o que você paga e recebe', 'Como cancelar o kywai, o que você paga, o que é reembolsado e o que acontece com seus dados ao sair. Um resumo claro dos nossos Termos de serviço.'],
    'vs-conductor': ['kywai vs Conductor: agentes de código em paralelo', 'kywai e Conductor rodam agentes de programação em paralelo. Compare plataformas, preço, divisão do trabalho e revisão de mudanças, em novembro de 2026.'],
    'vs-paradev': ['kywai vs Paradev: agentes de código e preços', 'Compare kywai e Paradev: agentes de programação em paralelo, preço por usuário ou fixo, revisão de mudanças e conformidade, em páginas de novembro de 2026.'],
    'vs-cursor': ['kywai vs Cursor: editor com IA ou espaço de agentes', 'O Cursor é um editor de código com IA. O kywai é um espaço que coordena agentes, Cursor incluído. Compare o que cada um faz e quando usar um ou os dois.'],
    acerca: ['Quem está por trás do kywai: a pessoa e o projeto', 'Quem constrói o kywai, por que ele existe e com que frequência é atualizado: a pessoa por trás do projeto, com links para o código-fonte e as notas de versão.'],
  },
  fr: {
    inicio: ['kywai · Une tâche. Toute votre équipe IA : Claude Code', 'Orchestrateur de Claude Code, Codex et Gemini : agents en parallèle depuis un espace, chaque diff relu. App de bureau gratuite, Cloud dès 10 $ par mois.'],
    como: ['Fonctionnement : de votre idée au travail en équipe', 'Confiez une tâche à kywai. Un coordinateur la répartit entre vos agents, qui travaillent en parallèle ; un autre relit et vous voyez chaque changement.'],
    funciones: ['Fonctionnalités : tout ce que fait votre équipe', 'Coordonnez des agents, créez vidéos, documents et designs, parlez à votre équipe à la voix et automatisez le travail répétitif, dans un même projet kywai.'],
    agentes: ['Agents : choisissez qui travaille avec vous', 'Utilisez Claude Code, Codex, Gemini, Cursor, Ollama et des dizaines d’autres agents avec vos comptes, clés ou modèles locaux. Vous choisissez qui coordonne.'],
    conectores: ['Connecteurs : vos outils dans un seul espace', 'Connectez services et applications pour que vos agents recherchent, programment, naviguent sur le web et créent des fichiers, depuis un seul espace kywai.'],
    dispositivos: ['Appareils : votre projet, où que vous soyez', 'Commencez dans l’application de bureau kywai, continuez dans un navigateur ou emportez votre équipe sur téléphone avec Órbita. Windows, macOS, Linux et Android.'],
    temas: ['Thèmes : un espace qui vous ressemble', 'Choisissez un monde, des couleurs et des scènes pour votre façon de travailler. Un thème kywai change l’aspect de tout l’espace, du chat à l’espace 3D.'],
    descargas: ['Télécharger kywai : Windows, macOS, Linux, Android', 'Téléchargez l’application de bureau gratuite kywai (Windows, macOS, Linux) ou l’application Órbita pour Android. Connectez votre compte IA ou votre clé d’API.'],
    cloud: ['Cloud : votre kywai, prêt dans le navigateur', 'kywai Cloud garde votre espace actif 24/7 sur un serveur : ouvrez vos agents et projets depuis tout navigateur ou téléphone, sans laisser un ordinateur allumé.'],
    precios: ['Tarifs : choisissez où vit votre kywai', 'L’application de bureau est gratuite pour toujours. kywai Cloud coûte 10, 25 ou 50 $ par mois, fixes par compte, pas par siège. Comparez crédits et agents.'],
    guias: ['Guides : connectez un outil, étape par étape', 'Choisissez un service et suivez son guide pas à pas dans l’application kywai pour le connecter à vos agents. Les guides existent en six langues.'],
    actualizaciones: ['Mises à jour : tout ce qui a changé dans kywai', 'Chaque amélioration de kywai depuis le premier jour, de la plus récente à la plus ancienne, avec les notes de chaque version du bureau et d’Órbita.'],
    ayuda: ['Aide : une prochaine étape claire, quand il le faut', 'Installez kywai, connectez votre premier agent et choisissez comment l’utiliser : bureau, navigateur ou téléphone. Manuel, guides et contact au même endroit.'],
    reembolsos: ['Annulation et remboursements : ce que vous payez', 'Comment annuler kywai, ce que vous payez, ce qui est remboursé et ce qui arrive à vos données en partant. Un résumé clair de nos Conditions d’utilisation.'],
    'vs-conductor': ['kywai contre Conductor : agents de code en parallèle', 'kywai et Conductor lancent des agents de programmation en parallèle. Comparez plateformes, prix, répartition du travail et relecture, en novembre 2026.'],
    'vs-paradev': ['kywai contre Paradev : agents de code et tarifs', 'Comparez kywai et Paradev : agents en parallèle, prix par utilisateur ou fixe, relecture des changements et conformité, d’après leurs pages de novembre 2026.'],
    'vs-cursor': ['kywai contre Cursor : éditeur IA ou espace d’agents', 'Cursor est un éditeur de code avec IA. kywai est un espace qui coordonne des agents, Cursor compris. Comparez ce que fait chacun et quand les utiliser.'],
    acerca: ['Qui est derrière kywai : la personne et le projet', 'Qui construit kywai, pourquoi il existe et à quel rythme il évolue : la personne derrière le projet, avec des liens vers le code source et les notes de version.'],
  },
  zh: {
    inicio: ['kywai · 一个任务。整个 AI 团队：Claude Code 与 Codex 编排器', 'Claude Code、Codex 和 Gemini 的编排器：在一个工作空间里并行运行多个智能体，并审查每一处 diff。桌面版免费，Cloud 每月 10 美元起。支持 Windows、macOS、Linux，另有 Android 配套应用。'],
    como: ['工作原理：从想法到团队协作，一个任务交给整个 AI 团队', '把一个任务交给 kywai，由协调者把它拆分给你的各个智能体并行完成，再由另一个智能体审查成果。你可以看到每一处改动，并决定撤销或继续推进，也可以随时只用一个智能体。整个过程都在同一个聊天和项目里完成，不需要在多个终端窗口之间来回切换，进度一目了然。'],
    funciones: ['功能：一眼了解团队的能力，从协调智能体到自动化', '在同一个 kywai 项目里协调多个智能体，创作视频、文档和设计，用语音与团队交流，并把重复的工作交给例行任务自动完成。所有这些都集中在同一个工作空间里，不必来回切换工具。无论是写代码、做视频还是整理文档，都可以在同一个地方完成，团队的进度也一目了然。'],
    agentes: ['智能体：选择与你协作的伙伴，Claude Code、Codex、Gemini', '使用你自己的账户、密钥或本地模型，运行 Claude Code、Codex、Gemini、Cursor、Ollama 以及数十个其他智能体，并由你决定使用哪些、使用多少，以及由谁来协调整个团队的工作。免费的本地模型也可以使用。'],
    conectores: ['连接器：你的工具，集中在同一个空间里协同工作', '连接各种服务和应用，让你的智能体能够研究资料、编写代码、浏览网页并创建文件。所有这些都在同一个 kywai 工作空间里完成，你不需要在不同的窗口和工具之间来回切换。连接之后，智能体就能直接使用这些服务，你随时可以查看它们做了什么。'],
    dispositivos: ['设备：项目随你同行，电脑、浏览器与手机无缝衔接', '先在 kywai 桌面应用里开始，再到浏览器里继续，也可以通过 Órbita 手机应用把团队带在身边。支持 Windows、macOS、Linux 和 Android 设备，同一个项目始终保持同步，随时可以接着做。手机端可以查看聊天、任务和文件。'],
    temas: ['主题：让工作空间更像你，选择世界、配色与场景', '为你的工作方式选择一个世界、一组配色和一些场景。kywai 的主题会改变整个工作空间的外观，从聊天界面一直到三维空间，让你每天的工作都更舒服，也更有自己的风格。主题只改变外观，你的项目和文件保持不变，想换随时可以换，也可以换回原来的样子。'],
    descargas: ['下载 kywai：Windows、macOS、Linux 与 Android 版本', '下载免费的 kywai 桌面应用（支持 Windows、macOS 或 Linux），或下载适用于 Android 的 Órbita 应用。连接你自己的 AI 账户或 API 密钥即可开始使用，服务商的费用和使用限制仍然适用。'],
    cloud: ['Cloud：你的 kywai，在浏览器中随时就绪，全天候在线', 'kywai Cloud 让你的空间在服务器上全天候运行，你可以在任何浏览器或手机里打开自己的智能体和项目，不必让一台电脑一直开着，也不需要自己配置隧道或远程访问，打开就能继续工作。每个套餐都包含托管空间和每月 kywai 积分。'],
    precios: ['价格：选择 kywai 的运行方式，桌面版永久免费', '桌面版永久免费。kywai Cloud 每月 10、25 或 50 美元，按账户固定收费，不按席位计费。你可以对比各套餐的积分、同时工作的智能体数量，以及自动备份的保留时间，再决定选哪一个。你自己的 AI 订阅和 API 用量仍向服务商付费。'],
    guias: ['指南：一步步连接工具，在 kywai 应用内完成设置', '选择一项服务，然后在 kywai 应用内按照分步指南把它连接到你的智能体上。这些指南提供六种语言版本，帮助你在几分钟内完成设置，并开始让智能体使用这项服务来完成工作。你也可以直接在应用里打开对应的指南，边看边操作，不必在浏览器和应用之间来回切换。'],
    actualizaciones: ['更新记录：kywai 的所有变化，由新到旧一目了然', '从第一天到今天，kywai 的每一项改进都按从新到旧的顺序列在这里，并附有桌面应用和 Órbita 手机应用每个版本的更新说明，方便你了解每次更新新增了什么、修复了什么。页面按版本列出，你可以随时回头查找某一次更新的具体内容和日期。'],
    ayuda: ['帮助：需要帮助时，总有清晰的下一步可走，从安装开始', '安装 kywai，连接你的第一个智能体，并选择使用方式：桌面应用、浏览器或手机。你可以在这里找到使用手册、分步指南，以及联系我们的方式，遇到问题时也能很快找到答案。第一次使用时，建议先下载并安装桌面应用，再连接第一个智能体，一步一步来。'],
    reembolsos: ['取消与退款：你需要支付什么，又能退回什么，数据怎么办', '说明如何取消 kywai、你需要支付什么、哪些费用会退款，以及你离开时数据会怎样处理。这是我们服务条款的通俗摘要，如果两者有出入，一律以服务条款为准，请先阅读。页面里有取消所需的联系方式，也说明了离开后 30 天内可以导出数据，请先阅读。'],
    'vs-conductor': ['kywai 对比 Conductor：并行编程智能体全面对比', 'kywai 和 Conductor 都能并行运行编程智能体。本页对比两者的运行平台、价格、任务拆分方式以及改动的审查方式，信息截至 2026 年 11 月，依据各自的公开页面整理，决定前请再核对。两者各自适合哪些人，页面里写得很具体。'],
    'vs-paradev': ['kywai 对比 Paradev：编程智能体与价格全面对比', '对比 kywai 与 Paradev：并行编程智能体、按席位计费与按账户固定计费、改动的审查方式，以及合规情况。信息依据两者 2026 年 11 月的公开页面整理，决定前请到对方官网再核对一遍。两者各自适合哪些人，页面里写得很具体。'],
    'vs-cursor': ['kywai 对比 Cursor：AI 编辑器还是智能体工作空间？', 'Cursor 是带 AI 的代码编辑器，kywai 是协调多个智能体的工作空间，Cursor 也是它可以配合的智能体之一。本页对比两者各自能做什么，以及什么时候单独使用或一起使用更合适。页面里还列出了各自适合的使用场景和选择理由。'],
    acerca: ['kywai 背后的人：认识做这个项目的人和它的故事', '谁在打造 kywai、它为什么存在、多久发布一次更新：认识项目背后的人，并附有源码和每个版本更新说明的链接，方便你判断这个项目是否仍在持续维护，值得长期使用。你也可以在这里找到支持这个项目的方式，以及联系项目负责人的渠道。'],
  },
  hi: {
    inicio: ['kywai · एक काम। आपकी पूरी AI टीम: Claude Code और Codex', 'Claude Code, Codex और Gemini का ऑर्केस्ट्रेटर: एक वर्कस्पेस से समानांतर एजेंट चलाएँ और हर diff देखें। डेस्कटॉप ऐप मुफ़्त, Cloud 10 $ प्रति माह से।'],
    como: ['यह कैसे काम करता है: आपके विचार से टीमवर्क तक', 'kywai को एक काम दें। समन्वयक उसे आपके एजेंटों में बाँट देता है, वे समानांतर काम करते हैं, दूसरा एजेंट काम की समीक्षा करता है और आप हर बदलाव देख सकते हैं।'],
    funciones: ['सुविधाएँ: आपकी टीम जो कुछ कर सकती है, सब एक जगह', 'एजेंटों का समन्वय करें, वीडियो, दस्तावेज़ और डिज़ाइन बनाएँ, आवाज़ से अपनी टीम से बात करें और दोहराए जाने वाले काम ऑटोमेट करें, सब एक ही kywai प्रोजेक्ट में।'],
    agentes: ['एजेंट: चुनें कि आपके साथ कौन काम करे', 'अपने खातों, कुंजियों या लोकल मॉडल के साथ Claude Code, Codex, Gemini, Cursor, Ollama और दर्जनों दूसरे एजेंट इस्तेमाल करें। समन्वय कौन करे, यह आप चुनते हैं।'],
    conectores: ['कनेक्टर: आपके टूल, एक ही वर्कस्पेस में साथ-साथ', 'सेवाएँ और ऐप जोड़ें ताकि आपके एजेंट खोज कर सकें, कोड लिख सकें, वेब ब्राउज़ कर सकें और फ़ाइलें बना सकें, सब एक ही kywai वर्कस्पेस से।'],
    dispositivos: ['डिवाइस: आपका प्रोजेक्ट, आप जहाँ भी हों वहाँ', 'kywai के डेस्कटॉप ऐप में शुरू करें, ब्राउज़र में जारी रखें, या Órbita के साथ अपनी टीम को फ़ोन पर साथ ले जाएँ। Windows, macOS, Linux और Android पर उपलब्ध।'],
    temas: ['थीम: ऐसा वर्कस्पेस जो आपका अपना लगे, आपके अंदाज़ का', 'अपने काम करने के तरीक़े के लिए एक दुनिया, रंग और माहौल चुनें। kywai की थीम चैट से लेकर 3D स्पेस तक पूरे वर्कस्पेस का रूप बदल देती है।'],
    descargas: ['kywai डाउनलोड करें: Windows, macOS, Linux और Android', 'Windows, macOS या Linux के लिए मुफ़्त kywai डेस्कटॉप ऐप, या Android के लिए Órbita ऐप डाउनलोड करें। शुरू करने के लिए अपना AI खाता या API कुंजी जोड़ें।'],
    cloud: ['Cloud: आपका kywai, ब्राउज़र में तैयार, हर समय चालू', 'kywai Cloud आपके स्पेस को सर्वर पर 24/7 चालू रखता है, इसलिए आप किसी भी ब्राउज़र या फ़ोन से अपने एजेंट और प्रोजेक्ट खोल सकते हैं, कंप्यूटर चालू रखे बिना।'],
    precios: ['कीमतें: चुनें कि आपका kywai कहाँ रहे और कैसे', 'डेस्कटॉप ऐप हमेशा मुफ़्त है। kywai Cloud 10, 25 या 50 $ प्रति माह है, हर खाते के लिए तय, प्रति सीट नहीं। क्रेडिट, एजेंट और बैकअप की तुलना करें।'],
    guias: ['गाइड: एक टूल जोड़ें, कदम-दर-कदम, kywai ऐप के भीतर', 'कोई सेवा चुनें और उसे अपने एजेंटों से जोड़ने के लिए kywai ऐप के अंदर कदम-दर-कदम गाइड का पालन करें। ये गाइड छह भाषाओं में उपलब्ध हैं।'],
    actualizaciones: ['अपडेट: kywai में जो कुछ भी बदला है, नए से पुराने तक', 'पहले दिन से आज तक kywai का हर सुधार, नए से पुराने के क्रम में, डेस्कटॉप ऐप और Órbita फ़ोन ऐप के हर वर्ज़न के नोट्स के साथ।'],
    ayuda: ['मदद: जब भी ज़रूरत हो, आगे का साफ़ कदम यहाँ है', 'kywai इंस्टॉल करें, अपना पहला एजेंट जोड़ें और चुनें कि कैसे इस्तेमाल करना है: डेस्कटॉप ऐप, ब्राउज़र या फ़ोन। यहाँ मैनुअल, गाइड और संपर्क का तरीक़ा मिलेगा।'],
    reembolsos: ['रद्द करना और रिफ़ंड: आप क्या देते और पाते हैं', 'kywai कैसे रद्द करें, आप क्या देते हैं, क्या वापस होता है और जाने पर आपके डेटा का क्या होता है। हमारी सेवा की शर्तों का सीधा सार।'],
    'vs-conductor': ['kywai बनाम Conductor: कोडिंग एजेंटों की तुलना', 'kywai और Conductor दोनों कोडिंग एजेंट समानांतर चलाते हैं। प्लेटफ़ॉर्म, क़ीमत, काम बाँटने और बदलावों की समीक्षा की तुलना, नवंबर 2026 के सार्वजनिक पेजों से।'],
    'vs-paradev': ['kywai बनाम Paradev: एजेंट और क़ीमतों की तुलना', 'kywai और Paradev की तुलना: समानांतर कोडिंग एजेंट, प्रति सीट बनाम तय क़ीमत, बदलावों की समीक्षा और अनुपालन, नवंबर 2026 के उनके सार्वजनिक पेजों से।'],
    'vs-cursor': ['kywai बनाम Cursor: AI एडिटर या एजेंटों का वर्कस्पेस?', 'Cursor AI वाला कोड एडिटर है। kywai एजेंटों का समन्वय करने वाला वर्कस्पेस है, जिसमें Cursor भी शामिल है। तुलना: दोनों क्या करते हैं और कब किसे चुनें।'],
    acerca: ['kywai के पीछे कौन है: प्रोजेक्ट बनाने वाला व्यक्ति', 'kywai कौन बना रहा है, यह क्यों है और कितनी बार अपडेट आता है: प्रोजेक्ट के पीछे का व्यक्ति, सोर्स कोड और हर वर्ज़न के नोट्स के लिंक के साथ।'],
  },
}

// Páginas legales (HTML aparte): se rellenan al generarlas.
export const SEO_LEGAL = {
  terminos: ['Términos del servicio de kywai · Terms of service', 'Términos del servicio de kywai: qué cubren la aplicación, la web y kywai Cloud, quién responde, los pagos y la baja. También en inglés (Terms of service).'],
  privacidad: ['Política de privacidad de kywai · Privacy policy', 'Política de privacidad de kywai: qué datos tratamos, qué proveedores intervienen y cómo ejercer tus derechos. También en inglés (Privacy policy).'],
}

// Devuelve los fallos de las reglas de la auditoría (vacío = bien). `paginas` = [{lang, id, titulo, descripcion, h1}]
export function comprobarSeo(paginas) {
  const fallos = [], vistos = new Map()
  const palabras = s => new Set((s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []))
  for (const p of paginas) {
    const nT = [...p.titulo].length, nD = [...p.descripcion].length
    const ref = `${p.lang}/${p.id}`
    if (nT < 30 || nT > 60) fallos.push(`${ref}: título de ${nT} caracteres (30-60): ${p.titulo}`)
    if (nD < 110 || nD > 160) fallos.push(`${ref}: descripción de ${nD} caracteres (110-160)`)
    if (vistos.has(p.titulo)) fallos.push(`${ref}: título repetido con ${vistos.get(p.titulo)}`)
    vistos.set(p.titulo, ref)
    if (p.h1) {
      const a = palabras(p.titulo), b = palabras(p.h1)
      const comun = [...b].filter(w => a.has(w))
      // En chino y hindi no hay espacios entre todas las palabras: vale que el título contenga una parte seguida del H1.
      const sub = [...p.h1.replace(/[。.\s]/g, '')].some((_, i, arr) => i + 3 <= arr.length && p.titulo.includes(arr.slice(i, i + 3).join('')))
      if (!comun.length && !sub) fallos.push(`${ref}: el título no comparte nada con su H1 «${p.h1}»`)
    }
  }
  return fallos
}

// Frase de definición que abre el primer párrafo de estas páginas («X es …»), para que se pueda citar tal cual.
export const DEFINICIONES = {
  en: { como: 'kywai is a workspace where you give one task and a coordinator splits it between your agents.', funciones: 'kywai is a workspace that coordinates agents, creates content and automates work in one project.', agentes: 'A kywai agent is any AI tool you already use, such as Claude Code, Codex or Gemini, working inside your project.', conectores: 'A connector is a service your agents can use to research, write code, browse and create files.', dispositivos: 'kywai is a desktop app that you can continue in a browser, or take with you in Órbita on your phone.' },
  es: { como: 'kywai es un espacio de trabajo donde das una tarea y un coordinador la reparte entre tus agentes.', funciones: 'kywai es un espacio de trabajo que coordina agentes, crea contenido y automatiza el trabajo en un solo proyecto.', agentes: 'Un agente de kywai es cualquier herramienta de IA que ya usas, como Claude Code, Codex o Gemini, trabajando dentro de tu proyecto.', conectores: 'Un conector es un servicio que tus agentes pueden usar para investigar, programar, navegar y crear archivos.', dispositivos: 'kywai es una app de escritorio que puedes seguir en el navegador o llevar en el móvil con Órbita.' },
  pt: { como: 'O kywai é um espaço de trabalho em que você dá uma tarefa e um coordenador a divide entre seus agentes.', funciones: 'O kywai é um espaço de trabalho que coordena agentes, cria conteúdo e automatiza o trabalho em um só projeto.', agentes: 'Um agente do kywai é qualquer ferramenta de IA que você já usa, como Claude Code, Codex ou Gemini, trabalhando dentro do seu projeto.', conectores: 'Um conector é um serviço que seus agentes podem usar para pesquisar, programar, navegar e criar arquivos.', dispositivos: 'O kywai é um app de desktop que você pode continuar no navegador ou levar no celular com o Órbita.' },
  fr: { como: 'kywai est un espace de travail où vous confiez une tâche et où un coordinateur la répartit entre vos agents.', funciones: 'kywai est un espace de travail qui coordonne des agents, crée du contenu et automatise le travail dans un seul projet.', agentes: 'Un agent kywai est tout outil d’IA que vous utilisez déjà, comme Claude Code, Codex ou Gemini, qui travaille dans votre projet.', conectores: 'Un connecteur est un service que vos agents peuvent utiliser pour rechercher, programmer, naviguer et créer des fichiers.', dispositivos: 'kywai est une application de bureau que vous pouvez poursuivre dans un navigateur ou emporter sur téléphone avec Órbita.' },
  zh: { como: 'kywai 是一个工作空间：你给出一个任务，由协调者把它分给你的各个智能体。', funciones: 'kywai 是一个工作空间，在一个项目里协调智能体、创作内容并自动化工作。', agentes: 'kywai 的智能体是你已经在用的任何 AI 工具，例如 Claude Code、Codex 或 Gemini，在你的项目里工作。', conectores: '连接器是你的智能体可以使用的服务，用来研究资料、编写代码、浏览网页和创建文件。', dispositivos: 'kywai 是一个桌面应用，你可以在浏览器里继续，也可以用 Órbita 在手机上带着走。' },
  hi: { como: 'kywai एक वर्कस्पेस है जहाँ आप एक काम देते हैं और समन्वयक उसे आपके एजेंटों में बाँट देता है।', funciones: 'kywai एक वर्कस्पेस है जो एक ही प्रोजेक्ट में एजेंटों का समन्वय करता है, सामग्री बनाता है और काम ऑटोमेट करता है।', agentes: 'kywai का एजेंट कोई भी AI टूल है जिसे आप पहले से इस्तेमाल करते हैं, जैसे Claude Code, Codex या Gemini, जो आपके प्रोजेक्ट में काम करता है।', conectores: 'कनेक्टर एक सेवा है जिसे आपके एजेंट खोज करने, कोड लिखने, ब्राउज़ करने और फ़ाइलें बनाने के लिए इस्तेमाल कर सकते हैं।', dispositivos: 'kywai एक डेस्कटॉप ऐप है जिसे आप ब्राउज़र में जारी रख सकते हैं या Órbita के साथ फ़ोन पर साथ ले जा सकते हैं।' },
}
