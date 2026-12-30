// «Ayuda y guía» de kywai: UN apartado por función, con qué es y cómo se usa, y la sección «Por qué kywai».
// La enseña la ventana de ⚙ → «Ayuda y guía…» (src/renderer/src/ui/header/HelpDialog.tsx) en el escritorio, la web, el
// cliente y kywai Cloud. Es la FUENTE ÚNICA de lo que kywai cuenta de sí mismo: la web (kywai.app) y Mi cuenta deben
// decir lo mismo, así que si cambia una función o se añade otra, se cambia AQUÍ (y ayuda.test.ts avisa si una orden «/»
// no tiene su sitio). Las órdenes «/» no se repiten aquí: salen solas de BUILTIN_COMMANDS (chatCommands.ts).
//
// CÓMO AÑADIR UNA FUNCIÓN: un objeto nuevo en AYUDA_FUNCIONES (id único, grupo, título, qué es y los pasos) con los 6
// idiomas, en este orden: es, en, pt, fr, zh, hi. Solo se cuenta lo que existe y se puede comprobar: nada de «próximamente».
// Textos con lo que el usuario ve en pantalla (botones, ajustes) tal cual salen en su idioma.
import type { Lang } from './i18n'

/** Un texto en los 6 idiomas de la app, en el orden de LANGS: es, en, pt, fr, zh, hi. */
export type Tr = readonly [string, string, string, string, string, string]

const ORDEN: readonly Lang[] = ['es', 'en', 'pt', 'fr', 'zh', 'hi']

/** El texto en el idioma pedido (en español si ese idioma no lo tiene). */
export function tx(v: Tr, lang: Lang): string {
  return v[ORDEN.indexOf(lang)] || v[0]
}

export type AyudaGrupo = 'equipo' | 'hablar' | 'proyectos' | 'crear' | 'automatizar' | 'conectar' | 'pc' | 'amigos' | 'archivos' | 'espacio' | 'cuenta'

export interface AyudaFuncion {
  /** Único y para siempre. */
  id: string
  grupo: AyudaGrupo
  titulo: Tr
  /** Qué es, en una o dos frases. */
  que: Tr
  /** Cómo se usa, paso a paso (2 a 4 pasos cortos). */
  pasos: readonly Tr[]
  /** Una advertencia o un detalle que conviene saber. */
  nota?: Tr
  /** «nube»: solo en kywai Cloud. «equipo»: solo en la app instalada. Sin él, vale en todas partes. */
  solo?: 'nube' | 'equipo'
  /** Qué abre el botón «Abrirlo»: «ajustes:<sección>» o «amigos». */
  abrir?: string
  /** Otras palabras con las que alguien lo buscaría (en cualquier idioma). */
  buscar?: string
}

export const AYUDA_GRUPOS: ReadonlyArray<{ id: AyudaGrupo; titulo: Tr }> = [
  { id: 'equipo', titulo: ['Tu equipo de agentes', 'Your team of agents', 'Sua equipe de agentes', 'Votre équipe d’agents', '你的智能体团队', 'आपके एजेंटों की टीम'] },
  { id: 'hablar', titulo: ['Hablar con kywai', 'Talk to kywai', 'Falar com o kywai', 'Parler à kywai', '与 kywai 交流', 'kywai से बात करें'] },
  { id: 'proyectos', titulo: ['Proyectos y chats', 'Projects and chats', 'Projetos e chats', 'Projets et discussions', '项目与聊天', 'प्रोजेक्ट और चैट'] },
  { id: 'crear', titulo: ['Crear con una orden «/»', 'Create with a “/” command', 'Criar com um comando “/”', 'Créer avec une commande « / »', '用“/”命令来创作', '“/” कमांड से बनाएँ'] },
  { id: 'automatizar', titulo: ['Recordar y automatizar', 'Remember and automate', 'Lembrar e automatizar', 'Mémoriser et automatiser', '记忆与自动化', 'याद रखना और स्वचालन'] },
  { id: 'conectar', titulo: ['Conectar tus herramientas', 'Connect your tools', 'Conectar suas ferramentas', 'Connecter vos outils', '连接你的工具', 'अपने टूल जोड़ें'] },
  { id: 'pc', titulo: ['Tu ordenador y la nube', 'Your computer and the cloud', 'Seu computador e a nuvem', 'Votre ordinateur et le cloud', '你的电脑与云端', 'आपका कंप्यूटर और क्लाउड'] },
  { id: 'amigos', titulo: ['Colaboradores y trabajo en conjunto', 'Collaborators and working together', 'Colaboradores e trabalho em conjunto', 'Collaborateurs et travail en commun', '好友与协作', 'सहयोगी और साथ मिलकर काम'] },
  { id: 'archivos', titulo: ['Archivos', 'Files', 'Arquivos', 'Fichiers', '文件', 'फ़ाइलें'] },
  { id: 'espacio', titulo: ['Tu espacio', 'Your space', 'Seu espaço', 'Votre espace', '你的空间', 'आपकी जगह'] },
  { id: 'cuenta', titulo: ['Cuenta, créditos y copias', 'Account, credits and backups', 'Conta, créditos e cópias', 'Compte, crédits et sauvegardes', '账户、额度与备份', 'खाता, क्रेडिट और बैकअप'] }
]

export const AYUDA_FUNCIONES: readonly AyudaFuncion[] = [
  // ───────────────────────────── Tu equipo de agentes
  {
    id: 'hermes',
    grupo: 'equipo',
    titulo: ['Hermes, tu coordinador', 'Hermes, your coordinator', 'Hermes, seu coordenador', 'Hermes, votre coordinateur', 'Hermes，你的协调者', 'Hermes, आपका समन्वयक'],
    que: [
      'Le cuentas lo que quieres con tus palabras y Hermes lo divide en tareas, elige qué agente hace cada una y te cuenta el resultado. Lo sencillo lo contesta él mismo al momento.',
      'You say what you want in your own words and Hermes splits it into tasks, picks which agent does each one and tells you the result. Simple questions he answers right away.',
      'Você diz o que quer com suas palavras e o Hermes divide em tarefas, escolhe qual agente faz cada uma e conta o resultado. O que é simples ele responde na hora.',
      'Vous dites ce que vous voulez avec vos mots et Hermes le découpe en tâches, choisit quel agent fait chacune et vous donne le résultat. Les questions simples, il y répond tout de suite.',
      '你用自己的话说出想要什么，Hermes 会把它拆成任务，挑选合适的智能体来做，并告诉你结果。简单的问题他当场就回答。',
      'आप अपने शब्दों में बताते हैं कि क्या चाहिए, और Hermes उसे कामों में बाँटता है, हर काम के लिए सही एजेंट चुनता है और नतीजा बताता है। आसान सवालों का जवाब वह तुरंत देता है।'
    ],
    pasos: [
      ['Escribe tu encargo en el chat, por ejemplo «Hazme una web para mi tienda».', 'Write your request in the chat, for example “Build me a website for my shop”.', 'Escreva seu pedido no chat, por exemplo «Faça um site para a minha loja».', 'Écrivez votre demande dans le chat, par exemple « Fais-moi un site pour ma boutique ».', '在聊天中写下你的需求，例如“帮我做一个店铺网站”。', 'चैट में अपना काम लिखें, जैसे «मेरी दुकान के लिए एक वेबसाइट बनाओ»।'],
      ['Hermes enseña el plan y el equipo se pone a trabajar; mientras tanto puedes seguir usando kywai.', 'Hermes shows the plan and the team gets to work; meanwhile you can keep using kywai.', 'O Hermes mostra o plano e a equipe começa a trabalhar; enquanto isso você pode continuar usando o kywai.', 'Hermes montre le plan et l’équipe se met au travail ; pendant ce temps, vous pouvez continuer à utiliser kywai.', 'Hermes 展示计划，团队开始工作；这期间你可以继续使用 kywai。', 'Hermes योजना दिखाता है और टीम काम में लग जाती है; इस बीच आप kywai इस्तेमाल करते रह सकते हैं।'],
      ['Al terminar te da una respuesta final con lo entregado y los archivos.', 'When it finishes you get a final answer with what was delivered and the files.', 'Ao terminar, você recebe uma resposta final com o que foi entregue e os arquivos.', 'À la fin, vous recevez une réponse finale avec ce qui a été livré et les fichiers.', '完成后你会收到最终答复，附上交付内容和文件。', 'पूरा होने पर आपको अंतिम जवाब मिलता है, जिसमें दिया गया काम और फ़ाइलें होती हैं।']
    ],
    buscar: 'coordinador coordinator plan tareas tasks'
  },
  {
    id: 'agentes',
    grupo: 'equipo',
    titulo: ['Varios agentes, juntos', 'Several agents, together', 'Vários agentes, juntos', 'Plusieurs agents, ensemble', '多个智能体协同', 'कई एजेंट, एक साथ'],
    que: [
      'Conecta Claude, Codex, Gemini, modelos locales gratis (Ollama, LM Studio) y decenas de agentes más. Hermes reparte cada tarea al que mejor le sale y, si a uno se le acaba la cuota, pasa el trabajo a otro.',
      'Connect Claude, Codex, Gemini, free local models (Ollama, LM Studio) and dozens more agents. Hermes gives each task to the one that does it best and, if one runs out of quota, moves the work to another.',
      'Conecte Claude, Codex, Gemini, modelos locais grátis (Ollama, LM Studio) e dezenas de outros agentes. O Hermes passa cada tarefa a quem faz melhor e, se a cota de um acabar, leva o trabalho a outro.',
      'Connectez Claude, Codex, Gemini, des modèles locaux gratuits (Ollama, LM Studio) et des dizaines d’autres agents. Hermes confie chaque tâche à celui qui la réussit le mieux et, si un agent n’a plus de quota, passe le travail à un autre.',
      '连接 Claude、Codex、Gemini、免费的本地模型（Ollama、LM Studio）以及数十种其他智能体。Hermes 把每个任务交给最擅长的那个；某个额度用完时，会把工作转给另一个。',
      'Claude, Codex, Gemini, मुफ़्त लोकल मॉडल (Ollama, LM Studio) और दर्जनों दूसरे एजेंट जोड़ें। Hermes हर काम उसे देता है जो उसे सबसे अच्छा करता है, और किसी का कोटा खत्म हो जाए तो काम दूसरे को दे देता है।'
    ],
    pasos: [
      ['Abre ⚙ → Ajustes → Agentes.', 'Open ⚙ → Settings → Agents.', 'Abra ⚙ → Configurações → Agentes.', 'Ouvrez ⚙ → Réglages → Agents.', '打开 ⚙ → 设置 → 智能体。', '⚙ → सेटिंग्स → एजेंट खोलें।'],
      ['Pulsa «Añadir un agente», elige uno del catálogo y sigue «Iniciar sesión»: kywai instala lo que falte.', 'Click “Add an agent”, pick one from the catalog and follow “Sign in”: kywai installs whatever is missing.', 'Clique em «Adicionar um agente», escolha um do catálogo e siga «Entrar»: o kywai instala o que faltar.', 'Cliquez sur « Ajouter un agent », choisissez-en un dans le catalogue et suivez « Se connecter » : kywai installe ce qui manque.', '点击“添加智能体”，从目录中选择一个并按“登录”操作：缺少的组件由 kywai 安装。', '«एजेंट जोड़ें» दबाएँ, कैटलॉग से एक चुनें और «साइन इन» के कदम पूरे करें: जो कमी होगी kywai इंस्टॉल कर देगा।'],
      ['Compruébalo con «Probar» o escribiendo /probar en el chat: te dice cuáles responden y cuánto tardan.', 'Check it with “Test” or by typing /probar in the chat: it tells you which ones respond and how long they take.', 'Confira com «Testar» ou digitando /probar no chat: ele diz quais respondem e quanto demoram.', 'Vérifiez avec « Tester » ou en tapant /probar dans le chat : il indique lesquels répondent et en combien de temps.', '用“测试”或在聊天中输入 /probar 来检查：会告诉你哪些在响应以及耗时多久。', '«जाँचें» से या चैट में /probar लिखकर देखें: यह बताता है कि कौन जवाब दे रहा है और कितना समय लगता है।']
    ],
    abrir: 'ajustes:agents',
    buscar: 'claude codex gemini ollama lm studio modelo model agente agent catálogo'
  },
  {
    id: 'multicuenta',
    grupo: 'equipo',
    titulo: ['Varias cuentas del mismo agente', 'Several accounts of the same agent', 'Várias contas do mesmo agente', 'Plusieurs comptes du même agent', '同一智能体的多个账户', 'एक ही एजेंट के कई खाते'],
    que: [
      'Si tienes dos cuentas de Claude, Codex o Gemini, añade las dos: cada una con su propia sesión, su color y su cuota. Hermes da la tarea a la que aún tenga cuota en vez de esperar.',
      'If you have two Claude, Codex or Gemini accounts, add both: each with its own session, colour and quota. Hermes gives the task to the one that still has quota instead of waiting.',
      'Se você tem duas contas do Claude, Codex ou Gemini, adicione as duas: cada uma com sua sessão, cor e cota. O Hermes passa a tarefa à que ainda tem cota em vez de esperar.',
      'Si vous avez deux comptes Claude, Codex ou Gemini, ajoutez-les : chacun avec sa session, sa couleur et son quota. Hermes confie la tâche à celui qui a encore du quota au lieu d’attendre.',
      '如果你有两个 Claude、Codex 或 Gemini 账户，可以都添加：各自有独立的登录、颜色和额度。Hermes 会把任务交给还有额度的那个，而不是干等。',
      'अगर आपके पास Claude, Codex या Gemini के दो खाते हैं तो दोनों जोड़ें: हर एक की अपनी सेशन, रंग और कोटा। Hermes इंतज़ार करने के बजाय काम उसे देता है जिसका कोटा बचा है।'
    ],
    pasos: [
      ['En «Añadir un agente» pulsa «Otra cuenta…».', 'In “Add an agent” click “Another account…”.', 'Em «Adicionar um agente» clique em «Outra conta…».', 'Dans « Ajouter un agent », cliquez sur « Autre compte… ».', '在“添加智能体”中点击“另一个账户…”。', '«एजेंट जोड़ें» में «दूसरा खाता…» दबाएँ।'],
      ['Elige Claude, Codex o Gemini y, si quieres, un nombre (por ejemplo «Claude B»).', 'Pick Claude, Codex or Gemini and, if you like, a name (for example “Claude B”).', 'Escolha Claude, Codex ou Gemini e, se quiser, um nome (por exemplo «Claude B»).', 'Choisissez Claude, Codex ou Gemini et, si vous voulez, un nom (par exemple « Claude B »).', '选择 Claude、Codex 或 Gemini，也可以起个名字（例如“Claude B”）。', 'Claude, Codex या Gemini चुनें और चाहें तो नाम दें (जैसे «Claude B»)।'],
      ['Inicia sesión con la otra cuenta en la ventana guiada.', 'Sign in with the other account in the guided window.', 'Entre com a outra conta na janela guiada.', 'Connectez-vous avec l’autre compte dans la fenêtre guidée.', '在引导窗口中用另一个账户登录。', 'गाइड वाली विंडो में दूसरे खाते से साइन इन करें।']
    ],
    nota: [
      'Usar varias cuentas propias es decisión tuya: revisa las condiciones de cada servicio.',
      'Using several accounts of your own is your decision: check each service’s terms.',
      'Usar várias contas suas é decisão sua: confira os termos de cada serviço.',
      'Utiliser plusieurs comptes à vous est votre décision : vérifiez les conditions de chaque service.',
      '是否使用多个自己的账户由你决定：请查看各服务的条款。',
      'अपने कई खाते इस्तेमाल करना आपका फ़ैसला है: हर सेवा की शर्तें देख लें।'
    ],
    abrir: 'ajustes:agents',
    buscar: 'cuenta account multicuenta segunda cuenta'
  },
  {
    id: 'paralelo',
    grupo: 'equipo',
    titulo: ['El mismo agente en varios proyectos a la vez', 'The same agent on several projects at once', 'O mesmo agente em vários projetos ao mesmo tempo', 'Le même agent sur plusieurs projets à la fois', '同一智能体同时处理多个项目', 'एक ही एजेंट एक साथ कई प्रोजेक्ट पर'],
    que: [
      'Las tareas de todos tus proyectos comparten el mismo equipo, así que no tienes que esperar: pide algo en un proyecto y, sin esperar, abre otro y pide otra cosa. Cada agente atiende varias tareas a la vez, las que tú permitas.',
      'The tasks of all your projects share the same team, so you do not have to wait: ask for something in one project and, without waiting, open another and ask for something else. Each agent handles several tasks at once, as many as you allow.',
      'As tarefas de todos os seus projetos compartilham a mesma equipe, então você não precisa esperar: peça algo em um projeto e, sem esperar, abra outro e peça outra coisa. Cada agente atende várias tarefas ao mesmo tempo, quantas você permitir.',
      'Les tâches de tous vos projets partagent la même équipe, donc inutile d’attendre : demandez quelque chose dans un projet et, sans attendre, ouvrez-en un autre et demandez autre chose. Chaque agent traite plusieurs tâches à la fois, autant que vous l’autorisez.',
      '你所有项目的任务共用同一个团队，所以不用等待：在一个项目里提出需求后，可以马上打开另一个项目再提别的需求。每个智能体可同时处理多项任务，数量由你设定。',
      'आपके सभी प्रोजेक्ट के काम एक ही टीम साझा करते हैं, इसलिए इंतज़ार नहीं करना पड़ता: एक प्रोजेक्ट में कुछ माँगें और बिना रुके दूसरा खोलकर कुछ और माँगें। हर एजेंट एक साथ कई काम संभालता है, जितने आप तय करें।'
    ],
    pasos: [
      ['Lanza una petición en un proyecto; sin esperar, abre otro desde la barra lateral y lanza la siguiente.', 'Launch a request in one project; without waiting, open another from the sidebar and launch the next.', 'Envie um pedido em um projeto; sem esperar, abra outro pela barra lateral e envie o próximo.', 'Lancez une demande dans un projet ; sans attendre, ouvrez-en un autre depuis la barre latérale et lancez la suivante.', '在一个项目里发出请求；无需等待，从侧边栏打开另一个项目再发下一个。', 'एक प्रोजेक्ट में अनुरोध भेजें; रुके बिना साइडबार से दूसरा खोलकर अगला भेजें।'],
      ['En la barra lateral, una espiral de puntos azul marca dónde trabaja el equipo y un ✓ verde dónde hay resultados nuevos.', 'In the sidebar, a blue dot spiral shows where the team is working and a green ✓ where there are new results.', 'Na barra lateral, uma espiral de pontos azul mostra onde a equipe trabalha e um ✓ verde onde há resultados novos.', 'Dans la barre latérale, une spirale de points bleue montre où l’équipe travaille et un ✓ vert où il y a de nouveaux résultats.', '侧边栏里蓝色点阵螺旋表示团队正在哪个项目工作，绿色 ✓ 表示有新结果。', 'साइडबार में नीले बिंदुओं का सर्पिल दिखाता है कि टीम कहाँ काम कर रही है, और हरा ✓ दिखाता है कि कहाँ नए नतीजे हैं।'],
      ['Cuántas tareas a la vez: ⚙ → Ajustes → Agentes → «Tareas a la vez» (en kywai Cloud el tope lo da tu plan).', 'How many tasks at once: ⚙ → Settings → Agents → “Tasks at once” (in kywai Cloud your plan sets the limit).', 'Quantas tarefas ao mesmo tempo: ⚙ → Configurações → Agentes → «Tarefas ao mesmo tempo» (no kywai Cloud o limite vem do seu plano).', 'Combien de tâches à la fois : ⚙ → Réglages → Agents → « Tâches simultanées » (dans kywai Cloud, la limite dépend de votre forfait).', '同时处理多少任务：⚙ → 设置 → 智能体 → “同时任务数”（在 kywai Cloud 中上限由你的套餐决定）。', 'एक साथ कितने काम: ⚙ → सेटिंग्स → एजेंट → «एक साथ काम» (kywai Cloud में सीमा आपके प्लान से तय होती है)।']
    ],
    nota: [
      'Los modelos locales hacen una tarea cada vez, para no saturar tu equipo.',
      'Local models do one task at a time, so they do not overload your computer.',
      'Os modelos locais fazem uma tarefa por vez, para não sobrecarregar o seu computador.',
      'Les modèles locaux font une tâche à la fois, pour ne pas saturer votre ordinateur.',
      '本地模型一次只做一项任务，以免拖垮你的电脑。',
      'लोकल मॉडल एक बार में एक ही काम करते हैं, ताकि आपका कंप्यूटर न दबे।'
    ],
    abrir: 'ajustes:agents',
    buscar: 'paralelo parallel simultáneas tareas a la vez concurrentes'
  },
  {
    id: 'control',
    grupo: 'equipo',
    titulo: ['Tú mandas: visto bueno, permisos y deshacer', 'You are in charge: approval, permissions and undo', 'Você manda: aprovação, permissões e desfazer', 'Vous décidez : validation, permissions et annulation', '由你掌控：确认、权限与撤销', 'आप तय करते हैं: मंज़ूरी, अनुमतियाँ और पूर्ववत'],
    que: [
      'Decide si quieres aprobar cada plan antes de que empiece, qué pueden hacer los agentes por su cuenta y deshaz los cambios de cualquier tarea. Cuando algo necesita tu decisión, aparece en «Te necesita».',
      'Decide whether you want to approve each plan before it starts, what the agents may do on their own, and undo the changes of any task. When something needs your decision, it shows up in “Needs you”.',
      'Decida se quer aprovar cada plano antes de começar, o que os agentes podem fazer por conta própria e desfaça as mudanças de qualquer tarefa. Quando algo precisa da sua decisão, aparece em «Precisa de você».',
      'Décidez si vous voulez valider chaque plan avant qu’il commence, ce que les agents peuvent faire seuls, et annulez les changements de n’importe quelle tâche. Quand quelque chose demande votre décision, cela apparaît dans « Besoin de vous ».',
      '决定是否要在开始前批准每个计划、智能体可以自行做什么，并可撤销任何任务的改动。需要你拍板的事会出现在“需要你”里。',
      'तय करें कि हर योजना शुरू होने से पहले आप मंज़ूर करना चाहते हैं या नहीं, एजेंट अपने आप क्या कर सकते हैं, और किसी भी काम के बदलाव पूर्ववत करें। जिस बात पर आपका फ़ैसला चाहिए वह «आपकी ज़रूरत है» में दिखती है।'
    ],
    pasos: [
      ['Abre la rueda ⚙ de la barra: «Visto bueno a cada plan» y «Permisos» se cambian ahí mismo.', 'Open the ⚙ wheel in the bar: “Approval for each plan” and “Permissions” are switched right there.', 'Abra a roda ⚙ da barra: «Aprovar cada plano» e «Permissões» mudam ali mesmo.', 'Ouvrez la roue ⚙ de la barre : « Valider chaque plan » et « Permissions » se changent là.', '打开栏里的 ⚙ 齿轮：“批准每个计划”和“权限”就在那里切换。', 'बार में ⚙ पहिया खोलें: «हर योजना की मंज़ूरी» और «अनुमतियाँ» वहीं बदलें।'],
      ['Lo que espera una decisión tuya (aprobar un plan, dar un permiso, poner una clave) sale en «Te necesita», con botones para responder al momento.', 'What waits for your decision (approve a plan, grant a permission, enter a key) shows in “Needs you”, with buttons to answer right away.', 'O que espera sua decisão (aprovar um plano, dar uma permissão, informar uma chave) aparece em «Precisa de você», com botões para responder na hora.', 'Ce qui attend votre décision (valider un plan, accorder une permission, saisir une clé) apparaît dans « Besoin de vous », avec des boutons pour répondre aussitôt.', '等待你决定的事（批准计划、授予权限、填入密钥）会出现在“需要你”中，带有可立即回应的按钮。', 'जो आपके फ़ैसले का इंतज़ार कर रहा है (योजना मंज़ूर करना, अनुमति देना, कुंजी डालना) वह «आपकी ज़रूरत है» में बटनों के साथ दिखता है।'],
      ['En cada tarea puedes ver qué archivos cambió y deshacerlo; si algo va mal, «Detener» corta el trabajo.', 'In each task you can see which files it changed and undo it; if something goes wrong, “Stop” cuts the work.', 'Em cada tarefa você vê quais arquivos mudaram e pode desfazer; se algo der errado, «Parar» interrompe o trabalho.', 'Dans chaque tâche, vous voyez les fichiers modifiés et pouvez annuler ; si quelque chose tourne mal, « Arrêter » coupe le travail.', '在每个任务里都能看到改了哪些文件并撤销；若出问题，“停止”会中断工作。', 'हर काम में आप देख सकते हैं कि कौन-सी फ़ाइलें बदलीं और उन्हें पूर्ववत कर सकते हैं; कुछ गड़बड़ हो तो «रोकें» काम बंद कर देता है।']
    ],
    nota: [
      'Borrar, pagar, comprar, publicar o enviar siempre se confirma cada vez.',
      'Deleting, paying, buying, publishing or sending is always confirmed each time.',
      'Apagar, pagar, comprar, publicar ou enviar sempre é confirmado a cada vez.',
      'Supprimer, payer, acheter, publier ou envoyer est toujours confirmé à chaque fois.',
      '删除、付款、购买、发布或发送，每次都需要你确认。',
      'मिटाना, भुगतान, खरीदना, प्रकाशित करना या भेजना हर बार आपसे पूछकर ही होता है।'
    ],
    buscar: 'permisos permissions aprobar approve plan deshacer undo seguridad security te necesita'
  },
  {
    id: 'verificar',
    grupo: 'equipo',
    titulo: ['Revisión con ojos nuevos', 'A review with fresh eyes', 'Revisão com olhos novos', 'Une relecture avec un regard neuf', '换一双眼睛来复核', 'नई नज़र से जाँच'],
    que: [
      'Cuando una tarea cambia archivos, otro agente de otra familia (Codex si lo hizo Claude, y al revés) comprueba el resultado antes de dártelo, y kywai contrasta lo que el agente dice haber entregado con lo que de verdad hay en el disco. Si algo sigue en marcha, lo dice en vez de dar un «listo» adelantado.',
      'When a task changes files, another agent from a different family (Codex if Claude did it, and vice versa) checks the result before handing it to you, and kywai compares what the agent says it delivered with what is really on disk. If something is still running, it says so instead of a premature “done”.',
      'Quando uma tarefa muda arquivos, outro agente de outra família (Codex se foi o Claude, e vice-versa) confere o resultado antes de entregar a você, e o kywai compara o que o agente diz ter entregado com o que realmente está no disco. Se algo ainda está em andamento, ele avisa em vez de dar um «pronto» antecipado.',
      'Quand une tâche modifie des fichiers, un autre agent d’une autre famille (Codex si c’est Claude qui l’a faite, et inversement) vérifie le résultat avant de vous le remettre, et kywai compare ce que l’agent dit avoir livré avec ce qui est réellement sur le disque. Si quelque chose est encore en cours, il le dit au lieu d’annoncer « terminé » trop tôt.',
      '当任务改动了文件，另一个不同系列的智能体（Claude 做的由 Codex 复核，反之亦然）会在交给你之前检查结果；kywai 还会把智能体声称交付的内容与磁盘上实际存在的文件对照。如果还在进行，它会如实说明，而不是提前说“完成”。',
      'जब कोई काम फ़ाइलें बदलता है, तो दूसरे परिवार का एक और एजेंट (Claude ने किया तो Codex, और उलटा) नतीजा आपको देने से पहले जाँचता है, और kywai एजेंट के बताए काम को डिस्क पर असल में मौजूद चीज़ों से मिलाता है। कुछ अभी चल रहा हो तो वह समय से पहले «हो गया» कहने की जगह यही बताता है।'
    ],
    pasos: [
      ['Está activa de fábrica: no tienes que hacer nada.', 'It is on by default: you do not need to do anything.', 'Vem ativada de fábrica: você não precisa fazer nada.', 'Elle est active par défaut : vous n’avez rien à faire.', '默认开启，无需任何操作。', 'यह शुरू से चालू है: आपको कुछ करना नहीं है।'],
      ['Junto al resultado de cada tarea ves quién lo revisó y si lo dio por bueno; si el revisor no pudo dar un veredicto claro, sale «Sin verificar» y te avisa de que lo mires tú.', 'Next to each task’s result you see who reviewed it and whether they approved it; if the reviewer could not give a clear verdict, it shows “Unverified” and tells you to look at it yourself.', 'Junto ao resultado de cada tarefa você vê quem o revisou e se o aprovou; se o revisor não conseguiu dar um veredito claro, aparece «Sem verificar» e avisa para você conferir.', 'À côté du résultat de chaque tâche, vous voyez qui l’a relu et s’il l’a validé ; si le relecteur n’a pas pu rendre un verdict clair, « Non vérifié » s’affiche et vous invite à regarder vous-même.', '每个任务的结果旁会显示是谁复核的、是否通过；若复核者没能给出明确结论，则显示“未验证”，并提醒你自己看一下。', 'हर काम के नतीजे के पास दिखता है कि किसने जाँचा और मंज़ूर किया या नहीं; अगर जाँचने वाला साफ़ फ़ैसला न दे सके तो «जाँच नहीं हुई» दिखता है और आपसे खुद देखने को कहता है।']
    ],
    buscar: 'verificar verify revisión review calidad quality comprobar'
  },
  {
    id: 'directo',
    grupo: 'equipo',
    titulo: ['Hablar con un agente directamente', 'Talk to one agent directly', 'Falar diretamente com um agente', 'Parler directement à un agent', '直接与某个智能体对话', 'किसी एजेंट से सीधे बात'],
    que: [
      'Cuando sabes con quién quieres hablar, escríbele a ese agente sin pasar por Hermes. Y puedes responder a un mensaje concreto para que lo revise o lo continúe.',
      'When you know who you want to talk to, write to that agent without going through Hermes. And you can reply to a specific message so it reviews or continues it.',
      'Quando você sabe com quem quer falar, escreva para esse agente sem passar pelo Hermes. E pode responder a uma mensagem específica para que ele a revise ou continue.',
      'Quand vous savez à qui vous voulez parler, écrivez à cet agent sans passer par Hermes. Et vous pouvez répondre à un message précis pour qu’il le revoie ou le poursuive.',
      '当你知道想找谁时，直接给那个智能体发消息，不必经过 Hermes。你也可以针对某条消息回复，让它复查或继续。',
      'जब आपको पता हो कि किससे बात करनी है, तो Hermes के बिना सीधे उस एजेंट को लिखें। और किसी ख़ास संदेश का जवाब देकर उसे जाँचने या आगे बढ़ाने को कह सकते हैं।'
    ],
    pasos: [
      ['Escribe @ y elige un agente de la lista (o usa /directo Agente mensaje).', 'Type @ and pick an agent from the list (or use /directo Agent message).', 'Digite @ e escolha um agente da lista (ou use /directo Agente mensagem).', 'Tapez @ et choisissez un agent dans la liste (ou utilisez /directo Agent message).', '输入 @ 并从列表中选择一个智能体（或用 /directo 智能体 消息）。', '@ लिखें और सूची से एजेंट चुनें (या /directo एजेंट संदेश इस्तेमाल करें)।'],
      ['Escribe tu mensaje: va a ese agente y no se reparte.', 'Write your message: it goes to that agent and is not split up.', 'Escreva sua mensagem: ela vai para esse agente e não é repartida.', 'Écrivez votre message : il va à cet agent et n’est pas réparti.', '写下你的消息：它会直接发给那个智能体，不会被拆分。', 'अपना संदेश लिखें: वह उसी एजेंट को जाता है, बाँटा नहीं जाता।'],
      ['Para responder a algo concreto, pulsa «Responder» debajo del mensaje.', 'To answer something specific, click “Reply” under the message.', 'Para responder a algo específico, clique em «Responder» abaixo da mensagem.', 'Pour répondre à un message précis, cliquez sur « Répondre » sous le message.', '要针对具体内容回复，点击消息下方的“回复”。', 'किसी ख़ास बात का जवाब देने के लिए संदेश के नीचे «जवाब दें» दबाएँ।']
    ],
    buscar: '@ directo direct dm mencionar mention responder reply'
  },

  // ───────────────────────────── Hablar con kywai
  {
    id: 'voz',
    grupo: 'hablar',
    titulo: ['Hablar en tiempo real', 'Talk in real time', 'Falar em tempo real', 'Parler en temps réel', '实时语音对话', 'रीयल-टाइम में बात करें'],
    que: [
      'Una conversación por voz con quien coordina a tu equipo, como una llamada: te contesta al momento y, cuando pides algo, tus palabras llegan tal cual al orquestador. Puedes seguir hablando mientras él piensa, y su respuesta se te lee cuando llega. Puedes encargar tareas, aprobar un plan o dar un permiso.',
      'A voice conversation with whoever coordinates your team, like a phone call: it answers right away and, when you ask for something, your words reach the orchestrator exactly as you said them. You can keep talking while it thinks, and its reply is read to you when it arrives. You can give tasks, approve a plan or grant a permission.',
      'Uma conversa por voz com quem coordena a sua equipe, como uma ligação: responde na hora e, quando você pede algo, suas palavras chegam tal como disse ao orquestrador. Você pode continuar falando enquanto ele pensa, e a resposta é lida quando chega. Você pode passar tarefas, aprovar um plano ou dar uma permissão.',
      'Une conversation vocale avec celui qui coordonne votre équipe, comme au téléphone : il répond aussitôt et, quand vous demandez quelque chose, vos mots arrivent tels quels à l’orchestrateur. Vous pouvez continuer à parler pendant qu’il réfléchit, et sa réponse vous est lue dès qu’elle arrive. Vous pouvez confier des tâches, valider un plan ou donner une autorisation.',
      '像打电话一样与团队的协调者语音交谈：它会立刻回应；当你提出要求时，你的原话会直接传给协调者。它思考时你可以继续说话，它的回复一到就会读给你听。你可以布置任务、批准计划或授予权限。',
      'अपनी टीम के समन्वयक से फ़ोन कॉल जैसी बातचीत: जवाब तुरंत मिलता है, और जब आप कुछ माँगते हैं तो आपकी बात जस की तस ऑर्केस्ट्रेटर तक पहुँचती है। वह सोचता रहे तब भी आप बात जारी रख सकते हैं, और उसका जवाब आते ही पढ़कर सुनाया जाता है। आप काम दे सकते हैं, योजना मंज़ूर कर सकते हैं या अनुमति दे सकते हैं।'
    ],
    pasos: [
      ['Pulsa el botón con el logo de kywai, a la derecha de la caja del chat.', 'Click the button with the kywai logo, to the right of the chat box.', 'Clique no botão com o logo do kywai, à direita da caixa do chat.', 'Cliquez sur le bouton avec le logo kywai, à droite de la zone de saisie.', '点击聊天框右侧带有 kywai 标志的按钮。', 'चैट बॉक्स के दाईं ओर kywai लोगो वाला बटन दबाएँ।'],
      ['Habla con normalidad: un color y un sonido suave te dicen si está lista, te escucha, piensa o habla.', 'Speak normally: a colour and a soft sound tell you whether it is ready, listening, thinking or speaking.', 'Fale normalmente: uma cor e um som suave dizem se ela está pronta, ouvindo, pensando ou falando.', 'Parlez normalement : une couleur et un son doux indiquent si elle est prête, écoute, réfléchit ou parle.', '正常说话即可：颜色和轻柔的提示音会告诉你它是就绪、在听、在想还是在说。', 'सामान्य ढंग से बोलें: एक रंग और हल्की आवाज़ बताती है कि वह तैयार है, सुन रही है, सोच रही है या बोल रही है।'],
      ['Pídele lo que pedirías escribiendo, incluidas las órdenes «/». Para terminar di «cuelga» o pulsa otra vez el botón.', 'Ask for what you would type, including “/” commands. To end, say “hang up” or click the button again.', 'Peça o que pediria escrevendo, inclusive os comandos «/». Para terminar, diga «desligue» ou clique de novo no botão.', 'Demandez ce que vous écririez, y compris les commandes « / ». Pour finir, dites « raccroche » ou recliquez sur le bouton.', '说出你本来会打字输入的内容，包括“/”命令。结束时说“挂断”或再点一次按钮。', 'जो आप लिखकर माँगते वही बोलकर माँगें, «/» कमांड भी। ख़त्म करने के लिए «कॉल काटो» कहें या बटन फिर दबाएँ।']
    ],
    nota: [
      'Lo hablado queda guardado en el chat al colgar. En kywai Cloud, pasados los minutos de tu plan, gasta créditos.',
      'What was said is saved in the chat when you hang up. In kywai Cloud, after your plan’s minutes, it uses credits.',
      'O que foi dito fica salvo no chat ao desligar. No kywai Cloud, passados os minutos do seu plano, gasta créditos.',
      'Ce qui a été dit est enregistré dans le chat à la fin de l’appel. Dans kywai Cloud, une fois les minutes de votre forfait écoulées, cela consomme des crédits.',
      '挂断后，对话内容会保存在聊天里。在 kywai Cloud 中，超出套餐包含的分钟数后会消耗额度。',
      'कॉल ख़त्म होने पर बातचीत चैट में सहेज ली जाती है। kywai Cloud में प्लान के मिनट पूरे होने के बाद क्रेडिट लगते हैं।'
    ],
    buscar: 'voz voice live tiempo real realtime llamada call hablar speak gemini'
  },
  {
    id: 'lector',
    grupo: 'hablar',
    titulo: ['Lector de voz', 'Voice reader', 'Leitor de voz', 'Lecteur vocal', '语音朗读', 'आवाज़ से पढ़ना'],
    que: [
      'kywai te lee en voz alta las respuestas, solo ellas: sin código, tablas ni direcciones. Funciona con voces en tu propio equipo, sin internet, en español, inglés y más idiomas.',
      'kywai reads the answers aloud to you, just the answers: no code, tables or web addresses. It works with voices on your own computer, without internet, in Spanish, English and more languages.',
      'O kywai lê as respostas em voz alta para você, só as respostas: sem código, tabelas nem endereços. Funciona com vozes no seu próprio computador, sem internet, em espanhol, inglês e outros idiomas.',
      'kywai vous lit les réponses à voix haute, seulement les réponses : sans code, tableaux ni adresses web. Cela fonctionne avec des voix sur votre propre ordinateur, sans internet, en espagnol, anglais et d’autres langues.',
      'kywai 会把回复朗读给你听，只读回复本身：不读代码、表格和网址。它使用你自己电脑上的语音，无需联网，支持西班牙语、英语等多种语言。',
      'kywai जवाब ज़ोर से पढ़कर सुनाता है, सिर्फ़ जवाब: कोड, तालिकाएँ और वेब पते नहीं। यह आपके अपने कंप्यूटर की आवाज़ों से बिना इंटरनेट चलता है, स्पेनिश, अंग्रेज़ी और कई भाषाओं में।'
    ],
    pasos: [
      ['Pulsa el altavoz que hay junto al micrófono: azul = te lee cada respuesta sola. Un toque mientras lee la calla.', 'Click the speaker next to the microphone: blue = it reads each answer by itself. A click while it reads silences it.', 'Clique no alto-falante ao lado do microfone: azul = lê cada resposta sozinho. Um clique enquanto lê o silencia.', 'Cliquez sur le haut-parleur à côté du micro : bleu = il lit chaque réponse tout seul. Un clic pendant la lecture le fait taire.', '点击麦克风旁的扬声器：蓝色表示自动朗读每条回复；朗读时再点一下即可静音。', 'माइक्रोफ़ोन के पास स्पीकर दबाएँ: नीला = हर जवाब अपने आप पढ़ता है। पढ़ते समय एक बार दबाने से वह चुप हो जाता है।'],
      ['Para un solo mensaje, pulsa «Escuchar» debajo de él.', 'For a single message, click “Listen” under it.', 'Para uma única mensagem, clique em «Ouvir» abaixo dela.', 'Pour un seul message, cliquez sur « Écouter » en dessous.', '只想听某一条消息，点击它下方的“收听”。', 'सिर्फ़ एक संदेश के लिए उसके नीचे «सुनें» दबाएँ।'],
      ['Elige la voz en ⚙ → Ajustes → Sonido y voz → «Voz para leer las respuestas»: cada una tiene ▶ para oír una muestra.', 'Choose the voice in ⚙ → Settings → Sound and voice → “Voice for reading answers”: each has ▶ to hear a sample.', 'Escolha a voz em ⚙ → Configurações → Som e voz → «Voz para ler as respostas»: cada uma tem ▶ para ouvir uma amostra.', 'Choisissez la voix dans ⚙ → Réglages → Son et voix → « Voix pour lire les réponses » : chacune a ▶ pour écouter un échantillon.', '在 ⚙ → 设置 → 声音与语音 → “朗读回复的声音”中选择声音：每个都有 ▶ 可试听。', '⚙ → सेटिंग्स → ध्वनि और आवाज़ → «जवाब पढ़ने की आवाज़» में आवाज़ चुनें: हर एक के पास ▶ है नमूना सुनने के लिए।']
    ],
    abrir: 'ajustes:sound',
    buscar: 'lector leer reader read aloud tts voz altavoz speaker escuchar listen'
  },
  {
    id: 'dictado',
    grupo: 'hablar',
    titulo: ['Dictar con tu voz', 'Dictate with your voice', 'Ditar com a sua voz', 'Dicter avec votre voix', '语音输入', 'आवाज़ से लिखवाना'],
    que: [
      'Habla y tus palabras se van escribiendo en el cuadro del chat, en directo. Lo hace tu propio equipo (Whisper, sin enviar el audio a nadie). Lo corriges si hace falta o lo envías tal cual. En la app de escritorio, además, puedes dictar en cualquier otra aplicación.',
      'Speak and your words are typed into the chat box, live. Your own computer does it (Whisper, the audio is not sent to anyone). Fix anything you need or send it as is. In the desktop app you can also dictate into any other application.',
      'Fale e as suas palavras vão aparecendo na caixa do chat, ao vivo. Quem faz isso é o seu próprio computador (Whisper, o áudio não é enviado a ninguém). Corrija se precisar ou envie como está. No app de desktop, você também pode ditar em qualquer outro aplicativo.',
      'Parlez et vos mots s’écrivent en direct dans la zone de saisie du chat. C’est votre propre ordinateur qui s’en charge (Whisper, l’audio n’est envoyé à personne). Corrigez si besoin ou envoyez tel quel. Dans l’application de bureau, vous pouvez aussi dicter dans n’importe quelle autre application.',
      '说话时，文字会实时写进聊天输入框。全部在你自己的电脑上完成（使用 Whisper，音频不会发给任何人）。需要时修改，或直接发送。在桌面应用里，你还能在任何其他应用中听写输入。',
      'बोलिए और आपके शब्द चैट बॉक्स में साथ-साथ लिखते जाते हैं। यह आपका अपना कंप्यूटर करता है (Whisper, ऑडियो किसी को नहीं भेजा जाता)। ज़रूरत हो तो सुधारें या वैसे ही भेज दें। डेस्कटॉप ऐप में आप किसी भी दूसरे ऐप में भी बोलकर लिख सकते हैं।'
    ],
    pasos: [
      ['Pulsa el micrófono del chat y habla: el texto va saliendo y se corrige solo mientras sigues.', 'Click the chat microphone and speak: the text appears and corrects itself as you go on.', 'Clique no microfone do chat e fale: o texto vai aparecendo e se corrige sozinho enquanto você continua.', 'Cliquez sur le micro du chat et parlez : le texte apparaît et se corrige tout seul pendant que vous continuez.', '点击聊天里的麦克风并说话：文字会随之出现，并在你继续说时自动修正。', 'चैट का माइक्रोफ़ोन दबाएँ और बोलें: टेक्स्ट आता जाता है और आपके बोलते-बोलते अपने-आप सुधरता है।'],
      ['Pulsa ■ para parar y corregirlo, o dale directamente a Enviar. La ✕ quita lo dictado.', 'Press ■ to stop and edit it, or just press Send. ✕ removes what you dictated.', 'Toque em ■ para parar e corrigir, ou envie direto. O ✕ apaga o que foi ditado.', 'Appuyez sur ■ pour arrêter et corriger, ou envoyez directement. La ✕ supprime le texte dicté.', '按 ■ 停止并修改，或直接发送。✕ 会清除听写内容。', 'रोककर सुधारने के लिए ■ दबाएँ, या सीधे भेज दें। ✕ बोला हुआ टेक्स्ट हटा देता है।'],
      ['¿Quieres cambiar lo escrito? Pulsa la varita y dilo: «acórtalo», «más amable», «cambia lunes por martes». Lo hace el agente que coordina tu equipo (le llega el texto, no el audio), y puedes darle a Deshacer.', 'Want to change what is written? Click the wand and say it: “make it shorter”, “friendlier”, “change Monday to Tuesday”. The agent that coordinates your team does it (it gets the text, not the audio), and you can press Undo.', 'Quer mudar o que está escrito? Clique na varinha e diga: «encurte», «mais amável», «troque segunda por terça». Quem faz é o agente que coordena a sua equipe (ele recebe o texto, não o áudio), e você pode Desfazer.', 'Envie de changer ce qui est écrit ? Cliquez sur la baguette et dites-le : « raccourcis », « plus aimable », « remplace lundi par mardi ». C’est l’agent qui coordonne votre équipe qui s’en charge (il reçoit le texte, pas l’audio), et vous pouvez Annuler.', '想改已写的内容？点击魔棒并说出来：“短一点”“更友好”“把周一改成周二”。由协调团队的智能体完成（它只收到文字，不收到音频），你也可以撤销。', 'लिखा हुआ बदलना है? जादुई छड़ी दबाएँ और बोलें: «छोटा करो», «और विनम्र», «सोमवार को मंगलवार करो»। यह आपकी टीम का समन्वय करने वाला एजेंट करता है (उसे टेक्स्ट मिलता है, ऑडियो नहीं), और आप इसे पलट सकते हैं।'],
      ['En la app de escritorio: Ctrl+Alt+Espacio (Control+Opción+Espacio en Mac) dicta en cualquier aplicación y pega el texto donde está el cursor.', 'In the desktop app: Ctrl+Alt+Space (Control+Option+Space on Mac) dictates into any application and pastes the text where the cursor is.', 'No app de desktop: Ctrl+Alt+Espaço (Control+Option+Espaço no Mac) dita em qualquer aplicativo e cola o texto onde está o cursor.', 'Dans l’application de bureau : Ctrl+Alt+Espace (Contrôle+Option+Espace sur Mac) dicte dans n’importe quelle application et colle le texte là où se trouve le curseur.', '在桌面应用中：Ctrl+Alt+空格（Mac 上为 Control+Option+空格）可在任意应用里听写，并把文字粘贴到光标处。', 'डेस्कटॉप ऐप में: Ctrl+Alt+Space (Mac पर Control+Option+Space) किसी भी ऐप में बोलकर लिखवाता है और टेक्स्ट कर्सर वाली जगह चिपका देता है।']
    ],
    buscar: 'dictado dictar dictation whisper micrófono microphone nota de voz voice note corregir hablando varita edit wand'
  },
  {
    id: 'mensajeria',
    grupo: 'hablar',
    titulo: ['Telegram, WhatsApp, Slack y Teams', 'Telegram, WhatsApp, Slack and Teams', 'Telegram, WhatsApp, Slack e Teams', 'Telegram, WhatsApp, Slack et Teams', 'Telegram、WhatsApp、Slack 和 Teams', 'Telegram, WhatsApp, Slack और Teams'],
    que: [
      'Escríbele a tu equipo desde la app de mensajería que ya usas: tu petición entra en el proyecto que elijas, la hace el equipo y la respuesta, con hasta 3 archivos entregados, vuelve al mismo chat. No hace falta abrir puertos ni tener una dirección pública.',
      'Message your team from the chat app you already use: your request goes into the project you choose, the team does it and the answer, with up to 3 delivered files, comes back to the same chat. No open ports or public address needed.',
      'Escreva para a sua equipe pelo aplicativo de mensagens que você já usa: seu pedido entra no projeto que escolher, a equipe faz e a resposta, com até 3 arquivos entregues, volta ao mesmo chat. Não precisa abrir portas nem ter endereço público.',
      'Écrivez à votre équipe depuis l’application de messagerie que vous utilisez déjà : votre demande entre dans le projet choisi, l’équipe s’en charge et la réponse, avec jusqu’à 3 fichiers livrés, revient dans la même discussion. Pas besoin d’ouvrir des ports ni d’avoir une adresse publique.',
      '在你已经在用的通讯应用里直接给团队发消息：你的请求会进入你选择的项目，由团队完成，回复（最多附带 3 个交付文件）会回到同一个聊天里。无需开放端口，也不需要公网地址。',
      'जिस मैसेजिंग ऐप का आप पहले से इस्तेमाल करते हैं, उसी से अपनी टीम को लिखें: आपका अनुरोध चुने हुए प्रोजेक्ट में जाता है, टीम उसे करती है और जवाब, 3 तक दी गई फ़ाइलों के साथ, उसी चैट में लौट आता है। पोर्ट खोलने या सार्वजनिक पते की ज़रूरत नहीं।'
    ],
    pasos: [
      ['Abre ⚙ → Ajustes → Conexión y elige Telegram, WhatsApp, Slack o Microsoft Teams.', 'Open ⚙ → Settings → Connection and choose Telegram, WhatsApp, Slack or Microsoft Teams.', 'Abra ⚙ → Configurações → Conexão e escolha Telegram, WhatsApp, Slack ou Microsoft Teams.', 'Ouvrez ⚙ → Réglages → Connexion et choisissez Telegram, WhatsApp, Slack ou Microsoft Teams.', '打开 ⚙ → 设置 → 连接，选择 Telegram、WhatsApp、Slack 或 Microsoft Teams。', '⚙ → सेटिंग्स → कनेक्शन खोलें और Telegram, WhatsApp, Slack या Microsoft Teams चुनें।'],
      ['Telegram: crea un bot con @BotFather y pega su token. WhatsApp: «Vincular» y escanea el QR como un dispositivo más. Slack: «Crear la app» y pega los dos tokens. Teams: entra con tu cuenta de trabajo.', 'Telegram: create a bot with @BotFather and paste its token. WhatsApp: “Link” and scan the QR like one more device. Slack: “Create the app” and paste the two tokens. Teams: sign in with your work account.', 'Telegram: crie um bot com o @BotFather e cole o token. WhatsApp: «Vincular» e escaneie o QR como mais um dispositivo. Slack: «Criar o app» e cole os dois tokens. Teams: entre com sua conta de trabalho.', 'Telegram : créez un bot avec @BotFather et collez son jeton. WhatsApp : « Associer » et scannez le QR comme un appareil de plus. Slack : « Créer l’app » et collez les deux jetons. Teams : connectez-vous avec votre compte professionnel.', 'Telegram：用 @BotFather 创建机器人并粘贴令牌。WhatsApp：点“关联”，像多一台设备那样扫描二维码。Slack：点“创建应用”并粘贴两个令牌。Teams：用工作账户登录。', 'Telegram: @BotFather से बॉट बनाएँ और उसका टोकन चिपकाएँ। WhatsApp: «लिंक करें» दबाएँ और एक और डिवाइस की तरह QR स्कैन करें। Slack: «ऐप बनाएँ» दबाएँ और दोनों टोकन चिपकाएँ। Teams: अपने कार्य खाते से साइन इन करें।'],
      ['Escribe desde esa app. Solo atiende a tu chat enlazado (un código de 6 cifras lo enlaza): nadie más puede mandarle trabajo a tus agentes.', 'Write from that app. It only listens to your linked chat (a 6-digit code links it): nobody else can send work to your agents.', 'Escreva por esse aplicativo. Ele só atende ao seu chat vinculado (um código de 6 dígitos o vincula): ninguém mais pode mandar trabalho para os seus agentes.', 'Écrivez depuis cette application. Il n’écoute que votre discussion associée (un code à 6 chiffres l’associe) : personne d’autre ne peut confier du travail à vos agents.', '从那个应用发消息。它只响应你绑定的聊天（用 6 位数字验证码绑定）：其他人无法给你的智能体派活。', 'उसी ऐप से लिखें। यह सिर्फ़ आपकी जोड़ी हुई चैट की सुनता है (6 अंकों का कोड उसे जोड़ता है): कोई और आपके एजेंटों को काम नहीं भेज सकता।']
    ],
    nota: [
      'WhatsApp usa tu chat contigo mismo y nunca escribe a otras personas.',
      'WhatsApp uses your chat with yourself and never writes to other people.',
      'O WhatsApp usa seu chat com você mesmo e nunca escreve para outras pessoas.',
      'WhatsApp utilise votre discussion avec vous-même et n’écrit jamais à d’autres personnes.',
      'WhatsApp 使用你与自己的聊天，绝不会给其他人发消息。',
      'WhatsApp आपकी अपनी चैट इस्तेमाल करता है और कभी दूसरे लोगों को नहीं लिखता।'
    ],
    abrir: 'ajustes:connection',
    buscar: 'telegram whatsapp slack teams mensajería messaging bot chat móvil'
  },
  {
    id: 'movil',
    grupo: 'hablar',
    titulo: ['kywai en el móvil y en otros equipos', 'kywai on your phone and other computers', 'O kywai no celular e em outros computadores', 'kywai sur mobile et sur d’autres ordinateurs', '在手机和其他电脑上使用 kywai', 'फ़ोन और दूसरे कंप्यूटरों पर kywai'],
    que: [
      'Órbita es la app de kywai para Android, y tu kywai también se abre desde el navegador del móvil o de otro ordenador. Con kywai Cloud basta con entrar con tu cuenta desde cualquier navegador.',
      'Órbita is kywai’s app for Android, and your kywai also opens from the browser on your phone or another computer. With kywai Cloud you just sign in from any browser.',
      'Órbita é o app do kywai para Android, e seu kywai também abre pelo navegador do celular ou de outro computador. Com o kywai Cloud, basta entrar com sua conta em qualquer navegador.',
      'Órbita est l’application kywai pour Android, et votre kywai s’ouvre aussi depuis le navigateur de votre mobile ou d’un autre ordinateur. Avec kywai Cloud, il suffit de vous connecter depuis n’importe quel navigateur.',
      'Órbita 是 kywai 的 Android 应用，你的 kywai 也可以从手机或其他电脑的浏览器打开。使用 kywai Cloud 时，只需在任意浏览器里登录你的账户。',
      'Órbita kywai का Android ऐप है, और आपका kywai फ़ोन या दूसरे कंप्यूटर के ब्राउज़र से भी खुलता है। kywai Cloud में किसी भी ब्राउज़र से अपने खाते में साइन इन करना काफ़ी है।'
    ],
    pasos: [
      ['En el equipo donde está kywai: ⚙ → Ajustes → Conexión → acceso desde otros dispositivos.', 'On the computer where kywai runs: ⚙ → Settings → Connection → access from other devices.', 'No computador onde o kywai está: ⚙ → Configurações → Conexão → acesso de outros dispositivos.', 'Sur l’ordinateur où tourne kywai : ⚙ → Réglages → Connexion → accès depuis d’autres appareils.', '在运行 kywai 的电脑上：⚙ → 设置 → 连接 → 其他设备访问。', 'जिस कंप्यूटर पर kywai चल रहा है: ⚙ → सेटिंग्स → कनेक्शन → दूसरे डिवाइस से पहुँच।'],
      ['Copia el enlace de acceso y ábrelo en el móvil o en el portátil (con Tailscale activo); queda recordado.', 'Copy the access link and open it on your phone or laptop (with Tailscale on); it is remembered.', 'Copie o link de acesso e abra no celular ou no notebook (com o Tailscale ativo); ele fica lembrado.', 'Copiez le lien d’accès et ouvrez-le sur votre mobile ou portable (avec Tailscale actif) ; il est mémorisé.', '复制访问链接，在手机或笔记本上打开（需开启 Tailscale），之后会被记住。', 'एक्सेस लिंक कॉपी करें और फ़ोन या लैपटॉप पर खोलें (Tailscale चालू रखकर); वह याद रखा जाता है।'],
      ['En Órbita ves y haces lo mismo que en el escritorio: chats, tareas, «Te necesita», archivos y notas de voz.', 'In Órbita you see and do the same as on the desktop: chats, tasks, “Needs you”, files and voice notes.', 'No Órbita você vê e faz o mesmo que no desktop: chats, tarefas, «Precisa de você», arquivos e notas de voz.', 'Dans Órbita, vous voyez et faites la même chose que sur le bureau : discussions, tâches, « Besoin de vous », fichiers et notes vocales.', '在 Órbita 中你能看到并完成与桌面端相同的事：聊天、任务、“需要你”、文件和语音笔记。', 'Órbita में आप वही देखते और करते हैं जो डेस्कटॉप पर: चैट, काम, «आपकी ज़रूरत है», फ़ाइलें और वॉइस नोट।']
    ],
    abrir: 'ajustes:connection',
    buscar: 'móvil mobile android orbita órbita tailscale navegador browser'
  },

  // ───────────────────────────── Proyectos y chats
  {
    id: 'proyectos',
    grupo: 'proyectos',
    titulo: ['Crear y organizar proyectos', 'Create and organise projects', 'Criar e organizar projetos', 'Créer et organiser des projets', '创建并整理项目', 'प्रोजेक्ट बनाएँ और व्यवस्थित करें'],
    que: [
      'Cada proyecto es una carpeta con sus chats, archivos, tareas y memoria. Puedes tener todos los que quieras, ordenarlos a tu gusto y encontrar cualquier cosa al instante.',
      'Each project is a folder with its chats, files, tasks and memory. You can have as many as you like, arrange them your way and find anything instantly.',
      'Cada projeto é uma pasta com seus chats, arquivos, tarefas e memória. Você pode ter quantos quiser, organizá-los do seu jeito e achar qualquer coisa na hora.',
      'Chaque projet est un dossier avec ses discussions, fichiers, tâches et mémoire. Vous pouvez en avoir autant que vous voulez, les ranger à votre façon et tout retrouver instantanément.',
      '每个项目都是一个文件夹，包含自己的聊天、文件、任务和记忆。数量不限，可按你的方式排序，也能立刻找到任何内容。',
      'हर प्रोजेक्ट एक फ़ोल्डर है जिसमें उसकी चैट, फ़ाइलें, काम और याददाश्त होती है। जितने चाहें रखें, अपने ढंग से सजाएँ और कुछ भी तुरंत खोजें।'
    ],
    pasos: [
      ['En la barra lateral, pulsa «+» junto a Proyectos para crear uno; «Nuevo chat» empieza otra conversación dentro del proyecto.', 'In the sidebar, click “+” next to Projects to create one; “New chat” starts another conversation inside the project.', 'Na barra lateral, clique em «+» ao lado de Projetos para criar um; «Novo chat» inicia outra conversa dentro do projeto.', 'Dans la barre latérale, cliquez sur « + » à côté de Projets pour en créer un ; « Nouvelle discussion » en démarre une autre dans le projet.', '在侧边栏中点击“项目”旁的“+”新建项目；“新聊天”会在项目内开始另一场对话。', 'साइडबार में प्रोजेक्ट के पास «+» दबाकर नया बनाएँ; «नई चैट» प्रोजेक्ट के भीतर नई बातचीत शुरू करती है।'],
      ['Arrastra proyectos y chats para ordenarlos o llevarlos a Favoritos; con clic derecho: renombrar, compartir con un colaborador, bifurcar o mover.', 'Drag projects and chats to sort them or move them to Favorites; right-click to rename, share with a collaborator, fork or move.', 'Arraste projetos e chats para ordená-los ou levá-los aos Favoritos; com o botão direito: renomear, compartilhar com um colaborador, bifurcar ou mover.', 'Faites glisser projets et discussions pour les trier ou les mettre en Favoris ; clic droit : renommer, partager avec un collaborateur, dupliquer ou déplacer.', '拖动项目和聊天来排序或放入收藏；右键可重命名、分享给好友、分叉或移动。', 'प्रोजेक्ट और चैट को खींचकर क्रम में लगाएँ या पसंदीदा में ले जाएँ; राइट-क्लिक से नाम बदलें, सहयोगी से साझा करें, शाखा बनाएँ या हिलाएँ।'],
      ['Ctrl+K busca cualquier chat, proyecto o resultado. «Historial» los muestra por fecha, y puedes traer tus chats de Claude Code, Codex, ChatGPT o Claude.ai.', 'Ctrl+K searches any chat, project or result. “History” shows them by date, and you can bring in your chats from Claude Code, Codex, ChatGPT or Claude.ai.', 'Ctrl+K busca qualquer chat, projeto ou resultado. «Histórico» os mostra por data, e você pode trazer seus chats do Claude Code, Codex, ChatGPT ou Claude.ai.', 'Ctrl+K cherche n’importe quelle discussion, projet ou résultat. « Historique » les montre par date, et vous pouvez importer vos discussions de Claude Code, Codex, ChatGPT ou Claude.ai.', 'Ctrl+K 可搜索任何聊天、项目或结果；“历史”按日期列出它们，你还可以导入自己在 Claude Code、Codex、ChatGPT 或 Claude.ai 里的聊天。', 'Ctrl+K किसी भी चैट, प्रोजेक्ट या नतीजे को खोजता है। «इतिहास» उन्हें तारीख़ से दिखाता है, और आप Claude Code, Codex, ChatGPT या Claude.ai की अपनी चैट यहाँ ला सकते हैं।']
    ],
    buscar: 'proyecto project carpeta folder favoritos favorites buscar search historial history importar import ctrl+k'
  },
  {
    id: 'ventanas',
    grupo: 'proyectos',
    titulo: ['Varias ventanas de chat a la vez', 'Several chat windows at once', 'Várias janelas de chat ao mesmo tempo', 'Plusieurs fenêtres de discussion à la fois', '同时打开多个聊天窗口', 'एक साथ कई चैट विंडो'],
    que: [
      'Abre dos chats lado a lado (incluso dos del mismo proyecto) o saca un chat a una ventana suelta que puedes llevar a otro monitor. Cada uno tiene su cuadro de escribir, sus tareas y sus resultados.',
      'Open two chats side by side (even two from the same project) or pull a chat out into its own window that you can move to another monitor. Each one has its own text box, tasks and results.',
      'Abra dois chats lado a lado (inclusive dois do mesmo projeto) ou tire um chat para uma janela solta que você pode levar a outro monitor. Cada um tem sua caixa de texto, suas tarefas e seus resultados.',
      'Ouvrez deux discussions côte à côte (même deux du même projet) ou sortez une discussion dans une fenêtre séparée que vous pouvez déplacer sur un autre écran. Chacune a sa zone de saisie, ses tâches et ses résultats.',
      '并排打开两个聊天（甚至同一项目的两个），或把一个聊天拖到独立窗口并移到另一台显示器。每个聊天都有自己的输入框、任务和结果。',
      'दो चैट अगल-बगल खोलें (एक ही प्रोजेक्ट की दो भी) या किसी चैट को अलग विंडो में निकालकर दूसरे मॉनिटर पर ले जाएँ। हर एक का अपना टेक्स्ट बॉक्स, काम और नतीजे होते हैं।'
    ],
    pasos: [
      ['Arrastra un chat de la barra a la derecha de la ventana, o clic derecho → «Abrir al lado».', 'Drag a chat from the sidebar to the right of the window, or right-click → “Open beside”.', 'Arraste um chat da barra para a direita da janela, ou botão direito → «Abrir ao lado».', 'Faites glisser une discussion de la barre vers la droite de la fenêtre, ou clic droit → « Ouvrir à côté ».', '把侧边栏的聊天拖到窗口右侧，或右键 → “在旁边打开”。', 'साइडबार की चैट को विंडो के दाईं ओर खींचें, या राइट-क्लिक → «बगल में खोलें»।'],
      ['Clic con la rueda del ratón en un chat (o clic derecho → «Abrir en ventana aparte») lo saca a una ventana suelta.', 'Middle-click a chat (or right-click → “Open in a separate window”) to pull it into its own window.', 'Clique com a roda do mouse em um chat (ou botão direito → «Abrir em janela separada») para tirá-lo para uma janela solta.', 'Clic molette sur une discussion (ou clic droit → « Ouvrir dans une fenêtre séparée ») pour la sortir dans une fenêtre.', '用鼠标滚轮点击聊天（或右键 → “在单独窗口中打开”），即可弹出为独立窗口。', 'किसी चैट पर माउस के पहिये से क्लिक करें (या राइट-क्लिक → «अलग विंडो में खोलें») तो वह अलग विंडो में निकल आती है।'],
      ['Con un chat al lado, el 3D se para para no gastar; la ✕ lo cierra y vuelve todo como estaba.', 'With a chat beside, the 3D pauses to save resources; the ✕ closes it and everything returns as it was.', 'Com um chat ao lado, o 3D pausa para não gastar; o ✕ o fecha e tudo volta como estava.', 'Avec une discussion à côté, la 3D se met en pause pour économiser ; la ✕ la ferme et tout revient comme avant.', '旁边有聊天时，3D 会暂停以省资源；点 ✕ 关闭后一切恢复原样。', 'बगल में चैट खुली हो तो 3D संसाधन बचाने के लिए रुक जाता है; ✕ से बंद करने पर सब पहले जैसा हो जाता है।']
    ],
    buscar: 'ventanas windows dividir split lado a lado side by side monitor múltiples multiple'
  },
  {
    id: 'seguimiento',
    grupo: 'proyectos',
    titulo: ['Tareas, tablero, resultados y «Tu día»', 'Tasks, board, results and “Your day”', 'Tarefas, quadro, resultados e «Seu dia»', 'Tâches, tableau, résultats et « Votre journée »', '任务、看板、结果与“你的一天”', 'काम, बोर्ड, नतीजे और «आपका दिन»'],
    que: [
      'Mira qué hace cada agente, en qué va y qué entregó. En el Tablero dejas tareas en cola y vuelves después a por los resultados; al volver a kywai, «Tu día» te cuenta qué hay hoy.',
      'See what each agent is doing, how far along it is and what it delivered. On the Board you queue tasks and come back later for the results; when you return to kywai, “Your day” tells you what is there today.',
      'Veja o que cada agente faz, em que ponto está e o que entregou. No Quadro você deixa tarefas na fila e volta depois para buscar os resultados; ao voltar ao kywai, «Seu dia» conta o que há hoje.',
      'Voyez ce que fait chaque agent, où il en est et ce qu’il a livré. Dans le Tableau, vous mettez des tâches en file et revenez chercher les résultats ; quand vous revenez dans kywai, « Votre journée » vous dit ce qu’il y a aujourd’hui.',
      '查看每个智能体在做什么、进度如何、交付了什么。在看板里可以把任务排成队列，稍后回来取结果；回到 kywai 时，“你的一天”会告诉你今天有什么。',
      'देखें कि हर एजेंट क्या कर रहा है, कहाँ तक पहुँचा और क्या दिया। बोर्ड में आप काम कतार में छोड़कर बाद में नतीजे लेने आ सकते हैं; kywai में लौटने पर «आपका दिन» बताता है कि आज क्या है।'
    ],
    pasos: [
      ['Las pestañas del chat: Tareas (registro paso a paso, con Detener y Repetir), Tablero y Resultados.', 'The chat tabs: Tasks (step-by-step log, with Stop and Repeat), Board and Results.', 'As abas do chat: Tarefas (registro passo a passo, com Parar e Repetir), Quadro e Resultados.', 'Les onglets du chat : Tâches (journal pas à pas, avec Arrêter et Répéter), Tableau et Résultats.', '聊天里的标签页：任务（逐步记录，可停止、重做）、看板和结果。', 'चैट के टैब: काम (चरण-दर-चरण लॉग, रोकें और दोहराएँ के साथ), बोर्ड और नतीजे।'],
      ['En el Tablero escribe lo que quieras (Ctrl+Intro añade la tarjeta): kywai las va haciendo una detrás de otra aunque no estés delante.', 'On the Board write whatever you want (Ctrl+Enter adds the card): kywai does them one after another even if you are away.', 'No Quadro escreva o que quiser (Ctrl+Enter adiciona o cartão): o kywai as faz uma atrás da outra, mesmo que você não esteja.', 'Dans le Tableau, écrivez ce que vous voulez (Ctrl+Entrée ajoute la carte) : kywai les fait l’une après l’autre même si vous n’êtes pas là.', '在看板里写下想做的事（Ctrl+回车添加卡片）：即使你不在，kywai 也会一个接一个地完成。', 'बोर्ड में जो चाहें लिखें (Ctrl+Enter कार्ड जोड़ता है): आप सामने न भी हों तो kywai उन्हें एक के बाद एक करता जाता है।'],
      ['La campanita «Te necesita» recoge lo que espera una decisión tuya.', 'The “Needs you” bell gathers what waits for a decision from you.', 'O sininho «Precisa de você» reúne o que espera uma decisão sua.', 'La cloche « Besoin de vous » rassemble ce qui attend une décision de votre part.', '“需要你”铃铛汇集了所有等待你决定的事项。', '«आपकी ज़रूरत है» की घंटी वह सब इकट्ठा करती है जो आपके फ़ैसले का इंतज़ार कर रहा है।']
    ],
    buscar: 'tareas tasks tablero board kanban resultados results te necesita needs you tu día'
  },

  // ───────────────────────────── Crear con una orden «/»
  {
    id: 'ordenes',
    grupo: 'crear',
    titulo: ['Las órdenes «/»: un atajo para cada cosa', 'The “/” commands: a shortcut for everything', 'Os comandos «/»: um atalho para cada coisa', 'Les commandes « / » : un raccourci pour tout', '“/”命令：每件事都有捷径', '«/» कमांड: हर काम का शॉर्टकट'],
    que: [
      'Escribe «/» en el chat y sale la lista de todo lo que kywai sabe hacer: arreglar fallos, auditorías de seguridad, presentaciones, diseños, juegos, pixel art, piezas 3D, rutinas y más. Cada una dice qué hace. La lista completa está en la pestaña «Órdenes «/»» de esta ventana.',
      'Type “/” in the chat and the list of everything kywai can do appears: bug fixes, security audits, presentations, designs, games, pixel art, 3D parts, routines and more. Each one says what it does. The full list is in the “Commands” tab of this window.',
      'Digite «/» no chat e aparece a lista de tudo o que o kywai sabe fazer: corrigir falhas, auditorias de segurança, apresentações, designs, jogos, pixel art, peças 3D, rotinas e mais. Cada uma diz o que faz. A lista completa está na aba «Comandos «/»» desta janela.',
      'Tapez « / » dans le chat et la liste de tout ce que kywai sait faire apparaît : corriger des bugs, audits de sécurité, présentations, designs, jeux, pixel art, pièces 3D, routines et plus. Chacune dit ce qu’elle fait. La liste complète se trouve dans l’onglet « Commandes « / » » de cette fenêtre.',
      '在聊天里输入“/”，就会列出 kywai 会做的一切：修复故障、安全审计、演示文稿、设计、游戏、像素画、3D 零件、例行任务等，每项都写明了作用。完整列表在本窗口的““/”命令”标签页里。',
      'चैट में «/» लिखें और वह सब सामने आ जाता है जो kywai कर सकता है: गड़बड़ियाँ ठीक करना, सुरक्षा ऑडिट, प्रेज़ेंटेशन, डिज़ाइन, गेम, पिक्सेल आर्ट, 3D पुर्ज़े, रूटीन और भी बहुत कुछ। हर एक बताता है कि वह क्या करता है। पूरी सूची इस विंडो के «“/” कमांड» टैब में है।'
    ],
    pasos: [
      ['Escribe «/» y sigue escribiendo para filtrar (por ejemplo /seg). Elige una con el ratón o con Intro.', 'Type “/” and keep typing to filter (for example /seg). Pick one with the mouse or Enter.', 'Digite «/» e continue digitando para filtrar (por exemplo /seg). Escolha uma com o mouse ou Enter.', 'Tapez « / » et continuez pour filtrer (par exemple /seg). Choisissez avec la souris ou Entrée.', '输入“/”并继续输入以筛选（例如 /seg），用鼠标或回车选择。', '«/» लिखें और छाँटने के लिए लिखते रहें (जैसे /seg)। माउस या Enter से चुनें।'],
      ['Detrás va lo que quieres, por ejemplo «/presentacion plan de ventas 2027». Las que no llevan nada detrás se ejecutan al elegirlas.', 'What you want goes after it, for example “/presentacion 2027 sales plan”. The ones that take nothing run as soon as you pick them.', 'O que você quer vai depois, por exemplo «/presentacion plano de vendas 2027». As que não levam nada depois são executadas ao escolher.', 'Ce que vous voulez va derrière, par exemple « /presentacion plan de ventes 2027 ». Celles qui n’ont rien derrière s’exécutent dès qu’on les choisit.', '后面写上你想要的内容，例如“/presentacion 2027 年销售计划”。不需要参数的命令在选中后直接执行。', 'उसके बाद अपनी बात लिखें, जैसे «/presentacion 2027 की बिक्री योजना»। जिनके साथ कुछ नहीं लिखना, वे चुनते ही चल पड़ती हैं।'],
      ['También valen por voz y desde Telegram, WhatsApp, Slack o Teams, y tus plantillas y mods añaden las suyas a la lista.', 'They also work by voice and from Telegram, WhatsApp, Slack or Teams, and your templates and mods add their own to the list.', 'Também valem por voz e pelo Telegram, WhatsApp, Slack ou Teams, e seus modelos e mods adicionam os próprios à lista.', 'Elles marchent aussi à la voix et depuis Telegram, WhatsApp, Slack ou Teams, et vos modèles et mods ajoutent les leurs à la liste.', '它们同样适用于语音，以及 Telegram、WhatsApp、Slack、Teams；你的模板和扩展也会把自己的命令加入列表。', 'ये आवाज़ से और Telegram, WhatsApp, Slack या Teams से भी चलती हैं, और आपके टेम्पलेट और मॉड अपनी कमांड सूची में जोड़ते हैं।']
    ],
    buscar: 'órdenes comandos commands slash barra / atajos'
  },


  // ───────────────────────────── Recordar y automatizar
  {
    id: 'memoria',
    grupo: 'automatizar',
    titulo: ['Memoria e instrucciones del proyecto', 'Project memory and instructions', 'Memória e instruções do projeto', 'Mémoire et instructions du projet', '项目记忆与指令', 'प्रोजेक्ट की याददाश्त और निर्देश'],
    que: [
      'Lo que el equipo debe recordar de un proyecto (tus normas, cómo probar, qué no tocar) se guarda en la Memoria y lo leen Hermes y cada agente en cada encargo. Sobrevive a un chat nuevo y a los reinicios.',
      'What the team must remember about a project (your rules, how to test, what not to touch) is kept in Memory and read by Hermes and each agent on every request. It survives a new chat and restarts.',
      'O que a equipe deve lembrar de um projeto (suas regras, como testar, o que não mexer) fica na Memória e é lido pelo Hermes e por cada agente a cada pedido. Sobrevive a um chat novo e a reinícios.',
      'Ce que l’équipe doit retenir d’un projet (vos règles, comment tester, ce qu’il ne faut pas toucher) est conservé dans la Mémoire et lu par Hermes et chaque agent à chaque demande. Cela survit à une nouvelle discussion et aux redémarrages.',
      '团队需要记住的项目信息（你的规矩、如何测试、哪些不能动）会保存在“记忆”里，Hermes 和每个智能体在每次任务时都会读取。新开聊天或重启后依然保留。',
      'टीम को प्रोजेक्ट के बारे में जो याद रखना चाहिए (आपके नियम, जाँच कैसे करें, क्या न छुएँ) वह याददाश्त में रहता है, और Hermes व हर एजेंट हर अनुरोध पर उसे पढ़ते हैं। नई चैट और रीस्टार्ट के बाद भी यह बचा रहता है।'
    ],
    pasos: [
      ['Escribe /recuerda seguido del dato (por ejemplo «/recuerda usamos TypeScript y pnpm»).', 'Type /recuerda followed by the fact (for example “/recuerda we use TypeScript and pnpm”).', 'Digite /recuerda seguido do dado (por exemplo «/recuerda usamos TypeScript e pnpm»).', 'Tapez /recuerda suivi de l’information (par exemple « /recuerda nous utilisons TypeScript et pnpm »).', '输入 /recuerda 加上内容（例如“/recuerda 我们使用 TypeScript 和 pnpm”）。', '/recuerda के बाद बात लिखें (जैसे «/recuerda हम TypeScript और pnpm इस्तेमाल करते हैं»)।'],
      ['O abre la pestaña Memoria del proyecto (en «⋯») y escribe las instrucciones para los agentes.', 'Or open the project’s Memory tab (under “⋯”) and write the instructions for the agents.', 'Ou abra a aba Memória do projeto (em «⋯») e escreva as instruções para os agentes.', 'Ou ouvrez l’onglet Mémoire du projet (sous « ⋯ ») et écrivez les instructions pour les agents.', '或打开项目的“记忆”标签页（在“⋯”里），写下给智能体的指令。', 'या प्रोजेक्ट का याददाश्त टैब खोलें («⋯» में) और एजेंटों के लिए निर्देश लिखें।'],
      ['Las conversaciones largas se resumen solas para no perder el hilo.', 'Long conversations are summarised automatically so the thread is not lost.', 'As conversas longas são resumidas sozinhas para não perder o fio.', 'Les longues conversations sont résumées automatiquement pour ne pas perdre le fil.', '较长的对话会自动摘要，不会丢失上下文。', 'लंबी बातचीत अपने आप संक्षेप में सहेज ली जाती है ताकि सिरा न छूटे।']
    ],
    buscar: 'memoria memory recordar remember instrucciones instructions agents.md'
  },
  {
    id: 'secretos',
    grupo: 'automatizar',
    titulo: ['Secretos: claves que los agentes usan sin verlas', 'Secrets: keys the agents use without seeing them', 'Segredos: chaves que os agentes usam sem ver', 'Secrets : des clés que les agents utilisent sans les voir', '密钥保险箱：智能体能用但看不到', 'सीक्रेट: कुंजियाँ जिन्हें एजेंट देखे बिना इस्तेमाल करते हैं'],
    que: [
      'Guarda claves de API, tokens o contraseñas de cuentas: los agentes las pueden usar pero no leer. Así no hace falta pegarlas en el chat ni dejarlas en un archivo del proyecto. Se guardan cifradas.',
      'Store API keys, tokens or account passwords: agents can use them but not read them. No need to paste them in the chat or leave them in a project file. They are stored encrypted.',
      'Guarde chaves de API, tokens ou senhas de contas: os agentes podem usá-las, mas não lê-las. Assim não é preciso colá-las no chat nem deixá-las em um arquivo do projeto. Ficam criptografadas.',
      'Enregistrez des clés d’API, jetons ou mots de passe de comptes : les agents peuvent les utiliser mais pas les lire. Inutile de les coller dans le chat ou de les laisser dans un fichier du projet. Elles sont stockées chiffrées.',
      '保存 API 密钥、令牌或账户密码：智能体可以使用，但无法读取。无需把它们贴进聊天或放在项目文件里。它们以加密方式存储。',
      'API कुंजियाँ, टोकन या खातों के पासवर्ड रखें: एजेंट उन्हें इस्तेमाल कर सकते हैं पर पढ़ नहीं सकते। उन्हें चैट में चिपकाने या प्रोजेक्ट की फ़ाइल में छोड़ने की ज़रूरत नहीं। वे एन्क्रिप्ट करके रखी जाती हैं।'
    ],
    pasos: [
      ['Abre la pestaña Secretos del proyecto (la llave, junto a Rutinas) y pulsa «Nuevo secreto».', 'Open the project’s Secrets tab (the key icon, next to Routines) and click “New secret”.', 'Abra a aba Segredos do projeto (a chave, ao lado de Rotinas) e clique em «Novo segredo».', 'Ouvrez l’onglet Secrets du projet (la clé, à côté de Routines) et cliquez sur « Nouveau secret ».', '打开项目的“密钥”标签页（钥匙图标，在“例行任务”旁），点击“新建密钥”。', 'प्रोजेक्ट का सीक्रेट टैब खोलें (चाबी का आइकन, रूटीन के पास) और «नया सीक्रेट» दबाएँ।'],
      ['O desde el chat: /secreto NOMBRE valor. Esa orden no se envía a ningún agente: va directa a Secretos.', 'Or from the chat: /secreto NAME value. That command is not sent to any agent: it goes straight to Secrets.', 'Ou pelo chat: /secreto NOME valor. Esse comando não é enviado a nenhum agente: vai direto para Segredos.', 'Ou depuis le chat : /secreto NOM valeur. Cette commande n’est envoyée à aucun agent : elle va directement dans Secrets.', '或在聊天里输入：/secreto 名称 值。这条命令不会发给任何智能体，而是直接存入密钥保险箱。', 'या चैट से: /secreto नाम मान। यह कमांड किसी एजेंट को नहीं भेजी जाती: सीधे सीक्रेट में चली जाती है।']
    ],
    buscar: 'secretos secrets claves keys tokens api contraseñas passwords'
  },
  {
    id: 'rutinas',
    grupo: 'automatizar',
    titulo: ['Rutinas y plantillas', 'Routines and templates', 'Rotinas e modelos', 'Routines et modèles', '例行任务与模板', 'रूटीन और टेम्पलेट'],
    que: [
      'Programa una petición para que se lance sola a una hora o cada cierto tiempo, y guarda como plantilla lo que repites a menudo para lanzarlo con un toque.',
      'Schedule a request to launch by itself at a time or at regular intervals, and save what you repeat often as a template to launch with one tap.',
      'Programe um pedido para ser lançado sozinho em um horário ou de tempos em tempos, e salve como modelo o que você repete com frequência para lançar com um toque.',
      'Programmez une demande pour qu’elle se lance seule à une heure donnée ou à intervalles réguliers, et enregistrez comme modèle ce que vous répétez souvent pour le lancer d’un seul toucher.',
      '安排一个请求在某个时间或按固定间隔自动执行，并把常做的事保存为模板，一键就能发起。',
      'किसी अनुरोध को तय समय पर या नियमित अंतराल पर अपने आप चलने के लिए शेड्यूल करें, और जो अक्सर दोहराते हैं उसे टेम्पलेट बनाकर एक टच से चलाएँ।'
    ],
    pasos: [
      ['Escribe /rutina seguido de cuándo y qué (por ejemplo «/rutina cada lunes a las 9: resumen de mi correo»), o usa la pestaña Rutinas del proyecto.', 'Type /rutina followed by when and what (for example “/rutina every Monday at 9: summary of my email”), or use the project’s Routines tab.', 'Digite /rutina seguido de quando e o quê (por exemplo «/rutina toda segunda às 9: resumo do meu e-mail»), ou use a aba Rotinas do projeto.', 'Tapez /rutina suivi de quand et quoi (par exemple « /rutina chaque lundi à 9 h : résumé de mes e-mails »), ou utilisez l’onglet Routines du projet.', '输入 /rutina 加上时间和内容（例如“/rutina 每周一 9 点：我的邮件摘要”），或使用项目的“例行任务”标签页。', '/rutina के बाद कब और क्या लिखें (जैसे «/rutina हर सोमवार 9 बजे: मेरे ईमेल का सार»), या प्रोजेक्ट का रूटीन टैब इस्तेमाल करें।'],
      ['Se lanzan solas aunque no estés delante; el resultado te espera en el chat.', 'They run by themselves even when you are away; the result waits for you in the chat.', 'Elas são lançadas sozinhas mesmo que você não esteja; o resultado espera por você no chat.', 'Elles se lancent seules même en votre absence ; le résultat vous attend dans le chat.', '即使你不在，它们也会自动运行；结果会在聊天里等你。', 'आप सामने न हों तब भी वे अपने आप चलती हैं; नतीजा चैट में आपका इंतज़ार करता है।'],
      ['Las plantillas son los botones que hay encima del cuadro del chat: un toque y se envía (si llevan {huecos}, te los pide).', 'Templates are the buttons above the chat box: one tap and it is sent (if they have {blanks}, it asks you to fill them).', 'Os modelos são os botões acima da caixa do chat: um toque e é enviado (se tiverem {lacunas}, ele pede para você preencher).', 'Les modèles sont les boutons au-dessus de la zone de saisie : un toucher et c’est envoyé (s’ils contiennent des {blancs}, il vous demande de les remplir).', '模板就是聊天框上方的按钮：点一下就发送（若含 {空位}，会让你先填写）。', 'टेम्पलेट चैट बॉक्स के ऊपर के बटन हैं: एक टच और भेज दिया जाता है ({खाली जगह} हो तो वह भरने को कहता है)।']
    ],
    buscar: 'rutinas routines programar schedule cron plantillas templates automatizar automate'
  },

  // ───────────────────────────── Conectar tus herramientas
  {
    id: 'extensiones',
    grupo: 'conectar',
    titulo: ['Extensiones: herramientas y habilidades para tus agentes', 'Extensions: tools and skills for your agents', 'Extensões: ferramentas e habilidades para seus agentes', 'Extensions : outils et compétences pour vos agents', '扩展：为智能体提供工具与技能', 'एक्सटेंशन: एजेंटों के लिए टूल और कौशल'],
    que: [
      'Dales a tus agentes herramientas nuevas con servidores MCP, habilidades (instrucciones que aprenden) y plugins. Hay un catálogo para instalar con un clic, y hasta puedes pedir una extensión nueva con una frase.',
      'Give your agents new tools with MCP servers, skills (instructions they learn) and plugins. There is a catalog to install with one click, and you can even ask for a new extension with one sentence.',
      'Dê novas ferramentas aos seus agentes com servidores MCP, habilidades (instruções que eles aprendem) e plugins. Há um catálogo para instalar com um clique, e você até pode pedir uma extensão nova com uma frase.',
      'Donnez à vos agents de nouveaux outils avec des serveurs MCP, des compétences (des consignes qu’ils apprennent) et des plugins. Il y a un catalogue à installer en un clic, et vous pouvez même demander une nouvelle extension en une phrase.',
      '用 MCP 服务器、技能（智能体学会的指令）和插件为智能体添加新工具。目录可一键安装，你甚至可以用一句话让它新建一个扩展。',
      'MCP सर्वर, कौशल (वे निर्देश जो एजेंट सीखते हैं) और प्लगइन से अपने एजेंटों को नए टूल दें। एक क्लिक में इंस्टॉल होने वाला कैटलॉग है, और आप एक वाक्य में नया एक्सटेंशन भी माँग सकते हैं।'
    ],
    pasos: [
      ['Abre ⚙ → Ajustes → Extensiones y pulsa «Explorar catálogo».', 'Open ⚙ → Settings → Extensions and click “Browse catalog”.', 'Abra ⚙ → Configurações → Extensões e clique em «Explorar catálogo».', 'Ouvrez ⚙ → Réglages → Extensions et cliquez sur « Parcourir le catalogue ».', '打开 ⚙ → 设置 → 扩展，点击“浏览目录”。', '⚙ → सेटिंग्स → एक्सटेंशन खोलें और «कैटलॉग देखें» दबाएँ।'],
      ['Pulsa «Instalar» en lo que quieras y, en la tarjeta, enciende el nombre del agente que debe usarlo.', 'Click “Install” on what you want and, on the card, switch on the name of the agent that should use it.', 'Clique em «Instalar» no que quiser e, no cartão, ligue o nome do agente que deve usá-lo.', 'Cliquez sur « Installer » sur ce que vous voulez et, sur la fiche, activez le nom de l’agent qui doit l’utiliser.', '在想要的项目上点击“安装”，然后在卡片上打开应该使用它的智能体名称。', 'जो चाहिए उस पर «इंस्टॉल करें» दबाएँ और कार्ड पर उस एजेंट का नाम चालू करें जो उसे इस्तेमाल करे।'],
      ['Para algo a tu medida, escribe /extension y lo que quieres («un muro de notas»): un agente la crea y se abre en «Mods».', 'For something tailor-made, type /extension and what you want (“a notes wall”): an agent builds it and it opens in “Mods”.', 'Para algo sob medida, digite /extension e o que quer («um mural de notas»): um agente a cria e ela abre em «Mods».', 'Pour du sur mesure, tapez /extension et ce que vous voulez (« un mur de notes ») : un agent la crée et elle s’ouvre dans « Mods ».', '想要量身定制的东西，输入 /extension 和你的需求（“一面便签墙”）：由智能体创建，并在“Mods”中打开。', 'अपनी ज़रूरत का कुछ चाहिए तो /extension और जो चाहिए लिखें («नोट्स की दीवार»): एक एजेंट उसे बनाता है और वह «Mods» में खुलता है।']
    ],
    abrir: 'ajustes:extensions',
    buscar: 'extensiones extensions mcp habilidades skills plugins mods catálogo catalog'
  },
  {
    id: 'apps',
    grupo: 'conectar',
    titulo: ['Apps conectadas: Gmail, Drive, YouTube y más', 'Connected apps: Gmail, Drive, YouTube and more', 'Apps conectados: Gmail, Drive, YouTube e mais', 'Apps connectées : Gmail, Drive, YouTube et plus', '已连接的应用：Gmail、Drive、YouTube 等', 'जुड़े हुए ऐप: Gmail, Drive, YouTube और भी'],
    que: [
      'Conecta tus cuentas de más de mil apps para que tus agentes lean tu correo, usen tus documentos o publiquen por ti, siempre con tu permiso. Ves el estado de cada una y la conectas o desconectas con un clic.',
      'Connect your accounts from more than a thousand apps so your agents can read your email, use your documents or publish for you, always with your permission. You see each one’s status and connect or disconnect it with one click.',
      'Conecte suas contas de mais de mil apps para que seus agentes leiam seu e-mail, usem seus documentos ou publiquem por você, sempre com a sua permissão. Você vê o estado de cada uma e conecta ou desconecta com um clique.',
      'Connectez vos comptes de plus de mille applications pour que vos agents lisent vos e-mails, utilisent vos documents ou publient pour vous, toujours avec votre permission. Vous voyez l’état de chacune et la connectez ou la déconnectez en un clic.',
      '连接超过一千个应用的账户，让智能体读取你的邮件、使用你的文档或代你发布，一切都经过你的许可。每个应用的状态一目了然，一键即可连接或断开。',
      'एक हज़ार से ज़्यादा ऐप के अपने खाते जोड़ें ताकि आपके एजेंट आपके ईमेल पढ़ें, दस्तावेज़ इस्तेमाल करें या आपकी ओर से प्रकाशित करें, हमेशा आपकी अनुमति से। हर एक की स्थिति दिखती है और एक क्लिक में जोड़ें या हटाएँ।'
    ],
    pasos: [
      ['Abre ⚙ → Ajustes → Conectores (en kywai Cloud, Mi cuenta → Apps).', 'Open ⚙ → Settings → Connectors (in kywai Cloud, My account → Apps).', 'Abra ⚙ → Configurações → Conectores (no kywai Cloud, Minha conta → Apps).', 'Ouvrez ⚙ → Réglages → Connecteurs (dans kywai Cloud, Mon compte → Apps).', '打开 ⚙ → 设置 → 连接器（在 kywai Cloud 中为“我的账户 → 应用”）。', '⚙ → सेटिंग्स → कनेक्टर खोलें (kywai Cloud में मेरा खाता → ऐप)।'],
      ['Pulsa «Conectar» en la app que quieras y entra con tu cuenta en la ventana que se abre.', 'Click “Connect” on the app you want and sign in with your account in the window that opens.', 'Clique em «Conectar» no app que quiser e entre com sua conta na janela que abrir.', 'Cliquez sur « Connecter » sur l’application voulue et connectez-vous avec votre compte dans la fenêtre qui s’ouvre.', '在想要的应用上点击“连接”，在弹出的窗口里登录你的账户。', 'जो ऐप चाहिए उस पर «कनेक्ट करें» दबाएँ और खुलने वाली विंडो में अपने खाते से साइन इन करें।'],
      ['Pídelo con tus palabras («resume mis correos sin leer»): el agente usa la conexión.', 'Ask in your own words (“summarise my unread emails”): the agent uses the connection.', 'Peça com suas palavras («resuma meus e-mails não lidos»): o agente usa a conexão.', 'Demandez avec vos mots (« résume mes e-mails non lus ») : l’agent utilise la connexion.', '用自己的话提出需求（“总结我未读的邮件”）：智能体会使用这个连接。', 'अपने शब्दों में माँगें («मेरे अनपढ़े ईमेल का सार बताओ»): एजेंट कनेक्शन इस्तेमाल करता है।']
    ],
    abrir: 'ajustes:connectors',
    buscar: 'apps conectores connectors gmail drive youtube composio integraciones integrations'
  },
  {
    id: 'navegador',
    grupo: 'conectar',
    titulo: ['El navegador de kywai: tus cuentas para los agentes', 'The kywai browser: your accounts for the agents', 'O navegador do kywai: suas contas para os agentes', 'Le navigateur de kywai : vos comptes pour les agents', 'kywai 浏览器：把你的账户交给智能体', 'kywai ब्राउज़र: एजेंटों के लिए आपके खाते'],
    que: [
      'Un navegador de verdad dentro de kywai donde entras con tus cuentas (un CRM, el panel de tu web, una herramienta interna) para que los agentes lean y recorran esas páginas sin que nunca les des la contraseña. Sirve para lo que una API no da.',
      'A real browser inside kywai where you sign in with your accounts (a CRM, your site’s dashboard, an internal tool) so agents can read and walk through those pages without ever being given the password. It covers what an API does not.',
      'Um navegador de verdade dentro do kywai onde você entra com suas contas (um CRM, o painel do seu site, uma ferramenta interna) para que os agentes leiam e percorram essas páginas sem nunca receber a senha. Serve para o que uma API não oferece.',
      'Un vrai navigateur dans kywai où vous vous connectez avec vos comptes (un CRM, le tableau de bord de votre site, un outil interne) pour que les agents lisent et parcourent ces pages sans jamais recevoir le mot de passe. Il sert pour ce qu’une API ne donne pas.',
      'kywai 内置一个真正的浏览器，你在其中登录自己的账户（CRM、网站后台、内部工具），智能体就能读取并浏览这些页面，而你无需把密码交给它们。适合 API 无法覆盖的场景。',
      'kywai के अंदर एक असली ब्राउज़र जिसमें आप अपने खातों (CRM, वेबसाइट का पैनल, कोई आंतरिक टूल) से साइन इन करते हैं ताकि एजेंट वे पेज पढ़ें और घूमें, बिना कभी पासवर्ड दिए। यह उसके लिए है जो API नहीं देती।'
    ],
    pasos: [
      ['Pulsa el botón «Navegador» que hay encima del espacio 3D.', 'Click the “Browser” button above the 3D space.', 'Clique no botão «Navegador» acima do espaço 3D.', 'Cliquez sur le bouton « Navigateur » au-dessus de l’espace 3D.', '点击 3D 空间上方的“浏览器”按钮。', '3D स्पेस के ऊपर «ब्राउज़र» बटन दबाएँ।'],
      ['Escribe una dirección y entra con tu cuenta; la sesión se queda guardada aparte de la de kywai.', 'Type an address and sign in with your account; the session stays saved, separate from kywai’s own.', 'Digite um endereço e entre com sua conta; a sessão fica salva, separada da do próprio kywai.', 'Saisissez une adresse et connectez-vous avec votre compte ; la session reste enregistrée, séparée de celle de kywai.', '输入网址并登录账户；会话会单独保存，与 kywai 自身分开。', 'पता लिखें और अपने खाते से साइन इन करें; सेशन kywai की अपनी सेशन से अलग सहेजा जाता है।'],
      ['Pide al agente que lea o recorra la página. Para salir de todo, «Cerrar sesión en todo» borra cookies y datos.', 'Ask the agent to read or walk through the page. To log out of everything, “Sign out of everything” deletes cookies and data.', 'Peça ao agente que leia ou percorra a página. Para sair de tudo, «Sair de tudo» apaga cookies e dados.', 'Demandez à l’agent de lire ou de parcourir la page. Pour tout fermer, « Tout déconnecter » efface cookies et données.', '让智能体读取或浏览该页面。要全部退出，点“全部退出登录”即可清除 Cookie 和数据。', 'एजेंट से पेज पढ़ने या घूमने को कहें। सब से बाहर निकलने के लिए «सब से साइन आउट» कुकी और डेटा मिटा देता है।']
    ],
    buscar: 'navegador browser web cuentas accounts login sesión session'
  },

  // ───────────────────────────── Tu ordenador y la nube
  {
    id: 'pc',
    grupo: 'pc',
    titulo: ['Control total de tu ordenador, también desde la nube', 'Full control of your computer, even from the cloud', 'Controle total do seu computador, também pela nuvem', 'Contrôle total de votre ordinateur, même depuis le cloud', '完整控制你的电脑，云端也可以', 'आपके कंप्यूटर पर पूरा नियंत्रण, क्लाउड से भी'],
    que: [
      'Con acceso completo, los agentes ven tus ventanas, pulsan botones, escriben y abren programas, y trabajan fuera de la carpeta del proyecto cuando se lo pides (Descargas, Escritorio, ajustes). Desde kywai Cloud, tus agentes de la nube manejan tu PC de verdad a través de la app de escritorio.',
      'With full access, agents see your windows, click buttons, type and open programs, and work outside the project folder when you ask (Downloads, Desktop, settings). From kywai Cloud, your cloud agents really operate your PC through the desktop app.',
      'Com acesso completo, os agentes veem suas janelas, clicam em botões, digitam e abrem programas, e trabalham fora da pasta do projeto quando você pede (Downloads, Área de trabalho, configurações). Pelo kywai Cloud, seus agentes da nuvem operam de verdade o seu PC pelo app de desktop.',
      'Avec l’accès complet, les agents voient vos fenêtres, cliquent sur les boutons, écrivent et ouvrent des programmes, et travaillent hors du dossier du projet quand vous le demandez (Téléchargements, Bureau, réglages). Depuis kywai Cloud, vos agents du cloud pilotent vraiment votre PC via l’application de bureau.',
      '开启完整权限后，智能体能看到你的窗口、点击按钮、输入文字、打开程序，并在你要求时在项目文件夹之外工作（下载、桌面、系统设置）。在 kywai Cloud 中，云端智能体可通过桌面应用真正操作你的电脑。',
      'पूरी पहुँच मिलने पर एजेंट आपकी विंडो देखते हैं, बटन दबाते हैं, टाइप करते हैं और प्रोग्राम खोलते हैं, और आपके कहने पर प्रोजेक्ट फ़ोल्डर के बाहर भी काम करते हैं (डाउनलोड, डेस्कटॉप, सेटिंग्स)। kywai Cloud से आपके क्लाउड एजेंट डेस्कटॉप ऐप के ज़रिए सचमुच आपका PC चलाते हैं।'
    ],
    pasos: [
      ['En el menú ⚙ de la barra, pon «Permisos» en acceso completo (o «Preguntarme antes» para aprobar cada acción).', 'In the ⚙ menu of the bar, set “Permissions” to full access (or “Ask me first” to approve each action).', 'No menu ⚙ da barra, coloque «Permissões» em acesso completo (ou «Perguntar antes» para aprovar cada ação).', 'Dans le menu ⚙ de la barre, réglez « Permissions » sur accès complet (ou « Me demander avant » pour valider chaque action).', '在栏上的 ⚙ 菜单里，把“权限”设为完整访问（或选“先问我”来逐项批准）。', 'बार के ⚙ मेन्यू में «अनुमतियाँ» को पूरी पहुँच पर रखें (या हर कार्रवाई मंज़ूर करने के लिए «पहले मुझसे पूछें»)।'],
      ['Pídelo en el chat («abre el programa y exporta el informe»). Una ventanita te enseña qué hace el agente; «Parar» (Ctrl+Alt+Esc) lo corta al instante.', 'Ask in the chat (“open the program and export the report”). A small window shows what the agent is doing; “Stop” (Ctrl+Alt+Esc) cuts it instantly.', 'Peça no chat («abra o programa e exporte o relatório»). Uma janelinha mostra o que o agente faz; «Parar» (Ctrl+Alt+Esc) o interrompe na hora.', 'Demandez dans le chat (« ouvre le programme et exporte le rapport »). Une petite fenêtre montre ce que fait l’agent ; « Arrêter » (Ctrl+Alt+Échap) le coupe aussitôt.', '在聊天里提出需求（“打开那个程序并导出报告”）。一个小窗口会显示智能体的操作；“停止”（Ctrl+Alt+Esc）可立即中断。', 'चैट में माँगें («प्रोग्राम खोलो और रिपोर्ट निर्यात करो»)। एक छोटी विंडो दिखाती है कि एजेंट क्या कर रहा है; «रोकें» (Ctrl+Alt+Esc) उसे तुरंत रोक देता है।'],
      ['Desde la nube: instala la app de escritorio, abre ⚙ → Ajustes → Este PC y enciende «Conectar kywai cloud con este PC» (con «Ratón y teclado» activado).', 'From the cloud: install the desktop app, open ⚙ → Settings → This PC and switch on “Connect kywai cloud to this PC” (with “Mouse and keyboard” on).', 'Pela nuvem: instale o app de desktop, abra ⚙ → Configurações → Este PC e ligue «Conectar o kywai cloud a este PC» (com «Mouse e teclado» ativado).', 'Depuis le cloud : installez l’application de bureau, ouvrez ⚙ → Réglages → Ce PC et activez « Connecter kywai cloud à ce PC » (avec « Souris et clavier » activé).', '从云端使用：安装桌面应用，打开 ⚙ → 设置 → 这台电脑，开启“让 kywai cloud 连接这台电脑”（并开启“鼠标和键盘”）。', 'क्लाउड से: डेस्कटॉप ऐप इंस्टॉल करें, ⚙ → सेटिंग्स → यह PC खोलें और «kywai cloud को इस PC से जोड़ें» चालू करें («माउस और कीबोर्ड» चालू रखकर)।']
    ],
    nota: [
      'Borrar, pagar, comprar, publicar o enviar nunca se hace sin preguntarte. En Mac, la primera vez pide los permisos de Accesibilidad y Grabación de pantalla.',
      'Deleting, paying, buying, publishing or sending is never done without asking you. On Mac, the first time it asks for Accessibility and Screen Recording permissions.',
      'Apagar, pagar, comprar, publicar ou enviar nunca é feito sem perguntar a você. No Mac, na primeira vez pede as permissões de Acessibilidade e Gravação de Tela.',
      'Supprimer, payer, acheter, publier ou envoyer ne se fait jamais sans vous demander. Sur Mac, la première fois, il demande les autorisations Accessibilité et Enregistrement d’écran.',
      '删除、付款、购买、发布或发送，绝不会不经你确认就执行。在 Mac 上首次使用时会请求“辅助功能”和“屏幕录制”权限。',
      'मिटाना, भुगतान, खरीदना, प्रकाशित करना या भेजना आपसे पूछे बिना कभी नहीं होता। Mac पर पहली बार यह «एक्सेसिबिलिटी» और «स्क्रीन रिकॉर्डिंग» की अनुमति माँगता है।'
    ],
    abrir: 'ajustes:pc',
    buscar: 'pc ordenador computer control ratón mouse teclado keyboard nube cloud escritorio desktop computer use'
  },
  {
    id: 'potencia',
    grupo: 'pc',
    titulo: ['La potencia de tu PC al servicio de la nube', 'Your PC’s power at the cloud’s service', 'A potência do seu PC a serviço da nuvem', 'La puissance de votre PC au service du cloud', '让云端使用你电脑的算力', 'क्लाउड की सेवा में आपके PC की ताक़त'],
    que: [
      'Con un interruptor, lo pesado que pidas en la web o en el móvil lo hace tu equipo, gratis y con su potencia: modelos de IA locales, manejar sus programas e instalarlos. Con varios equipos conectados, cada parte va al que antes la terminaría; si uno falla, la nube lo termina.',
      'With one switch, the heavy things you ask for on the web or phone are done by your computer, free and with its power: local AI models, using its programs and installing them. With several computers connected, each part goes to the one that would finish it first; if one fails, the cloud finishes it.',
      'Com um interruptor, o que for pesado e você pedir na web ou no celular é feito pelo seu computador, de graça e com a potência dele: modelos de IA locais, usar os programas dele e instalá-los. Com vários computadores conectados, cada parte vai ao que a terminaria primeiro; se um falhar, a nuvem termina.',
      'Avec un seul interrupteur, ce qui est lourd et que vous demandez sur le web ou le mobile est fait par votre ordinateur, gratuitement et avec sa puissance : modèles d’IA locaux, utilisation de ses programmes et leur installation. Avec plusieurs ordinateurs connectés, chaque partie va à celui qui la finirait le plus vite ; si l’un échoue, le cloud termine.',
      '只需一个开关，你在网页或手机上提出的重活就交给你自己的电脑去做，免费且发挥它的算力：本地 AI 模型、操作它的程序以及安装程序。连接多台电脑时，每个部分交给最快能完成的那台；某台出问题，则由云端接手完成。',
      'एक स्विच से, वेब या फ़ोन पर आप जो भारी काम माँगते हैं वह आपका कंप्यूटर मुफ़्त और अपनी ताक़त से करता है: लोकल AI मॉडल, उसके प्रोग्राम चलाना और उन्हें इंस्टॉल करना। कई कंप्यूटर जुड़े हों तो हर हिस्सा उसे जाता है जो सबसे पहले पूरा करे; कोई चूके तो क्लाउड पूरा करता है।'
    ],
    pasos: [
      ['Para los modelos de IA: abre tu espacio en la app de escritorio, entra en Modelos → Modelos locales y pulsa «Usar los modelos de este ordenador». kywai te recomienda el mejor para ese equipo.', 'For AI models: open your space in the desktop app, go to Models → Local models and press “Use this computer’s models”. kywai recommends the best one for that computer.', 'Para os modelos de IA: abra seu espaço no app de desktop, entre em Modelos → Modelos locais e clique em «Usar os modelos deste computador». O kywai recomenda o melhor para esse computador.', 'Pour les modèles d’IA : ouvrez votre espace dans l’application de bureau, allez dans Modèles → Modèles locaux et cliquez sur « Utiliser les modèles de cet ordinateur ». kywai recommande le meilleur pour cet ordinateur.', '使用 AI 模型：在桌面应用中打开你的空间，进入“模型 → 本地模型”，点击“使用这台电脑的模型”。kywai 会推荐最适合这台电脑的模型。', 'AI मॉडल के लिए: डेस्कटॉप ऐप में अपनी जगह खोलें, मॉडल → लोकल मॉडल में जाएँ और «इस कंप्यूटर के मॉडल इस्तेमाल करें» दबाएँ। kywai उस कंप्यूटर के लिए सबसे अच्छा मॉडल सुझाता है।'],
      ['En la app anterior (1.x), además: enciende «Conectar kywai cloud con este PC» en ⚙ → Ajustes → Este PC; con «Elegir qué hace» dejas solo lo que quieras prestar.', 'In the previous app (1.x), also: switch on “Connect kywai cloud to this PC” in ⚙ → Settings → This PC; with “Choose what it does” you keep only what you want to lend.', 'No app anterior (1.x), também: ligue «Conectar o kywai cloud a este PC» em ⚙ → Configurações → Este PC; com «Escolher o que faz» você deixa só o que quiser emprestar.', 'Dans l’application précédente (1.x), en plus : activez « Connecter kywai cloud à ce PC » dans ⚙ → Réglages → Ce PC ; avec « Choisir ce qu’il fait » vous ne gardez que ce que vous voulez prêter.', '在旧版应用（1.x）中，还可在 ⚙ → 设置 → 这台电脑 开启“让 kywai cloud 连接这台电脑”；用“选择要做什么”只保留你愿意出借的部分。', 'पिछले ऐप (1.x) में साथ ही: ⚙ → सेटिंग्स → यह PC में «kywai cloud को इस PC से जोड़ें» चालू करें; «चुनें क्या करे» से सिर्फ़ वही रखें जो उधार देना चाहते हैं।'],
      ['Escribe /equipos para ver qué equipos hay y cuánto tardan, y /instalar programa para instalar Blender, Krita, Audacity u otros desde el chat.', 'Type /equipos to see which computers there are and how long they take, and /instalar program to install Blender, Krita, Audacity or others from the chat.', 'Digite /equipos para ver quais computadores há e quanto demoram, e /instalar programa para instalar Blender, Krita, Audacity ou outros pelo chat.', 'Tapez /equipos pour voir quels ordinateurs il y a et leur rapidité, et /instalar programme pour installer Blender, Krita, Audacity ou d’autres depuis le chat.', '输入 /equipos 查看有哪些电脑及其耗时；输入 /instalar 程序名，即可在聊天里安装 Blender、Krita、Audacity 等。', '/equipos लिखकर देखें कि कौन-से कंप्यूटर हैं और कितना समय लेते हैं, और /instalar प्रोग्राम से चैट में Blender, Krita, Audacity वगैरह इंस्टॉल करें।']
    ],
    abrir: 'ajustes:pc',
    buscar: 'potencia power gpu modelos locales instalar install equipos devices'
  },
  {
    id: 'cloud',
    grupo: 'pc',
    titulo: ['kywai Cloud: tu espacio siempre encendido', 'kywai Cloud: your always-on space', 'kywai Cloud: seu espaço sempre ligado', 'kywai Cloud : votre espace toujours allumé', 'kywai Cloud：永不关机的专属空间', 'kywai Cloud: आपकी हमेशा चालू जगह'],
    que: [
      'Tu propio kywai en la nube, con tus agentes, tus proyectos y tu equipo trabajando 24 horas aunque cierres el portátil. Entras desde cualquier navegador o desde el móvil, sin instalar nada. Si ya usas kywai en tu equipo, puedes pasar todo a la nube sin perder nada.',
      'Your own kywai in the cloud, with your agents, your projects and your team working 24 hours even if you close your laptop. You sign in from any browser or from your phone, installing nothing. If you already use kywai on your computer, you can move everything to the cloud without losing anything.',
      'Seu próprio kywai na nuvem, com seus agentes, seus projetos e sua equipe trabalhando 24 horas mesmo que você feche o notebook. Você entra por qualquer navegador ou pelo celular, sem instalar nada. Se você já usa o kywai no seu computador, pode levar tudo para a nuvem sem perder nada.',
      'Votre propre kywai dans le cloud, avec vos agents, vos projets et votre équipe qui travaille 24 h/24 même si vous fermez votre portable. Vous vous connectez depuis n’importe quel navigateur ou depuis votre mobile, sans rien installer. Si vous utilisez déjà kywai sur votre ordinateur, vous pouvez tout passer dans le cloud sans rien perdre.',
      '云端属于你自己的 kywai：你的智能体、项目和团队，即使合上笔记本也全天候工作。从任意浏览器或手机登录即可，无需安装。如果你已在自己的电脑上使用 kywai，可以把一切迁到云端，什么都不会丢。',
      'क्लाउड में आपका अपना kywai: आपके एजेंट, प्रोजेक्ट और टीम, लैपटॉप बंद करने पर भी 24 घंटे काम करते हैं। किसी भी ब्राउज़र या फ़ोन से बिना कुछ इंस्टॉल किए साइन इन करें। अगर आप अपने कंप्यूटर पर kywai चलाते हैं, तो सब कुछ बिना कुछ खोए क्लाउड में ले जा सकते हैं।'
    ],
    pasos: [
      ['Crea tu cuenta en Mi cuenta (cuenta.kywai.app) y elige un plan; tu espacio se prepara solo.', 'Create your account in My account (cuenta.kywai.app) and choose a plan; your space sets itself up.', 'Crie sua conta em Minha conta (cuenta.kywai.app) e escolha um plano; seu espaço se prepara sozinho.', 'Créez votre compte dans Mon compte (cuenta.kywai.app) et choisissez un forfait ; votre espace se prépare tout seul.', '在“我的账户”（cuenta.kywai.app）创建账户并选择套餐；你的空间会自动准备好。', 'मेरा खाता (cuenta.kywai.app) में अपना खाता बनाएँ और प्लान चुनें; आपकी जगह अपने आप तैयार हो जाती है।'],
      ['Conecta tus agentes desde «Mis agentes» y abre tu espacio desde cualquier navegador.', 'Connect your agents from “My agents” and open your space from any browser.', 'Conecte seus agentes em «Meus agentes» e abra seu espaço em qualquer navegador.', 'Connectez vos agents depuis « Mes agents » et ouvrez votre espace depuis n’importe quel navigateur.', '在“我的智能体”里连接智能体，然后从任意浏览器打开你的空间。', '«मेरे एजेंट» से अपने एजेंट जोड़ें और किसी भी ब्राउज़र से अपनी जगह खोलें।'],
      ['¿Ya usas kywai en tu equipo? Ábrelo y usa «Pasar a kywai cloud» para llevarte tus proyectos, chats, agentes y ajustes.', 'Already use kywai on your computer? Open it and use “Move to kywai cloud” to take your projects, chats, agents and settings.', 'Já usa o kywai no seu computador? Abra-o e use «Passar para o kywai cloud» para levar seus projetos, chats, agentes e configurações.', 'Vous utilisez déjà kywai sur votre ordinateur ? Ouvrez-le et utilisez « Passer à kywai cloud » pour emporter vos projets, discussions, agents et réglages.', '已经在自己电脑上使用 kywai？打开它并使用“迁移到 kywai cloud”，带走你的项目、聊天、智能体和设置。', 'अपने कंप्यूटर पर पहले से kywai चलाते हैं? उसे खोलें और «kywai cloud पर जाएँ» से अपने प्रोजेक्ट, चैट, एजेंट और सेटिंग्स साथ ले जाएँ।']
    ],
    nota: [
      'El espacio de un usuario nunca se reinicia ni se actualiza sin su aprobación.',
      'A user’s space is never restarted or updated without their approval.',
      'O espaço de um usuário nunca é reiniciado nem atualizado sem a aprovação dele.',
      'L’espace d’un utilisateur n’est jamais redémarré ni mis à jour sans son accord.',
      '未经用户本人批准，其空间绝不会被重启或更新。',
      'किसी उपयोगकर्ता की जगह उसकी मंज़ूरी के बिना कभी रीस्टार्ट या अपडेट नहीं होती।'
    ],
    buscar: 'cloud nube cuenta account plan 24 horas hosting servidor server migrar migrate'
  },

  // ───────────────────────────── Amigos y trabajo en conjunto
  {
    id: 'amigos',
    grupo: 'amigos',
    titulo: ['Colaboradores: chats y archivos', 'Collaborators: chats and files', 'Colaboradores: chats e arquivos', 'Collaborateurs : discussions et fichiers', '好友：聊天与文件', 'सहयोगी: चैट और फ़ाइलें'],
    que: [
      'Cada cuenta tiene un ID de kywai de 8 caracteres. Con él tus colaboradores te añaden, tú aceptas, y os escribís y os pasáis archivos de hasta 100 MB dentro de kywai. Un número rojo en el botón Colaboradores y un sonido propio avisan de lo nuevo.',
      'Every account has an 8-character kywai ID. With it your collaborators add you, you accept, and you message each other and send files up to 100 MB inside kywai. A red number on the Collaborators button and a sound of its own let you know about new things.',
      'Cada conta tem um ID do kywai de 8 caracteres. Com ele seus colaboradores adicionam você, você aceita, e vocês trocam mensagens e arquivos de até 100 MB dentro do kywai. Um número vermelho no botão Colaboradores e um som próprio avisam das novidades.',
      'Chaque compte a un ID kywai de 8 caractères. Avec lui, vos collaborateurs vous ajoutent, vous acceptez, et vous vous écrivez et échangez des fichiers jusqu’à 100 Mo dans kywai. Un nombre rouge sur le bouton Collaborateurs et un son dédié signalent les nouveautés.',
      '每个账户都有一个 8 位字符的 kywai ID。协作者用它添加你，你接受后，就能在 kywai 内互发消息和最大 100 MB 的文件。“协作者”按钮上的红色数字和专属提示音会提醒你有新动态。',
      'हर खाते का 8 अक्षरों का kywai ID होता है। उससे सहयोगी आपको जोड़ते हैं, आप स्वीकार करते हैं, और फिर kywai के भीतर संदेश और 100 MB तक की फ़ाइलें भेजते हैं। «सहयोगी» बटन पर लाल संख्या और अपनी आवाज़ नई बातों की सूचना देती है।'
    ],
    pasos: [
      ['Pulsa «Colaboradores» en la barra lateral (o Mi cuenta → Colaboradores): se abre en el panel de la derecha, junto al 3D. Abre su menú «⋯» y arriba está tu ID: púlsalo para copiarlo.', 'Click “Collaborators” in the sidebar (or My account → Collaborators): it opens in the right-hand panel, next to the 3D space. Open its “⋯” menu and your ID is at the top: click it to copy.', 'Clique em «Colaboradores» na barra lateral (ou Minha conta → Colaboradores): abre no painel da direita, junto ao 3D. Abra o menu «⋯» e seu ID está no alto: clique para copiá-lo.', 'Cliquez sur « Collaborateurs » dans la barre latérale (ou Mon compte → Collaborateurs) : il s’ouvre dans le panneau de droite, à côté de la 3D. Ouvrez son menu « ⋯ » et votre ID est en haut : cliquez dessus pour le copier.', '点击侧边栏的“协作者”（或“我的账户 → 协作者”）：它会在右侧面板（3D 旁边）打开。打开它的“⋯”菜单，你的 ID 就在最上方，点击即可复制。', 'साइडबार में «सहयोगी» दबाएँ (या मेरा खाता → सहयोगी): यह दाईं ओर के पैनल में, 3D के पास खुलता है। उसका «⋯» मेनू खोलें, आपका ID सबसे ऊपर है: कॉपी करने के लिए उस पर क्लिक करें।'],
      ['Escribe el ID de tu colaborador para añadirlo; cuando acepte, pulsa su nombre para abrir la conversación.', 'Type your collaborator’s ID to add them; once they accept, click their name to open the conversation.', 'Digite o ID do seu colaborador para adicioná-lo; quando ele aceitar, clique no nome dele para abrir a conversa.', 'Saisissez l’ID de votre collaborateur pour l’ajouter ; quand il accepte, cliquez sur son nom pour ouvrir la conversation.', '输入协作者的 ID 来添加；对方接受后，点击其名字即可打开对话。', 'सहयोगी को जोड़ने के लिए उसका ID लिखें; जब वह स्वीकार कर ले तो बातचीत खोलने के लिए उसके नाम पर क्लिक करें।'],
      ['Con el clip adjuntas un archivo (o lo pegas); se descarga con un clic y se guarda 30 días.', 'With the paperclip you attach a file (or paste it); it downloads with one click and is kept for 30 days.', 'Com o clipe você anexa um arquivo (ou cola); ele baixa com um clique e fica salvo por 30 dias.', 'Avec le trombone, vous joignez un fichier (ou le collez) ; il se télécharge en un clic et est conservé 30 jours.', '用回形针附加文件（或直接粘贴）；一键下载，文件保留 30 天。', 'क्लिप से फ़ाइल जोड़ें (या चिपकाएँ); एक क्लिक में डाउनलोड होती है और 30 दिन तक रखी जाती है।'],
      ['Con el micrófono del cuadro de escribir mandas una nota de voz; y con el teléfono de arriba a la derecha de la conversación llamas por voz a tu colaborador (le suena una tarjeta con Contestar y Rechazar y tú sigues trabajando). En «Chats» pulsa «Nuevo grupo» para escribir a varios colaboradores a la vez (hasta 20 personas, solo texto). Quien lo crea lo administra: añade y quita colaboradores suyos y le cambia el nombre; cualquiera puede salir. Los miembros ven el nombre y el ID de los demás.', 'With the microphone in the message box you send a voice note; and with the phone at the top right of the conversation you call your collaborator by voice (a card with Answer and Decline rings for them, and you can keep working). In “Chats” click “New group” to write to several collaborators at once (up to 20 people, text only). Whoever creates it manages it: they add and remove their collaborators and rename it; anyone can leave. Members can see each other’s name and ID.', 'Com o microfone da caixa de texto você envia uma nota de voz; e com o telefone no canto superior direito da conversa você liga por voz para seu colaborador (toca um cartão com Atender e Recusar para ele, e você continua trabalhando). Em «Chats» clique em «Novo grupo» para escrever a vários colaboradores ao mesmo tempo (até 20 pessoas, somente texto). Quem cria o grupo o administra: adiciona e remove colaboradores seus e muda o nome; qualquer um pode sair. Os membros veem o nome e o ID uns dos outros.', 'Avec le micro de la zone de texte, vous envoyez un message vocal ; et avec le téléphone en haut à droite de la conversation, vous appelez votre collaborateur par la voix (une carte avec Répondre et Refuser sonne chez lui, et vous continuez à travailler). Dans « Discussions », cliquez sur « Nouveau groupe » pour écrire à plusieurs collaborateurs à la fois (jusqu’à 20 personnes, texte uniquement). Celui qui le crée l’administre : il ajoute et retire ses collaborateurs et le renomme ; chacun peut le quitter. Les membres voient le nom et l’ID des autres.', '用输入框里的麦克风发送语音留言；用对话右上角的电话图标给协作者打语音电话（对方会收到带“接听”和“拒绝”的来电卡片，你可以继续工作）。 在“聊天”里点“新建群组”，可同时给多位协作者发消息（最多 20 人，仅文字）。创建者即管理员：可添加或移除自己的协作者并改名；任何人都能退出。成员之间能看到彼此的名称和 ID。', 'संदेश बॉक्स के माइक्रोफ़ोन से वॉइस नोट भेजें; और बातचीत के ऊपर दाईं ओर के फ़ोन से सहयोगी को वॉइस कॉल करें (उसे «उत्तर दें» और «अस्वीकार करें» वाला कार्ड बजता है, और आप काम करते रह सकते हैं)। «चैट» में «नया समूह» दबाकर कई सहयोगियों को एक साथ लिखें (अधिकतम 20 लोग, केवल टेक्स्ट)। जो इसे बनाता है वही व्यवस्थापक है: वह अपने सहयोगियों को जोड़ता-हटाता है और नाम बदलता है; कोई भी इसे छोड़ सकता है। सदस्य एक-दूसरे का नाम और ID देख सकते हैं।']
    ],
    solo: 'nube',
    abrir: 'amigos',
    buscar: 'amigos friends chat mensajes messages id solicitud archivos files colaboradores collaborators'
  },
  {
    id: 'compartir',
    grupo: 'amigos',
    titulo: ['Compartir proyectos y trabajar en conjunto', 'Share projects and work together', 'Compartilhar projetos e trabalhar em conjunto', 'Partager des projets et travailler ensemble', '共享项目，协同工作', 'प्रोजेक्ट साझा करें और साथ काम करें'],
    que: [
      'Comparte un proyecto con un colaborador: cada uno tiene su copia y se sincronizan solas cada pocos segundos, así que cada uno trabaja aunque el otro esté apagado. Cada tarea corre en el espacio de quien la lanza, con sus agentes y sus créditos: nadie gasta la suscripción del otro.',
      'Share a project with a collaborator: each of you has a copy and they sync by themselves every few seconds, so each one works even if the other is offline. Each task runs in the space of whoever launches it, with their agents and credits: nobody spends the other’s subscription.',
      'Compartilhe um projeto com um colaborador: cada um tem sua cópia e elas se sincronizam sozinhas a cada poucos segundos, então cada um trabalha mesmo que o outro esteja desligado. Cada tarefa roda no espaço de quem a lança, com seus agentes e créditos: ninguém gasta a assinatura do outro.',
      'Partagez un projet avec un collaborateur : chacun a sa copie et elles se synchronisent seules toutes les quelques secondes, donc chacun travaille même si l’autre est éteint. Chaque tâche s’exécute dans l’espace de celui qui la lance, avec ses agents et ses crédits : personne ne dépense l’abonnement de l’autre.',
      '把项目分享给朋友：双方各有一份副本，每隔几秒自动同步，所以即使对方没开机，你也能继续工作。每个任务都在发起者自己的空间里运行，用他自己的智能体和额度：谁也不会消耗对方的订阅。',
      'किसी सहयोगी के साथ प्रोजेक्ट साझा करें: दोनों के पास अपनी प्रति होती है जो कुछ सेकंड में अपने आप सिंक होती है, इसलिए दूसरा बंद भी हो तो आप काम करते रहें। हर काम उसी की जगह में चलता है जो उसे शुरू करे, उसके एजेंट और क्रेडिट से: कोई दूसरे की सदस्यता खर्च नहीं करता।'
    ],
    pasos: [
      ['Clic derecho (o ⋯) en el proyecto → «Compartir con un colaborador…». Marca a quién y el permiso: Colaborar o Solo ver.', 'Right-click (or ⋯) the project → “Share with a collaborator…”. Tick who and the permission: Collaborate or View only.', 'Botão direito (ou ⋯) no projeto → «Compartilhar com um colaborador…». Marque quem e a permissão: Colaborar ou Somente ver.', 'Clic droit (ou ⋯) sur le projet → « Partager avec un collaborateur… ». Cochez qui et la permission : Collaborer ou Lecture seule.', '右键（或 ⋯）项目 → “分享给协作者…”。勾选对象和权限：协作或仅查看。', 'प्रोजेक्ट पर राइट-क्लिक (या ⋯) → «सहयोगी से साझा करें…»। किसे और कौन-सी अनुमति: सहयोग या सिर्फ़ देखना, चुनें।'],
      ['Elige quién lanza tareas: «Con mi aprobación» (lo que escribe tu colaborador te llega con sus botones Lanzar / No lanzar) o «Cualquier colaborador».', 'Choose who launches tasks: “With my approval” (what your collaborator writes reaches you with Launch / Don’t launch buttons) or “Any collaborator”.', 'Escolha quem lança tarefas: «Com minha aprovação» (o que seu colaborador escreve chega a você com os botões Lançar / Não lançar) ou «Qualquer colaborador».', 'Choisissez qui lance les tâches : « Avec mon accord » (ce que votre collaborateur écrit vous arrive avec les boutons Lancer / Ne pas lancer) ou « N’importe quel collaborateur ».', '选择谁可以发起任务：“经我批准”（朋友写的内容会连同“发起/不发起”按钮送到你这里）或“任何协作者”。', 'चुनें कि काम कौन शुरू करे: «मेरी मंज़ूरी से» (सहयोगी का लिखा आप तक «चलाएँ / न चलाएँ» बटनों के साथ आता है) या «कोई भी सहयोगी»।'],
      ['Tu colaborador ve la invitación en Colaboradores → «Te invitan a un proyecto». Si los dos cambian el mismo archivo, nada se pisa: cada uno conserva el suyo y recibe el del otro al lado.', 'Your collaborator sees the invitation in Collaborators → “You are invited to a project”. If you both change the same file, nothing is overwritten: each keeps theirs and receives the other’s next to it.', 'Seu colaborador vê o convite em Colaboradores → «Convidam você para um projeto». Se os dois mudarem o mesmo arquivo, nada é sobrescrito: cada um mantém o seu e recebe o do outro ao lado.', 'Votre collaborateur voit l’invitation dans Collaborateurs → « On vous invite à un projet ». Si vous modifiez tous deux le même fichier, rien n’est écrasé : chacun garde le sien et reçoit celui de l’autre à côté.', '协作者会在“协作者 → 邀请你加入项目”中看到邀请。若两人同时改了同一个文件，不会互相覆盖：各自保留自己的，并在旁边收到对方的版本。', 'आपका सहयोगी निमंत्रण «सहयोगी → आपको प्रोजेक्ट में बुलाया गया है» में देखता है। दोनों एक ही फ़ाइल बदलें तो कुछ दबता नहीं: हर कोई अपनी रखता है और दूसरे की प्रति बगल में पाता है।']
    ],
    solo: 'nube',
    abrir: 'amigos',
    buscar: 'compartir share colaborar collaborate proyecto compartido shared project equipo team colaboración'
  },

  // ───────────────────────────── Archivos
  {
    id: 'archivos',
    grupo: 'archivos',
    titulo: ['Abre casi cualquier archivo sin salir de kywai', 'Open almost any file without leaving kywai', 'Abra quase qualquer arquivo sem sair do kywai', 'Ouvrez presque n’importe quel fichier sans quitter kywai', '无需离开 kywai，几乎能打开任何文件', 'kywai छोड़े बिना लगभग कोई भी फ़ाइल खोलें'],
    que: [
      'Los archivos del chat y los que entregan los agentes se abren en un panel al lado, en tu equipo y sin subirlos a ningún sitio: Word, Excel y hojas de cálculo (incluso editables), PowerPoint, LibreOffice, PDF, imágenes, vídeo, audio, Markdown, páginas web, código y modelos 3D. Los ZIP se abren solos y sin riesgos.',
      'Chat files and the ones agents deliver open in a side panel, on your computer and without uploading them anywhere: Word, Excel and spreadsheets (even editable), PowerPoint, LibreOffice, PDF, images, video, audio, Markdown, web pages, code and 3D models. ZIP files open by themselves and safely.',
      'Os arquivos do chat e os que os agentes entregam abrem em um painel ao lado, no seu computador e sem enviá-los a lugar nenhum: Word, Excel e planilhas (até editáveis), PowerPoint, LibreOffice, PDF, imagens, vídeo, áudio, Markdown, páginas web, código e modelos 3D. Os ZIP abrem sozinhos e sem riscos.',
      'Les fichiers du chat et ceux que livrent les agents s’ouvrent dans un panneau latéral, sur votre ordinateur et sans les envoyer nulle part : Word, Excel et tableurs (même modifiables), PowerPoint, LibreOffice, PDF, images, vidéo, audio, Markdown, pages web, code et modèles 3D. Les ZIP s’ouvrent seuls et sans risque.',
      '聊天中的文件和智能体交付的文件会在侧边面板里打开，在你的电脑上完成，不会上传到任何地方：Word、Excel 和各类表格（甚至可编辑）、PowerPoint、LibreOffice、PDF、图片、视频、音频、Markdown、网页、代码和 3D 模型。ZIP 会自动、安全地展开。',
      'चैट की फ़ाइलें और एजेंटों की दी हुई फ़ाइलें बगल के पैनल में खुलती हैं, आपके कंप्यूटर पर और कहीं अपलोड किए बिना: Word, Excel और स्प्रेडशीट (संपादन योग्य भी), PowerPoint, LibreOffice, PDF, तस्वीरें, वीडियो, ऑडियो, Markdown, वेब पेज, कोड और 3D मॉडल। ZIP अपने आप और सुरक्षित रूप से खुल जाती हैं।'
    ],
    pasos: [
      ['Pulsa cualquier archivo del chat o de la pestaña Archivos o Resultados: se abre a la derecha. Las flechas pasan al siguiente.', 'Click any file in the chat or in the Files or Results tab: it opens on the right. The arrows move to the next one.', 'Clique em qualquer arquivo do chat ou da aba Arquivos ou Resultados: ele abre à direita. As setas passam ao próximo.', 'Cliquez sur n’importe quel fichier du chat ou de l’onglet Fichiers ou Résultats : il s’ouvre à droite. Les flèches passent au suivant.', '点击聊天或“文件”“结果”标签页里的任何文件：它会在右侧打开，用方向键切换下一个。', 'चैट या फ़ाइलें/नतीजे टैब की किसी भी फ़ाइल पर क्लिक करें: वह दाईं ओर खुलती है। तीर अगली फ़ाइल पर ले जाते हैं।'],
      ['Arriba tienes cambiar entre la vista y el código, copiar, descargar, ampliar y «Abrir con la aplicación del equipo».', 'At the top you can switch between the view and the code, copy, download, enlarge and “Open with the computer’s app”.', 'No alto você pode alternar entre a visualização e o código, copiar, baixar, ampliar e «Abrir com o aplicativo do computador».', 'En haut, vous pouvez basculer entre l’aperçu et le code, copier, télécharger, agrandir et « Ouvrir avec l’application de l’ordinateur ».', '顶部可在预览与代码之间切换，也能复制、下载、放大，或“用电脑上的应用打开”。', 'ऊपर आप दृश्य और कोड के बीच बदल सकते हैं, कॉपी, डाउनलोड, बड़ा और «कंप्यूटर के ऐप से खोलें» कर सकते हैं।'],
      ['En una hoja de cálculo, «Editar» abre un editor con fórmulas y «Guardar copia» deja el original intacto. Para adjuntar, arrastra archivos al chat; se filtran por tipo (fotos, vídeos, audio, documentos, código).', 'In a spreadsheet, “Edit” opens an editor with formulas and “Save copy” leaves the original intact. To attach, drag files into the chat; they filter by type (photos, videos, audio, documents, code).', 'Em uma planilha, «Editar» abre um editor com fórmulas e «Salvar cópia» deixa o original intacto. Para anexar, arraste arquivos ao chat; eles são filtrados por tipo (fotos, vídeos, áudio, documentos, código).', 'Dans un tableur, « Modifier » ouvre un éditeur avec formules et « Enregistrer une copie » laisse l’original intact. Pour joindre, faites glisser des fichiers dans le chat ; ils se filtrent par type (photos, vidéos, audio, documents, code).', '在表格中，“编辑”会打开带公式的编辑器，“保存副本”不会改动原文件。要附加文件，把它们拖进聊天即可；可按类型筛选（照片、视频、音频、文档、代码）。', 'स्प्रेडशीट में «संपादित करें» सूत्रों वाला एडिटर खोलता है और «प्रति सहेजें» मूल को जस का तस रखता है। जोड़ने के लिए फ़ाइलें चैट में खींचें; उन्हें प्रकार से छाँटा जा सकता है (फ़ोटो, वीडियो, ऑडियो, दस्तावेज़, कोड)।']
    ],
    buscar: 'archivos files word excel powerpoint pdf docx xlsx pptx csv zip vista previa preview adjuntar attach tipos formatos formats'
  },

  // ───────────────────────────── Tu espacio
  {
    id: 'espacio',
    grupo: 'espacio',
    titulo: ['Ver a tu equipo trabajar: espacio 3D y 2D', 'See your team work: 3D and 2D space', 'Ver sua equipe trabalhar: espaço 3D e 2D', 'Voir votre équipe travailler : espace 3D et 2D', '看着团队工作：3D 与 2D 空间', 'अपनी टीम को काम करते देखें: 3D और 2D स्पेस'],
    que: [
      'Cada agente es un personaje con su puesto: lo ves moverse, pensar y trabajar mientras hace la tarea, y la cotorra de kywai te acompaña. El mismo espacio se puede dibujar en 3D o en 2D (gasta mucho menos en ordenadores justos), con personajes de distintos estilos.',
      'Each agent is a character with its own desk: you watch it move, think and work while it does the task, and the kywai parrot keeps you company. The same space can be drawn in 3D or 2D (it uses far less on modest computers), with characters in different styles.',
      'Cada agente é um personagem com seu posto: você o vê se mover, pensar e trabalhar enquanto faz a tarefa, e a cotorra do kywai faz companhia. O mesmo espaço pode ser desenhado em 3D ou 2D (gasta bem menos em computadores modestos), com personagens de vários estilos.',
      'Chaque agent est un personnage avec son poste : vous le voyez bouger, réfléchir et travailler pendant la tâche, et la perruche de kywai vous tient compagnie. Le même espace peut être dessiné en 3D ou en 2D (bien moins gourmand sur les ordinateurs modestes), avec des personnages de styles variés.',
      '每个智能体都是一个有自己工位的角色：任务进行时你能看到它走动、思考和工作，kywai 的鹦鹉也会陪着你。同一个空间可以用 3D 或 2D 呈现（在配置一般的电脑上 2D 省资源得多），角色风格多样。',
      'हर एजेंट अपनी जगह वाला एक किरदार है: काम के दौरान आप उसे चलते, सोचते और काम करते देखते हैं, और kywai का तोता आपका साथ देता है। वही जगह 3D या 2D में दिखाई जा सकती है (मामूली कंप्यूटरों पर 2D बहुत कम खर्च करता है), अलग-अलग शैली के किरदारों के साथ।'
    ],
    pasos: [
      ['Mira el espacio junto al chat; el botón «3D / 2D» lo cambia.', 'Look at the space beside the chat; the “3D / 2D” button switches it.', 'Veja o espaço ao lado do chat; o botão «3D / 2D» o alterna.', 'Regardez l’espace à côté du chat ; le bouton « 3D / 2D » le change.', '聊天旁边就是这个空间；“3D / 2D”按钮可以切换。', 'चैट के बगल में स्पेस देखें; «3D / 2D» बटन उसे बदलता है।'],
      ['Pulsa un agente para ver su ficha y cambiar su aspecto; en Ajustes → Apariencia eliges los personajes y el tema.', 'Click an agent to see its card and change its look; in Settings → Appearance you choose the characters and the theme.', 'Clique em um agente para ver a ficha e mudar o visual; em Configurações → Aparência você escolhe os personagens e o tema.', 'Cliquez sur un agent pour voir sa fiche et changer son apparence ; dans Réglages → Apparence, vous choisissez les personnages et le thème.', '点击某个智能体可查看资料并更换外观；在设置 → 外观里选择角色和主题。', 'किसी एजेंट पर क्लिक करें ताकि उसका कार्ड दिखे और रूप बदल सकें; सेटिंग्स → रूप-रंग में किरदार और थीम चुनें।'],
      ['Si no lo necesitas, ocúltalo: se para y el chat ocupa toda la ventana.', 'If you do not need it, hide it: it stops and the chat takes the whole window.', 'Se não precisar, oculte: ele para e o chat ocupa a janela inteira.', 'Si vous n’en avez pas besoin, masquez-le : il s’arrête et le chat occupe toute la fenêtre.', '不需要时可以隐藏：它会停止，聊天占满整个窗口。', 'ज़रूरत न हो तो छिपा दें: वह रुक जाता है और चैट पूरी विंडो ले लेती है।']
    ],
    buscar: '3d 2d espacio space personajes characters agentes peluches cotorra loro parrot mascota mascot'
  },
  {
    id: 'aspecto',
    grupo: 'espacio',
    titulo: ['Temas, música e idioma', 'Themes, music and language', 'Temas, música e idioma', 'Thèmes, musique et langue', '主题、音乐与语言', 'थीम, संगीत और भाषा'],
    que: [
      'Cambia el aspecto de kywai con decenas de temas (ciudades, mundos, claros y oscuros) y un color de acento, pon música mientras trabaja tu equipo (YouTube, radios y ytm-rs) y usa la app en seis idiomas: español, inglés, portugués, francés, chino e hindi.',
      'Change how kywai looks with dozens of themes (cities, worlds, light and dark) and an accent colour, play music while your team works (YouTube, radio and ytm-rs) and use the app in six languages: Spanish, English, Portuguese, French, Chinese and Hindi.',
      'Mude o visual do kywai com dezenas de temas (cidades, mundos, claros e escuros) e uma cor de destaque, coloque música enquanto sua equipe trabalha (YouTube, rádios e ytm-rs) e use o app em seis idiomas: espanhol, inglês, português, francês, chinês e híndi.',
      'Changez l’apparence de kywai avec des dizaines de thèmes (villes, mondes, clairs et sombres) et une couleur d’accent, mettez de la musique pendant que votre équipe travaille (YouTube, radios et ytm-rs) et utilisez l’application en six langues : espagnol, anglais, portugais, français, chinois et hindi.',
      '用数十种主题（城市、世界、浅色与深色）和强调色改变 kywai 的外观，在团队工作时播放音乐（YouTube、电台和 ytm-rs），并以六种语言使用应用：西班牙语、英语、葡萄牙语、法语、中文和印地语。',
      'दर्जनों थीम (शहर, दुनियाएँ, हल्की और गहरी) और एक एक्सेंट रंग से kywai का रूप बदलें, टीम के काम करते समय संगीत चलाएँ (YouTube, रेडियो और ytm-rs), और ऐप छह भाषाओं में इस्तेमाल करें: स्पेनिश, अंग्रेज़ी, पुर्तगाली, फ़्रेंच, चीनी और हिंदी।'
    ],
    pasos: [
      ['Abre ⚙ → Ajustes → Apariencia para elegir el tema; el idioma está en ⚙ → Ajustes → General (la ventana se recarga para aplicarlo).', 'Open ⚙ → Settings → Appearance to pick the theme; the language is in ⚙ → Settings → General (the window reloads to apply it).', 'Abra ⚙ → Configurações → Aparência para escolher o tema; o idioma fica em ⚙ → Configurações → Geral (a janela recarrega para aplicar).', 'Ouvrez ⚙ → Réglages → Apparence pour choisir le thème ; la langue se trouve dans ⚙ → Réglages → Général (la fenêtre se recharge pour l’appliquer).', '打开 ⚙ → 设置 → 外观选择主题；语言在 ⚙ → 设置 → 通用（窗口会重新加载以生效）。', '⚙ → सेटिंग्स → रूप-रंग खोलकर थीम चुनें; भाषा ⚙ → सेटिंग्स → सामान्य में है (लागू करने के लिए विंडो फिर से लोड होती है)।'],
      ['Para música, pulsa el botón de Música encima del espacio: YouTube, radios o ytm-rs, con luces al ritmo.', 'For music, click the Music button above the space: YouTube, radio or ytm-rs, with lights to the beat.', 'Para música, clique no botão Música acima do espaço: YouTube, rádios ou ytm-rs, com luzes no ritmo.', 'Pour la musique, cliquez sur le bouton Musique au-dessus de l’espace : YouTube, radios ou ytm-rs, avec des lumières au rythme.', '听音乐请点击空间上方的“音乐”按钮：YouTube、电台或 ytm-rs，灯光随节奏闪动。', 'संगीत के लिए स्पेस के ऊपर संगीत बटन दबाएँ: YouTube, रेडियो या ytm-rs, ताल पर चलती रोशनी के साथ।']
    ],
    abrir: 'ajustes:look',
    buscar: 'temas themes idioma language música music color acento accent tema claro oscuro dark light'
  },

  // ───────────────────────────── Cuenta, créditos y copias
  {
    id: 'creditos',
    grupo: 'cuenta',
    titulo: ['Cuotas, uso y créditos kywai', 'Quotas, usage and kywai credits', 'Cotas, uso e créditos kywai', 'Quotas, usage et crédits kywai', '额度、用量与 kywai 积分', 'कोटा, उपयोग और kywai क्रेडिट'],
    que: [
      'Mira cuánta cuota le queda a cada agente, qué consumes y cuánto cuesta cada cosa. Lo que haces con tus propias suscripciones o claves no gasta créditos; los créditos kywai pagan solo los servicios que kywai pone (por ejemplo la voz o los modelos de kywai) sin que tengas que registrarte en cada uno.',
      'See how much quota each agent has left, what you consume and what each thing costs. What you do with your own subscriptions or keys uses no credits; kywai credits only pay for the services kywai provides (for example voice or kywai’s models) without you signing up to each one.',
      'Veja quanta cota resta a cada agente, o que você consome e quanto custa cada coisa. O que você faz com suas próprias assinaturas ou chaves não gasta créditos; os créditos kywai pagam só os serviços que o kywai oferece (por exemplo a voz ou os modelos do kywai) sem você precisar se cadastrar em cada um.',
      'Voyez combien de quota il reste à chaque agent, ce que vous consommez et ce que coûte chaque chose. Ce que vous faites avec vos propres abonnements ou clés ne consomme pas de crédits ; les crédits kywai paient seulement les services que kywai fournit (par exemple la voix ou les modèles de kywai) sans que vous ayez à vous inscrire à chacun.',
      '查看每个智能体还剩多少额度、你用了多少，以及每项服务的费用。使用你自己的订阅或密钥完成的事不消耗积分；kywai 积分只用于 kywai 提供的服务（例如语音或 kywai 的模型），你无需逐个注册。',
      'देखें कि हर एजेंट का कितना कोटा बचा है, आप क्या खर्च करते हैं और हर चीज़ की क्या लागत है। अपनी सदस्यताओं या कुंजियों से जो करते हैं उसमें क्रेडिट नहीं लगते; kywai क्रेडिट सिर्फ़ उन सेवाओं के लिए हैं जो kywai देता है (जैसे आवाज़ या kywai के मॉडल), हर एक में अलग से रजिस्टर किए बिना।'
    ],
    pasos: [
      ['Escribe /uso en el chat, o abre «Uso y coste…» en el menú ⚙, para ver cuotas, consumo y coste.', 'Type /uso in the chat, or open “Usage and cost…” in the ⚙ menu, to see quotas, consumption and cost.', 'Digite /uso no chat, ou abra «Uso e custo…» no menu ⚙, para ver cotas, consumo e custo.', 'Tapez /uso dans le chat, ou ouvrez « Usage et coût… » dans le menu ⚙, pour voir quotas, consommation et coût.', '在聊天里输入 /uso，或打开 ⚙ 菜单中的“用量与费用…”，查看额度、消耗和费用。', 'चैट में /uso लिखें, या ⚙ मेन्यू में «उपयोग और लागत…» खोलें, ताकि कोटा, खपत और लागत दिखे।'],
      ['En kywai Cloud, Mi cuenta → Créditos kywai muestra tu saldo, los precios y los movimientos, y permite recargar (pago único, nunca automático).', 'In kywai Cloud, My account → kywai credits shows your balance, prices and movements, and lets you top up (one-time payment, never automatic).', 'No kywai Cloud, Minha conta → Créditos kywai mostra seu saldo, os preços e as movimentações, e permite recarregar (pagamento único, nunca automático).', 'Dans kywai Cloud, Mon compte → Crédits kywai affiche votre solde, les prix et les mouvements, et permet de recharger (paiement unique, jamais automatique).', '在 kywai Cloud 中，“我的账户 → kywai 积分”会显示余额、价格和明细，并可充值（一次性付款，绝不自动扣费）。', 'kywai Cloud में, मेरा खाता → kywai क्रेडिट आपका बैलेंस, कीमतें और लेन-देन दिखाता है और रिचार्ज करने देता है (एक बार का भुगतान, कभी अपने आप नहीं)।']
    ],
    buscar: 'cuota quota uso usage coste cost créditos credits precio price plan recarga top up dinero money'
  },
  {
    id: 'copia',
    grupo: 'cuenta',
    titulo: ['Copia de seguridad y traer tus chats', 'Backup and bringing your chats', 'Cópia de segurança e trazer seus chats', 'Sauvegarde et import de vos discussions', '备份与导入你的聊天', 'बैकअप और अपनी चैट लाना'],
    que: [
      'Guarda todo lo tuyo (proyectos, chats, memoria, habilidades, rutinas, agentes y ajustes) en un solo archivo y vuelve a cargarlo cuando quieras. Y si vienes de otras apps, trae tus conversaciones de Claude Code, Codex, ChatGPT o Claude.ai sin tocar los originales.',
      'Save everything of yours (projects, chats, memory, skills, routines, agents and settings) in a single file and load it back whenever you like. And if you come from other apps, bring your conversations from Claude Code, Codex, ChatGPT or Claude.ai without touching the originals.',
      'Salve tudo o que é seu (projetos, chats, memória, habilidades, rotinas, agentes e configurações) em um único arquivo e carregue de volta quando quiser. E se você vem de outros apps, traga suas conversas do Claude Code, Codex, ChatGPT ou Claude.ai sem mexer nos originais.',
      'Enregistrez tout ce qui est à vous (projets, discussions, mémoire, compétences, routines, agents et réglages) dans un seul fichier et rechargez-le quand vous voulez. Et si vous venez d’autres applications, importez vos conversations de Claude Code, Codex, ChatGPT ou Claude.ai sans toucher aux originaux.',
      '把你的一切（项目、聊天、记忆、技能、例行任务、智能体和设置）保存进一个文件，随时可以重新载入。如果你是从别的应用转来，还可以导入 Claude Code、Codex、ChatGPT 或 Claude.ai 的对话，而不会改动原件。',
      'अपना सब कुछ (प्रोजेक्ट, चैट, याददाश्त, कौशल, रूटीन, एजेंट और सेटिंग्स) एक ही फ़ाइल में सहेजें और जब चाहें वापस लोड करें। और अगर आप दूसरे ऐप से आए हैं, तो Claude Code, Codex, ChatGPT या Claude.ai की बातचीत मूल को छुए बिना ले आएँ।'
    ],
    pasos: [
      ['⚙ → Ajustes → General → «Tus datos» → «Copia de seguridad»: «Guardar copia…» crea un archivo .kywai y «Cargar copia…» lo restaura.', '⚙ → Settings → General → “Your data” → “Backup”: “Save copy…” creates a .kywai file and “Load copy…” restores it.', '⚙ → Configurações → Geral → «Seus dados» → «Cópia de segurança»: «Salvar cópia…» cria um arquivo .kywai e «Carregar cópia…» o restaura.', '⚙ → Réglages → Général → « Vos données » → « Sauvegarde » : « Enregistrer une copie… » crée un fichier .kywai et « Charger une copie… » le restaure.', '⚙ → 设置 → 通用 →“你的数据”→“备份”：“保存备份…”会生成 .kywai 文件，“载入备份…”则恢复它。', '⚙ → सेटिंग्स → सामान्य → «आपका डेटा» → «बैकअप»: «प्रति सहेजें…» .kywai फ़ाइल बनाता है और «प्रति लोड करें…» उसे वापस लाता है।'],
      ['Para traer chats de otras apps: ⚙ → «Importar de otras apps…». Volver a importar no duplica lo ya traído.', 'To bring chats from other apps: ⚙ → “Import from other apps…”. Importing again does not duplicate what was already brought.', 'Para trazer chats de outros apps: ⚙ → «Importar de outros apps…». Importar de novo não duplica o que já veio.', 'Pour importer des discussions d’autres applications : ⚙ → « Importer depuis d’autres applications… ». Réimporter ne duplique pas ce qui a déjà été importé.', '要导入其他应用的聊天：⚙ → “从其他应用导入…”。重复导入不会产生重复内容。', 'दूसरे ऐप की चैट लाने के लिए: ⚙ → «दूसरे ऐप से आयात करें…»। दोबारा आयात करने पर जो आ चुका है वह दोहराया नहीं जाता।']
    ],
    abrir: 'ajustes:general',
    buscar: 'copia seguridad backup importar import restaurar restore exportar export datos data'
  }
]

// ───────────────────────────── Órdenes «/»: en qué grupo sale cada una en la pestaña «Órdenes «/»»
export interface OrdenesGrupo {
  id: string
  titulo: Tr
  /** Nombres de BUILTIN_COMMANDS (chatCommands.ts), en el orden en que se enseñan. */
  nombres: readonly string[]
}

export const ORDENES_GRUPOS: readonly OrdenesGrupo[] = [
  {
    id: 'crear',
    titulo: ['Diseño, juegos y piezas', 'Design, games and parts', 'Design, jogos e peças', 'Design, jeux et pièces', '设计、游戏与零件', 'डिज़ाइन, गेम और पुर्ज़े'],
    nombres: ['diseno', 'presentacion', 'juego', 'sprite', 'imprimir3d', 'manual', 'extension', 'aprende']
  },
  {
    id: 'codigo',
    titulo: ['Código, seguridad y web', 'Code, security and web', 'Código, segurança e web', 'Code, sécurité et web', '代码、安全与网站', 'कोड, सुरक्षा और वेब'],
    nombres: ['arreglar', 'seguridad', 'acelerar', 'ordenar-app', 'explorar', 'plan', 'meta', 'consejo', 'vigilar']
  },
  {
    id: 'kywai',
    titulo: ['Tu equipo y tu kywai', 'Your team and your kywai', 'Sua equipe e seu kywai', 'Votre équipe et votre kywai', '你的团队与你的 kywai', 'आपकी टीम और आपका kywai'],
    nombres: ['rutina', 'directo', 'recuerda', 'secreto', 'permisos', 'paquete', 'probar', 'puedo', 'equipos', 'instalar', 'guardar-habilidad', 'repasar-habilidades', 'exportar-entrenamiento', 'model', 'uso', 'nuevo']
  }
]

// ───────────────────────────── Por qué kywai
export interface AyudaVentaja {
  id: string
  titulo: Tr
  texto: Tr
}

/**
 * Las ventajas de kywai. Solo entra lo que existe hoy y se puede comprobar en la propia app; nada de «mejor que» ni de
 * lo que no hemos medido. Si dudas de una frase, no la pongas.
 */
export const AYUDA_VENTAJAS: readonly AyudaVentaja[] = [
  {
    id: 'equipo',
    titulo: ['Un equipo de agentes, no uno solo', 'A team of agents, not just one', 'Uma equipe de agentes, não um só', 'Une équipe d’agents, pas un seul', '一支智能体团队，而不是单打独斗', 'एक एजेंट नहीं, एजेंटों की टीम'],
    texto: [
      'Claude, Codex, Gemini, modelos locales y decenas más trabajan juntos en el mismo chat. Hermes reparte cada tarea al que mejor le sale, y otro agente de otra familia la revisa antes de dártela.',
      'Claude, Codex, Gemini, local models and dozens more work together in the same chat. Hermes gives each task to whoever does it best, and another agent from a different family reviews it before it reaches you.',
      'Claude, Codex, Gemini, modelos locais e dezenas de outros trabalham juntos no mesmo chat. O Hermes passa cada tarefa a quem faz melhor, e outro agente de outra família a revisa antes de chegar a você.',
      'Claude, Codex, Gemini, des modèles locaux et des dizaines d’autres travaillent ensemble dans la même discussion. Hermes confie chaque tâche à celui qui la réussit le mieux, et un autre agent d’une autre famille la relit avant qu’elle ne vous parvienne.',
      'Claude、Codex、Gemini、本地模型以及数十种其他智能体在同一个聊天里协同工作。Hermes 把每个任务交给最擅长的那个，另一个不同系列的智能体会在交付前复核。',
      'Claude, Codex, Gemini, लोकल मॉडल और दर्जनों दूसरे एक ही चैट में साथ काम करते हैं। Hermes हर काम उसे देता है जो उसे सबसे अच्छा करता है, और आपके पास पहुँचने से पहले दूसरे परिवार का एक एजेंट उसे जाँचता है।'
    ]
  },
  {
    id: 'tuyo',
    titulo: ['Tus suscripciones, tus claves, tus archivos', 'Your subscriptions, your keys, your files', 'Suas assinaturas, suas chaves, seus arquivos', 'Vos abonnements, vos clés, vos fichiers', '你的订阅、你的密钥、你的文件', 'आपकी सदस्यताएँ, आपकी कुंजियाँ, आपकी फ़ाइलें'],
    texto: [
      'Cada agente se ejecuta con su programa oficial y con tu propia sesión, sin pasar por intermediarios. Tus claves se guardan cifradas y los agentes usan los secretos sin verlos. Tus proyectos están en tu equipo o en tu propio espacio.',
      'Each agent runs with its official program and with your own session, with no middlemen. Your keys are stored encrypted and agents use secrets without seeing them. Your projects live on your computer or in your own space.',
      'Cada agente roda com o programa oficial e com a sua própria sessão, sem intermediários. Suas chaves ficam criptografadas e os agentes usam os segredos sem vê-los. Seus projetos ficam no seu computador ou no seu próprio espaço.',
      'Chaque agent s’exécute avec son programme officiel et avec votre propre session, sans intermédiaire. Vos clés sont stockées chiffrées et les agents utilisent les secrets sans les voir. Vos projets sont sur votre ordinateur ou dans votre propre espace.',
      '每个智能体都用它的官方程序和你自己的登录会话运行，没有中间商。你的密钥加密存储，智能体使用密钥却看不到内容。你的项目保存在你的电脑或你自己的空间里。',
      'हर एजेंट अपने आधिकारिक प्रोग्राम और आपकी अपनी सेशन से चलता है, बिना बिचौलियों के। आपकी कुंजियाँ एन्क्रिप्ट करके रखी जाती हैं और एजेंट सीक्रेट देखे बिना इस्तेमाल करते हैं। आपके प्रोजेक्ट आपके कंप्यूटर या आपकी अपनी जगह में रहते हैं।'
    ]
  },
  {
    id: 'gratis',
    titulo: ['Puedes trabajar sin pagar', 'You can work without paying', 'Você pode trabalhar sem pagar', 'Vous pouvez travailler sans payer', '也可以免费使用', 'बिना पैसे दिए भी काम कर सकते हैं'],
    texto: [
      'Modelos locales gratis (Ollama, LM Studio), dictado con Whisper y voces para leer en tu propio equipo. Lo pesado, sin internet y sin que tu audio salga de tu equipo.',
      'Free local models (Ollama, LM Studio), dictation with Whisper and reading voices on your own computer. The heavy lifting without internet and without your audio leaving your computer.',
      'Modelos locais grátis (Ollama, LM Studio), ditado com Whisper e vozes de leitura no seu próprio computador. O pesado sem internet e sem seu áudio sair do computador.',
      'Modèles locaux gratuits (Ollama, LM Studio), dictée avec Whisper et voix de lecture sur votre propre ordinateur. Le plus lourd sans internet et sans que votre audio quitte votre ordinateur.',
      '免费的本地模型（Ollama、LM Studio）、在自己电脑上运行的 Whisper 听写和朗读语音。重活无需联网，你的音频也不会离开电脑。',
      'मुफ़्त लोकल मॉडल (Ollama, LM Studio), आपके अपने कंप्यूटर पर Whisper से बोलकर लिखना और पढ़कर सुनाने वाली आवाज़ें। भारी काम बिना इंटरनेट के और आपका ऑडियो आपके कंप्यूटर से बाहर गए बिना।'
    ]
  },
  {
    id: 'pc',
    titulo: ['Tu ordenador, incluso desde la nube', 'Your computer, even from the cloud', 'Seu computador, até pela nuvem', 'Votre ordinateur, même depuis le cloud', '你的电脑，云端也能用', 'आपका कंप्यूटर, क्लाउड से भी'],
    texto: [
      'Los agentes ven tus ventanas y manejan tus programas con tu permiso, y desde kywai Cloud pueden hacerlo en tu PC a través de la app de escritorio, con un botón de «Parar» siempre a mano.',
      'Agents see your windows and operate your programs with your permission, and from kywai Cloud they can do it on your PC through the desktop app, with a “Stop” button always at hand.',
      'Os agentes veem suas janelas e operam seus programas com a sua permissão, e pelo kywai Cloud podem fazer isso no seu PC por meio do app de desktop, com um botão «Parar» sempre à mão.',
      'Les agents voient vos fenêtres et pilotent vos programmes avec votre permission, et depuis kywai Cloud ils peuvent le faire sur votre PC via l’application de bureau, avec un bouton « Arrêter » toujours à portée.',
      '智能体在你许可的前提下查看窗口并操作程序；在 kywai Cloud 中，还能通过桌面应用在你的电脑上完成这些操作，“停止”按钮始终触手可及。',
      'एजेंट आपकी अनुमति से आपकी विंडो देखते और प्रोग्राम चलाते हैं, और kywai Cloud से डेस्कटॉप ऐप के ज़रिए आपके PC पर भी ऐसा कर सकते हैं, «रोकें» बटन हमेशा हाथ में रहता है।'
    ]
  },
  {
    id: 'donde',
    titulo: ['Háblale y escríbele desde donde estés', 'Talk and write to it from anywhere', 'Fale e escreva de onde estiver', 'Parlez-lui et écrivez-lui d’où vous voulez', '随时随地与它交流', 'जहाँ भी हों, बोलें और लिखें'],
    texto: [
      'Voz en tiempo real que maneja todo kywai, lector de respuestas, Telegram, WhatsApp, Slack y Teams, la app Órbita en el móvil y el navegador. Es el mismo equipo y los mismos proyectos en todos.',
      'Real-time voice that operates all of kywai, an answer reader, Telegram, WhatsApp, Slack and Teams, the Órbita app on your phone, and the browser. It is the same team and the same projects everywhere.',
      'Voz em tempo real que opera todo o kywai, leitor de respostas, Telegram, WhatsApp, Slack e Teams, o app Órbita no celular e o navegador. É a mesma equipe e os mesmos projetos em todos.',
      'Voix en temps réel qui pilote tout kywai, lecteur de réponses, Telegram, WhatsApp, Slack et Teams, l’application Órbita sur mobile et le navigateur. C’est la même équipe et les mêmes projets partout.',
      '能操作整个 kywai 的实时语音、回复朗读、Telegram、WhatsApp、Slack 和 Teams、手机上的 Órbita 应用以及浏览器。无论哪种方式，都是同一个团队、同样的项目。',
      'पूरे kywai को चलाने वाली रीयल-टाइम आवाज़, जवाब पढ़ने वाला लेखक, Telegram, WhatsApp, Slack और Teams, फ़ोन पर Órbita ऐप और ब्राउज़र। हर जगह वही टीम और वही प्रोजेक्ट हैं।'
    ]
  },
  {
    id: 'mas',
    titulo: ['Mucho más que código', 'Much more than code', 'Muito mais que código', 'Bien plus que du code', '远不止代码', 'कोड से कहीं ज़्यादा'],
    texto: [
      'Con una orden «/»: arreglar fallos, auditorías de seguridad, presentaciones de PowerPoint, diseños, juegos, pixel art y piezas para imprimir en 3D. Y abres Word, Excel, PowerPoint y PDF sin salir de kywai.',
      'With a “/” command: bug fixes, security audits, PowerPoint presentations, designs, games, pixel art and parts to 3D-print. And you open Word, Excel, PowerPoint and PDF without leaving kywai.',
      'Com um comando «/»: corrigir falhas, auditorias de segurança, apresentações de PowerPoint, designs, jogos, pixel art e peças para imprimir em 3D. E você abre Word, Excel, PowerPoint e PDF sem sair do kywai.',
      'Avec une commande « / » : corriger des bugs, audits de sécurité, présentations PowerPoint, designs, jeux, pixel art et pièces à imprimer en 3D. Et vous ouvrez Word, Excel, PowerPoint et PDF sans quitter kywai.',
      '一条“/”命令就能做：修复故障、安全审计、PowerPoint 演示文稿、设计、游戏、像素画和可 3D 打印的零件。你还能在 kywai 里直接打开 Word、Excel、PowerPoint 和 PDF。',
      'एक «/» कमांड से: गड़बड़ियाँ ठीक करना, सुरक्षा ऑडिट, PowerPoint प्रेज़ेंटेशन, डिज़ाइन, गेम, पिक्सेल आर्ट और 3D प्रिंट के पुर्ज़े। और Word, Excel, PowerPoint व PDF kywai छोड़े बिना खोलें।'
    ]
  },
  {
    id: 'honesto',
    titulo: ['Honesto con lo que entrega', 'Honest about what it delivers', 'Honesto com o que entrega', 'Honnête sur ce qu’il livre', '如实交付', 'जो देता है उसमें ईमानदार'],
    texto: [
      'Otro agente revisa cada trabajo, kywai contrasta lo que se dice entregado con lo que hay en el disco, y si algo sigue en marcha lo dice en vez de dar un «listo» adelantado. Apruebas los planes, ves los cambios y los deshaces.',
      'Another agent reviews each job, kywai compares what is said to be delivered with what is on disk, and if something is still running it says so instead of a premature “done”. You approve plans, see changes and undo them.',
      'Outro agente revisa cada trabalho, o kywai compara o que se diz entregue com o que está no disco, e se algo ainda está em andamento ele avisa em vez de um «pronto» antecipado. Você aprova planos, vê as mudanças e as desfaz.',
      'Un autre agent relit chaque travail, kywai compare ce qui est dit livré avec ce qui est sur le disque, et si quelque chose est encore en cours, il le dit au lieu d’un « terminé » prématuré. Vous validez les plans, voyez les changements et les annulez.',
      '另一个智能体会复核每项工作，kywai 会把声称交付的内容与磁盘上实际存在的文件对照；如果还在进行，它会如实说明，而不是提前说“完成”。你可以批准计划、查看改动并撤销它们。',
      'दूसरा एजेंट हर काम की जाँच करता है, kywai बताए गए काम को डिस्क पर मौजूद चीज़ों से मिलाता है, और कुछ चल रहा हो तो समय से पहले «हो गया» की जगह वही बताता है। आप योजनाएँ मंज़ूर करते हैं, बदलाव देखते हैं और उन्हें पूर्ववत करते हैं।'
    ]
  },
  {
    id: 'juntos',
    titulo: ['Todo a la vez, y con otras personas', 'Everything at once, and with other people', 'Tudo ao mesmo tempo, e com outras pessoas', 'Tout à la fois, et avec d’autres personnes', '同时处理一切，也能与他人协作', 'सब कुछ एक साथ, और दूसरों के साथ'],
    texto: [
      'Varios proyectos y varios chats abiertos a la vez, el mismo agente en distintos proyectos, tareas en cola que siguen sin ti. Y con colaboradores: chats, proyectos compartidos y cada uno trabajando con sus propios agentes y créditos.',
      'Several projects and chats open at once, the same agent on different projects, queued tasks that carry on without you. And with collaborators: chats, shared projects and each person working with their own agents and credits.',
      'Vários projetos e chats abertos ao mesmo tempo, o mesmo agente em projetos diferentes, tarefas na fila que seguem sem você. E com colaboradores: chats, projetos compartilhados e cada um trabalhando com seus próprios agentes e créditos.',
      'Plusieurs projets et discussions ouverts à la fois, le même agent sur différents projets, des tâches en file qui continuent sans vous. Et avec des collaborateurs : discussions, projets partagés et chacun travaille avec ses propres agents et crédits.',
      '同时打开多个项目和聊天，同一个智能体可处理不同项目，排队的任务在你离开后继续进行。与朋友协作时：聊天、共享项目，每个人都用自己的智能体和额度工作。',
      'कई प्रोजेक्ट और चैट एक साथ खुले, एक ही एजेंट अलग-अलग प्रोजेक्ट पर, कतार के काम जो आपके बिना भी चलते रहते हैं। और सहयोगियों के साथ: चैट, साझा प्रोजेक्ट और हर कोई अपने एजेंट और क्रेडिट से काम करता है।'
    ]
  },
  {
    id: 'idiomas',
    titulo: ['En tu idioma', 'In your language', 'No seu idioma', 'Dans votre langue', '使用你的语言', 'आपकी भाषा में'],
    texto: [
      'La app, las notas de novedades y la ayuda están en seis idiomas: español, inglés, portugués, francés, chino e hindi; y la voz en directo entiende el tuyo.',
      'The app, the release notes and the help are in six languages: Spanish, English, Portuguese, French, Chinese and Hindi; and live voice understands yours.',
      'O app, as notas de novidades e a ajuda estão em seis idiomas: espanhol, inglês, português, francês, chinês e híndi; e a voz ao vivo entende o seu.',
      'L’application, les notes de nouveautés et l’aide sont en six langues : espagnol, anglais, portugais, français, chinois et hindi ; et la voix en direct comprend la vôtre.',
      '应用、更新说明和帮助都有六种语言：西班牙语、英语、葡萄牙语、法语、中文和印地语；实时语音也能听懂你的语言。',
      'ऐप, नई सुविधाओं के नोट और मदद छह भाषाओं में हैं: स्पेनिश, अंग्रेज़ी, पुर्तगाली, फ़्रेंच, चीनी और हिंदी; और लाइव आवाज़ आपकी भाषा समझती है।'
    ]
  }
]

/** Si usas otra cosa hoy: lo que ganas con kywai (sin decir nada de lo que ellos no hacen: solo lo que kywai suma). */
export interface AyudaFrente {
  id: string
  /** A quién se compara (nombres tal cual los conoce la gente). */
  titulo: Tr
  texto: Tr
}

export const AYUDA_FRENTE: readonly AyudaFrente[] = [
  {
    id: 'asistentes',
    titulo: ['Si usas Claude, ChatGPT, Codex o Gemini por separado', 'If you use Claude, ChatGPT, Codex or Gemini separately', 'Se você usa Claude, ChatGPT, Codex ou Gemini separadamente', 'Si vous utilisez Claude, ChatGPT, Codex ou Gemini séparément', '如果你分别使用 Claude、ChatGPT、Codex 或 Gemini', 'अगर आप Claude, ChatGPT, Codex या Gemini अलग-अलग इस्तेमाल करते हैं'],
    texto: [
      'En kywai los tienes juntos: un mismo chat y un mismo proyecto, con la tarea repartida al que mejor le sale, una segunda opinión de otra familia y, si a uno se le acaba la cuota, el trabajo pasa a otro. Sigues usando tus propias suscripciones.',
      'In kywai you have them together: one chat and one project, with the task given to whoever does it best, a second opinion from another family and, if one runs out of quota, the work moves to another. You keep using your own subscriptions.',
      'No kywai você os tem juntos: um mesmo chat e um mesmo projeto, com a tarefa passada a quem faz melhor, uma segunda opinião de outra família e, se a cota de um acabar, o trabalho passa a outro. Você continua usando suas próprias assinaturas.',
      'Dans kywai, vous les avez ensemble : une même discussion et un même projet, avec la tâche confiée à celui qui la réussit le mieux, un deuxième avis d’une autre famille et, si l’un n’a plus de quota, le travail passe à un autre. Vous continuez d’utiliser vos propres abonnements.',
      '在 kywai 里它们汇聚在一起：同一个聊天、同一个项目，任务交给最擅长的那个，再由另一个系列的智能体给出第二意见；某个额度用完时，工作会转给另一个。你继续使用自己的订阅。',
      'kywai में ये सब साथ हैं: एक ही चैट और एक ही प्रोजेक्ट, काम उसे जो सबसे अच्छा करे, दूसरे परिवार की दूसरी राय, और किसी का कोटा खत्म हो तो काम दूसरे को। आप अपनी ही सदस्यताएँ इस्तेमाल करते रहते हैं।'
    ]
  },
  {
    id: 'editores',
    titulo: ['Si usas un editor con IA como Cursor', 'If you use an AI editor such as Cursor', 'Se você usa um editor com IA como o Cursor', 'Si vous utilisez un éditeur avec IA comme Cursor', '如果你使用 Cursor 这样的 AI 编辑器', 'अगर आप Cursor जैसा AI एडिटर इस्तेमाल करते हैं'],
    texto: [
      'kywai no se limita a un editor de código: trabaja sobre cualquier proyecto (código, diseño, documentos, hojas de cálculo) y te sigue fuera del escritorio, con la voz, el móvil, tus apps de mensajería y las rutinas que se lanzan solas.',
      'kywai is not limited to a code editor: it works on any project (code, design, documents, spreadsheets) and follows you away from the desk, with voice, your phone, your messaging apps and routines that launch by themselves.',
      'O kywai não se limita a um editor de código: trabalha em qualquer projeto (código, design, documentos, planilhas) e acompanha você fora da mesa, com voz, celular, seus aplicativos de mensagens e rotinas que se lançam sozinhas.',
      'kywai ne se limite pas à un éditeur de code : il travaille sur n’importe quel projet (code, design, documents, tableurs) et vous suit hors du bureau, avec la voix, le mobile, vos applications de messagerie et des routines qui se lancent seules.',
      'kywai 不局限于代码编辑器：它可以处理任何项目（代码、设计、文档、表格），并跟着你离开书桌——语音、手机、你的通讯应用，以及自动运行的例行任务。',
      'kywai सिर्फ़ कोड एडिटर तक सीमित नहीं: यह किसी भी प्रोजेक्ट पर काम करता है (कोड, डिज़ाइन, दस्तावेज़, स्प्रेडशीट) और डेस्क से दूर भी आपके साथ रहता है: आवाज़, फ़ोन, आपके मैसेजिंग ऐप और अपने आप चलने वाले रूटीन के साथ।'
    ]
  },
  {
    id: 'autonomos',
    titulo: ['Si usas agentes autónomos en la nube como Manus', 'If you use autonomous cloud agents such as Manus', 'Se você usa agentes autônomos na nuvem como o Manus', 'Si vous utilisez des agents autonomes dans le cloud comme Manus', '如果你使用 Manus 这类云端自主智能体', 'अगर आप Manus जैसे क्लाउड के स्वायत्त एजेंट इस्तेमाल करते हैं'],
    texto: [
      'kywai puede correr en tu propio equipo o en tu espacio de kywai Cloud, con tus agentes y tus cuentas. Ves el plan antes de que empiece si quieres, controlas los permisos, ves cada cambio y puedes pararlo al instante.',
      'kywai can run on your own computer or in your kywai Cloud space, with your agents and your accounts. You see the plan before it starts if you want, control the permissions, see every change and can stop it instantly.',
      'O kywai pode rodar no seu próprio computador ou no seu espaço do kywai Cloud, com seus agentes e suas contas. Você vê o plano antes de começar se quiser, controla as permissões, vê cada mudança e pode parar na hora.',
      'kywai peut tourner sur votre propre ordinateur ou dans votre espace kywai Cloud, avec vos agents et vos comptes. Vous voyez le plan avant le début si vous le souhaitez, vous contrôlez les permissions, voyez chaque changement et pouvez tout arrêter instantanément.',
      'kywai 可以运行在你自己的电脑上，也可以运行在你的 kywai Cloud 空间里，使用你的智能体和账户。你可以选择在开始前先看计划，控制权限，查看每处改动，并随时立即叫停。',
      'kywai आपके अपने कंप्यूटर पर या आपकी kywai Cloud जगह में, आपके एजेंटों और खातों के साथ चल सकता है। चाहें तो शुरू होने से पहले योजना देखें, अनुमतियाँ नियंत्रित करें, हर बदलाव देखें और उसे तुरंत रोक सकते हैं।'
    ]
  }
]
