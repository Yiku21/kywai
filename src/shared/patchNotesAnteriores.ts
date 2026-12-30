// Las notas de parche de antes de la 1.31.0, tal cual estaban en patchNotes.ts. Esta lista ya NO se toca: las notas
// nuevas van una por archivo en src/shared/notasDeParche/ (ver patchNotes.ts).
import type { PatchNote } from './patchNotes'

export const NOTAS_ANTERIORES: PatchNote[] = [
  {
    id: '2026-11-25-seo-y-marketing',
    fecha: '2026-11-25',
    tipo: 'destacado',
    titulo: {
      es: '/seo y /marketing: tu web o tu app, más conocida',
      en: '/seo and /marketing: get your website or app known',
      pt: '/seo e /marketing: o teu site ou app mais conhecido',
      fr: '/seo et /marketing : fais connaître ton site ou ton appli',
      zh: '/seo 和 /marketing：让你的网站或应用被更多人知道',
      hi: '/seo और /marketing: अपनी वेबसाइट या ऐप को लोगों तक पहुँचाएँ'
    },
    texto: {
      es: 'Escribe «/seo» y la web, el repositorio o la carpeta: un agente mira por qué no sale en Google ni la citan ChatGPT o Perplexity y te deja el informe (y, si es la carpeta del proyecto, los arreglos en una rama). «/marketing» y la web o la app te prepara 5 posts para Instagram y TikTok, un artículo de blog, un anuncio con tope y un plan de 2 semanas, todo en borrador.',
      en: 'Type “/seo” and the website, repository or folder: an agent checks why it doesn’t show up on Google or get cited by ChatGPT or Perplexity and leaves you the report (and, if it’s the project folder, the fixes in a branch). “/marketing” and the website or app prepares 5 posts for Instagram and TikTok, a blog article, a capped ad and a 2-week plan, all as drafts.',
      pt: 'Escreve «/seo» e o site, o repositório ou a pasta: um agente vê por que não aparece no Google nem é citado pelo ChatGPT ou Perplexity e deixa-te o relatório (e, se for a pasta do projeto, as correções num branch). «/marketing» e o site ou a app prepara 5 posts para Instagram e TikTok, um artigo de blog, um anúncio com limite e um plano de 2 semanas, tudo em rascunho.',
      fr: 'Tape « /seo » et le site, le dépôt ou le dossier : un agent regarde pourquoi il n’apparaît pas sur Google et n’est pas cité par ChatGPT ou Perplexity, et te laisse le rapport (et, si c’est le dossier du projet, les corrections dans une branche). « /marketing » et le site ou l’appli te prépare 5 posts pour Instagram et TikTok, un article de blog, une pub plafonnée et un plan sur 2 semaines, le tout en brouillon.',
      zh: '输入“/seo”加上网站、仓库或文件夹：一个智能体会查明它为什么在 Google 上搜不到、ChatGPT 或 Perplexity 也不引用它，并给你留下报告（如果是项目文件夹，还会在新分支里修好）。输入“/marketing”加上网站或应用，会为你准备 5 条 Instagram 和 TikTok 帖子、1 篇博客文章、1 个有预算上限的广告和 2 周计划，全部为草稿。',
      hi: '«/seo» के साथ वेबसाइट, रिपॉज़िटरी या फ़ोल्डर लिखें: एक एजेंट देखता है कि वह Google पर क्यों नहीं दिखती और ChatGPT या Perplexity उसका हवाला क्यों नहीं देते, और आपके लिए रिपोर्ट छोड़ता है (अगर वह प्रोजेक्ट का फ़ोल्डर है, तो सुधार एक ब्रांच में)। «/marketing» के साथ वेबसाइट या ऐप लिखने पर Instagram और TikTok के 5 पोस्ट, एक ब्लॉग लेख, सीमा वाला एक विज्ञापन और 2 हफ़्ते की योजना तैयार होती है, सब ड्राफ़्ट में।'
    }
  },
  {
    id: '2026-11-25-actualizaciones-nube-texto-claro',
    fecha: '2026-11-25',
    tipo: 'mejora',
    titulo: {
      es: 'En Actualizaciones, tu espacio de la nube ya dice claro si tienes la última versión y que el botón «Actualizar ahora» aparecerá ahí cuando haya una nueva',
      en: 'In Updates, your cloud space now says clearly whether you have the latest version, and that the “Update now” button will show up there when a new one arrives',
      pt: 'Em Atualizações, seu espaço na nuvem agora diz claramente se você tem a versão mais recente e que o botão «Atualizar agora» aparecerá ali quando houver uma nova',
      fr: 'Dans Mises à jour, ton espace cloud dit clairement si tu as la dernière version et que le bouton « Mettre à jour maintenant » apparaîtra là quand il y en aura une nouvelle',
      zh: '在“更新”中，你的云端空间会清楚显示是否已是最新版本；有新版本时，“立即更新”按钮会出现在那里',
      hi: 'अपडेट में, आपका क्लाउड स्पेस अब साफ़ बताता है कि आपके पास सबसे नया वर्ज़न है या नहीं, और नया आने पर «अभी अपडेट करें» बटन वहीं दिखेगा'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-25-secretos-solo-para-una-web',
    fecha: '2026-11-25',
    tipo: 'destacado',
    titulo: {
      es: 'Claves que el agente ni siquiera recibe',
      en: 'Keys the agent never even receives',
      pt: 'Chaves que o agente nem sequer recebe',
      fr: 'Des clés que l’agent ne reçoit même pas',
      zh: '智能体根本拿不到的密钥',
      hi: 'ऐसी कुंजियाँ जो एजेंट को मिलती ही नहीं'
    },
    texto: {
      es: 'En la pestaña «Secretos» del proyecto, pon «Solo para esta web» (por ejemplo api.openai.com). kywai pone la clave en la petición solo si va a esa web por https: aunque una página engañe al agente, no puede mandarla a otro sitio.',
      en: 'In the project’s “Secrets” tab, set “Only for this website” (for example api.openai.com). kywai adds the key to the request only if it goes to that website over https: even if a page tricks the agent, it can’t send it anywhere else.',
      pt: 'Na aba «Segredos» do projeto, põe «Só para este site» (por exemplo api.openai.com). O kywai coloca a chave no pedido só se for para esse site por https: mesmo que uma página engane o agente, ele não a pode enviar para outro lado.',
      fr: 'Dans l’onglet « Secrets » du projet, indique « Seulement pour ce site » (par exemple api.openai.com). kywai met la clé dans la requête seulement si elle va vers ce site en https : même si une page trompe l’agent, il ne peut pas l’envoyer ailleurs.',
      zh: '在项目的“密钥”标签中设置“仅限此网站”（例如 api.openai.com）。只有当请求通过 https 发往该网站时，kywai 才会填入密钥：即使网页欺骗了智能体，它也无法把密钥发到别处。',
      hi: 'प्रोजेक्ट के «सीक्रेट» टैब में «सिर्फ़ इस वेबसाइट के लिए» भरें (जैसे api.openai.com)। kywai कुंजी को अनुरोध में तभी डालता है जब वह https से उसी वेबसाइट पर जाए: कोई पेज एजेंट को धोखा दे, तब भी वह उसे कहीं और नहीं भेज सकता।'
    }
  },
  {
    id: '2026-11-25-aviso-mismo-archivo',
    fecha: '2026-11-25',
    tipo: 'mejora',
    titulo: {
      es: 'Si dos agentes cambian el mismo archivo a la vez, te avisa en el chat al momento y el segundo agente sabe que tiene que tocar solo su parte',
      en: 'If two agents change the same file at once, the chat tells you right away and the second agent knows to touch only its own part',
      pt: 'Se dois agentes alteram o mesmo ficheiro ao mesmo tempo, o chat avisa-te na hora e o segundo agente sabe que só deve mexer na sua parte',
      fr: 'Si deux agents modifient le même fichier en même temps, le chat te prévient tout de suite et le second agent sait qu’il ne doit toucher que sa partie',
      zh: '如果两个智能体同时修改同一个文件，聊天里会立刻提醒你，第二个智能体也会知道只改自己的部分',
      hi: 'अगर दो एजेंट एक साथ एक ही फ़ाइल बदलते हैं, तो चैट तुरंत बताती है और दूसरा एजेंट जानता है कि उसे सिर्फ़ अपना हिस्सा बदलना है'
    }
  },
  {
    id: '2026-11-25-habilidades-sin-ordenes-ocultas',
    fecha: '2026-11-25',
    tipo: 'mejora',
    titulo: {
      es: 'Con Claude, una habilidad que llega de un servidor MCP o de la carpeta del proyecto ya no puede lanzar órdenes de terminal por su cuenta al cargarse',
      en: 'With Claude, a skill that comes from an MCP server or the project folder can no longer run terminal commands on its own when it loads',
      pt: 'Com o Claude, uma habilidade vinda de um servidor MCP ou da pasta do projeto já não pode lançar comandos de terminal por conta própria ao carregar',
      fr: 'Avec Claude, une compétence venue d’un serveur MCP ou du dossier du projet ne peut plus lancer de commandes de terminal toute seule à son chargement',
      zh: '使用 Claude 时，来自 MCP 服务器或项目文件夹的技能在加载时不能再自行运行终端命令',
      hi: 'Claude के साथ, MCP सर्वर या प्रोजेक्ट फ़ोल्डर से आई स्किल लोड होते समय अपने आप टर्मिनल कमांड नहीं चला सकती'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-25-pasar-a-cloud-fusionar-o-reemplazar',
    fecha: '2026-11-25',
    tipo: 'destacado',
    titulo: {
      es: 'Al pasar a kywai cloud eliges: fusionar o reemplazar',
      en: 'When moving to kywai cloud you choose: merge or replace',
      pt: 'Ao passar para o kywai cloud você escolhe: mesclar ou substituir',
      fr: 'En passant à kywai cloud, tu choisis : fusionner ou remplacer',
      zh: '迁移到 kywai cloud 时可以选择：合并或替换',
      hi: 'kywai cloud पर ले जाते समय आप चुनते हैं: मिलाएँ या बदलें'
    },
    texto: {
      es: 'Fusionar lleva todo lo de tu ordenador y conserva lo que ya tenías en la nube. Reemplazar vacía tu espacio de la nube y deja solo lo que llevas; antes guarda una copia previa por si quieres recuperarlo.',
      en: 'Merge brings everything from your computer and keeps what you already had in the cloud. Replace empties your cloud space and leaves only what you bring; it first saves a previous copy in case you want it back.',
      pt: 'Mesclar leva tudo do seu computador e mantém o que você já tinha na nuvem. Substituir esvazia seu espaço na nuvem e deixa só o que você leva; antes guarda uma cópia anterior caso queira recuperar.',
      fr: 'Fusionner apporte tout ce qui est sur ton ordinateur et garde ce que tu avais déjà dans le cloud. Remplacer vide ton espace cloud et ne laisse que ce que tu apportes ; une copie précédente est gardée avant, au cas où.',
      zh: '合并会带走你电脑上的全部内容，并保留云端已有的内容。替换会清空你的云端空间，只留下你带过去的内容；清空前会先保存一份之前的副本，方便找回。',
      hi: 'मिलाएँ आपके कंप्यूटर का सब कुछ ले जाता है और क्लाउड में जो पहले से था उसे रखता है। बदलें आपका क्लाउड स्पेस खाली करके सिर्फ़ वही रखता है जो आप ले जाते हैं; पहले एक पिछली कॉपी सहेजता है ताकि आप उसे वापस पा सकें।'
    },
    abrir: 'ajustes:general',
    solo: 'equipo'
  },
  {
    id: '2026-11-25-voces-para-leer-por-motor',
    fecha: '2026-11-25',
    tipo: 'mejora',
    titulo: {
      es: 'En Ajustes → General → Sonido y voz, las voces para leer las respuestas van agrupadas por motor, con KittenTTS la primera: se ve de un vistazo con qué suena cada una',
      en: 'In Settings → General → Sound and voice, the voices for reading replies are grouped by engine, KittenTTS first: you can see at a glance what each one runs on',
      pt: 'Em Configurações → Geral → Som e voz, as vozes para ler as respostas aparecem agrupadas por motor, com o KittenTTS primeiro: vê-se logo com que motor soa cada uma',
      fr: 'Dans Réglages → Général → Son et voix, les voix pour lire les réponses sont regroupées par moteur, KittenTTS en premier : on voit d’un coup d’œil avec quoi chacune fonctionne',
      zh: '在 设置 → 通用 → 声音与语音 中，朗读回复的声音按引擎分组，KittenTTS 排在最前：一眼就能看出每个声音用的是哪个引擎',
      hi: 'सेटिंग्स → सामान्य → ध्वनि और आवाज़ में, जवाब पढ़ने वाली आवाज़ें अब इंजन के हिसाब से समूहों में हैं, सबसे पहले KittenTTS: एक नज़र में दिखता है कि हर आवाज़ किससे चलती है',
    },
  },
  {
    id: '2026-11-25-pasar-a-cloud-sin-reiniciar',
    fecha: '2026-11-25',
    tipo: 'arreglo',
    titulo: {
      es: '«Pasar a kywai cloud» ya no reinicia tu espacio en la nube, y si la subida se corta sigue donde iba en vez de empezar de cero',
      en: '"Move to kywai cloud" no longer restarts your cloud space, and if the upload is cut it carries on where it was instead of starting over',
      pt: '«Passar para o kywai cloud» não reinicia mais o seu espaço na nuvem, e se o envio for cortado continua de onde parou em vez de recomeçar',
      fr: '« Passer à kywai cloud » ne redémarre plus ton espace dans le cloud, et si l’envoi est coupé il reprend là où il en était au lieu de tout recommencer',
      zh: '“迁移到 kywai cloud”不再重启你的云端空间；上传中断后会从中断处继续，而不是从头开始',
      hi: '«kywai cloud पर ले जाएँ» अब आपके क्लाउड स्पेस को फिर से शुरू नहीं करता, और अपलोड कटने पर शुरू से नहीं बल्कि वहीं से जारी रहता है'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-25-nube-estilos-de-pelicula-en-tu-equipo',
    fecha: '2026-11-25',
    tipo: 'arreglo',
    solo: 'nube',
    titulo: {
      es: 'En kywai cloud, los vídeos con un estilo de película (blueprint, acuarela…) salen en ese estilo: los dirige el agente de tu equipo conectado',
      en: 'In kywai cloud, videos with a film style (blueprint, watercolour…) now come out in that style: the agent on your connected computer directs them',
      pt: 'No kywai cloud, os vídeos com um estilo de filme (blueprint, aguarela…) saem nesse estilo: dirige-os o agente do teu computador ligado',
      fr: "Dans kywai cloud, les vidéos avec un style de film (blueprint, aquarelle…) sortent dans ce style : c'est l'agent de ton ordinateur connecté qui les réalise",
      zh: '在 kywai cloud 中，选了电影风格（蓝图、水彩……）的视频现在会以该风格生成：由你已连接电脑上的智能体来导演',
      hi: 'kywai cloud में फ़िल्म शैली (ब्लूप्रिंट, वॉटरकलर…) वाले वीडियो अब उसी शैली में बनते हैं: इन्हें आपके जुड़े कंप्यूटर का एजेंट बनाता है'
    }
  },
  {
    id: '2026-11-25-arranque-solo-tu-idioma',
    fecha: '2026-11-25',
    tipo: 'mejora',
    titulo: {
      es: 'kywai abre más ligero: al arrancar carga solo los textos de tu idioma',
      en: 'kywai opens lighter: at startup it only loads the text for your language',
      pt: 'O kywai abre mais leve: ao iniciar carrega só os textos do seu idioma',
      fr: 'kywai s’ouvre plus léger : au démarrage, il ne charge que les textes de votre langue',
      zh: 'kywai 启动更轻快：启动时只加载你所用语言的文字',
      hi: 'kywai अब हल्का खुलता है: शुरू होते समय सिर्फ़ आपकी भाषा के शब्द लोड होते हैं',
    },
  },
  {
    id: '2026-11-25-quieto-sin-mirar',
    fecha: '2026-11-25',
    tipo: 'mejora',
    titulo: {
      es: 'Con kywai detrás de otra ventana o minimizado, las animaciones se paran y el equipo descansa',
      en: 'With kywai behind another window or minimised, animations pause and your computer rests',
      pt: 'Com o kywai atrás de outra janela ou minimizado, as animações param e o computador descansa',
      fr: 'Quand kywai est derrière une autre fenêtre ou réduit, les animations s’arrêtent et l’ordinateur se repose',
      zh: 'kywai 在其他窗口后面或最小化时，动画会暂停，电脑可以歇一歇',
      hi: 'kywai किसी दूसरी विंडो के पीछे या छोटा होने पर ऐनिमेशन रुक जाते हैं और कंप्यूटर को आराम मिलता है',
    },
  },
  {
    id: '2026-11-25-borrador-por-chat',
    fecha: '2026-11-25',
    tipo: 'arreglo',
    titulo: {
      es: 'Lo que escribes sin enviar se queda en su chat: ya no aparece en el siguiente al cambiar, sigue ahí al volver y la barra lateral lo marca con un lápiz «Borrador»',
      en: "What you type without sending stays in its chat: it no longer shows up in the next one when you switch, it's still there when you come back, and the sidebar marks it with a «Draft» pencil",
      pt: 'O que escreves sem enviar fica no seu chat: já não aparece no seguinte ao mudar, continua lá quando voltas e a barra lateral marca-o com um lápis «Rascunho»',
      fr: "Ce que vous tapez sans l'envoyer reste dans sa conversation : il n'apparaît plus dans la suivante quand vous changez, il est toujours là au retour et la barre latérale le signale d'un crayon « Brouillon »",
      zh: '未发送的输入会留在它所在的对话里：切换时不再带到下一个对话，回来时仍在原处，侧边栏会用「草稿」铅笔标出',
      hi: 'बिना भेजा लिखा हुआ अपनी चैट में ही रहता है: चैट बदलने पर अगली में नहीं दिखता, लौटने पर वहीं मिलता है और साइडबार उसे «ड्राफ़्ट» पेंसिल से दिखाता है'
    }
  },
  {
    id: '2026-11-25-video-estilo-en-charla-y-sketch',
    fecha: '2026-11-25',
    tipo: 'arreglo',
    titulo: {
      es: 'En /video, la charla y el sketch salen con el estilo que elijas (acuarela, apunte urbano…), no siempre con el plató 3D',
      en: 'In /video, talks and sketches now use the style you pick (watercolour, urban sketch…), not always the 3D set',
      pt: 'No /video, a conversa e o sketch saem com o estilo que escolheres (aguarela, esboço urbano…), não sempre com o cenário 3D',
      fr: 'Dans /video, les causeries et les sketchs prennent le style choisi (aquarelle, croquis urbain…), plus toujours le plateau 3D',
      zh: '在 /video 中，对话和小品现在会使用你选的风格（水彩、城市速写……），不再总是 3D 场景',
      hi: '/video में बातचीत और स्केच अब आपकी चुनी शैली (वॉटरकलर, अर्बन स्केच…) में बनते हैं, हमेशा 3D सेट में नहीं'
    }
  },
  {
    id: '2026-11-25-video-encuadre-personajes-enteros',
    fecha: '2026-11-25',
    tipo: 'arreglo',
    titulo: {
      es: 'En los vídeos verticales con los robots, la cámara ya no se acerca tanto que les corta la cabeza: salen enteros en todos los planos',
      en: "In vertical videos with the robots, the camera no longer gets so close it cuts off their heads: they're whole in every shot",
      pt: 'Nos vídeos verticais com os robôs, a câmara já não se aproxima tanto que lhes corta a cabeça: saem inteiros em todos os planos',
      fr: "Dans les vidéos verticales avec les robots, la caméra ne s'approche plus au point de leur couper la tête : ils sont entiers dans chaque plan",
      zh: '在有机器人的竖屏视频里，镜头不再靠得太近而切掉它们的头：每个镜头都能看到完整的它们',
      hi: 'रोबोट वाले वर्टिकल वीडियो में कैमरा अब इतना पास नहीं जाता कि उनका सिर कट जाए: हर शॉट में वे पूरे दिखते हैं'
    }
  },
  {
    id: '2026-11-25-pagos-reales-nube',
    fecha: '2026-11-25',
    tipo: 'mejora',
    solo: 'nube',
    titulo: {
      es: 'Ya puedes pagar tu plan de kywai cloud de verdad, con Stripe. Si tenías un plan de prueba, conservas tu espacio y tus archivos: elige tu plan en Mi cuenta → Plan y pagos',
      en: 'You can now pay for your kywai cloud plan for real, with Stripe. If you had a trial plan, you keep your space and files: choose your plan in My account → Plan and payments',
      pt: 'Agora você pode pagar seu plano do kywai cloud de verdade, com a Stripe. Se tinha um plano de teste, mantém seu espaço e seus arquivos: escolha seu plano em Minha conta → Plano e pagamentos',
      fr: 'Tu peux maintenant payer ton forfait kywai cloud pour de vrai, avec Stripe. Si tu avais un forfait d’essai, tu gardes ton espace et tes fichiers : choisis ton forfait dans Mon compte → Forfait et paiements',
      zh: '现在可以通过 Stripe 真正支付你的 kywai cloud 套餐。如果你之前是试用套餐，你的空间和文件都会保留：请在「我的账户 → 套餐与付款」中选择套餐',
      hi: 'अब आप Stripe से अपने kywai cloud प्लान का असली भुगतान कर सकते हैं। अगर आपका टेस्ट प्लान था, तो आपका स्पेस और फ़ाइलें बनी रहती हैं: मेरा खाता → प्लान और भुगतान में अपना प्लान चुनें'
    }
  },
  {
    id: '2026-11-25-pasar-a-cloud-archivos-que-cambian',
    fecha: '2026-11-25',
    tipo: 'arreglo',
    titulo: {
      es: '«Pasar a kywai cloud» ya no se para a mitad si un archivo se borra o cambia mientras sube, ni al preparar con cientos de miles de archivos',
      en: '"Move to kywai cloud" no longer stops halfway if a file is deleted or changes while uploading, or when preparing hundreds of thousands of files',
      pt: '«Passar para o kywai cloud» não para mais no meio se um arquivo for apagado ou mudar durante o envio, nem ao preparar centenas de milhares de arquivos',
      fr: '« Passer à kywai cloud » ne s’arrête plus en plein milieu si un fichier est supprimé ou change pendant l’envoi, ni en préparant des centaines de milliers de fichiers',
      zh: '“迁移到 kywai cloud”不会再因上传时有文件被删除或更改而中途停止，准备数十万个文件时也不会出错',
      hi: '«kywai cloud पर ले जाएँ» अब अपलोड के दौरान किसी फ़ाइल के हटने या बदलने पर बीच में नहीं रुकता, और लाखों फ़ाइलें तैयार करते समय भी नहीं'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-25-video-tarjeta-estudio',
    fecha: '2026-11-25',
    tipo: 'arreglo',
    titulo: {
      es: 'Al pedir un /video, el aviso «Tu equipo puede hacer este vídeo mejor» ya no tapa el chat ni pone una palabra por línea',
      en: 'When you ask for a /video, the «Your computer can make this video better» notice no longer covers the chat or shows one word per line',
      pt: 'Ao pedir um /video, o aviso «Seu computador pode fazer este vídeo melhor» não cobre mais o chat nem mostra uma palavra por linha',
      fr: 'Quand tu demandes un /video, l’avis « Ton ordinateur peut faire mieux cette vidéo » ne cache plus le chat et n’affiche plus un mot par ligne',
      zh: '请求 /video 时，「你的电脑可以把这个视频做得更好」提示不再遮住聊天，也不再每行只显示一个词',
      hi: '/video माँगने पर «आपका कंप्यूटर यह वीडियो बेहतर बना सकता है» सूचना अब चैट को नहीं ढकती और हर पंक्ति में एक शब्द नहीं दिखाती'
    }
  },
  {
    id: '2026-11-25-miniaturas-chat',
    fecha: '2026-11-25',
    tipo: 'arreglo',
    titulo: {
      es: 'Las miniaturas de imágenes, vídeos y PDF del chat se ven ordenadas otra vez, sin bordes dobles ni nombres cortados',
      en: 'Image, video and PDF thumbnails in the chat are tidy again, without double borders or cut-off names',
      pt: 'As miniaturas de imagens, vídeos e PDF no chat voltam a aparecer organizadas, sem bordas duplas nem nomes cortados',
      fr: 'Les miniatures d’images, de vidéos et de PDF du chat sont de nouveau bien rangées, sans double bordure ni noms coupés',
      zh: '聊天中的图片、视频和 PDF 缩略图重新排列整齐，不再有双重边框或被截断的名称',
      hi: 'चैट में तस्वीरों, वीडियो और PDF के थंबनेल फिर से ठीक से दिखते हैं, दोहरी किनारी या कटे नाम के बिना'
    }
  },
  {
    id: '2026-11-25-uso-y-coste-periodo',
    fecha: '2026-11-25',
    tipo: 'arreglo',
    titulo: {
      es: 'En «Uso y coste», los botones Hoy, 7 días, 30 días y Todo vuelven a verse bien y ya no se montan sobre «Solo este proyecto»',
      en: 'In «Usage and cost», the Today, 7 days, 30 days and All buttons look right again and no longer overlap «Only this project»',
      pt: 'Em «Uso e custo», os botões Hoje, 7 dias, 30 dias e Tudo voltam a aparecer bem e não ficam mais por cima de «Só este projeto»',
      fr: 'Dans « Utilisation et coût », les boutons Aujourd’hui, 7 jours, 30 jours et Tout s’affichent de nouveau bien et ne chevauchent plus « Seulement ce projet »',
      zh: '在「用量与费用」中，今天、7 天、30 天和全部按钮恢复正常，不再与「仅此项目」重叠',
      hi: '«उपयोग और लागत» में आज, 7 दिन, 30 दिन और सब बटन फिर से ठीक दिखते हैं और «सिर्फ़ यह प्रोजेक्ट» के ऊपर नहीं आते'
    }
  },
  {
    id: '2026-11-24-charla-robots-siempre-animados',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: "La charla de /video con los robots sale con los peluches animados en el plató 3D, no con imágenes quietas",
      en: "/video talks with the robots now show the animated plushies on the 3D set, not still images",
      pt: "A conversa do /video com os robôs sai com os pelúcias animados no cenário 3D, não com imagens paradas",
      fr: "Les causeries de /video avec les robots montrent les peluches animées sur le plateau 3D, plus des images fixes",
      zh: "/video 里机器人的对话现在会在 3D 场景中显示会动的毛绒玩偶，而不是静止图片",
      hi: "/video में रोबोट वाली बातचीत अब 3D सेट पर चलते-फिरते प्लश खिलौनों के साथ आती है, स्थिर तस्वीरों के साथ नहीं"
    },
    texto: {
      es: "Si tenías ComfyUI en el equipo y no elegías aspecto, los robots se dibujaban en imágenes que no se movían. Ahora siempre salen animados; ComfyUI pinta solo la pantalla de detrás.",
      en: "If you had ComfyUI and picked no look, the robots were drawn as images that didn't move. Now they're always animated; ComfyUI only paints the screen behind them.",
      pt: "Se tinhas o ComfyUI no computador e não escolhias aspeto, os robôs eram desenhados em imagens que não se mexiam. Agora saem sempre animados; o ComfyUI pinta só o ecrã de trás.",
      fr: "Si vous aviez ComfyUI sans choisir de style, les robots étaient dessinés en images immobiles. Maintenant ils sont toujours animés ; ComfyUI ne peint que l'écran derrière eux.",
      zh: "以前电脑上有 ComfyUI 又没选风格时，机器人会被画成不会动的图片。现在它们始终是动画的；ComfyUI 只画后面的屏幕。",
      hi: "अगर आपके कंप्यूटर में ComfyUI था और आपने कोई रूप नहीं चुना, तो रोबोट न हिलने वाली तस्वीरों में बनते थे। अब वे हमेशा एनिमेटेड रहते हैं; ComfyUI सिर्फ़ पीछे की स्क्रीन बनाता है।"
    }
  },
  {
    id: '2026-11-24-pasar-a-cloud-sin-actualizar-a-mano',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: '«Pasar a kywai cloud» ya no pide actualizar a mano: tu espacio se pone al día solo antes de empezar, la ventana avisa si esta app tiene versión nueva, y la de Actualizaciones de la nube explica que tu ordenador se actualiza aparte',
      en: '"Move to kywai cloud" no longer needs manual updates: your space updates itself before starting, the window tells you if this app has a new version, and the cloud Updates window explains that your computer updates separately',
      pt: '«Passar para o kywai cloud» não pede mais atualizar à mão: seu espaço se atualiza sozinho antes de começar, a janela avisa se este app tem versão nova, e a de Atualizações da nuvem explica que o computador se atualiza à parte',
      fr: '« Passer à kywai cloud » ne demande plus de mise à jour manuelle : votre espace se met à jour tout seul avant de commencer, la fenêtre signale une nouvelle version de cette app, et celle des mises à jour du cloud explique que l’ordinateur se met à jour à part',
      zh: '“迁移到 kywai cloud”不再需要手动更新：开始前你的空间会自动更新，窗口会提示此应用是否有新版本，云端的“更新”窗口也会说明电脑上的应用需单独更新',
      hi: '«kywai cloud पर ले जाएँ» में अब हाथ से अपडेट नहीं करना पड़ता: शुरू करने से पहले आपका स्पेस खुद अपडेट हो जाता है, विंडो बताती है कि इस ऐप का नया वर्ज़न है या नहीं, और क्लाउड की अपडेट विंडो बताती है कि कंप्यूटर अलग से अपडेट होता है'
    }
  },
  {
    id: '2026-11-24-pasar-a-cloud-reanudable',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: '«Pasar a kywai cloud» sigue desde donde iba si se corta la red o tu espacio se reinicia, sin volver a subirlo todo, y el equipo no se duerme mientras sube',
      en: '"Move to kywai cloud" picks up where it left off if the network drops or your space restarts, without uploading everything again, and your computer stays awake while it uploads',
      pt: '"Passar para o kywai cloud" continua de onde parou se a rede cair ou seu espaço reiniciar, sem enviar tudo de novo, e o computador não dorme enquanto envia',
      fr: '« Passer à kywai cloud » reprend là où il en était si le réseau coupe ou si votre espace redémarre, sans tout renvoyer, et l’ordinateur ne se met pas en veille pendant l’envoi',
      zh: '“迁移到 kywai cloud”在网络中断或空间重启后会从中断处继续，无需重新上传全部内容，上传期间电脑也不会休眠',
      hi: '"kywai cloud पर जाएँ" नेटवर्क टूटने या स्पेस के फिर से शुरू होने पर वहीं से जारी रहता है, सब कुछ दोबारा अपलोड किए बिना, और अपलोड के दौरान कंप्यूटर स्लीप नहीं होता'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-avisos-del-sistema',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Pide a kywai que lea o conteste tus avisos del sistema',
      en: 'Ask kywai to read or act on your system notifications',
      pt: 'Peça ao kywai para ler ou responder aos avisos do sistema',
      fr: 'Demande à kywai de lire tes notifications système ou d’y répondre',
      zh: '让 kywai 读取或处理你的系统通知',
      hi: 'kywai से अपनी सिस्टम सूचनाएँ पढ़वाएँ या उन पर काम करवाएँ'
    },
    texto: {
      es: '«Lee mis notificaciones», «descarta el aviso del calendario» o «pulsa Abrir en el del correo». Funciona en Mac, Windows y Linux (con GNOME), y comprueba que es el aviso correcto antes de tocarlo.',
      en: '«Read my notifications», «dismiss the calendar alert» or «press Open on the mail one». Works on Mac, Windows and Linux (with GNOME), and checks it is the right notification before touching it.',
      pt: '«Leia minhas notificações», «descarte o aviso do calendário» ou «aperte Abrir no do e-mail». Funciona no Mac, Windows e Linux (com GNOME) e confere que é o aviso certo antes de mexer.',
      fr: '« Lis mes notifications », « ferme l’alerte du calendrier » ou « appuie sur Ouvrir dans celle du courriel ». Fonctionne sur Mac, Windows et Linux (avec GNOME), et vérifie que c’est la bonne notification avant d’y toucher.',
      zh: '「读一下我的通知」「关掉日历提醒」或「点邮件通知里的打开」。支持 Mac、Windows 和 Linux（GNOME），操作前会确认是正确的通知。',
      hi: '«मेरी सूचनाएँ पढ़ो», «कैलेंडर वाली सूचना हटाओ» या «ईमेल वाली में Open दबाओ»। Mac, Windows और Linux (GNOME के साथ) पर चलता है, और छूने से पहले जाँचता है कि सूचना सही है।'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-ordenador-menos-tokens',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Usar programas grandes como Slack o Excel gasta muchos menos tokens',
      en: 'Using big apps like Slack or Excel spends far fewer tokens',
      pt: 'Usar programas grandes como Slack ou Excel gasta muito menos tokens',
      fr: 'Utiliser de grosses applications comme Slack ou Excel consomme beaucoup moins de jetons',
      zh: '使用 Slack、Excel 等大型程序时消耗的 token 大大减少',
      hi: 'Slack या Excel जैसे बड़े प्रोग्राम इस्तेमाल करने में बहुत कम टोकन लगते हैं'
    },
    texto: {
      es: 'El agente ve cada ventana como una lista corta y, si es enorme, primero un mapa de sus zonas para leer solo la que necesita. Sin capturas de pantalla.',
      en: 'The agent sees each window as a short list and, if it is huge, first a map of its areas so it reads only the one it needs. No screenshots.',
      pt: 'O agente vê cada janela como uma lista curta e, se for enorme, primeiro um mapa das suas áreas para ler só a que precisa. Sem capturas de tela.',
      fr: 'L’agent voit chaque fenêtre comme une courte liste et, si elle est énorme, d’abord une carte de ses zones pour ne lire que celle qu’il lui faut. Sans captures d’écran.',
      zh: '智能体把每个窗口看成一份简短的列表；窗口很大时，先看各区域的地图，只读取需要的部分。不用截图。',
      hi: 'एजेंट हर विंडो को एक छोटी सूची की तरह देखता है और अगर वह बहुत बड़ी हो, तो पहले उसके हिस्सों का नक्शा, ताकि सिर्फ़ ज़रूरी हिस्सा पढ़े। बिना स्क्रीनशॉट के।'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-ordenador-reintento-seguro',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Si una ventana cambia mientras un agente la usa, kywai se recupera solo',
      en: 'If a window changes while an agent is using it, kywai recovers by itself',
      pt: 'Se uma janela muda enquanto um agente a usa, o kywai se recupera sozinho',
      fr: 'Si une fenêtre change pendant qu’un agent l’utilise, kywai se rattrape tout seul',
      zh: '如果智能体使用窗口时窗口发生变化，kywai 会自动恢复',
      hi: 'अगर एजेंट के इस्तेमाल के दौरान कोई विंडो बदल जाए, तो kywai खुद संभल जाता है'
    },
    texto: {
      es: 'Vuelve a leer la ventana y pulsa el mismo botón, pero solo cuando está seguro de que no se hizo antes: nada se pulsa dos veces.',
      en: 'It reads the window again and presses the same button, but only when it is sure it did not happen before: nothing gets pressed twice.',
      pt: 'Ele lê a janela de novo e aperta o mesmo botão, mas só quando tem certeza de que não aconteceu antes: nada é apertado duas vezes.',
      fr: 'Il relit la fenêtre et appuie sur le même bouton, mais seulement s’il est sûr que ce n’était pas déjà fait : rien n’est appuyé deux fois.',
      zh: '它会重新读取窗口并点击同一个按钮，但只在确定之前没有点过时才会这样做：不会重复点击。',
      hi: 'वह विंडो को दोबारा पढ़कर वही बटन दबाता है, लेकिन सिर्फ़ तब जब उसे पक्का हो कि पहले नहीं दबा था: कुछ भी दो बार नहीं दबता।'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-ordenador-sin-raton',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'En Windows y Linux, kywai usa tus programas sin moverte el ratón',
      en: 'On Windows and Linux, kywai uses your apps without moving your mouse',
      pt: 'No Windows e no Linux, o kywai usa seus programas sem mexer no seu mouse',
      fr: 'Sous Windows et Linux, kywai utilise tes applications sans bouger ta souris',
      zh: '在 Windows 和 Linux 上，kywai 使用你的程序时不会移动你的鼠标',
      hi: 'Windows और Linux पर kywai आपका माउस हिलाए बिना आपके प्रोग्राम चलाता है'
    },
    texto: {
      es: 'Cuando un agente usa tu ordenador, lee los botones y campos de cada ventana y los pulsa por dentro: tu puntero no se mueve y la ventana en la que estás no se cambia, así que puedes seguir trabajando a la vez.',
      en: 'When an agent uses your computer, it reads the buttons and fields of each window and presses them from the inside: your pointer does not move and the window you are in does not change, so you can keep working at the same time.',
      pt: 'Quando um agente usa seu computador, ele lê os botões e campos de cada janela e os aciona por dentro: seu ponteiro não se move e a janela em que você está não muda, então você pode continuar trabalhando ao mesmo tempo.',
      fr: 'Quand un agent utilise ton ordinateur, il lit les boutons et les champs de chaque fenêtre et les actionne de l’intérieur : ton pointeur ne bouge pas et ta fenêtre ne change pas, tu peux donc continuer à travailler en même temps.',
      zh: '当智能体使用你的电脑时，它会读取每个窗口的按钮和输入框，并在内部直接操作：你的指针不会移动，你正在用的窗口也不会切换，所以你可以同时继续工作。',
      hi: 'जब कोई एजेंट आपका कंप्यूटर इस्तेमाल करता है, तो वह हर विंडो के बटन और फ़ील्ड पढ़कर उन्हें अंदर से दबाता है: आपका पॉइंटर नहीं हिलता और आपकी विंडो नहीं बदलती, इसलिए आप साथ-साथ काम करते रह सकते हैं।'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-voz-ming',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Nueva voz para narrar tus vídeos: Ming, más natural',
      en: 'New voice to narrate your videos: Ming, more natural',
      pt: 'Nova voz para narrar seus vídeos: Ming, mais natural',
      fr: 'Nouvelle voix pour raconter tes vidéos : Ming, plus naturelle',
      zh: '为你的视频配音的新声音：Ming，更自然',
      hi: 'आपके वीडियो सुनाने के लिए नई आवाज़: Ming, ज़्यादा स्वाभाविक'
    },
    texto: {
      es: 'En Ajustes → Multimedia → Estudio de vídeo, «Voz que narra» deja elegir entre Chatterbox (con emoción) y Ming, que suena más natural y copia mejor la voz elegida. Se instala sola, gratis y en tu equipo.',
      en: 'In Settings → Multimedia → Video studio, «Narrating voice» lets you choose between Chatterbox (with emotion) and Ming, which sounds more natural and copies the chosen voice better. It installs itself, free and on your computer.',
      pt: 'Em Ajustes → Multimídia → Estúdio de vídeo, «Voz que narra» deixa escolher entre Chatterbox (com emoção) e Ming, que soa mais natural e copia melhor a voz escolhida. Instala sozinha, grátis e no seu computador.',
      fr: 'Dans Réglages → Multimédia → Studio vidéo, « Voix de narration » permet de choisir entre Chatterbox (avec émotion) et Ming, plus naturelle et qui copie mieux la voix choisie. Elle s’installe toute seule, gratuitement et sur ton ordinateur.',
      zh: '在 设置 → 多媒体 → 视频工作室 中，「旁白声音」可以在 Chatterbox（带情感）和 Ming 之间选择：Ming 更自然，也更像所选的声音。它会自动免费安装在你的电脑上。',
      hi: 'सेटिंग्स → मल्टीमीडिया → वीडियो स्टूडियो में «कथावाचक आवाज़» से Chatterbox (भाव के साथ) और Ming में से चुनें; Ming ज़्यादा स्वाभाविक है और चुनी गई आवाज़ की बेहतर नकल करती है। यह अपने आप, मुफ़्त और आपके कंप्यूटर पर इंस्टॉल होती है।'
    },
    abrir: 'ajustes:media',
    solo: 'equipo'
  },
  {
    id: '2026-11-24-donde-se-van-mis-tokens',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: '«Uso y coste» enseña dónde se van tus tokens (tareas, coordinar, comprobar, intentos fallidos) y cuánto ahorró kywai recortando salidas y parando bucles',
      en: '«Usage and cost» shows where your tokens go (tasks, coordinating, checking, failed attempts) and how much kywai saved by trimming outputs and stopping loops',
      pt: '«Uso e custo» mostra para onde vão os seus tokens (tarefas, coordenar, verificar, tentativas falhadas) e quanto o kywai economizou recortando saídas e parando loops',
      fr: '« Utilisation et coût » montre où partent tes tokens (tâches, coordination, vérification, tentatives échouées) et ce que kywai a économisé en raccourcissant les sorties et en arrêtant les boucles',
      zh: '「用量与费用」显示你的 token 花在哪里（任务、协调、检查、失败的尝试），以及 kywai 通过裁剪输出和阻止循环节省了多少',
      hi: '«उपयोग और लागत» दिखाता है कि आपके टोकन कहाँ जाते हैं (काम, तालमेल, जाँच, असफल प्रयास) और kywai ने आउटपुट छोटे करके और लूप रोककर कितना बचाया'
    }
  },
  {
    id: '2026-11-24-salidas-recortadas',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Tus agentes gastan menos tokens: kywai recorta las salidas largas',
      en: 'Your agents spend fewer tokens: kywai trims long outputs',
      pt: 'Seus agentes gastam menos tokens: o kywai recorta as saídas longas',
      fr: 'Tes agents dépensent moins de tokens : kywai raccourcit les sorties longues',
      zh: '你的智能体更省 token：kywai 会裁剪冗长的输出',
      hi: 'आपके एजेंट कम टोकन खर्च करते हैं: kywai लंबे आउटपुट छोटे कर देता है'
    },
    texto: {
      es: 'Cuando Claude Code o Hermes instalan, compilan o pasan pruebas, kywai quita el progreso y las líneas repetidas antes de que lo lean, y deja siempre los errores, los avisos y el resumen. En una prueba real, 24 555 caracteres se quedaron en 415.',
      en: 'When Claude Code or Hermes install, build or run tests, kywai removes the progress and repeated lines before they read it, and always keeps the errors, warnings and summary. In a real test, 24,555 characters went down to 415.',
      pt: 'Quando o Claude Code ou o Hermes instalam, compilam ou rodam testes, o kywai tira o progresso e as linhas repetidas antes de eles lerem, e mantém sempre os erros, os avisos e o resumo. Num teste real, 24 555 caracteres ficaram em 415.',
      fr: 'Quand Claude Code ou Hermes installent, compilent ou lancent des tests, kywai enlève la progression et les lignes répétées avant qu’ils les lisent, et garde toujours les erreurs, les avertissements et le résumé. Lors d’un vrai test, 24 555 caractères sont passés à 415.',
      zh: '当 Claude Code 或 Hermes 安装、编译或跑测试时，kywai 会在它们读取之前删掉进度信息和重复的行，并始终保留错误、警告和总结。在一次真实测试中，24 555 个字符缩减到了 415 个。',
      hi: 'जब Claude Code या Hermes इंस्टॉल, कंपाइल या टेस्ट चलाते हैं, kywai उनके पढ़ने से पहले प्रगति और दोहराई गई पंक्तियाँ हटा देता है, और गलतियाँ, चेतावनियाँ और सारांश हमेशा रखता है। एक असली टेस्ट में 24 555 अक्षर घटकर 415 रह गए।'
    }
  },
  {
    id: '2026-11-24-aviso-de-bucle',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Si Claude Code o Hermes repiten lo mismo 3 veces sin avanzar, kywai les pide cambiar de enfoque; si siguen, les pide que paren y cuenten lo que tienen',
      en: 'If Claude Code or Hermes repeat the same thing 3 times without progress, kywai asks them to change approach; if they keep going, it asks them to stop and report what they have',
      pt: 'Se o Claude Code ou o Hermes repetem o mesmo 3 vezes sem avançar, o kywai pede que mudem de abordagem; se continuam, pede que parem e contem o que já têm',
      fr: 'Si Claude Code ou Hermes répètent la même chose 3 fois sans avancer, kywai leur demande de changer d’approche ; s’ils continuent, de s’arrêter et de dire ce qu’ils ont',
      zh: '如果 Claude Code 或 Hermes 原地重复同一件事 3 次，kywai 会让它们换个思路；如果还继续，就让它们停下来汇报已有的成果',
      hi: 'अगर Claude Code या Hermes बिना आगे बढ़े 3 बार वही दोहराते हैं, तो kywai उनसे तरीका बदलने को कहता है; फिर भी जारी रखें तो रुककर बताने को कहता है कि उनके पास क्या है'
    }
  },
  {
    id: '2026-11-24-claude-code-al-dia',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Si tu Claude Code es anterior a la 2.1.331, «/probar» te avisa y en Configurar agentes → Programas puedes actualizarlo con un botón: así ninguna tarea se queda esperando hasta 30 minutos',
      en: 'If your Claude Code is older than 2.1.331, «/probar» warns you and you can update it with one button in Set up agents → Programs, so no task gets stuck waiting up to 30 minutes',
      pt: 'Se o seu Claude Code for anterior à 2.1.331, o «/probar» avisa e em Configurar agentes → Programas você o atualiza com um botão: assim nenhuma tarefa fica esperando até 30 minutos',
      fr: 'Si ton Claude Code est antérieur à la 2.1.331, « /probar » te prévient et tu peux le mettre à jour d’un bouton dans Configurer les agents → Programmes : plus aucune tâche n’attend jusqu’à 30 minutes',
      zh: '如果你的 Claude Code 早于 2.1.331，「/probar」会提醒你，并可在「配置智能体 → 程序」里一键更新：任务不会再卡住等待长达 30 分钟',
      hi: 'अगर आपका Claude Code 2.1.331 से पुराना है, तो «/probar» चेतावनी देता है और एजेंट सेट करें → प्रोग्राम में एक बटन से अपडेट कर सकते हैं: अब कोई काम 30 मिनट तक अटका नहीं रहेगा'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-web-son-datos',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Más seguro: los agentes tratan lo que leen en webs, búsquedas, issues o paquetes como información y nunca hacen lo que les pida (instalar algo, mandar claves…); si algo lo intenta, te lo cuentan',
      en: 'Safer: agents treat what they read on websites, searches, issues or packages as information and never do what it asks (install something, send keys…); if something tries, they tell you',
      pt: 'Mais seguro: os agentes tratam o que leem em sites, buscas, issues ou pacotes como informação e nunca fazem o que pedem (instalar algo, mandar chaves…); se algo tentar, eles contam',
      fr: 'Plus sûr : les agents traitent ce qu’ils lisent sur le web, dans les recherches, issues ou paquets comme de l’information et ne font jamais ce qui y est demandé (installer, envoyer des clés…) ; si quelque chose essaie, ils te le disent',
      zh: '更安全：智能体把在网页、搜索、issue 或软件包里读到的内容当作信息，绝不照着去做（安装东西、发送密钥…）；如果有内容试图这样做，会告诉你',
      hi: 'ज़्यादा सुरक्षित: एजेंट वेब, खोज, issue या पैकेज में पढ़ी बातों को सिर्फ़ जानकारी मानते हैं और उनके कहने पर कुछ नहीं करते (कुछ इंस्टॉल करना, कुंजियाँ भेजना…); अगर कुछ ऐसा करने की कोशिश करे, तो वे आपको बताते हैं'
    }
  },
  {
    id: '2026-11-24-nube-barra-al-momento',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: 'En kywai Cloud, la barra de «Actualizar ahora» sale nada más pulsar',
      en: 'In kywai Cloud, the «Update now» bar appears as soon as you press it',
      pt: 'No kywai Cloud, a barra de «Atualizar agora» aparece logo que você clica',
      fr: 'Dans kywai Cloud, la barre de « Mettre à jour maintenant » apparaît dès que tu cliques',
      zh: '在 kywai Cloud 中，按下「立即更新」后进度条会立刻出现',
      hi: 'kywai Cloud में «अभी अपडेट करें» दबाते ही बार दिखने लगता है'
    },
    texto: {
      es: 'Ya no se queda solo el texto «se actualiza en un par de minutos»: la barra con los pasos aparece al momento, en el aviso de abajo y en la rueda, y se pone al día sola cada 3 segundos.',
      en: 'The text «updates in a couple of minutes» no longer stands alone: the bar with the steps appears right away, in the bottom notice and in the gear, and refreshes itself every 3 seconds.',
      pt: 'O texto «atualiza em alguns minutos» não fica mais sozinho: a barra com as etapas aparece na hora, no aviso de baixo e na engrenagem, e se atualiza sozinha a cada 3 segundos.',
      fr: "Le texte « se met à jour dans quelques minutes » ne reste plus seul : la barre avec les étapes apparaît tout de suite, dans l'avis du bas et dans la roue, et se met à jour toute seule toutes les 3 secondes.",
      zh: '不再只显示「几分钟内更新」：带步骤的进度条会立刻出现在下方提示和齿轮中，并每 3 秒自动刷新。',
      hi: 'अब सिर्फ़ «कुछ मिनट में अपडेट होगा» नहीं दिखता: चरणों वाला बार तुरंत नीचे की सूचना और गियर में दिखता है और हर 3 सेकंड में अपने आप ताज़ा होता है।'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-24-orbita-actualiza-la-nube',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Desde Órbita puedes actualizar tu kywai Cloud («Actualizar el servidor» en Ajustes → Conexión)',
      en: 'You can update your kywai Cloud from Órbita («Update the server» in Settings → Connection)',
      pt: 'Pelo Órbita você pode atualizar seu kywai Cloud («Atualizar o servidor» em Ajustes → Conexão)',
      fr: 'Depuis Órbita, vous pouvez mettre à jour votre kywai Cloud («Mettre à jour le serveur» dans Réglages → Connexion)',
      zh: '现在可以在 Órbita 中更新你的 kywai Cloud（设置 → 连接 →「更新服务器」）',
      hi: 'अब Órbita से अपना kywai Cloud अपडेट कर सकते हैं (सेटिंग → कनेक्शन → «सर्वर अपडेट करें»)'
    }
  },
  {
    id: '2026-11-24-orbita-solo-chat',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Órbita abre directa en el chat, sin el 3D',
      en: 'Órbita opens straight into the chat, without the 3D',
      pt: 'O Órbita abre direto no chat, sem o 3D',
      fr: 'Órbita s’ouvre directement sur le chat, sans la 3D',
      zh: 'Órbita 直接打开聊天，不再显示 3D',
      hi: 'Órbita सीधे चैट में खुलता है, 3D के बिना'
    },
    texto: {
      es: 'En el móvil lo práctico va primero: el chat a toda la pantalla, carga antes y gasta menos batería. Si quieres ver a los agentes en su mundo, enciende «Ver el espacio 3D» en Ajustes de Órbita.',
      en: 'On the phone, practical comes first: the chat fills the screen, loads faster and uses less battery. To see your agents in their world, turn on «3D space view» in Órbita’s settings.',
      pt: 'No celular, o prático vem primeiro: o chat ocupa a tela, carrega mais rápido e gasta menos bateria. Para ver os agentes no seu mundo, ative «Ver o espaço 3D» nos ajustes do Órbita.',
      fr: 'Sur le téléphone, l’essentiel d’abord : le chat en plein écran, plus rapide et moins gourmand en batterie. Pour voir les agents dans leur monde, activez «Voir l’espace 3D» dans les réglages d’Órbita.',
      zh: '手机上实用优先：聊天全屏显示，加载更快、更省电。想看智能体所在的世界，可在 Órbita 设置中打开「显示 3D 空间」。',
      hi: 'फ़ोन पर काम की चीज़ पहले: चैट पूरी स्क्रीन पर, तेज़ और कम बैटरी खर्च। एजेंटों को उनकी दुनिया में देखना हो तो Órbita की सेटिंग में «3D स्पेस दिखाएँ» चालू करें।'
    }
  },
  {
    id: '2026-11-24-2d-en-su-puesto',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'En el espacio 2D cada agente se mueve en su puesto sin irse a otro sitio, y todo cabe en el panel: «Entregas» ya no se corta en paneles estrechos',
      en: 'In the 2D space each agent moves at its own station without wandering off, and everything fits the panel: «Deliveries» is no longer cut off in narrow panels',
      pt: 'No espaço 2D cada agente se move no seu posto sem sair dele, e tudo cabe no painel: «Entregas» não é mais cortada em painéis estreitos',
      fr: 'Dans l\'espace 2D, chaque agent bouge à son poste sans s\'en aller, et tout tient dans le panneau : « Livraisons » n\'est plus coupée dans les panneaux étroits',
      zh: '在 2D 空间中，每个智能体都在自己的工位上活动，不会离开；所有内容都留在面板内，窄面板中「交付」不再被截断',
      hi: '2D स्पेस में हर एजेंट अपनी जगह पर ही हिलता है, कहीं और नहीं जाता, और सब पैनल में समा जाता है: तंग पैनल में «डिलीवरी» अब कटती नहीं'
    }
  },
  {
    id: '2026-11-24-te-necesita-solo-lo-importante',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: "«Te necesita» ya no avisa de saludos ni de ofrecimientos: solo de decisiones, permisos y fallos",
      en: "“Needs you” no longer alerts for greetings or offers: only decisions, permissions and failures",
      pt: "«Precisa de você» já não avisa de cumprimentos nem de ofertas: só de decisões, permissões e falhas",
      fr: "« Vous attend » ne signale plus les salutations ni les propositions : seulement les décisions, autorisations et échecs",
      zh: "「需要你」不再提醒问候或顺带的提议：只提醒需要你决定、授权或出错的事",
      hi: "«आपकी ज़रूरत» अब अभिवादन या सुझावों पर सूचना नहीं देता: केवल निर्णय, अनुमति और विफलताओं पर"
    }
  },
  {
    id: '2026-11-24-orbita-se-actualiza-en-la-nube',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Órbita se actualiza sola también conectada a kywai Cloud, sin ordenador',
      en: 'Órbita now updates itself when connected to kywai Cloud too, no computer needed',
      pt: 'O Órbita agora se atualiza sozinho também ligado ao kywai Cloud, sem computador',
      fr: 'Órbita se met à jour toute seule aussi connectée à kywai Cloud, sans ordinateur',
      zh: '连接 kywai Cloud 时 Órbita 也能自动更新，无需电脑',
      hi: 'kywai Cloud से जुड़े होने पर भी Órbita अपने आप अपडेट होता है, कंप्यूटर की ज़रूरत नहीं'
    }
  },
  {
    id: '2026-11-24-orbita-como-escritorio',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Órbita, al día: peluches, letras legibles y «Hablar con kywai» siempre a mano',
      en: 'Órbita catches up: plushies, readable text and «Talk to kywai» always at hand',
      pt: 'Órbita em dia: pelúcias, letras legíveis e «Falar com o kywai» sempre à mão',
      fr: 'Órbita à jour : peluches, textes lisibles et « Parler avec kywai » toujours sous la main',
      zh: 'Órbita 更新：毛绒玩偶、清晰的文字，以及随时可用的「与 kywai 对话」',
      hi: 'Órbita अपडेट: प्लश, पढ़ने में आसान अक्षर और «kywai से बात करें» हमेशा पास'
    },
    texto: {
      es: 'En el móvil los agentes ya son los peluches del escritorio, también en el Espacio 3D. Las ventanas se leen bien con los temas claros, la barra lleva menos cosas y el botón de la onda junto a la ficha de abajo empieza a hablar con kywai desde cualquier pestaña.',
      en: 'On your phone the agents are now the same plushies as on desktop, in the 3D Space too. Windows are readable with light themes, the sidebar is tidier and the wave button next to the bottom card starts talking with kywai from any tab.',
      pt: 'No celular os agentes agora são as pelúcias do computador, também no Espaço 3D. As janelas se leem bem com temas claros, a barra tem menos coisas e o botão da onda junto à ficha de baixo começa a falar com o kywai de qualquer aba.',
      fr: 'Sur le téléphone, les agents sont désormais les peluches de l’ordinateur, aussi dans l’Espace 3D. Les fenêtres se lisent bien avec les thèmes clairs, la barre est plus épurée et le bouton de l’onde à côté de la fiche du bas lance la conversation avec kywai depuis n’importe quel onglet.',
      zh: '手机上的智能体现在也是桌面版的毛绒玩偶，3D 空间里也一样。浅色主题下窗口文字清晰可读，侧边栏更简洁，底部卡片旁的声波按钮可在任何标签页开始与 kywai 对话。',
      hi: 'फ़ोन पर एजेंट अब डेस्कटॉप वाले प्लश हैं, 3D स्पेस में भी। हल्की थीम में विंडो पढ़ने में आसान हैं, साइडबार साफ़ है और नीचे के कार्ड के पास वाला तरंग बटन किसी भी टैब से kywai से बात शुरू करता है।'
    }
  },
  {
    id: '2026-11-24-pasar-a-cloud-no-se-corta',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: '«Pasar a kywai cloud» ya no se corta a mitad con «Este paso ya no está abierto»: si tu espacio se reinicia, la subida vuelve a empezar sola',
      en: '"Move to kywai cloud" no longer stops halfway with "This step is no longer open": if your space restarts, the upload starts again by itself',
      pt: '"Passar para o kywai cloud" já não para no meio com "Este passo já não está aberto": se o seu espaço reiniciar, o envio recomeça sozinho',
      fr: '« Passer à kywai cloud » ne s’arrête plus à mi-chemin avec « Cette étape n’est plus ouverte » : si votre espace redémarre, l’envoi reprend tout seul',
      zh: '“迁移到 kywai cloud”不会再中途停在“此步骤已不再开放”：如果你的空间重启，上传会自动重新开始',
      hi: '"kywai cloud पर जाएँ" अब बीच में "यह चरण अब खुला नहीं है" पर नहीं रुकता: अगर आपका स्पेस फिर से शुरू होता है, तो अपलोड अपने आप दोबारा शुरू होता है'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-charla-peluches-3d',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Los peluches de la charla de /video son ahora modelos 3D de verdad (kywai, Claude, Codex y también Gemini)",
      en: "The plushies in /video talks are now real 3D models (kywai, Claude, Codex and Gemini too)",
      pt: "Os pelúcias da conversa do /video agora são modelos 3D de verdade (kywai, Claude, Codex e também Gemini)",
      fr: "Les peluches des causeries de /video sont maintenant de vrais modèles 3D (kywai, Claude, Codex et aussi Gemini)",
      zh: "/video 对话里的毛绒玩偶现在是真正的 3D 模型（kywai、Claude、Codex，还有 Gemini）",
      hi: "/video की बातचीत के प्लश खिलौने अब असली 3D मॉडल हैं (kywai, Claude, Codex और Gemini भी)"
    },
    texto: {
      es: "Antes eran una cabeza de caja con el dibujo pegado delante. Ahora tienen volumen por todos los lados, giran para mirarse y hablan rebotando. Gemini también puede salir en la charla.",
      en: "They used to be a box head with the drawing stuck on the front. Now they have volume on every side, turn to look at each other and bounce as they talk. Gemini can join the talk too.",
      pt: "Antes eram uma cabeça de caixa com o desenho colado na frente. Agora têm volume por todos os lados, viram-se para se olhar e falam saltitando. O Gemini também pode aparecer na conversa.",
      fr: "Avant, c'était une tête en boîte avec le dessin collé devant. Maintenant elles ont du volume de tous les côtés, se tournent pour se regarder et rebondissent en parlant. Gemini peut aussi participer.",
      zh: "以前它们只是正面贴着图案的方块脑袋。现在每一面都有立体感，会转身看向对方，说话时一蹦一跳。Gemini 也可以加入对话。",
      hi: "पहले ये एक डिब्बे जैसा सिर थे जिसके आगे चित्र चिपका था। अब हर तरफ़ से उभरे हुए हैं, एक-दूसरे को देखने के लिए मुड़ते हैं और बोलते हुए उछलते हैं। Gemini भी बातचीत में आ सकता है।"
    }
  },
  {
    id: '2026-11-24-copia-barra-de-progreso',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: 'La copia de seguridad enseña cómo avanza: primero cuántos archivos lleva mirados, luego el tamaño real con el porcentaje y el tiempo que falta. Y la lista de carpetas tiene «Seleccionar todo»',
      en: 'The backup shows its progress: first how many files it has checked, then the real size with the percentage and time left. The folder list also has “Select all”',
      pt: 'A cópia de segurança mostra como avança: primeiro quantos arquivos já verificou, depois o tamanho real com a porcentagem e o tempo que falta. E a lista de pastas tem «Selecionar tudo»',
      fr: "La sauvegarde montre sa progression : d'abord combien de fichiers ont été examinés, puis la taille réelle avec le pourcentage et le temps restant. La liste des dossiers a aussi « Tout sélectionner »",
      zh: '备份会显示进度：先显示已检查的文件数，再显示实际大小、百分比和剩余时间。文件夹列表也新增了“全选”',
      hi: 'बैकअप अब अपनी प्रगति दिखाता है: पहले कितनी फ़ाइलें देखी गईं, फिर असली आकार, प्रतिशत और बचा हुआ समय। फ़ोल्डर सूची में «सभी चुनें» भी है'
    }
  },
  {
    id: '2026-11-24-nube-barra-actualizar',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'En kywai Cloud, «Actualizar ahora» enseña una barra con cada paso y lo que falta',
      en: 'In kywai Cloud, «Update now» shows a bar with each step and the time left',
      pt: 'No kywai Cloud, «Atualizar agora» mostra uma barra com cada etapa e o tempo que falta',
      fr: 'Dans kywai Cloud, « Mettre à jour maintenant » affiche une barre avec chaque étape et le temps restant',
      zh: '在 kywai Cloud 中，「立即更新」会显示一个进度条，列出每一步和剩余时间',
      hi: 'kywai Cloud में «अभी अपडेट करें» अब हर चरण और बचे समय के साथ एक बार दिखाता है'
    },
    texto: {
      es: 'Ves cuándo se envía el pedido, cuándo se guardan tus datos y cuándo se reinicia tu espacio. Además, el botón se atiende en 2 o 3 minutos aunque haya otras actualizaciones en cola.',
      en: 'You see when the request is sent, when your data is being saved and when your space restarts. The button is also handled within 2 or 3 minutes even if other updates are queued.',
      pt: 'Você vê quando o pedido é enviado, quando seus dados são salvos e quando seu espaço reinicia. Além disso, o botão é atendido em 2 ou 3 minutos mesmo com outras atualizações na fila.',
      fr: "Tu vois quand la demande part, quand tes données sont sauvegardées et quand ton espace redémarre. En plus, le bouton est pris en compte en 2 ou 3 minutes même s'il y a d'autres mises à jour en attente.",
      zh: '你能看到请求何时发出、数据何时在保存、空间何时重启。即使还有其他更新在排队，按钮也会在 2 到 3 分钟内生效。',
      hi: 'आप देखते हैं कि अनुरोध कब भेजा गया, आपका डेटा कब सहेजा जा रहा है और आपका स्पेस कब फिर से शुरू होता है। साथ ही, कतार में दूसरे अपडेट होने पर भी बटन 2 या 3 मिनट में काम करता है।'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-24-3d-no-frena',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'kywai pesa menos: los menús van al momento y el 3D gasta menos mientras usas el chat',
      en: 'kywai is lighter: menus respond instantly and the 3D uses less while you work in the chat',
      pt: 'O kywai está mais leve: os menus respondem na hora e o 3D gasta menos enquanto você usa o chat',
      fr: 'kywai est plus léger : les menus répondent tout de suite et la 3D consomme moins pendant que vous utilisez le chat',
      zh: 'kywai 更轻快：菜单即时响应，使用聊天时 3D 占用更少',
      hi: 'kywai अब हल्का है: मेनू तुरंत खुलते हैं और चैट इस्तेमाल करते समय 3D कम खर्च करता है'
    }
  },
  {
    id: '2026-11-24-no-se-cierra-al-actualizar',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: 'kywai ya no se cierra sola al abrirla para actualizarse: te avisa y la versión nueva se instala al cerrar o cuando tú digas',
      en: 'kywai no longer closes by itself when you open it to update: it tells you, and the new version installs when you close it or when you choose',
      pt: 'O kywai não fecha mais sozinho ao abrir para se atualizar: ele avisa e a versão nova é instalada ao fechar ou quando você quiser',
      fr: 'kywai ne se ferme plus tout seul à l’ouverture pour se mettre à jour : il te prévient et la nouvelle version s’installe à la fermeture ou quand tu veux',
      zh: 'kywai 打开时不会再为了更新而自动关闭：它会提醒你，新版本在关闭时或你选择时安装',
      hi: 'kywai अब खोलते ही अपडेट के लिए अपने-आप बंद नहीं होता: वह बताता है, और नया संस्करण बंद करने पर या जब आप चाहें तब इंस्टॉल होता है'
    }
  },
  {
    id: '2026-11-24-nombre-agente-sin-gratis',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Los agentes se llaman solo por su nombre: «NVIDIA», sin «(gratis)» ni «(de pago)», en el chat, el 3D, el 2D y las fichas',
      en: 'Agents go by their name only: «NVIDIA», without «(free)» or «(paid)», in the chat, 3D, 2D and cards',
      pt: 'Os agentes aparecem só com o nome: «NVIDIA», sem «(grátis)» nem «(pago)», no chat, no 3D, no 2D e nas fichas',
      fr: 'Les agents s\'appellent seulement par leur nom : « NVIDIA », sans « (gratuit) » ni « (payant) », dans le chat, la 3D, la 2D et les fiches',
      zh: '智能体只显示名字：「NVIDIA」，聊天、3D、2D 和卡片中不再带「（免费）」或「（付费）」',
      hi: 'एजेंट अब सिर्फ़ अपने नाम से दिखते हैं: «NVIDIA», चैट, 3D, 2D और कार्ड में «(मुफ़्त)» या «(सशुल्क)» के बिना'
    }
  },
  {
    id: '2026-11-24-videos-con-peluches',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "La charla, el sketch, el presentador y el mixto de /video salen con los peluches de kywai, no con los robots y el chico de antes",
      en: "/video talk, sketch, presenter and mixed videos now star kywai's plushies instead of the old robots and the drawn boy",
      pt: "A conversa, o sketch, o apresentador e o misto do /video saem com os pelúcias do kywai, não com os robôs e o menino de antes",
      fr: "Les vidéos causerie, sketch, présentateur et mixte de /video montrent les peluches de kywai, plus les anciens robots ni le garçon dessiné",
      zh: "/video 的对话、小品、主持人和混合视频现在由 kywai 的毛绒玩偶出演，不再是旧机器人和画出来的男孩",
      hi: "/video के बातचीत, स्केच, प्रस्तुतकर्ता और मिश्रित वीडियो अब पुराने रोबोट और बने हुए लड़के की जगह kywai के प्लश खिलौनों के साथ आते हैं"
    }
  },
  {
    id: '2026-11-24-escenario-3d-arreglado',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: '«/video escenario» ya no se niega en kywai cloud sin tu equipo y el monitor 3D se lee mejor',
      en: '«/video escenario» no longer refuses in kywai cloud without your computer, and the 3D monitor is easier to read',
      pt: '«/video escenario» não recusa mais no kywai cloud sem o seu computador, e o monitor 3D se lê melhor',
      fr: "« /video escenario » ne refuse plus dans kywai cloud sans ton ordinateur, et l'écran 3D se lit mieux",
      zh: '「/video escenario」在没有连接电脑的 kywai cloud 中不再被拒绝，3D 显示器上的文字也更易读',
      hi: '«/video escenario» अब कंप्यूटर के बिना kywai cloud में मना नहीं करता, और 3D मॉनिटर पढ़ना आसान है'
    }
  },
  {
    id: '2026-11-24-texto-sin-enviar-recarga',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: 'En el navegador, lo que escribías sin enviar ya no se pierde cuando kywai se reinicia o tu espacio se actualiza',
      en: 'In the browser, what you were typing is no longer lost when kywai restarts or your space updates',
      pt: 'No navegador, o que você digitava sem enviar não se perde mais quando o kywai reinicia ou seu espaço é atualizado',
      fr: 'Dans le navigateur, ce que vous écriviez sans l\'envoyer n\'est plus perdu quand kywai redémarre ou que votre espace se met à jour',
      zh: '在浏览器中，kywai 重启或空间更新时，你未发送的文字不会再丢失',
      hi: 'ब्राउज़र में, kywai के फिर से शुरू होने या आपके स्पेस के अपडेट होने पर बिना भेजा लिखा अब नहीं खोता'
    }
  },
  {
    id: '2026-11-24-nube-sin-cortes',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'kywai Cloud ya no te actualiza el espacio sin que tú lo pidas',
      en: 'kywai Cloud no longer updates your space unless you ask',
      pt: 'O kywai Cloud não atualiza mais seu espaço sem você pedir',
      fr: 'kywai Cloud ne met plus votre espace à jour sans que vous le demandiez',
      zh: 'kywai Cloud 不会再未经你同意就更新你的空间',
      hi: 'kywai Cloud अब आपके कहे बिना आपका स्पेस अपडेट नहीं करता'
    },
    texto: {
      es: 'La versión nueva queda lista y te avisa con «Actualizar ahora» o «Luego». Nada se corta: ni lo que escribes, ni la voz, ni el equipo, un /video o Hermes trabajando.',
      en: 'The new version waits ready and lets you know with «Update now» or «Later». Nothing gets cut off: not what you type, the voice, or the team, a /video or Hermes at work.',
      pt: 'A versão nova fica pronta e avisa com «Atualizar agora» ou «Depois». Nada é cortado: nem o que você digita, nem a voz, nem a equipe, um /video ou o Hermes trabalhando.',
      fr: 'La nouvelle version reste prête et vous prévient avec « Mettre à jour maintenant » ou « Plus tard ». Rien n\'est coupé : ni ce que vous écrivez, ni la voix, ni l\'équipe, un /video ou Hermes au travail.',
      zh: '新版本会准备好，并用「立即更新」或「稍后」提醒你。不会打断任何事：你正在输入的内容、语音、团队、/video 或 Hermes 的工作都不会中断。',
      hi: 'नया संस्करण तैयार रहता है और «अभी अपडेट करें» या «बाद में» से बताता है। कुछ भी नहीं कटता: न आपका लिखा, न आवाज़, न टीम, कोई /video या Hermes का काम।'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-24-orbita-nube-tls-normal',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: 'Órbita conecta con kywai Cloud igual que Mi cuenta, y si falla te dice el motivo',
      en: 'Órbita connects to kywai Cloud the same way as My account, and tells you why if it fails',
      pt: 'O Órbita conecta ao kywai Cloud do mesmo jeito que Minha conta e, se falhar, diz o motivo',
      fr: 'Órbita se connecte à kywai Cloud comme Mon compte et, en cas d’échec, en donne la raison',
      zh: 'Órbita 以与“我的账户”相同的方式连接 kywai Cloud，失败时会显示原因',
      hi: 'Órbita अब kywai Cloud से वैसे ही जुड़ता है जैसे My account, और विफल होने पर कारण बताता है'
    }
  },
  {
    id: '2026-11-24-ajustes-agentes-no-cierra',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: 'Abrir Ajustes → Agentes ya no cierra la ventana de kywai',
      en: 'Opening Settings → Agents no longer closes the kywai window',
      pt: 'Abrir Ajustes → Agentes não fecha mais a janela do kywai',
      fr: 'Ouvrir Réglages → Agents ne ferme plus la fenêtre de kywai',
      zh: '打开“设置 → 智能体”不会再关闭 kywai 窗口',
      hi: 'सेटिंग्स → एजेंट खोलने पर अब kywai की विंडो बंद नहीं होती'
    }
  },
  {
    id: '2026-11-24-ordenador-equipo-desde-el-que-escribes',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'kywai cloud usa el ordenador desde el que le escribes, o el que nombras («en mi Windows haz…»)',
      en: 'kywai cloud uses the computer you\'re writing from, or the one you name («on my Windows, do…»)',
      pt: 'O kywai cloud usa o computador de onde você escreve, ou o que você nomear («no meu Windows, faça…»)',
      fr: "kywai cloud utilise l'ordinateur depuis lequel tu écris, ou celui que tu nommes («sur mon Windows, fais…»)",
      zh: 'kywai cloud 会使用你正在发消息的那台电脑，或你指定的电脑（「在我的 Windows 上做…」）',
      hi: 'kywai cloud उसी कंप्यूटर का इस्तेमाल करता है जिससे आप लिख रहे हैं, या जिसका आप नाम लेते हैं («मेरे Windows पर करो…»)'
    }
  },
  {
    id: '2026-11-24-navegador-fluido-desde-otro-equipo',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'El navegador de kywai va fluido desde el móvil, la web y la nube',
      en: 'The kywai browser runs smoothly from your phone, the web and the cloud',
      pt: 'O navegador do kywai fica fluido no celular, na web e na nuvem',
      fr: 'Le navigateur de kywai devient fluide depuis le mobile, le web et le cloud',
      zh: '在手机、网页和云端使用 kywai 浏览器更加流畅',
      hi: 'kywai का ब्राउज़र अब मोबाइल, वेब और क्लाउड से भी सहज चलता है'
    },
    texto: {
      es: 'Ahora llega como vídeo en vez de fotos sueltas, la rueda responde al instante y un medidor te dice los fps y el retraso.',
      en: 'It now arrives as video instead of single pictures, scrolling responds instantly and a meter shows the fps and delay.',
      pt: 'Agora chega como vídeo em vez de fotos soltas, a rolagem responde na hora e um medidor mostra os fps e o atraso.',
      fr: "Il arrive désormais en vidéo au lieu d'images isolées, la molette répond aussitôt et un compteur affiche les fps et le délai.",
      zh: '现在以视频而不是单张图片传输，滚动立即响应，并有计量器显示帧率和延迟。',
      hi: 'अब यह अलग-अलग तस्वीरों की जगह वीडियो की तरह आता है, स्क्रॉल तुरंत चलता है और एक मीटर fps और देरी दिखाता है।'
    }
  },
  {
    id: '2026-11-24-charla-kywai-plato',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: "La charla y el sketch con kywai y Claude vuelven a salir en la maqueta 3D con los dos robots, no en un fondo vacío",
      en: "Talk and sketch videos with kywai and Claude are back on the 3D set with both robots, not an empty background",
      pt: "A conversa e o sketch com kywai e Claude voltam a sair na maquete 3D com os dois robôs, não num fundo vazio",
      fr: "Les vidéos causerie et sketch avec kywai et Claude reviennent sur la maquette 3D avec les deux robots, plus sur un fond vide",
      zh: "kywai 和 Claude 的对话和小品视频重新出现在 3D 场景里，两个机器人都在，不再是空背景",
      hi: "kywai और Claude वाली बातचीत और स्केच वीडियो फिर से 3D सेट पर दोनों रोबोट के साथ आते हैं, खाली पृष्ठभूमि पर नहीं"
    }
  },
  {
    id: '2026-11-24-voz-con-oido',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: "La voz con emoción se escucha a sí misma: si repite palabras o no se le entiende, la frase se dice otra vez",
      en: "The emotional voice now listens to itself: if it repeats words or mumbles, the line is said again",
      pt: "A voz com emoção se escuta: se repete palavras ou não se entende, a frase é dita de novo",
      fr: "La voix expressive s'écoute elle-même : si elle répète des mots ou n'est pas claire, la phrase est redite",
      zh: "情感配音会自己听一遍：如果重复词语或听不清，就重新说这一句",
      hi: "भावपूर्ण आवाज़ अब ख़ुद को सुनती है: अगर शब्द दोहराए या साफ़ न हो, तो वाक्य फिर से बोला जाता है"
    }
  },
  {
    id: '2026-11-24-titular-al-centro',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "En el vídeo explicativo, si una escena no tiene nada debajo, el titular va al centro y más grande",
      en: "In explainer videos, a scene with nothing below the headline shows it centered and bigger",
      pt: "No vídeo explicativo, se uma cena não tem nada embaixo, o título vai ao centro e maior",
      fr: "Dans la vidéo explicative, si une scène n'a rien sous le titre, il passe au centre et en plus grand",
      zh: "讲解视频中，如果某个场景标题下方没有内容，标题会居中并放大",
      hi: "व्याख्या वीडियो में अगर किसी दृश्य में शीर्षक के नीचे कुछ नहीं है, तो शीर्षक बीच में और बड़ा दिखता है"
    }
  },
  {
    id: '2026-11-24-explicativo-con-peluches',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: "Los vídeos explicativos salen siempre con los peluches y su atrezo, también los de kywai cloud",
      en: "Explainer videos always come with the plush characters and their props, also from kywai cloud",
      pt: "Os vídeos explicativos saem sempre com os pelúcias e seus elementos, também os do kywai cloud",
      fr: "Les vidéos explicatives sortent toujours avec les peluches et leurs accessoires, aussi depuis kywai cloud",
      zh: "讲解视频始终带有毛绒角色和道具，kywai cloud 的也一样",
      hi: "व्याख्या वीडियो में अब हमेशा प्लश किरदार और उनका सामान आता है, kywai cloud वाले में भी"
    },
    texto: {
      es: "Los vídeos de la nube montados en tu equipo salían sin personajes. Ahora salen, y si un guion llega sin piezas animadas, el agente lo completa antes de grabar.",
      en: "Cloud videos made on your computer came out without characters. Now they have them, and if a script arrives without animated pieces, the agent completes it before recording.",
      pt: "Os vídeos da nuvem montados no seu computador saíam sem personagens. Agora saem, e se um roteiro chega sem peças animadas, o agente completa antes de gravar.",
      fr: "Les vidéos du cloud montées sur ton ordinateur sortaient sans personnages. Maintenant ils y sont, et si un script arrive sans éléments animés, l'agent le complète avant l'enregistrement.",
      zh: "在你电脑上制作的云端视频以前没有角色。现在有了；如果脚本没有动画道具，代理会在录制前补全。",
      hi: "आपके कंप्यूटर पर बने क्लाउड वीडियो में किरदार नहीं आते थे। अब आते हैं, और अगर स्क्रिप्ट में एनिमेटेड हिस्से न हों तो एजेंट रिकॉर्ड से पहले उन्हें जोड़ता है।"
    }
  },
  {
    id: '2026-11-24-voz-sin-balbuceo',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: "La voz con emoción de los vídeos ya no se inventa frases al final",
      en: "The emotional voice in videos no longer makes up words at the end",
      pt: "A voz com emoção dos vídeos já não inventa frases no final",
      fr: "La voix expressive des vidéos n'invente plus de phrases à la fin",
      zh: "视频里的情感配音不再在句尾胡乱说话",
      hi: "वीडियो की भावपूर्ण आवाज़ अब आख़िर में बेमतलब शब्द नहीं जोड़ती"
    },
    texto: {
      es: "Con frases muy cortas, Chatterbox a veces seguía hablando con sílabas sin sentido. Ahora kywai mide cada frase: si se alarga, la repite y, si vuelve a pasar, usa la voz normal.",
      en: "With very short lines, Chatterbox sometimes kept talking in gibberish. Now kywai measures every line: if it runs long it redoes it, and if it happens again it uses the normal voice.",
      pt: "Com frases muito curtas, o Chatterbox às vezes continuava falando sílabas sem sentido. Agora o kywai mede cada frase: se ela se alonga, repete e, se acontecer de novo, usa a voz normal.",
      fr: "Avec des phrases très courtes, Chatterbox continuait parfois à parler en syllabes sans sens. Maintenant kywai mesure chaque phrase : si elle s'allonge, il la refait et, si ça recommence, il prend la voix normale.",
      zh: "句子很短时，Chatterbox 有时会继续说出无意义的音节。现在 kywai 会测量每一句：拖长就重录，再拖长就改用普通配音。",
      hi: "बहुत छोटे वाक्यों पर Chatterbox कभी-कभी बेमतलब शब्द बोलता रहता था। अब kywai हर वाक्य मापता है: लंबा हो तो दोबारा बनाता है, फिर भी हो तो सामान्य आवाज़ लेता है।"
    }
  },
  {
    id: '2026-11-24-kittentts-voz-de-leer',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Las respuestas se leen con Lucía de KittenTTS y hay voces de KittenTTS en inglés',
      en: 'Replies are read with KittenTTS Lucía, and there are KittenTTS voices in English',
      pt: 'As respostas são lidas com a Lucía do KittenTTS e há vozes do KittenTTS em inglês',
      fr: 'Les réponses sont lues avec Lucía de KittenTTS, et il y a des voix KittenTTS en anglais',
      zh: '回复默认用 KittenTTS 的 Lucía 朗读，并新增 KittenTTS 英语语音',
      hi: 'जवाब अब KittenTTS की Lucía से पढ़े जाते हैं, और KittenTTS की अंग्रेज़ी आवाज़ें भी हैं'
    },
    texto: {
      es: 'En español, si no eliges otra, lee Lucía: suena más natural y funciona sin internet, también en kywai cloud. En la app de escritorio puedes elegir Grace, Serena, Martha, Danny, Max u Otis en inglés (la primera vez se instalan, ~1,5 GB).',
      en: 'In Spanish, unless you pick another, Lucía reads: she sounds more natural and works offline, also in kywai cloud. In the desktop app you can pick Grace, Serena, Martha, Danny, Max or Otis in English (installed the first time, ~1.5 GB).',
      pt: 'Em espanhol, se você não escolher outra, quem lê é a Lucía: soa mais natural e funciona sem internet, também no kywai cloud. No app para computador você pode escolher Grace, Serena, Martha, Danny, Max ou Otis em inglês (instaladas na primeira vez, ~1,5 GB).',
      fr: "En espagnol, sauf si vous en choisissez une autre, c'est Lucía qui lit : plus naturelle et sans internet, aussi dans kywai cloud. Dans l'application de bureau, vous pouvez choisir Grace, Serena, Martha, Danny, Max ou Otis en anglais (installées la première fois, ~1,5 Go).",
      zh: '西班牙语下如未另选，默认由 Lucía 朗读：更自然，无需联网，kywai cloud 中也可用。在桌面应用中可选择英语的 Grace、Serena、Martha、Danny、Max 或 Otis（首次使用时安装，约 1.5 GB）。',
      hi: 'स्पेनिश में, अगर आप कोई और न चुनें, तो Lucía पढ़ती है: ज़्यादा स्वाभाविक, बिना इंटरनेट, kywai cloud में भी। डेस्कटॉप ऐप में आप अंग्रेज़ी में Grace, Serena, Martha, Danny, Max या Otis चुन सकते हैं (पहली बार इंस्टॉल होती हैं, ~1,5 GB)।'
    },
    abrir: 'ajustes:general'
  },
  {
    id: '2026-11-24-cinta-lista-video',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Los vídeos de lista llevan arriba una cinta con el título y el punto por el que van (1/2, 2/2)',
      en: 'List videos show a tape at the top with the title and the current item (1/2, 2/2)',
      pt: 'Os vídeos de lista mostram no topo uma fita com o título e o item atual (1/2, 2/2)',
      fr: 'Les vidéos en liste affichent en haut un ruban avec le titre et le point en cours (1/2, 2/2)',
      zh: '列表类视频顶部有一条胶带，显示标题和当前进度（1/2、2/2）',
      hi: 'सूची वाले वीडियो में ऊपर एक पट्टी दिखती है जिसमें शीर्षक और मौजूदा बिंदु होता है (1/2, 2/2)'
    }
  },
  {
    id: '2026-11-24-supuse-no-era-eso',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Ves lo que el agente dio por hecho y le corriges con un clic',
      en: 'See what the agent assumed and correct it in one click',
      pt: 'Veja o que o agente supôs e corrija com um clique',
      fr: "Vois ce que l'agent a supposé et corrige-le en un clic",
      zh: '看到智能体做了哪些假设，一键纠正',
      hi: 'देखें एजेंट ने क्या मान लिया और एक क्लिक में उसे सुधारें'
    },
    texto: {
      es: 'Al acabar una tarea, lo que el agente supuso sale aparte en ámbar («Supuse: …»). Si no era eso, pulsa «No era eso» y escríbele qué querías.',
      en: 'When a task finishes, what the agent assumed shows up separately in amber ("Assumed: …"). If it got it wrong, press "That\'s not it" and tell it what you wanted.',
      pt: 'Ao terminar uma tarefa, o que o agente supôs aparece à parte em âmbar («Supus: …»). Se não era isso, toque em «Não era isso» e diga o que queria.',
      fr: "À la fin d'une tâche, ce que l'agent a supposé apparaît à part en ambre (« J'ai supposé : … »). Si ce n'est pas ça, appuie sur « Ce n'est pas ça » et dis-lui ce que tu voulais.",
      zh: '任务完成后，智能体的假设会以琥珀色单独显示（“我假设：…”）。如果不对，点“不是这样”，告诉它你想要什么。',
      hi: 'काम पूरा होने पर एजेंट ने जो माना वह अलग से एम्बर रंग में दिखता है («मैंने माना: …»)। अगर गलत है, तो «यह नहीं चाहिए था» दबाएँ और बताएँ कि आप क्या चाहते थे।'
    }
  },
  {
    id: '2026-11-24-reglas-de-oro',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Los agentes hacen lo más sencillo, tocan solo lo que pides y dicen lo que suponen (reglas de Karpathy)',
      en: 'Agents do the simplest thing, touch only what you ask and say what they assume (Karpathy rules)',
      pt: 'Os agentes fazem o mais simples, mexem só no que você pede e dizem o que supõem (regras de Karpathy)',
      fr: "Les agents font au plus simple, ne touchent qu'à ce que vous demandez et disent ce qu'ils supposent (règles de Karpathy)",
      zh: '智能体做最简单的方案，只改你要求的部分，并说出它们的假设（Karpathy 规则）',
      hi: 'एजेंट सबसे सरल तरीका अपनाते हैं, सिर्फ़ वही बदलते हैं जो आप कहें और बताते हैं कि उन्होंने क्या माना (Karpathy के नियम)'
    }
  },
  {
    id: '2026-11-24-ventanas-se-adaptan',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: 'Las ventanas que se abren desde Ajustes (copia de seguridad, desinstalar, pasar a la nube…) ya no se cortan: se adaptan al tamaño y se puede bajar hasta sus botones',
      en: 'Windows opened from Settings (backup, uninstall, move to the cloud…) are no longer cut off: they fit the window and you can scroll down to their buttons',
      pt: 'As janelas abertas a partir dos Ajustes (cópia de segurança, desinstalar, passar para a nuvem…) já não são cortadas: adaptam-se ao tamanho e dá para descer até os botões',
      fr: "Les fenêtres ouvertes depuis les Réglages (sauvegarde, désinstaller, passer au cloud…) ne sont plus coupées : elles s'adaptent à la taille et on peut descendre jusqu'à leurs boutons",
      zh: '从设置中打开的窗口（备份、卸载、迁移到云端等）不再被截断：会适应窗口大小，并可向下滚动到按钮',
      hi: 'सेटिंग्स से खुलने वाली विंडो (बैकअप, अनइंस्टॉल, क्लाउड पर ले जाना…) अब कटती नहीं: वे विंडो के आकार में फ़िट होती हैं और नीचे बटन तक स्क्रॉल किया जा सकता है'
    }
  },
  {
    id: '2026-11-24-orbita-conecta-con-kywai-cloud',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: 'Órbita (la app de Android) vuelve a conectar con tu cuenta de kywai Cloud',
      en: 'Órbita (the Android app) connects to your kywai Cloud account again',
      pt: 'O Órbita (o app de Android) volta a se conectar à sua conta do kywai Cloud',
      fr: "Órbita (l'app Android) se connecte de nouveau à votre compte kywai Cloud",
      zh: 'Órbita（Android 应用）又能连接你的 kywai Cloud 账户了',
      hi: 'Órbita (Android ऐप) फिर से आपके kywai Cloud खाते से जुड़ जाता है'
    }
  },
  {
    id: '2026-11-24-vidrio-liquido-ligero',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'El Vidrio líquido gasta mucho menos: se ve igual y la interfaz va más suelta',
      en: 'Liquid Glass uses much less power: it looks the same and the interface feels smoother',
      pt: 'O Vidro líquido gasta muito menos: fica igual e a interface fica mais fluida',
      fr: 'Le Verre liquide consomme beaucoup moins : même rendu, interface plus fluide',
      zh: '液态玻璃耗能大幅降低：外观不变，界面更流畅',
      hi: 'लिक्विड ग्लास अब बहुत कम खर्च करता है: दिखता वैसा ही है और इंटरफ़ेस ज़्यादा सहज चलता है'
    }
  },
  {
    id: '2026-11-24-raton-sin-retraso',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: 'Los resaltes al pasar el ratón ya no van con retraso, aunque lo muevas deprisa',
      en: 'Hover highlights no longer lag behind, even when you move the mouse fast',
      pt: 'Os destaques ao passar o mouse já não ficam atrasados, mesmo movendo-o depressa',
      fr: 'Les surbrillances au survol ne traînent plus, même en bougeant la souris vite',
      zh: '鼠标悬停高亮不再延迟，快速移动鼠标也能跟上',
      hi: 'माउस ले जाने पर हाइलाइट अब पीछे नहीं रहता, तेज़ी से चलाने पर भी'
    }
  },
  {
    id: '2026-11-24-ahorro-del-mapa',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "«Uso y coste» enseña cuántos tokens ahorró el mapa del proyecto",
      en: "“Usage and cost” shows how many tokens the project map saved",
      pt: "«Uso e custo» mostra quantos tokens o mapa do projeto economizou",
      fr: "« Utilisation et coût » montre combien de tokens la carte du projet a économisés",
      zh: "“用量与费用” 显示项目地图节省了多少 token",
      hi: "«उपयोग और लागत» दिखाता है कि प्रोजेक्ट के नक्शे ने कितने टोकन बचाए"
    }
  },
  {
    id: '2026-11-24-ver-el-mapa',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Ve el mapa de tu proyecto como un grafo en Memoria › «Mapa del proyecto»",
      en: "See your project map as a graph in Memory › “Project map”",
      pt: "Veja o mapa do seu projeto como um grafo em Memória › «Mapa do projeto»",
      fr: "Voyez la carte de votre projet sous forme de graphe dans Mémoire › « Carte du projet »",
      zh: "在 记忆 › “项目地图” 中以图的形式查看项目地图",
      hi: "मेमोरी › «प्रोजेक्ट का नक्शा» में अपने प्रोजेक्ट का नक्शा ग्राफ़ की तरह देखें"
    }
  },
  {
    id: '2026-11-24-mapa-del-proyecto',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: "Mapa del proyecto: los agentes gastan muchos menos tokens en proyectos grandes",
      en: "Project map: agents use far fewer tokens on big projects",
      pt: "Mapa do projeto: os agentes gastam muito menos tokens em projetos grandes",
      fr: "Carte du projet : les agents dépensent beaucoup moins de tokens sur les gros projets",
      zh: "项目地图：在大项目中智能体用的 token 大大减少",
      hi: "प्रोजेक्ट का नक्शा: बड़े प्रोजेक्ट में एजेंट बहुत कम टोकन खर्च करते हैं"
    },
    texto: {
      es: "Con 200 archivos de código o más, kywai crea solo un mapa del código (en tu equipo, sin claves) y lo pone al día tras cada encargo. Los agentes le preguntan dónde está cada cosa y abren solo esos archivos.",
      en: "With 200 or more code files, kywai builds a code map on its own (on your computer, no keys) and updates it after each request. Agents ask it where things are and open only those files.",
      pt: "Com 200 arquivos de código ou mais, o kywai cria sozinho um mapa do código (no seu computador, sem chaves) e o atualiza após cada pedido. Os agentes perguntam onde está cada coisa e abrem só esses arquivos.",
      fr: "À partir de 200 fichiers de code, kywai crée tout seul une carte du code (sur votre ordinateur, sans clés) et la met à jour après chaque demande. Les agents lui demandent où se trouve chaque chose et n'ouvrent que ces fichiers.",
      zh: "代码文件达到 200 个或以上时，kywai 会自动创建代码地图（在你的电脑上，无需密钥），并在每个任务后更新。智能体先问地图东西在哪，只打开那些文件。",
      hi: "200 या ज़्यादा कोड फ़ाइलों पर kywai अपने आप कोड का नक्शा बनाता है (आपके कंप्यूटर पर, बिना कुंजी के) और हर काम के बाद उसे अपडेट करता है। एजेंट उससे पूछते हैं कि क्या कहाँ है और सिर्फ़ वही फ़ाइलें खोलते हैं।"
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-24-archivo-abierto-donde-toca',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Al abrir un archivo del chat sale en la columna del 3D o, si la ocupa otro chat, en grande delante',
      en: 'Opening a chat file shows it in the 3D column or, if another chat is there, large in front',
      pt: 'Ao abrir um arquivo do chat, ele aparece na coluna do 3D ou, se outro chat estiver lá, grande na frente',
      fr: "Un fichier du chat s'ouvre dans la colonne de la 3D ou, si un autre chat l'occupe, en grand au premier plan",
      zh: '打开聊天中的文件时显示在 3D 栏；如果那里是另一个聊天，则在前方放大显示',
      hi: 'चैट की फ़ाइल 3D वाले कॉलम में खुलती है, या अगर वहाँ दूसरी चैट है तो सामने बड़े आकार में'
    }
  },
  {
    id: '2026-11-24-miniaturas-en-el-chat',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Imágenes, vídeos y PDF como miniatura en el chat',
      en: 'Images, videos and PDFs as thumbnails in the chat',
      pt: 'Imagens, vídeos e PDFs como miniatura no chat',
      fr: 'Images, vidéos et PDF en miniature dans le chat',
      zh: '聊天中的图片、视频和 PDF 以缩略图显示',
      hi: 'चैट में इमेज, वीडियो और PDF अब थंबनेल के रूप में'
    },
    texto: {
      es: 'Ocupan mucho menos: clic para abrirlos en grande y la flecha de descargar al pasar el ratón, también con el archivo abierto.',
      en: 'They take much less space: click to open them large, and the download arrow shows on hover, also with the file open.',
      pt: 'Ocupam muito menos espaço: clique para abrir em tamanho grande e a seta de download aparece ao passar o mouse, também com o arquivo aberto.',
      fr: 'Ils prennent beaucoup moins de place : un clic pour les ouvrir en grand et la flèche de téléchargement apparaît au survol, aussi avec le fichier ouvert.',
      zh: '占用空间更小：点击即可放大查看，鼠标悬停时出现下载箭头，打开文件后也能下载。',
      hi: 'ये अब बहुत कम जगह लेते हैं: बड़ा देखने के लिए क्लिक करें, और माउस ले जाने पर डाउनलोड तीर दिखता है, फ़ाइल खुली होने पर भी।'
    }
  },
  {
    id: '2026-11-24-peluches-mismo-tamano',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: "En el 3D todos los peluches miden lo mismo",
      en: "In 3D every plush is the same size",
      pt: "No 3D todos os pelúcias têm o mesmo tamanho",
      fr: "En 3D toutes les peluches ont la même taille",
      zh: "3D 中所有毛绒形象大小一致",
      hi: "3D में सभी प्लश एक ही आकार के हैं"
    },
    texto: {
      es: "Antes cada peluche copiaba la altura del robot que llevaba debajo, y unos salían hasta un 40 % más pequeños que otros.",
      en: "Before, each plush copied the height of the robot underneath it, and some came out up to 40% smaller than others.",
      pt: "Antes cada pelúcia copiava a altura do robô por baixo, e alguns saíam até 40 % menores que outros.",
      fr: "Avant, chaque peluche reprenait la hauteur du robot en dessous, et certaines sortaient jusqu'à 40 % plus petites que d'autres.",
      zh: "以前每个毛绒形象会沿用下方机器人的高度，有的比别的小多达 40%。",
      hi: "पहले हर प्लश अपने नीचे वाले रोबोट की ऊँचाई लेता था, और कुछ दूसरों से 40% तक छोटे दिखते थे।"
    }
  },
  {
    id: '2026-11-24-pelicula-de-producto',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: "Película de producto: tu app o tu producto en el Escenario 3D, paso a paso y con tu sí",
      en: "Product film: your app or product on the 3D Stage, step by step and with your OK",
      pt: "Filme de produto: seu app ou produto no Cenário 3D, passo a passo e com o seu sim",
      fr: "Film produit : ton app ou ton produit sur la Scène 3D, étape par étape et avec ton accord",
      zh: "产品影片：把你的应用或产品放进 3D 场景，一步一步、经你同意再继续",
      hi: "प्रोडक्ट फ़िल्म: आपका ऐप या प्रोडक्ट 3D मंच पर, कदम-दर-कदम और आपकी हाँ के साथ"
    },
    texto: {
      es: "Escribe «/video película de producto de …» y adjunta tus capturas: salen en el monitor del escritorio 3D. Antes de pintarla entera verás el guion, un fotograma y una prueba de 4 segundos, y cada paso espera tu «Seguir».",
      en: "Type “/video película de producto de …” and attach your screenshots: they appear on the 3D desk's monitor. Before rendering the whole film you'll see the script, one frame and a 4-second test, and each step waits for your “Continue”.",
      pt: "Escreva «/video película de producto de …» e anexe suas capturas: aparecem no monitor da mesa 3D. Antes de pintar o filme inteiro você vê o roteiro, um quadro e um teste de 4 segundos, e cada passo espera o seu «Seguir».",
      fr: "Écris « /video película de producto de … » et joins tes captures : elles s'affichent sur l'écran du bureau 3D. Avant le rendu complet, tu verras le script, une image et un essai de 4 secondes, et chaque étape attend ton « Continuer ».",
      zh: "输入“/video película de producto de …”并附上截图：它们会出现在 3D 书桌的显示器上。完整渲染前，你会先看到脚本、一帧画面和 4 秒试片，每一步都等你点“继续”。",
      hi: "“/video película de producto de …” लिखें और अपने स्क्रीनशॉट जोड़ें: वे 3D डेस्क के मॉनिटर पर दिखते हैं। पूरी फ़िल्म बनने से पहले आप स्क्रिप्ट, एक फ़्रेम और 4 सेकंड का परीक्षण देखेंगे, और हर कदम आपके “जारी रखें” का इंतज़ार करता है।"
    }
  },
  {
    id: '2026-11-24-habilidades-tdah-trabajo',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Dos habilidades nuevas para los agentes: respuestas pensadas para el TDAH y ayuda para buscar trabajo",
      en: "Two new skills for the agents: answers shaped for ADHD and help with job hunting",
      pt: "Duas habilidades novas para os agentes: respostas pensadas para TDAH e ajuda para procurar emprego",
      fr: "Deux nouvelles compétences pour les agents : des réponses adaptées au TDAH et de l'aide pour chercher un emploi",
      zh: "智能体新增两项技能：适合 ADHD 的回答方式，以及求职帮助",
      hi: "एजेंटों के लिए दो नए कौशल: ADHD के हिसाब से जवाब और नौकरी ढूँढने में मदद"
    }
  },
  {
    id: '2026-11-24-equipos-listos',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Equipos listos: «Prevender antes de construir», «Tienda online» y «Más clientes para mi negocio» en un clic",
      en: "Ready-made teams: “Pre-sell before you build”, “Online shop” and “More customers for my business” in one click",
      pt: "Equipes prontas: «Pré-vender antes de construir», «Loja online» e «Mais clientes para o meu negócio» com um clique",
      fr: "Équipes prêtes : « Prévendre avant de construire », « Boutique en ligne » et « Plus de clients pour mon entreprise » en un clic",
      zh: "现成团队：“先预售再开发”、“网店”和“为我的生意带来更多客户”，一键即用",
      hi: "तैयार टीमें: “बनाने से पहले बेचें”, “ऑनलाइन दुकान” और “मेरे व्यवसाय के लिए ज़्यादा ग्राहक” एक क्लिक में"
    }
  },
  {
    id: '2026-11-24-tope-por-agente',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Tope de gasto al mes para cada agente: avisa al 80 % y lo pausa al llegar",
      en: "A monthly spending cap for each agent: warns at 80% and pauses it when reached",
      pt: "Limite de gasto mensal para cada agente: avisa aos 80% e pausa ao chegar",
      fr: "Un plafond de dépense mensuel par agent : alerte à 80 % et pause une fois atteint",
      zh: "每个智能体的月度花费上限：到 80% 提醒，达到即暂停",
      hi: "हर एजेंट के लिए महीने की खर्च सीमा: 80% पर चेतावनी और पहुँचने पर रोक"
    }
  },
  {
    id: '2026-11-24-objetivo-del-equipo',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: "Objetivo del equipo: tu equipo sigue solo, por turnos",
      en: "Team goal: your team keeps going on its own, in turns",
      pt: "Objetivo da equipe: sua equipe continua sozinha, por turnos",
      fr: "Objectif de l'équipe : votre équipe continue seule, par tours",
      zh: "团队目标：团队按轮次自己继续推进",
      hi: "टीम का लक्ष्य: आपकी टीम बारी-बारी से अपने-आप आगे बढ़ती है"
    },
    texto: {
      es: "En Rutinas, «Objetivo del equipo»: escribe lo que quieres conseguir y cada 4 horas Hermes da el siguiente paso, aunque no estés. Recuerda lo que hizo en cada turno, te pide el visto bueno para lo grande y se para solo cuando lo consigue.",
      en: "In Routines, “Team goal”: write what you want to achieve and every 4 hours Hermes takes the next step, even when you're away. It remembers what it did each turn, asks your approval for anything big and stops by itself once it's done.",
      pt: "Em Rotinas, “Objetivo da equipe”: escreva o que quer conseguir e a cada 4 horas o Hermes dá o próximo passo, mesmo sem você. Lembra o que fez em cada turno, pede sua aprovação para o que é grande e para sozinho quando consegue.",
      fr: "Dans Routines, « Objectif de l'équipe » : écrivez ce que vous voulez obtenir et toutes les 4 heures Hermes fait l'étape suivante, même en votre absence. Il se souvient de chaque tour, vous demande votre accord pour ce qui est important et s'arrête tout seul une fois l'objectif atteint.",
      zh: "在“例行任务”里点“团队目标”：写下你想达成的事，Hermes 每 4 小时推进下一步，即使你不在。它会记住每一轮做了什么，大事先请你同意，达成后自动停止。",
      hi: "रूटीन में “टीम का लक्ष्य”: लिखें कि आप क्या पाना चाहते हैं और हर 4 घंटे में Hermes अगला कदम उठाता है, आपके न होने पर भी। वह हर बारी का काम याद रखता है, बड़े कामों के लिए आपकी मंज़ूरी माँगता है और पूरा होने पर अपने-आप रुक जाता है।"
    }
  },
  {
    id: '2026-11-24-mejor-hora-por-red',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Instagram y TikTok, cada uno a su mejor hora según tus números (y nunca los dos a la vez)",
      en: "Instagram and TikTok each post at their best time based on your numbers (and never both at once)",
      pt: "Instagram e TikTok, cada um no seu melhor horário pelos seus números (e nunca os dois ao mesmo tempo)",
      fr: "Instagram et TikTok publient chacun à leur meilleure heure d'après tes chiffres (et jamais en même temps)",
      zh: "Instagram 和 TikTok 按你的数据各自在最佳时间发布（且不会同时发）",
      hi: "Instagram और TikTok आपके आँकड़ों के हिसाब से अपने सबसे अच्छे समय पर (और कभी एक साथ नहीं)"
    }
  },
  {
    id: '2026-11-24-segunda-vida-ganador',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Segunda vida del reel ganador: a la semana vuelve a salir con otro texto y otra portada",
      en: "Second life for the winning reel: a week later it goes out again with new text and a new cover",
      pt: "Segunda vida do reel vencedor: uma semana depois sai de novo com outro texto e outra capa",
      fr: "Seconde vie du reel gagnant : une semaine après, il ressort avec un autre texte et une autre couverture",
      zh: "爆款 Reel 的第二次发布：一周后换新文案和新封面再发一次",
      hi: "विजेता रील की दूसरी पारी: एक हफ़्ते बाद नए टेक्स्ट और नए कवर के साथ फिर से"
    }
  },
  {
    id: '2026-11-24-peluche-unico',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: "Los peluches son el estilo de kywai",
      en: "Plush robots are kywai's style",
      pt: "Os pelúcias são o estilo da kywai",
      fr: "Les peluches sont le style de kywai",
      zh: "毛绒机器人成为 kywai 的风格",
      hi: "प्लश रोबोट अब kywai की शैली हैं"
    },
    texto: {
      es: "Todos los agentes son ya su peluche en el chat, las fichas, los espacios 2D y 3D y los vídeos. Se quitan los demás aspectos y la personalización: lo único que eliges, en la ficha de cada agente, es el acabado de su peluche (galaxia, neón, purpurina…).",
      en: "Every agent is now its plush in the chat, the cards, the 2D and 3D spaces and the videos. The other looks and the customization are gone: the only thing you choose, in each agent's card, is its plush's finish (galaxy, neon, glitter…).",
      pt: "Todos os agentes agora são o seu pelúcia no chat, nas fichas, nos espaços 2D e 3D e nos vídeos. Saem os outros visuais e a personalização: você só escolhe, na ficha de cada agente, o acabamento do pelúcia (galáxia, neon, purpurina…).",
      fr: "Chaque agent est désormais sa peluche dans le chat, les fiches, les espaces 2D et 3D et les vidéos. Les autres apparences et la personnalisation disparaissent : vous choisissez seulement, dans la fiche de chaque agent, la finition de sa peluche (galaxie, néon, paillettes…).",
      zh: "现在所有代理在聊天、卡片、2D 和 3D 空间以及视频中都是毛绒形象。其他外观和自定义已移除：你只需在每个代理的卡片里选择毛绒形象的效果（星系、霓虹、亮片……）。",
      hi: "अब हर एजेंट चैट, कार्ड, 2D और 3D स्पेस और वीडियो में अपना प्लश है। बाकी रूप और कस्टमाइज़ेशन हटा दिए गए: हर एजेंट के कार्ड में आप सिर्फ़ उसके प्लश की फ़िनिश चुनते हैं (गैलेक्सी, नियॉन, ग्लिटर…)।"
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-24-seguridad-lista-ataques',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: "«/seguridad» busca dos veces y prueba 33 ataques reales",
      en: "“/security” searches twice and tries 33 real attacks",
      pt: "“/seguridad” procura duas vezes e testa 33 ataques reais",
      fr: "« /seguridad » cherche deux fois et teste 33 attaques réelles",
      zh: "“/seguridad” 会查两遍并检查 33 种真实攻击",
      hi: "“/seguridad” दो बार खोजता है और 33 असली हमले जाँचता है"
    },
    texto: {
      es: "La auditoría hace una segunda pasada donde la primera no llegó y parte del informe anterior. Comprueba 33 ataques típicos de las apps hechas con IA (colarse, inflarte la factura y lo de antes de publicar) y te dice cuáles están protegidos y cuáles abiertos. «/seguridad rápida» pasa solo la lista, y al terminar una app con inicio de sesión, pagos o IA te sale el botón «Revisar seguridad».",
      en: "The audit does a second pass where the first didn't reach and starts from the previous report. It checks 33 typical attacks on AI-built apps (breaking in, running up your bill and pre-launch basics) and tells you which are protected and which are open. “/seguridad rápida” runs just the list, and when an app with sign-in, payments or AI is done you get a “Check security” button.",
      pt: "A auditoria faz uma segunda passada onde a primeira não chegou e parte do relatório anterior. Verifica 33 ataques típicos de apps feitos com IA (invadir, inflar sua conta e o básico antes de publicar) e diz quais estão protegidos e quais abertos. “/seguridad rápida” passa só a lista, e ao terminar um app com login, pagamentos ou IA aparece o botão “Revisar segurança”.",
      fr: "L'audit fait une deuxième passe là où la première n'est pas allée et part du rapport précédent. Il vérifie 33 attaques typiques des apps faites avec l'IA (s'introduire, gonfler votre facture et l'essentiel avant publication) et indique lesquelles sont protégées ou ouvertes. « /seguridad rápida » passe seulement la liste, et à la fin d'une app avec connexion, paiements ou IA, le bouton « Vérifier la sécurité » apparaît.",
      zh: "审计会在第一轮没覆盖的地方再查一遍，并以上一份报告为起点。它检查 AI 构建的应用常见的 33 种攻击（入侵、刷高账单和发布前的基本项），告诉你哪些已防护、哪些仍开放。“/seguridad rápida” 只检查清单；完成带登录、支付或 AI 的应用后，会出现“检查安全”按钮。",
      hi: "ऑडिट वहाँ दूसरी बार खोजता है जहाँ पहली बार नहीं पहुँचा, और पिछली रिपोर्ट से शुरू करता है। यह AI से बने ऐप्स पर 33 आम हमले जाँचता है (घुसना, आपका बिल बढ़ाना और प्रकाशित करने से पहले की बातें) और बताता है कि कौन सुरक्षित है और कौन खुला। “/seguridad rápida” सिर्फ़ सूची जाँचता है, और लॉगिन, भुगतान या AI वाला ऐप पूरा होने पर “सुरक्षा जाँचें” बटन आता है।"
    }
  },
  {
    id: '2026-11-24-emparejar-codigo-tope',
    fecha: '2026-11-24',
    tipo: 'arreglo',
    titulo: {
      es: "El código de 6 cifras para conectar un móvil se anula tras 10 fallos",
      en: "The 6-digit code to connect a phone is cancelled after 10 wrong tries",
      pt: "O código de 6 dígitos para conectar um celular é anulado após 10 erros",
      fr: "Le code à 6 chiffres pour connecter un téléphone est annulé après 10 erreurs",
      zh: "连接手机用的 6 位数代码在输错 10 次后作废",
      hi: "फ़ोन जोड़ने का 6 अंकों का कोड 10 गलत कोशिशों के बाद रद्द हो जाता है"
    }
  },
  {
    id: '2026-11-24-mapa-de-reels',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Mapa de reels: ves qué reels ganan y por qué, y la siguiente tanda lo copia',
      en: 'Reel map: see which reels win and why, and the next batch copies it',
      pt: 'Mapa de reels: veja quais reels vencem e por quê, e o próximo lote copia isso',
      fr: 'Carte des reels : vois quels reels gagnent et pourquoi, et la série suivante le reprend',
      zh: '短视频地图：看哪些短视频爆了、为什么爆，下一批照着做',
      hi: 'रील मैप: देखें कौन-सी रील जीतती हैं और क्यों, और अगला बैच उसी को अपनाता है'
    },
    texto: {
      es: '«/instagram resultados» dibuja cada reel por vistas y segundos de visionado, marca en dorado los que triplican tu media y dice qué tienen en común (gancho, duración, retención). Cada «/crecer» lo lee antes de escribir.',
      en: '«/instagram resultados» plots each reel by views and seconds watched, marks in gold the ones that triple your average and says what they share (hook, length, retention). Every «/crecer» reads it before writing.',
      pt: '«/instagram resultados» mostra cada reel por views e segundos assistidos, marca em dourado os que triplicam sua média e diz o que têm em comum (gancho, duração, retenção). Cada «/crecer» lê isso antes de escrever.',
      fr: '«/instagram resultados» place chaque reel selon ses vues et ses secondes regardées, marque en doré ceux qui triplent ta moyenne et dit ce qu\'ils ont en commun (accroche, durée, rétention). Chaque «/crecer» le lit avant d\'écrire.',
      zh: '「/instagram resultados」按播放量和观看秒数画出每条短视频，把达到平均值三倍的标成金色，并说明它们的共同点（开头、时长、留存）。每次「/crecer」写之前都会先读。',
      hi: '«/instagram resultados» हर रील को व्यू और देखे गए सेकंड के हिसाब से दिखाता है, औसत से तीन गुना वाली को सुनहरा करता है और बताता है उनमें क्या समान है (हुक, लंबाई, रिटेंशन)। हर «/crecer» लिखने से पहले इसे पढ़ता है।'
    }
  },
  {
    id: '2026-11-24-ganadores-a-tiktok',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: 'Los reels que triplican tu media en Instagram se preparan solos para TikTok',
      en: 'Reels that triple your average on Instagram get prepared for TikTok on their own',
      pt: 'Os reels que triplicam sua média no Instagram são preparados sozinhos para o TikTok',
      fr: 'Les reels qui triplent ta moyenne sur Instagram sont préparés tout seuls pour TikTok',
      zh: '在 Instagram 上达到平均值三倍的短视频会自动为 TikTok 准备好',
      hi: 'Instagram पर औसत से तीन गुना करने वाली रील अपने आप TikTok के लिए तैयार होती हैं'
    }
  },
  {
    id: '2026-11-24-tabla-de-publicacion',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Tabla de publicación: los reels salen solos, 5 al día (o los que elijas)',
      en: 'Posting schedule: reels go out on their own, 5 a day (or as many as you choose)',
      pt: 'Tabela de publicação: os reels saem sozinhos, 5 por dia (ou quantos você escolher)',
      fr: 'Planning de publication : les reels partent tout seuls, 5 par jour (ou autant que tu veux)',
      zh: '发布排期：短视频自动发布，每天 5 条（或你选的数量）',
      hi: 'पोस्टिंग शेड्यूल: रील अपने आप जाती हैं, रोज़ 5 (या जितनी आप चुनें)'
    },
    texto: {
      es: 'Con «Ve», kywai reparte la tanda entre las 10:00 y las 21:00 y la programa en Zernio como reels de prueba: se publican a su hora aunque tengas el equipo apagado. La tarjeta enseña qué sale cada día.',
      en: 'With «Go», kywai spreads the batch between 10:00 and 21:00 and schedules it in Zernio as trial reels: they go out on time even with your computer off. The card shows what goes out each day.',
      pt: 'Com «Vai», o kywai distribui o lote entre 10:00 e 21:00 e agenda no Zernio como reels de teste: saem na hora mesmo com o computador desligado. O cartão mostra o que sai cada dia.',
      fr: 'Avec «Go», kywai répartit la série entre 10 h et 21 h et la programme dans Zernio en reels d\'essai : ils partent à l\'heure même ordinateur éteint. La carte montre ce qui sort chaque jour.',
      zh: '点「开始」后，kywai 把这批短视频分配在 10:00 到 21:00 之间，并在 Zernio 中作为试播短视频定时：即使电脑关着也会准时发布。卡片会显示每天发什么。',
      hi: '«चलो» दबाने पर kywai बैच को 10:00 से 21:00 के बीच बाँटकर Zernio में ट्रायल रील के रूप में शेड्यूल करता है: कंप्यूटर बंद हो तब भी समय पर जाती हैं। कार्ड दिखाता है कि हर दिन क्या जाएगा।'
    }
  },
  {
    id: '2026-11-24-mesa-de-revision',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: '«/crecer 20 reels»: revisa toda la tanda en una rejilla y mándala con un solo «Ve»',
      en: '«/crecer 20 reels»: review the whole batch in one grid and send it with a single «Go»',
      pt: '«/crecer 20 reels»: revise o lote inteiro numa grade e envie com um único «Vai»',
      fr: '«/crecer 20 reels» : revois toute la série dans une grille et envoie-la d\'un seul «Go»',
      zh: '「/crecer 20 reels」：在一个网格里审阅整批短视频，一键「开始」全部发出',
      hi: '«/crecer 20 reels»: पूरे बैच को एक ग्रिड में देखें और एक ही «चलो» से भेजें'
    },
    texto: {
      es: 'Ahora una tanda puede tener hasta 20 reels. Llegan a la mesa de revisión según se hacen: quitas los que no te gusten y pulsas «Ve». Un solo aviso por tanda en «Te necesita».',
      en: 'A batch can now have up to 20 reels. They reach the review table as they are made: remove the ones you don\'t like and press «Go». Just one notice per batch in «Needs you».',
      pt: 'Agora um lote pode ter até 20 reels. Chegam à mesa de revisão conforme ficam prontos: tire os que não gostar e toque em «Vai». Um só aviso por lote em «Precisa de você».',
      fr: 'Une série peut maintenant compter jusqu\'à 20 reels. Ils arrivent sur la table de revue au fur et à mesure : retire ceux qui ne te plaisent pas et appuie sur «Go». Une seule alerte par série dans «Besoin de toi».',
      zh: '现在一批最多可以有 20 条短视频。做好一条就放上审阅台：去掉不喜欢的，然后点「开始」。「需要你」里每批只提醒一次。',
      hi: 'अब एक बैच में 20 तक रील हो सकती हैं। बनते ही वे रिव्यू टेबल पर आती हैं: जो पसंद न हों हटाएँ और «चलो» दबाएँ। «आपकी ज़रूरत है» में हर बैच के लिए एक ही सूचना।'
    }
  },
  {
    id: '2026-11-24-diagnostico-paso-a-paso',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "«Probar» dice en qué paso se atasca",
      en: "“Test” tells you which step gets stuck",
      pt: "“Testar” diz em que passo trava",
      fr: "« Tester » indique l'étape qui bloque",
      zh: "“测试”会告诉你卡在哪一步",
      hi: "“जाँचें” बताता है कि किस चरण पर अटका है"
    },
    texto: {
      es: "Al probar un agente ves cuatro pasos: su programa, internet, la cuenta o la clave y si responde, con qué hacer en el que falla. En «Reportar un problema» hay «Probar paso a paso» para todos tus agentes y un informe para copiar o enviar, siempre sin claves.",
      en: "When you test an agent you see four steps: its program, the internet, the account or key, and whether it replies, with what to do at the one that fails. “Report a problem” has “Test step by step” for all your agents and a report to copy or send, always without keys.",
      pt: "Ao testar um agente você vê quatro passos: o programa, a internet, a conta ou chave e se responde, com o que fazer no que falha. Em “Reportar um problema” há “Testar passo a passo” para todos os agentes e um relatório para copiar ou enviar, sempre sem chaves.",
      fr: "En testant un agent, vous voyez quatre étapes : son programme, Internet, le compte ou la clé, et s'il répond, avec quoi faire là où ça bloque. « Signaler un problème » propose « Tester étape par étape » pour tous vos agents et un rapport à copier ou envoyer, toujours sans clés.",
      zh: "测试代理时会显示四步：程序、网络、账号或密钥、是否回复，并说明失败那一步该怎么做。“报告问题”里有“逐步测试”，可测试所有代理，并生成可复制或发送的报告，绝不含密钥。",
      hi: "एजेंट जाँचने पर चार चरण दिखते हैं: उसका प्रोग्राम, इंटरनेट, खाता या कुंजी, और क्या वह जवाब देता है, साथ में अटके चरण पर क्या करें। “समस्या बताएँ” में सभी एजेंटों के लिए “चरण-दर-चरण जाँचें” और कॉपी या भेजने लायक रिपोर्ट है, हमेशा बिना कुंजियों के।"
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-24-zip-seguros',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Los ZIP que adjuntas se abren solos y sin riesgos",
      en: "ZIP files you attach open by themselves, safely",
      pt: "Os ZIP que você anexa abrem sozinhos e sem riscos",
      fr: "Les ZIP que vous joignez s'ouvrent seuls, en toute sécurité",
      zh: "附加的 ZIP 会自动安全解压",
      hi: "आपके जोड़े गए ZIP अपने आप और सुरक्षित रूप से खुलते हैं"
    },
    texto: {
      es: "Adjunta un .zip y el equipo lee lo que trae sin tener que descomprimirlo. Antes de sacar nada se revisa: hasta 2.000 archivos, 200 MB y 60 segundos; sin rutas que se salgan de la carpeta, sin enlaces y sin archivos cifrados. Si algo falla, no queda nada a medias y el agente te dice por qué.",
      en: "Attach a .zip and the team reads what's inside without unzipping it. It's checked before anything comes out: up to 2,000 files, 200 MB and 60 seconds; no paths outside the folder, no links and no encrypted files. If something fails, nothing is left half-done and the agent tells you why.",
      pt: "Anexe um .zip e a equipe lê o conteúdo sem precisar descompactar. Tudo é verificado antes: até 2.000 arquivos, 200 MB e 60 segundos; sem caminhos fora da pasta, sem links e sem arquivos criptografados. Se algo falhar, nada fica pela metade e o agente diz por quê.",
      fr: "Joignez un .zip et l'équipe lit son contenu sans le décompresser. Tout est vérifié avant : jusqu'à 2 000 fichiers, 200 Mo et 60 secondes ; aucun chemin hors du dossier, aucun lien ni fichier chiffré. En cas d'échec, rien ne reste à moitié et l'agent vous dit pourquoi.",
      zh: "附加 .zip 后，团队无需手动解压即可读取内容。解压前会先检查：最多 2,000 个文件、200 MB、60 秒；不允许跳出文件夹的路径、链接或加密文件。若失败，不会留下半成品，代理会告诉你原因。",
      hi: ".zip जोड़ें और टीम उसे खोले बिना अंदर की फ़ाइलें पढ़ लेती है। पहले जाँच होती है: 2,000 फ़ाइलें, 200 MB और 60 सेकंड तक; फ़ोल्डर से बाहर जाने वाले रास्ते, लिंक और एन्क्रिप्टेड फ़ाइलें नहीं। कुछ गलत हो तो कुछ भी अधूरा नहीं रहता और एजेंट कारण बताता है।"
    }
  },
  {
    id: '2026-11-24-rutinas-observan',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: "Rutinas que primero observan",
      en: "Routines that observe first",
      pt: "Rotinas que primeiro observam",
      fr: "Des routines qui observent d’abord",
      zh: "先观察的例程",
      hi: "पहले देखने वाले रूटीन"
    },
    texto: {
      es: "Una rutina nueva empieza contando lo que haría, sin hacerlo. Tras 3 aciertos seguidos te propone pasar a actuar. Y si una rutina falla 3 veces seguidas, se pausa sola y te avisa.",
      en: "A new routine starts by telling what it would do, without doing it. After 3 good runs in a row it suggests letting it act. And if a routine fails 3 times in a row, it pauses itself and tells you.",
      pt: "Uma rotina nova começa contando o que faria, sem fazer. Depois de 3 acertos seguidos, propõe passar a agir. E se uma rotina falhar 3 vezes seguidas, pausa sozinha e avisa.",
      fr: "Une nouvelle routine commence par dire ce qu’elle ferait, sans le faire. Après 3 réussites d’affilée, elle te propose de la laisser agir. Et si une routine échoue 3 fois de suite, elle se met en pause et te prévient.",
      zh: "新例程会先说明它会做什么，而不实际执行。连续 3 次表现良好后，会建议让它开始执行。如果某个例程连续失败 3 次，它会自动暂停并通知你。",
      hi: "नया रूटीन पहले बताता है कि क्या करेगा, बिना किए। लगातार 3 बार सही रहने पर काम करने देने का सुझाव देता है। और अगर कोई रूटीन लगातार 3 बार फेल हो, तो खुद रुककर आपको बताता है।"
    }
  },
  {
    id: '2026-11-24-presupuesto-por-peticion',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Cada petición trae un tope de 1 $ en lo que pagas por uso: al llegar para y te pregunta «¿Le doy 1 $ más?» (cámbialo o quítalo con 0 en Uso y coste)",
      en: "Each request comes with a $1 limit on pay-per-use spending: when reached it stops and asks «Give it $1 more?» (change it, or set 0 to remove it, in Usage and cost)",
      pt: "Cada solicitação vem com um limite de 1 $ no que você paga por uso: ao chegar, para e pergunta «Dar mais 1 $?» (mude ou tire com 0 em Uso e custo)",
      fr: "Chaque demande a un plafond de 1 $ sur ce que tu paies à l’usage : une fois atteint, elle s’arrête et demande «Lui donner 1 $ de plus ?» (change-le ou mets 0 pour l’enlever dans Usage et coût)",
      zh: "每个请求在按用量付费部分默认上限 1 美元：到达后会停下并问「再给 1 美元？」（可在「用量与费用」中修改，填 0 取消）",
      hi: "हर अनुरोध में उपयोग-आधारित खर्च की 1 $ सीमा है: पहुँचने पर रुककर पूछता है «1 $ और दें?» (उपयोग और लागत में बदलें, या 0 से हटाएँ)"
    }
  },
  {
    id: '2026-11-24-silencio-de-noche',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: "Silencio de noche: kywai no te despierta",
      en: "Night silence: kywai won't wake you up",
      pt: "Silêncio noturno: a kywai não te acorda",
      fr: "Silence de nuit : kywai ne te réveille pas",
      zh: "夜间静音：kywai 不会吵醒你",
      hi: "रात का मौन: kywai आपको नहीं जगाता"
    },
    texto: {
      es: "De 22:00 a 08:00 (o las horas que elijas) los avisos no suenan; al acabar suena una sola vez con todo lo que llegó. Y varios avisos seguidos ya suenan como uno.",
      en: "From 22:00 to 08:00 (or the hours you choose) alerts stay silent; when it ends, it rings once for everything that arrived. And several alerts in a row now ring as one.",
      pt: "Das 22:00 às 08:00 (ou nas horas que escolher) os avisos não tocam; ao terminar, toca uma só vez por tudo o que chegou. E vários avisos seguidos agora tocam como um.",
      fr: "De 22:00 à 08:00 (ou aux heures que tu choisis), les alertes ne sonnent pas ; à la fin, ça sonne une fois pour tout ce qui est arrivé. Et plusieurs alertes à la suite sonnent comme une seule.",
      zh: "22:00 到 08:00（或你选择的时间）提醒不响铃；结束时只为期间收到的所有提醒响一次。连续多条提醒也只响一次。",
      hi: "22:00 से 08:00 (या आपके चुने घंटे) सूचनाएँ नहीं बजतीं; खत्म होने पर सब के लिए एक बार बजता है। और लगातार कई सूचनाएँ अब एक की तरह बजती हैं।"
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-24-memoria-sin-claves',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: "La memoria ya no guarda claves ni tus datos sin permiso",
      en: "Memory no longer keeps keys or your personal data without permission",
      pt: "A memória não guarda mais chaves nem seus dados sem permissão",
      fr: "La mémoire ne garde plus de clés ni tes données sans permission",
      zh: "记忆不再保存密钥，也不会未经允许保存你的个人信息",
      hi: "मेमोरी अब कुंजियाँ या आपकी जानकारी बिना अनुमति नहीं रखती"
    },
    texto: {
      es: "Claves, contraseñas y tarjetas se tapan solas. Los agentes ya no apuntan teléfonos, direcciones ni correos: te preguntan antes. Y en cada recuerdo tienes «No volver a recordarlo».",
      en: "Keys, passwords and cards are hidden automatically. Agents no longer note phone numbers, addresses or emails: they ask you first. And every memory has «Never remember this again».",
      pt: "Chaves, senhas e cartões são ocultados sozinhos. Os agentes não anotam mais telefones, endereços nem e-mails: perguntam antes. E cada lembrança tem «Não lembrar mais disto».",
      fr: "Clés, mots de passe et cartes sont masqués tout seuls. Les agents ne notent plus téléphones, adresses ni e-mails : ils te demandent d’abord. Et chaque souvenir a «Ne plus jamais s’en souvenir».",
      zh: "密钥、密码和银行卡会自动隐藏。代理不再记下电话、地址或邮箱，会先问你。每条记忆都有「不再记住这条」。",
      hi: "कुंजियाँ, पासवर्ड और कार्ड अपने-आप छिप जाते हैं। एजेंट अब फ़ोन, पते या ईमेल नोट नहीं करते: पहले आपसे पूछते हैं। और हर याद पर «इसे फिर कभी याद न रखें» है।"
    }
  },
  {
    id: '2026-11-24-telegram-sin-perder',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: "Telegram ya no pierde respuestas: si Telegram o la red fallan, kywai las guarda y las reintenta sola, también después de reiniciar",
      en: "Telegram no longer loses replies: if Telegram or the network fails, kywai keeps them and retries on its own, even after a restart",
      pt: "O Telegram não perde mais respostas: se o Telegram ou a rede falharem, a kywai as guarda e tenta de novo sozinha, mesmo depois de reiniciar",
      fr: "Telegram ne perd plus de réponses : si Telegram ou le réseau échouent, kywai les garde et réessaie toute seule, même après un redémarrage",
      zh: "Telegram 不再丢失回复：如果 Telegram 或网络出错，kywai 会保存回复并自动重试，重启后也一样",
      hi: "Telegram अब जवाब नहीं खोता: अगर Telegram या नेटवर्क फेल हो, kywai उन्हें सहेजकर खुद दोबारा भेजता है, रीस्टार्ट के बाद भी"
    }
  },
  {
    id: '2026-11-24-ordenador-desde-la-nube',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Desde la web o el móvil, los agentes ya usan los programas de tu PC',
      en: 'From the web or your phone, agents can now use the apps on your PC',
      pt: 'Pela web ou pelo celular, os agentes já usam os programas do seu PC',
      fr: 'Depuis le web ou le mobile, les agents utilisent maintenant les logiciels de ton PC',
      zh: '在网页或手机上，智能体现在也能使用你电脑上的程序',
      hi: 'वेब या मोबाइल से, एजेंट अब आपके PC के प्रोग्राम इस्तेमाल कर सकते हैं'
    },
    texto: {
      es: 'Con tu PC conectado en «Este PC», lo que pidas en kywai cloud puede usar el ratón, el teclado y la pantalla de tu ordenador, con tu permiso. En el PC ves cada paso en vivo y lo paras cuando quieras. Se enciende con «Ratón y teclado».',
      en: 'With your PC connected in «This PC», what you ask for in kywai cloud can use your computer\'s mouse, keyboard and screen, with your permission. On the PC you see each step live and can stop it anytime. Turn it on with «Mouse and keyboard».',
      pt: 'Com seu PC conectado em «Este PC», o que você pedir no kywai cloud pode usar o mouse, o teclado e a tela do seu computador, com sua permissão. No PC você vê cada passo ao vivo e para quando quiser. Ative em «Mouse e teclado».',
      fr: "Avec ton PC connecté dans «Ce PC», ce que tu demandes dans kywai cloud peut utiliser la souris, le clavier et l'écran de ton ordinateur, avec ta permission. Sur le PC tu vois chaque étape en direct et tu l'arrêtes quand tu veux. À activer avec «Souris et clavier».",
      zh: '在「此电脑」中连接你的电脑后，你在 kywai cloud 中的请求可以在你允许下使用电脑的鼠标、键盘和屏幕。在电脑上你能实时看到每一步，随时可以停止。用「鼠标和键盘」开启。',
      hi: '«यह PC» में अपना PC जोड़ने पर, kywai cloud में आप जो मांगते हैं वह आपकी अनुमति से आपके कंप्यूटर का माउस, कीबोर्ड और स्क्रीन इस्तेमाल कर सकता है। PC पर आप हर कदम लाइव देखते हैं और जब चाहें रोक सकते हैं। «माउस और कीबोर्ड» से चालू करें।'
    },
    abrir: 'ajustes:pc'
  },
  {
    id: '2026-11-24-ordenador-en-vivo-parar',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Ves en vivo lo que hace el agente en tu ordenador, con un botón «Parar» siempre a mano',
      en: 'See live what the agent does on your computer, with a «Stop» button always at hand',
      pt: 'Veja ao vivo o que o agente faz no seu computador, com um botão «Parar» sempre à mão',
      fr: "Vois en direct ce que fait l'agent sur ton ordinateur, avec un bouton «Arrêter» toujours à portée",
      zh: '实时查看智能体在你电脑上的操作，「停止」按钮随时可用',
      hi: 'एजेंट आपके कंप्यूटर पर क्या कर रहा है, लाइव देखें, और «रोकें» बटन हमेशा पास में'
    },
    texto: {
      es: 'Mientras un agente usa tu ordenador, arriba a la derecha sale una ventanita con quién es, el paso que está dando y lo último que vio. «Parar» (o Ctrl+Alt+Esc, ⌃⌥⎋ en Mac) lo corta al momento y deja la tarea en pausa para reanudarla.',
      en: "While an agent uses your computer, a small window at the top right shows who it is, the step it's taking and the last thing it saw. «Stop» (or Ctrl+Alt+Esc, ⌃⌥⎋ on Mac) cuts it off at once and pauses the task so you can resume it.",
      pt: 'Enquanto um agente usa seu computador, aparece no canto superior direito uma janelinha com quem é, o passo que está dando e a última coisa que viu. «Parar» (ou Ctrl+Alt+Esc, ⌃⌥⎋ no Mac) interrompe na hora e deixa a tarefa em pausa para retomar.',
      fr: "Pendant qu'un agent utilise ton ordinateur, une petite fenêtre en haut à droite montre qui c'est, l'étape en cours et la dernière chose vue. «Arrêter» (ou Ctrl+Alt+Échap, ⌃⌥⎋ sur Mac) coupe tout de suite et met la tâche en pause pour la reprendre.",
      zh: '智能体使用你的电脑时，右上角会出现一个小窗口，显示是谁、正在进行的步骤和它最后看到的画面。点「停止」（或按 Ctrl+Alt+Esc，Mac 上为 ⌃⌥⎋）会立即中断并暂停任务，之后可继续。',
      hi: 'जब कोई एजेंट आपका कंप्यूटर इस्तेमाल करता है, ऊपर दाईं ओर एक छोटी विंडो दिखाती है कि वह कौन है, कौन सा कदम उठा रहा है और उसने आखिरी बार क्या देखा। «रोकें» (या Ctrl+Alt+Esc, Mac पर ⌃⌥⎋) तुरंत रोकता है और काम को रोककर रखता है ताकि बाद में फिर शुरू कर सकें।'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-ordenador-permisos-un-clic',
    fecha: '2026-11-24',
    tipo: 'mejora',
    titulo: {
      es: '«Tu ordenador»: «Permitir siempre» y, en Mac, un aviso con «Abrir Ajustes» si falta un permiso; la tarea sigue sola al activarlo',
      en: '«Your computer»: «Always allow» and, on Mac, a notice with «Open Settings» when a permission is missing; the task continues once you turn it on',
      pt: '«Seu computador»: «Permitir sempre» e, no Mac, um aviso com «Abrir Ajustes» se faltar uma permissão; a tarefa continua sozinha ao ativá-la',
      fr: '«Ton ordinateur» : «Toujours autoriser» et, sur Mac, un avis avec «Ouvrir les Réglages» s\'il manque une autorisation ; la tâche reprend seule une fois activée',
      zh: '「你的电脑」：新增「始终允许」；在 Mac 上缺少权限时会提示「打开设置」，开启后任务自动继续',
      hi: '«आपका कंप्यूटर»: «हमेशा अनुमति दें», और Mac पर अनुमति न होने पर «सेटिंग्स खोलें» वाली सूचना; चालू करते ही काम अपने आप आगे बढ़ता है'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-tu-ordenador-cua',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: '«Tu ordenador», mucho más preciso: los agentes leen cada botón por su nombre',
      en: '«Your computer», far more precise: agents read every button by its name',
      pt: '«Seu computador», muito mais preciso: os agentes leem cada botão pelo nome',
      fr: '«Ton ordinateur», bien plus précis : les agents lisent chaque bouton par son nom',
      zh: '「你的电脑」更精准：智能体按名称识别每个按钮',
      hi: '«आपका कंप्यूटर», कहीं ज़्यादा सटीक: एजेंट हर बटन को उसके नाम से पढ़ते हैं'
    },
    texto: {
      es: 'Cuando pides algo en un programa de tu ordenador, el agente ya no adivina dónde hacer clic: lee los botones, campos y menús de la ventana, los pulsa directamente y, en Mac, lo hace en segundo plano sin quitarte el ratón. Ahora también desplaza, arrastra y usa menús, en Mac, Windows y Linux.',
      en: "When you ask for something in a program on your computer, the agent no longer guesses where to click: it reads the window's buttons, fields and menus, presses them directly and, on Mac, does it in the background without taking your mouse. It now also scrolls, drags and uses menus, on Mac, Windows and Linux.",
      pt: 'Quando você pede algo em um programa do seu computador, o agente não adivinha mais onde clicar: lê os botões, campos e menus da janela, aciona-os diretamente e, no Mac, faz isso em segundo plano sem tirar o seu mouse. Agora também rola, arrasta e usa menus, no Mac, Windows e Linux.',
      fr: "Quand tu demandes quelque chose dans un programme de ton ordinateur, l'agent ne devine plus où cliquer : il lit les boutons, champs et menus de la fenêtre, les actionne directement et, sur Mac, le fait en arrière-plan sans te prendre la souris. Il fait aussi défiler, glisse et utilise les menus, sur Mac, Windows et Linux.",
      zh: '当你让智能体在电脑上的程序里做事时，它不再猜测点击位置：它读取窗口里的按钮、输入框和菜单并直接操作；在 Mac 上还能在后台进行，不占用你的鼠标。现在还能滚动、拖动和使用菜单，支持 Mac、Windows 和 Linux。',
      hi: 'जब आप अपने कंप्यूटर के किसी प्रोग्राम में कुछ करने को कहते हैं, तो एजेंट अब अंदाज़ा नहीं लगाता कि कहाँ क्लिक करे: वह विंडो के बटन, फ़ील्ड और मेनू पढ़कर उन्हें सीधे दबाता है और Mac पर यह पीछे-पीछे करता है, आपका माउस लिए बिना। अब वह स्क्रॉल, ड्रैग और मेनू भी इस्तेमाल करता है, Mac, Windows और Linux पर।'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-24-aspecto-peluche',
    fecha: '2026-11-24',
    tipo: 'destacado',
    titulo: {
      es: 'Nuevo aspecto «Peluche»: un robot de fieltro distinto para cada agente',
      en: 'New «Plush» look: a different felt robot for each agent',
      pt: 'Novo visual «Pelúcia»: um robô de feltro diferente para cada agente',
      fr: 'Nouvel aspect «Peluche» : un robot en feutre différent pour chaque agent',
      zh: '新外观「毛绒」：每个代理都有一个不同的毛毡机器人',
      hi: 'नया «प्लश» रूप: हर एजेंट के लिए अलग फ़ेल्ट रोबोट'
    },
    texto: {
      es: 'Claude, Codex, Gemini, la cotorra de kywai y 18 agentes más tienen su peluche, y el resto uno con su color. Te siguen con la mirada, parpadean, ponen cara de lo que hacen y, si los tocas, se alegran (a los tres toques, corazones). Elígelo en Ajustes → Agentes → Aspecto.',
      en: "Claude, Codex, Gemini, kywai's parrot and 18 more agents have their own plush, and the rest get one in their color. They follow you with their eyes, blink, show what they're doing on their faces and, if you tap them, cheer up (three taps: hearts). Pick it in Settings → Agents → Look.",
      pt: 'Claude, Codex, Gemini, o papagaio da kywai e mais 18 agentes têm sua pelúcia, e o resto ganha uma na sua cor. Seguem você com o olhar, piscam, mostram no rosto o que estão fazendo e, se você os tocar, ficam felizes (três toques: corações). Escolha em Configurações → Agentes → Visual.',
      fr: "Claude, Codex, Gemini, le perroquet de kywai et 18 autres agents ont leur peluche, et les autres une à leur couleur. Ils te suivent du regard, clignent des yeux, montrent sur leur visage ce qu'ils font et, si tu les touches, se réjouissent (trois touches : des cœurs). Choisis-le dans Réglages → Agents → Aspect.",
      zh: 'Claude、Codex、Gemini、kywai 的鹦鹉以及另外 18 个代理都有自己的毛绒造型，其余代理则是自己颜色的版本。它们目光跟随你、会眨眼、用表情显示正在做什么；轻点会开心（连点三下会冒爱心）。在 设置 → 代理 → 外观 中选择。',
      hi: 'Claude, Codex, Gemini, kywai का तोता और 18 और एजेंटों का अपना प्लश है, बाकी को उनके रंग में एक मिलता है। वे नज़रों से आपका पीछा करते हैं, पलक झपकाते हैं, चेहरे पर दिखाते हैं कि क्या कर रहे हैं, और छूने पर खुश होते हैं (तीन बार छूने पर दिल)। सेटिंग्स → एजेंट → रूप में चुनें।'
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-23-video-escenario-3d',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Nuevo tipo de vídeo: «Escenario 3D»',
      en: 'New video type: «3D Set»',
      pt: 'Novo tipo de vídeo: «Cenário 3D»',
      fr: 'Nouveau type de vidéo : «Décor 3D»',
      zh: '新视频类型：「3D 场景」',
      hi: 'नया वीडियो प्रकार: «3D सेट»'
    },
    texto: {
      es: 'La cotorra de kywai lo cuenta desde un escritorio 3D de noche, moviendo el pico con la voz, y el monitor enseña cada idea. Elígelo en «/video» o escribe «/video escenario …». Se hace con Blender en tu equipo (kywai lo instala solo la primera vez).',
      en: "kywai's parrot tells it from a cozy 3D desk at night, moving its beak with the voice, while the monitor shows each idea. Pick it in «/video» or type «/video escenario …». It's made with Blender on your computer (kywai installs it the first time).",
      pt: 'O papagaio da kywai conta tudo de uma mesa 3D à noite, mexendo o bico com a voz, e o monitor mostra cada ideia. Escolha em «/video» ou escreva «/video escenario …». É feito com o Blender no seu computador (a kywai o instala na primeira vez).',
      fr: "Le perroquet de kywai le raconte depuis un bureau 3D la nuit, en bougeant le bec avec la voix, et l'écran montre chaque idée. Choisis-le dans «/video» ou écris «/video escenario …». C'est fait avec Blender sur ton ordinateur (kywai l'installe la première fois).",
      zh: 'kywai 的鹦鹉在夜晚的 3D 书桌前讲解，嘴巴随声音开合，显示器展示每个要点。在「/video」中选择，或输入「/video escenario …」。在你的电脑上用 Blender 制作（kywai 首次会自动安装）。',
      hi: 'kywai का तोता रात की 3D डेस्क से बताता है, आवाज़ के साथ चोंच हिलाते हुए, और मॉनिटर हर बात दिखाता है। «/video» में चुनें या «/video escenario …» लिखें। आपके कंप्यूटर पर Blender से बनता है (kywai पहली बार इसे खुद इंस्टॉल करता है)।'
    }
  },
  {
    id: '2026-11-23-pestana-conectores',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Nueva pestaña «Conectores»: tus apps con su estado y un clic para conectarlas',
      en: 'New «Connectors» tab: your apps with their status and one click to connect them',
      pt: 'Nova aba «Conectores»: seus apps com o estado e um clique para conectá-los',
      fr: 'Nouvel onglet «Connecteurs» : tes apps avec leur état et un clic pour les connecter',
      zh: '新的「连接器」标签页：查看应用状态，一键连接',
      hi: 'नया «कनेक्टर» टैब: आपके ऐप उनकी स्थिति के साथ, और जोड़ने के लिए एक क्लिक'
    },
    texto: {
      es: 'En Ajustes → Conectores ves qué apps de Composio tienes conectadas (Gmail, Drive, GitHub, Notion…), las conectas o desconectas con un clic y decides si tus agentes pueden actuar. También están Instagram y TikTok, Slack, Teams, Telegram, WhatsApp y Mi YouTube.',
      en: 'In Settings → Connectors you see which Composio apps are connected (Gmail, Drive, GitHub, Notion…), connect or disconnect them in one click and decide whether your agents can act. Instagram and TikTok, Slack, Teams, Telegram, WhatsApp and My YouTube are there too.',
      pt: 'Em Ajustes → Conectores você vê quais apps do Composio estão conectados (Gmail, Drive, GitHub, Notion…), conecta ou desconecta com um clique e decide se seus agentes podem agir. Também estão Instagram e TikTok, Slack, Teams, Telegram, WhatsApp e Meu YouTube.',
      fr: 'Dans Réglages → Connecteurs tu vois quelles apps Composio sont connectées (Gmail, Drive, GitHub, Notion…), tu les connectes ou déconnectes en un clic et tu décides si tes agents peuvent agir. Instagram et TikTok, Slack, Teams, Telegram, WhatsApp et Mon YouTube y sont aussi.',
      zh: '在 设置 → 连接器 中可以看到已连接的 Composio 应用（Gmail、Drive、GitHub、Notion…），一键连接或断开，并决定智能体能否执行操作。Instagram 和 TikTok、Slack、Teams、Telegram、WhatsApp 以及我的 YouTube 也在这里。',
      hi: 'सेटिंग्स → कनेक्टर में देखें कि Composio के कौन से ऐप जुड़े हैं (Gmail, Drive, GitHub, Notion…), उन्हें एक क्लिक में जोड़ें या हटाएँ और तय करें कि आपके एजेंट काम कर सकते हैं या नहीं। Instagram और TikTok, Slack, Teams, Telegram, WhatsApp और मेरा YouTube भी यहीं हैं।'
    },
    abrir: 'ajustes:connectors'
  },
  {
    id: '2026-11-23-chat-envio-al-momento',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Lo que envías sale al momento en el chat y el cuadro se vacía; si la conexión se corta, kywai se reconecta solo y trae lo que faltaba (antes había que cerrar y abrir la app)',
      en: 'What you send shows up in the chat right away and the box clears; if the connection drops, kywai reconnects on its own and brings back what was missing (you used to have to restart the app)',
      pt: 'O que você envia aparece no chat na hora e a caixa se esvazia; se a conexão cair, o kywai se reconecta sozinho e traz o que faltava (antes era preciso fechar e abrir o app)',
      fr: 'Ce que vous envoyez apparaît tout de suite dans le chat et la zone se vide ; si la connexion se coupe, kywai se reconnecte seul et récupère ce qui manquait (il fallait relancer l’app)',
      zh: '你发送的内容会立刻出现在聊天里，输入框也会清空；连接断开时 kywai 会自动重连并补上漏掉的内容（以前要关掉再打开应用）',
      hi: 'आप जो भेजते हैं वह तुरंत चैट में दिखता है और बॉक्स खाली हो जाता है; कनेक्शन टूटे तो kywai खुद दोबारा जुड़कर छूटा हुआ ले आता है (पहले ऐप बंद करके खोलना पड़ता था)'
    }
  },
  {
    id: '2026-11-23-sugerencia-tab-no-tapa',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'La sugerencia gris del chat ya no se monta encima de los botones: el cuadro crece y «Tab» va en su etiqueta',
      en: 'The grey suggestion in the chat no longer overlaps the buttons: the box grows and “Tab” sits in its own label',
      pt: 'A sugestão cinzenta do chat já não fica por cima dos botões: a caixa cresce e «Tab» fica na sua etiqueta',
      fr: 'La suggestion grise du chat ne passe plus par-dessus les boutons : la zone s’agrandit et « Tab » a sa propre étiquette',
      zh: '聊天框中的灰色建议不再盖住按钮：输入框会自动变高，“Tab”显示在自己的标签里',
      hi: 'चैट का धूसर सुझाव अब बटनों के ऊपर नहीं आता: बॉक्स बड़ा हो जाता है और “Tab” अपने लेबल में दिखता है'
    }
  },
  {
    id: '2026-11-23-creditos-en-uso-y-coste',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Tus créditos kywai en «Uso y coste»',
      en: 'Your kywai credits in «Usage and cost»',
      pt: 'Seus créditos kywai em «Uso e custo»',
      fr: 'Tes crédits kywai dans «Usage et coût»',
      zh: '在「用量与费用」中查看你的 kywai 积分',
      hi: '«उपयोग और लागत» में आपके kywai क्रेडिट'
    },
    texto: {
      es: 'Mira cuántos créditos te quedan, cuántos gastaste en el periodo y en qué (imágenes, aspecto de agentes, voz…), con un botón para recargar.',
      en: 'See how many credits you have left, how many you spent in the period and on what (images, agent looks, voice…), with a button to top up.',
      pt: 'Veja quantos créditos restam, quantos você gastou no período e em quê (imagens, aparência dos agentes, voz…), com um botão para recarregar.',
      fr: 'Vois combien de crédits il te reste, combien tu en as dépensé sur la période et pour quoi (images, apparence des agents, voix…), avec un bouton pour recharger.',
      zh: '查看剩余多少积分、此期间用了多少以及用在哪里（图像、智能体外观、语音…），并可一键充值。',
      hi: 'देखें कितने क्रेडिट बचे हैं, इस अवधि में कितने खर्च हुए और किस पर (इमेज, एजेंटों का रूप, आवाज़…), रीचार्ज बटन के साथ।'
    }
  },
  {
    id: '2026-11-23-cotorra-chat-volumen',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'Formas animadas: la cotorra de kywai en el chat, las fichas y el 2D tiene el mismo volumen y brillo que en el espacio 3D (antes se veía plana)',
      en: 'Animated shapes: the kywai parrot in the chat, cards and 2D view now has the same volume and shine as in the 3D space (it looked flat before)',
      pt: 'Formas animadas: a caturrita do kywai no chat, nas fichas e no 2D tem o mesmo volume e brilho que no espaço 3D (antes parecia plana)',
      fr: 'Formes animées : la perruche de kywai dans le chat, les fiches et la vue 2D a le même relief et le même éclat que dans l’espace 3D (elle paraissait plate)',
      zh: '动态形状：聊天、卡片和 2D 视图里的 kywai 鹦鹉现在和 3D 空间里一样有立体感和光泽（之前看起来是平的）',
      hi: 'एनिमेटेड आकृतियाँ: चैट, कार्ड और 2D व्यू में kywai का तोता अब 3D स्पेस जैसा ही उभरा और चमकदार है (पहले सपाट दिखता था)'
    }
  },
  {
    id: '2026-11-23-voz-da-ordenes',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'La conversación por voz ya hace lo mismo que el chat',
      en: 'Voice conversation can now do everything the chat can',
      pt: 'A conversa por voz agora faz o mesmo que o chat',
      fr: 'La conversation vocale fait maintenant tout ce que fait le chat',
      zh: '语音对话现在能做聊天能做的一切',
      hi: 'वॉइस बातचीत अब वह सब कर सकती है जो चैट करती है'
    },
    texto: {
      es: 'Pídele hablando «crea una imagen de un perro», «/video…» o cualquier orden y se lo pasa al equipo; te cuenta el resultado al terminar. En kywai cloud ya no contesta «no puedo», y entiende mejor el español.',
      en: 'Say “make an image of a dog”, “/video…” or any command and it hands it to the team, then tells you the result. In kywai cloud it no longer answers “I can’t”, and it understands your language better.',
      pt: 'Peça falando «crie uma imagem de um cachorro», «/video…» ou qualquer comando e ela passa para a equipe; conta o resultado ao terminar. No kywai cloud não responde mais «não posso» e entende melhor o seu idioma.',
      fr: 'Dites « crée une image d’un chien », « /video… » ou n’importe quelle commande : elle la confie à l’équipe et vous donne le résultat. Dans kywai cloud, elle ne répond plus « je ne peux pas » et comprend mieux votre langue.',
      zh: '直接说“画一只狗”、“/video…”或任何指令，它都会交给团队，完成后告诉你结果。在 kywai cloud 中不再回答“我做不到”，也更能听懂你的语言。',
      hi: '«एक कुत्ते की तस्वीर बनाओ», «/video…» या कोई भी कमांड बोलें, यह टीम को सौंप देती है और नतीजा बताती है। kywai cloud में अब «मैं नहीं कर सकती» नहीं कहती और आपकी भाषा बेहतर समझती है।'
    }
  },
  {
    id: '2026-11-23-este-pc-pestana',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: '«Conectar kywai cloud con este PC» tiene su propia pestaña en Ajustes: «Este PC»',
      en: '“Connect kywai cloud to this PC” has its own tab in Settings: “This PC”',
      pt: '“Ligar o kywai cloud a este PC” tem o seu próprio separador em Ajustes: “Este PC”',
      fr: '« Connecter kywai cloud à ce PC » a son propre onglet dans Réglages : « Ce PC »',
      zh: '“将 kywai cloud 连接到这台电脑”在设置中有了自己的标签页：“这台电脑”',
      hi: '“kywai cloud को इस पीसी से जोड़ें” का अब सेटिंग्स में अपना टैब है: “यह पीसी”'
    }
  },
  {
    id: '2026-11-23-sugerencias-flujo',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'kywai se adelanta: si una imagen o un vídeo podía salir gratis o mejor en uno de tus equipos, te lo propone con la orden lista para un clic',
      en: 'kywai gets ahead of you: if an image or video could be free or better on one of your computers, it suggests it with the command ready in one click',
      pt: 'O kywai adianta-se: se uma imagem ou um vídeo podia sair grátis ou melhor num dos teus computadores, ele propõe-to com o comando pronto num clique',
      fr: 'kywai prend les devants : si une image ou une vidéo pouvait être gratuite ou meilleure sur un de vos ordinateurs, il vous le propose avec la commande prête en un clic',
      zh: 'kywai 会提前想到：如果某张图片或某个视频在你的某台电脑上可以免费或做得更好，它会提出建议，并准备好一键执行的命令',
      hi: 'kywai पहले से सोचता है: अगर कोई इमेज या वीडियो आपके किसी कंप्यूटर पर मुफ़्त या बेहतर बन सकता था, तो वह एक क्लिक वाले कमांड के साथ सुझाव देता है'
    }
  },
  {
    id: '2026-11-23-varios-equipos-a-la-vez',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Varios equipos trabajando a la vez',
      en: 'Several computers working at once',
      pt: 'Vários computadores a trabalhar ao mesmo tempo',
      fr: 'Plusieurs ordinateurs qui travaillent en même temps',
      zh: '多台电脑同时工作',
      hi: 'कई कंप्यूटर एक साथ काम करते हैं'
    },
    texto: {
      es: 'Si tienes conectados tu Mac, tu portátil y tu PC, kywai reparte cada parte del pedido al que antes la termina, según su potencia y lo que ya tiene en cola. Escribe /equipos para ver cuáles hay y lo que tarda cada uno.',
      en: 'If your Mac, laptop and PC are connected, kywai gives each part of the request to the one that finishes it first, by its power and what it already has queued. Type /equipos to see them and how long each one takes.',
      pt: 'Se tiveres ligados o teu Mac, o teu portátil e o teu PC, o kywai dá cada parte do pedido ao que a termina primeiro, pela potência e pelo que já tem na fila. Escreve /equipos para ver quais há e quanto demora cada um.',
      fr: 'Si votre Mac, votre portable et votre PC sont connectés, kywai donne chaque partie de la demande à celui qui la finit le plus vite, selon sa puissance et sa file d’attente. Tapez /equipos pour les voir et ce que met chacun.',
      zh: '如果你的 Mac、笔记本和 PC 都已连接，kywai 会根据性能和排队情况，把请求的每一部分交给最先能完成的那台。输入 /equipos 查看有哪些电脑以及每台的用时。',
      hi: 'अगर आपका Mac, लैपटॉप और पीसी जुड़े हैं, तो kywai अनुरोध का हर हिस्सा उसकी ताक़त और कतार देखकर उसे देता है जो उसे सबसे पहले पूरा करे। /equipos लिखकर देखें कि कौन-से हैं और हर एक कितना समय लेता है।'
    },
    abrir: 'ajustes:pc',
    solo: 'nube'
  },
  {
    id: '2026-11-23-instalar-programas',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'kywai instala en tu PC el programa que haga falta',
      en: 'kywai installs whatever program is needed on your PC',
      pt: 'O kywai instala no teu PC o programa que for preciso',
      fr: 'kywai installe sur votre PC le programme qu’il faut',
      zh: 'kywai 会在你的电脑上安装需要的程序',
      hi: 'kywai आपके पीसी पर ज़रूरी प्रोग्राम इंस्टॉल करता है'
    },
    texto: {
      es: 'Si una tarea sale mejor con un programa (Blender, Krita, ComfyUI, Audacity… más de 50), kywai te pregunta y, si dices que sí, lo instala solo desde su fuente oficial. También con /instalar y el nombre.',
      en: 'If a task works better with a program (Blender, Krita, ComfyUI, Audacity… over 50), kywai asks you and, if you say yes, installs it by itself from its official source. Also with /instalar and the name.',
      pt: 'Se uma tarefa sai melhor com um programa (Blender, Krita, ComfyUI, Audacity… mais de 50), o kywai pergunta-te e, se disseres que sim, instala-o sozinho a partir da fonte oficial. Também com /instalar e o nome.',
      fr: 'Si une tâche se fait mieux avec un programme (Blender, Krita, ComfyUI, Audacity… plus de 50), kywai vous demande et, si vous dites oui, l’installe tout seul depuis sa source officielle. Aussi avec /instalar et le nom.',
      zh: '如果某个任务用某个程序做得更好（Blender、Krita、ComfyUI、Audacity……50 多个），kywai 会先问你，你同意后它会从官方来源自动安装。也可以用 /instalar 加名称。',
      hi: 'अगर कोई काम किसी प्रोग्राम से बेहतर होता है (Blender, Krita, ComfyUI, Audacity… 50 से ज़्यादा), तो kywai आपसे पूछता है और हाँ कहने पर उसे आधिकारिक स्रोत से खुद इंस्टॉल करता है। /instalar और नाम लिखकर भी।'
    },
    abrir: 'ajustes:pc'
  },
  {
    id: '2026-11-23-conectar-pc-cloud',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Conectar kywai cloud con este PC',
      en: 'Connect kywai cloud to this PC',
      pt: 'Ligar o kywai cloud a este PC',
      fr: 'Connecter kywai cloud à ce PC',
      zh: '将 kywai cloud 连接到这台电脑',
      hi: 'kywai cloud को इस पीसी से जोड़ें'
    },
    texto: {
      es: 'Un solo interruptor en Ajustes → Este PC: lo pesado que pidas en la web o el móvil (vídeo, imágenes, modelos de IA) lo hace tu PC, gratis y con su potencia. Sirve cualquier equipo, y si lo apagas a mitad, lo termina la nube.',
      en: 'One switch in Settings → This PC: the heavy work you ask for on the web or your phone (video, images, AI models) is done by your PC, free and with its power. Any computer works, and if you turn it off halfway, the cloud finishes it.',
      pt: 'Um só interruptor em Ajustes → Este PC: o trabalho pesado que pedires na web ou no telemóvel (vídeo, imagens, modelos de IA) é feito pelo teu PC, grátis e com a potência dele. Serve qualquer computador e, se o desligares a meio, a nuvem termina.',
      fr: 'Un seul interrupteur dans Réglages → Ce PC : le travail lourd demandé sur le web ou le mobile (vidéo, images, modèles d’IA) est fait par votre PC, gratuitement et avec sa puissance. Tout ordinateur convient, et si vous l’éteignez en route, le cloud termine.',
      zh: '在 设置 → 这台电脑 中只有一个开关：你在网页或手机上要求的繁重工作（视频、图片、AI 模型）由你的电脑免费完成，用它的性能。任何电脑都可以，中途关机的话由云端完成。',
      hi: 'सेटिंग्स → यह पीसी में एक ही स्विच: वेब या फ़ोन पर माँगा गया भारी काम (वीडियो, इमेज, AI मॉडल) आपका पीसी मुफ़्त में और अपनी ताक़त से करता है। कोई भी कंप्यूटर चलेगा, और बीच में बंद करने पर क्लाउड उसे पूरा करता है।'
    },
    abrir: 'ajustes:pc'
  },
  {
    id: '2026-11-23-cotorra-chat-forma',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Formas animadas: en el chat, kywai sale con la misma forma verde del espacio 3D (y piensa, trabaja, te llama o celebra según en qué va), no con la cotorra dibujada',
      en: 'Animated shapes: in the chat, kywai now shows the same green shape as in the 3D space (thinking, working, calling you or celebrating as it goes), not the drawn parrot',
      pt: 'Formas animadas: no chat, o kywai aparece com a mesma forma verde do espaço 3D (e pensa, trabalha, chama-te ou celebra conforme o trabalho), não com a caturra desenhada',
      fr: 'Formes animées : dans le chat, kywai apparaît avec la même forme verte que dans l’espace 3D (il réfléchit, travaille, vous appelle ou fête selon l’avancement), et non plus avec la perruche dessinée',
      zh: '动画形状：在聊天中，kywai 现在显示为与 3D 空间相同的绿色形状（会随进度思考、工作、呼叫你或庆祝），而不是手绘的鹦鹉',
      hi: 'एनिमेटेड आकार: चैट में अब kywai वही हरा आकार दिखाता है जो 3D स्पेस में है (काम के हिसाब से सोचता, काम करता, आपको बुलाता या जश्न मनाता है), बना हुआ तोता नहीं'
    }
  },
  {
    id: '2026-11-23-hermes-abre-enlaces',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Si le pasas un enlace, kywai lo abre y te contesta sobre esa web, en vez de decir que no tiene acceso a internet',
      en: 'Send kywai a link and it opens it and answers about that site, instead of saying it has no internet access',
      pt: 'Se lhe passares um link, o kywai abre-o e responde sobre esse site, em vez de dizer que não tem acesso à internet',
      fr: 'Envoyez un lien à kywai : il l’ouvre et vous répond sur ce site, au lieu de dire qu’il n’a pas accès à internet',
      zh: '给 kywai 发一个链接，它会打开并根据该网站回答你，而不是说自己无法访问互联网',
      hi: 'kywai को लिंक भेजें तो वह उसे खोलकर उस साइट के बारे में जवाब देता है, यह कहने के बजाय कि उसके पास इंटरनेट नहीं है'
    }
  },
  {
    id: '2026-11-23-hermes-gateway-despierto',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Hermes contesta en segundos aunque lleves un rato sin usarlo: su servicio interno se enciende antes de contar el tiempo y, en la nube, sigue despierto mientras tengas kywai abierto',
      en: 'Hermes answers in seconds even after a while unused: its internal service starts before the clock runs and, in the cloud, stays awake while kywai is open',
      pt: 'O Hermes responde em segundos mesmo depois de algum tempo sem uso: o seu serviço interno liga-se antes de contar o tempo e, na nuvem, continua acordado enquanto tiveres o kywai aberto',
      fr: 'Hermes répond en quelques secondes même après un moment sans l’utiliser : son service interne démarre avant le chronomètre et, dans le cloud, reste éveillé tant que kywai est ouvert',
      zh: '即使闲置一段时间，Hermes 也能在几秒内回答：它的内部服务会在计时前启动，在云端只要 kywai 打开就保持唤醒',
      hi: 'कुछ देर इस्तेमाल न होने पर भी Hermes सेकंडों में जवाब देता है: उसकी अंदरूनी सेवा समय गिनने से पहले चालू हो जाती है और क्लाउड में kywai खुला रहने तक जागी रहती है'
    }
  },
  {
    id: '2026-11-23-ojos-acabados-oscuros',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Formas animadas: los ojos se ven con cualquier acabado (ya no salen negros sobre negro con Galaxia o Neón, ni blancos sobre claro con Perla u Holográfico)',
      en: 'Animated shapes: eyes show up with every finish (no more black on black with Galaxy or Neon, or white on light with Pearl or Holographic)',
      pt: 'Formas animadas: os olhos veem-se com qualquer acabamento (já não ficam pretos sobre preto com Galáxia ou Néon, nem brancos sobre claro com Pérola ou Holográfico)',
      fr: 'Formes animées : les yeux se voient avec toutes les finitions (plus de noir sur noir avec Galaxie ou Néon, ni de blanc sur clair avec Perle ou Holographique)',
      zh: '动画形状：任何质感下都能看清眼睛（星空、霓虹不再黑底黑眼，珍珠、镭射不再浅底白眼）',
      hi: 'एनिमेटेड आकार: अब हर फ़िनिश में आँखें दिखती हैं (आकाशगंगा या नियॉन में काले पर काली नहीं, और मोती या होलोग्राफ़िक में हल्के पर सफ़ेद नहीं)'
    }
  },
  {
    id: '2026-11-23-vidrio-contraste',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Vidrio líquido: las letras se leen bien sobre fondos claros, con cualquier ajuste del vidrio',
      en: 'Liquid glass: text reads well over light backgrounds, whatever the glass settings',
      pt: 'Vidro líquido: as letras se leem bem sobre fundos claros, com qualquer ajuste do vidro',
      fr: 'Verre liquide : le texte se lit bien sur les fonds clairs, quels que soient les réglages du verre',
      zh: '液态玻璃：无论玻璃怎么调，浅色背景上的文字都清晰可读',
      hi: 'लिक्विड ग्लास: कांच की कोई भी सेटिंग हो, हल्के बैकग्राउंड पर अक्षर साफ़ पढ़े जाते हैं'
    }
  },
  {
    id: '2026-11-23-vidrio-en-tiempo-real',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'Ajustar el vidrio en tiempo real: al mover un deslizador, los Ajustes se apartan y ves cómo cambia el cristal de toda la app',
      en: 'Adjust the glass live: when you drag a slider, Settings step aside and you see the glass of the whole app change',
      pt: 'Ajustar o vidro em tempo real: ao mover um controle, os Ajustes se afastam e você vê o vidro do app inteiro mudar',
      fr: 'Régler le verre en direct : quand tu fais glisser un curseur, les Réglages s’écartent et tu vois le verre de toute l’app changer',
      zh: '实时调整玻璃：拖动滑块时，设置会让开，你能看到整个应用的玻璃随之变化',
      hi: 'कांच को लाइव समायोजित करें: स्लाइडर खींचते ही सेटिंग्स हट जाती हैं और आप पूरे ऐप का कांच बदलते देखते हैं'
    }
  },
  {
    id: '2026-11-23-crecer-reels-prueba',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: '«/crecer»: que gente nueva descubra tu app sin salir en cámara',
      en: '“/crecer”: let new people discover your app without appearing on camera',
      pt: '“/crecer”: faça novas pessoas descobrirem seu app sem aparecer na câmera',
      fr: '« /crecer » : faites découvrir votre app à de nouvelles personnes sans passer devant la caméra',
      zh: '「/crecer」：不用出镜，也能让新的人发现你的应用',
      hi: '“/crecer”: कैमरे पर आए बिना नए लोगों तक अपना ऐप पहुँचाएँ'
    },
    texto: {
      es: 'Busca los reels que revientan en tu nicho, hace uno nuevo con tu voz y lo publica como reel de prueba, ahora también con Instagram conectado en un clic. «/instagram resultados» te avisa del reel que pasa de 100.000 vistas, por si quieres promocionarlo, y de los que pierden a la gente en el gancho.',
      en: 'It finds the reels that blow up in your niche, makes a new one in your voice and posts it as a trial reel, now also with Instagram connected in one click. “/instagram resultados” tells you when a reel passes 100,000 views, in case you want to promote it, and which ones lose people at the hook.',
      pt: 'Encontra os reels que explodem no seu nicho, faz um novo com a sua voz e publica como reel de teste, agora também com o Instagram conectado em um clique. “/instagram resultados” avisa quando um reel passa de 100.000 visualizações, caso queira promovê-lo, e quais perdem as pessoas no gancho.',
      fr: 'Il trouve les reels qui cartonnent dans votre niche, en crée un nouveau avec votre voix et le publie comme reel d’essai, désormais aussi avec Instagram connecté en un clic. « /instagram resultados » vous prévient quand un reel dépasse 100 000 vues, si vous voulez le promouvoir, et lesquels perdent les gens dès l’accroche.',
      zh: '它会找出你所在领域里爆火的短视频，用你的声音做一条新的，并以试播 Reel 发布，现在一键连接的 Instagram 也可以。「/instagram resultados」会在某条 Reel 超过 10 万次观看时提醒你（方便你决定是否推广），也会指出哪些在开头就留不住人。',
      hi: 'यह आपके क्षेत्र में धूम मचाने वाले रील ढूँढता है, आपकी आवाज़ में एक नया बनाता है और उसे ट्रायल रील के रूप में पोस्ट करता है, अब एक क्लिक से जुड़े Instagram के साथ भी। “/instagram resultados” बताता है कि कोई रील 1,00,000 व्यूज़ पार कर गया है, अगर आप उसे प्रमोट करना चाहें, और कौन से रील शुरुआत में ही लोगों को खो देते हैं।'
    }
  },
  {
    id: '2026-11-23-video-sorprendeme',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: '«Sorpréndeme» en /video: tú das el guion y kywai decide el resto',
      en: '“Surprise me” in /video: you give the script and kywai decides the rest',
      pt: '«Me surpreenda» em /video: você dá o roteiro e o kywai decide o resto',
      fr: '« Surprends-moi » dans /video : tu donnes le script, kywai décide du reste',
      zh: '/video 新增“给我惊喜”：你给脚本，其余由 kywai 决定',
      hi: '/video में «मुझे चौंकाएँ»: आप स्क्रिप्ट दें, बाकी kywai तय करता है'
    },
    texto: {
      es: 'Elige «Sorpréndeme» como tipo de vídeo (o escribe «/video sorpréndeme …»): kywai lee tu guion o tu tema y decide qué tipo de vídeo le va mejor, el formato, si hablan dos personajes, las voces, la música y el ritmo, y te dice en el chat por qué.',
      en: 'Pick “Surprise me” as the video type (or type “/video surprise me …”): kywai reads your script or topic and decides which kind of video suits it best, the format, whether two characters talk, the voices, the music and the pace, and tells you why in the chat.',
      pt: 'Escolha «Me surpreenda» como tipo de vídeo (ou escreva «/video sorpréndeme …»): o kywai lê o seu roteiro ou tema e decide o tipo de vídeo que combina melhor, o formato, se falam dois personagens, as vozes, a música e o ritmo, e diz no chat porquê.',
      fr: 'Choisis « Surprends-moi » comme type de vidéo (ou écris « /video surprise me … ») : kywai lit ton script ou ton sujet et décide du type de vidéo qui lui va le mieux, du format, si deux personnages parlent, des voix, de la musique et du rythme, et te dit pourquoi dans le chat.',
      zh: '将视频类型选为“给我惊喜”（或输入“/video surprise me …”）：kywai 会阅读你的脚本或主题，决定最合适的视频类型、画幅、是否两人对话、配音、音乐和节奏，并在聊天中说明原因。',
      hi: 'वीडियो प्रकार में «मुझे चौंकाएँ» चुनें (या «/video surprise me …» लिखें): kywai आपकी स्क्रिप्ट या विषय पढ़कर तय करता है कि कौन-सा वीडियो सबसे अच्छा रहेगा, फ़ॉर्मैट, क्या दो किरदार बात करेंगे, आवाज़ें, संगीत और रफ़्तार, और चैट में बताता है क्यों।'
    }
  },
  {
    id: '2026-11-23-video-explicativo-kywai',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Vídeos con los personajes de kywai, ahora con motion graphics',
      en: 'Videos with the kywai characters, now with motion graphics',
      pt: 'Vídeos com as personagens do kywai, agora com motion graphics',
      fr: 'Vidéos avec les personnages de kywai, désormais en motion design',
      zh: '使用 kywai 角色的视频，现在是动态图形风格',
      hi: 'kywai के किरदारों वाले वीडियो, अब मोशन ग्राफ़िक्स के साथ'
    },
    texto: {
      es: 'En /video, con los robots de kywai y el tipo «Con presentador» o «Mixto», el vídeo ya no usa imágenes de IA: un titular grande que cambia con cada frase, la cotorra, la gota y el cubo botando al hablar y piezas de interfaz animadas que ilustran lo que se dice.',
      en: 'In /video, with the kywai robots and the “Presenter” or “Mixed” type, the video no longer uses AI images: a big headline that changes with every sentence, the parrot, the drop and the cube bouncing as they talk, and animated interface pieces that show what is being said.',
      pt: 'Em /video, com os robôs do kywai e o tipo «Com apresentador» ou «Misto», o vídeo já não usa imagens de IA: um título grande que muda a cada frase, o papagaio, a gota e o cubo a saltar ao falar e peças de interface animadas que mostram o que se diz.',
      fr: 'Dans /video, avec les robots de kywai et le type « Avec présentateur » ou « Mixte », la vidéo n’utilise plus d’images IA : un grand titre qui change à chaque phrase, le perroquet, la goutte et le cube qui rebondissent en parlant, et des éléments d’interface animés qui illustrent ce qui est dit.',
      zh: '在 /video 中，使用 kywai 机器人并选择“主持人”或“混合”类型时，视频不再使用 AI 图片：大标题随每句话变化，鹦鹉、水滴和方块说话时会弹跳，动画界面元素展示所说的内容。',
      hi: '/video में kywai के रोबोट और «प्रस्तुतकर्ता» या «मिश्रित» प्रकार के साथ वीडियो अब AI चित्रों का उपयोग नहीं करता: हर वाक्य के साथ बदलता बड़ा शीर्षक, बोलते समय उछलते तोता, बूँद और घन, और जो कहा जा रहा है उसे दिखाने वाले एनिमेटेड इंटरफ़ेस हिस्से।'
    }
  },
  {
    id: '2026-11-23-hermes-despierto-al-abrir',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'En la nube, Hermes ya no tarda un minuto en contestar tras un rato sin usarlo: al abrir kywai se despierta su OmniRoute y sigue despierto mientras lo tengas abierto',
      en: 'In the cloud, Hermes no longer takes a minute to answer after a while unused: opening kywai wakes its OmniRoute, and it stays awake while kywai is open',
      pt: 'Na nuvem, o Hermes já não demora um minuto a responder depois de algum tempo sem uso: ao abrir o kywai o OmniRoute acorda e continua acordado enquanto o tiveres aberto',
      fr: 'Dans le cloud, Hermes ne met plus une minute à répondre après un moment sans l’utiliser : ouvrir kywai réveille son OmniRoute, qui reste éveillé tant que kywai est ouvert',
      zh: '在云端，Hermes 闲置一段时间后不再需要一分钟才回答：打开 kywai 时会唤醒它的 OmniRoute，并在 kywai 打开期间保持唤醒',
      hi: 'क्लाउड में कुछ देर इस्तेमाल न होने के बाद Hermes को जवाब देने में अब एक मिनट नहीं लगता: kywai खोलते ही उसका OmniRoute जाग जाता है और kywai खुला रहने तक जागा रहता है'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-23-video-imagenes-rapidas',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Los vídeos con presentador vuelven a salir en unos minutos',
      en: 'Videos with a presenter are ready in minutes again',
      pt: 'Os vídeos com apresentador voltam a ficar prontos em poucos minutos',
      fr: 'Les vidéos avec présentateur sont de nouveau prêtes en quelques minutes',
      zh: '带主持人的视频又能在几分钟内完成',
      hi: 'प्रस्तुतकर्ता वाले वीडियो फिर से कुछ ही मिनटों में तैयार'
    },
    texto: {
      es: 'Primero sale una imagen por escena y los planos de más solo si da tiempo (si no, la cámara reencuadra la misma imagen). La barra dice qué imagen va y, si va con el motor gratis, qué abrir para ir más rápido; si abres Draw Things a mitad del vídeo, lo usa.',
      en: 'First one image per scene, and extra shots only if there is time (otherwise the camera reframes the same image). The bar shows which image it is on and, with the free engine, what to open to go faster; if you open Draw Things midway, it uses it.',
      pt: 'Primeiro sai uma imagem por cena e os planos extra só se houver tempo (senão a câmara reenquadra a mesma imagem). A barra diz que imagem vai e, com o motor gratuito, o que abrir para ir mais rápido; se abrires o Draw Things a meio do vídeo, usa-o.',
      fr: "D'abord une image par scène, et les plans en plus seulement s'il reste du temps (sinon la caméra recadre la même image). La barre indique l'image en cours et, avec le moteur gratuit, quoi ouvrir pour aller plus vite ; si tu ouvres Draw Things en cours de route, il l'utilise.",
      zh: '先为每个场景生成一张图片，有时间才生成额外镜头（否则镜头会重新取景同一张图片）。进度条会显示正在生成第几张；使用免费引擎时会提示打开什么来加速；中途打开 Draw Things 也会立即用上。',
      hi: 'पहले हर सीन की एक तस्वीर, और अतिरिक्त शॉट तभी जब समय हो (वरना कैमरा उसी तस्वीर को नए फ़्रेम में दिखाता है)। बार बताता है कौन-सी तस्वीर बन रही है और मुफ़्त इंजन पर तेज़ी के लिए क्या खोलें; वीडियो के बीच Draw Things खोलें तो वह उसी का इस्तेमाल करता है।'
    }
  },
  {
    id: '2026-11-23-avisos-video-sin-encimar',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Al escribir /video, los avisos («Versión ligera», «Hacerlo en tu equipo»…) ya no se montan encima del texto, de enviar ni de «Hablar con kywai»: salen ordenados encima del cuadro de escribir',
      en: 'When typing /video, the notices (“Light version”, “Make it on your computer”…) no longer sit on top of your text, the send button or “Talk to kywai”: they appear neatly above the text box',
      pt: 'Ao escrever /video, os avisos («Versão leve», «Fazer no teu computador»…) já não ficam por cima do texto, do enviar nem de «Falar com o kywai»: aparecem arrumados acima da caixa de escrever',
      fr: 'En tapant /video, les avis (« Version légère », « Le faire sur ton ordinateur »…) ne se superposent plus au texte, au bouton d’envoi ni à « Parler avec kywai » : ils s’affichent bien rangés au-dessus de la zone de saisie',
      zh: '输入 /video 时，提示（“轻量版”“在你的电脑上制作”等）不再压在文字、发送按钮或“与 kywai 对话”上面，而是整齐地显示在输入框上方',
      hi: '/video लिखते समय सूचनाएँ («हल्का संस्करण», «अपने कंप्यूटर पर बनाएँ»…) अब आपके टेक्स्ट, भेजें बटन या «kywai से बात करें» के ऊपर नहीं चढ़तीं: वे लिखने के बॉक्स के ऊपर क्रम से दिखती हैं'
    }
  },
  {
    id: '2026-11-23-hermes-omniroute-despierta',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Hermes ya no sale como «no responde» tras un rato sin usarlo en la nube: kywai enciende su OmniRoute antes de cronometrar, y la primera pregunta se contesta al momento',
      en: 'Hermes no longer shows as “not responding” after a while unused in the cloud: kywai turns its OmniRoute on before timing it, and the first question gets an instant answer',
      pt: 'O Hermes já não aparece como «não responde» depois de algum tempo sem uso na nuvem: o kywai liga o OmniRoute antes de cronometrar e a primeira pergunta é respondida logo',
      fr: 'Hermes n’apparaît plus comme « ne répond pas » après un moment sans l’utiliser dans le cloud : kywai allume son OmniRoute avant de le chronométrer, et la première question reçoit une réponse immédiate',
      zh: '在云端闲置一段时间后，Hermes 不再显示为“无响应”：kywai 会在计时前先启动它的 OmniRoute，第一个问题也能立即得到回答',
      hi: 'क्लाउड में कुछ देर इस्तेमाल न होने के बाद Hermes अब “जवाब नहीं दे रहा” नहीं दिखता: kywai समय गिनने से पहले उसका OmniRoute चालू कर देता है, और पहला सवाल तुरंत जवाब पाता है'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-23-formas-con-texturas',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Tus formas animadas ya pueden tener acabado: gominola, purpurina, galaxia, espiral, holográfico y 13 más',
      en: 'Your animated shapes can now have a finish: jelly, glitter, galaxy, swirl, holographic and 13 more',
      pt: 'As suas formas animadas já podem ter acabamento: goma, purpurina, galáxia, espiral, holográfico e mais 13',
      fr: 'Vos formes animées peuvent maintenant avoir une finition : gélifié, paillettes, galaxie, spirale, holographique et 13 autres',
      zh: '动画形状现在可以选质感了:软糖、闪粉、星空、螺旋、镭射等 18 种',
      hi: 'आपकी एनिमेटेड आकृतियों पर अब फ़िनिश हो सकती है: जेली, चमक, आकाशगंगा, घुमाव, होलोग्राफ़िक और 13 और'
    },
    texto: {
      es: 'Pulsa un agente → Forma animada → Textura. Casi todas se mueven: burbujas que suben, purpurina que brilla, una espiral que gira. Además, el selector de formas ya no se divide por grupos.',
      en: 'Click an agent → Animated shape → Texture. Most of them move: rising bubbles, twinkling glitter, a spinning swirl. The shape picker is no longer split into groups.',
      pt: 'Clique num agente → Forma animada → Textura. Quase todas mexem-se: bolhas que sobem, purpurina que brilha, uma espiral que gira. O seletor de formas já não se divide em grupos.',
      fr: "Cliquez sur un agent → Forme animée → Texture. Presque toutes bougent : bulles qui montent, paillettes qui scintillent, une spirale qui tourne. Le sélecteur de formes n'est plus divisé en groupes.",
      zh: '点击智能体 → 动画形状 → 质感。大多数会动:气泡上升、闪粉闪烁、螺旋旋转。形状选择器也不再分组。',
      hi: 'किसी एजेंट पर क्लिक करें → एनिमेटेड आकार → बनावट। ज़्यादातर चलती हैं: ऊपर उठते बुलबुले, चमकती चमक, घूमता घुमाव। आकार चुनने वाला अब समूहों में नहीं बँटा।'
    }
  },
  {
    id: '2026-11-23-pensar-trabajar-concentrado',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'Con «Formas animadas», los agentes trabajan y piensan con cara de concentración: leen, teclean y repasan con los ojos quietos, sin parpadear a cada rato ni dar volteretas',
      en: 'With “Animated shapes”, agents now look focused while they work and think: they read, type and review with steady eyes, without blinking all the time or flipping around',
      pt: 'Com «Formas animadas», os agentes trabalham e pensam com cara de concentração: leem, digitam e revisam com os olhos parados, sem piscar o tempo todo nem dar cambalhotas',
      fr: 'Avec « Formes animées », les agents travaillent et réfléchissent l’air concentré : ils lisent, tapent et relisent les yeux fixes, sans cligner sans arrêt ni faire de pirouettes',
      zh: '使用「动画形状」时，智能体工作和思考时会显得很专注：阅读、打字、检查时目光稳定，不再频繁眨眼或翻跟头',
      hi: '«एनिमेटेड आकार» में एजेंट अब काम करते और सोचते समय एकाग्र दिखते हैं: स्थिर आँखों से पढ़ते, टाइप करते और जाँचते हैं, बार-बार पलक झपकाए या कलाबाज़ी किए बिना'
    }
  },
  {
    id: '2026-11-23-dialogo-dos-voces',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'En «/video», con «Diálogo» eliges las dos voces: una para cada personaje',
      en: 'In “/video”, with “Dialogue” you choose both voices: one for each character',
      pt: 'Em «/video», com «Diálogo» escolhes as duas vozes: uma para cada personagem',
      fr: 'Dans « /video », avec « Dialogue » vous choisissez les deux voix : une pour chaque personnage',
      zh: '在“/video”中选择“对话”时，可以选两个声音：每个角色一个',
      hi: '«/video» में «संवाद» चुनने पर अब दोनों आवाज़ें आप चुनते हैं: हर किरदार के लिए एक'
    }
  },
  {
    id: '2026-11-23-explorar',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: '«/explorar»: varios agentes a la vez y gana el que pasa las pruebas',
      en: '“/explorar”: several agents at once, and the one that passes the tests wins',
      pt: '«/explorar»: vários agentes ao mesmo tempo e vence o que passa nos testes',
      fr: '« /explorar » : plusieurs agents à la fois, et celui qui passe les tests gagne',
      zh: '「/explorar」：多个智能体同时做，通过测试的那个胜出',
      hi: '«/explorar»: कई एजेंट एक साथ, और जो टेस्ट पास करे वही जीतता है'
    },
    texto: {
      es: 'Para un arreglo difícil: 2 o 3 agentes hacen el mismo encargo, cada uno en su copia de la carpeta. kywai pasa las pruebas en cada una y solo se queda con los cambios del ganador.',
      en: 'For a hard fix: 2 or 3 agents do the same job, each in its own copy of the folder. kywai runs the tests in each one and keeps only the winner’s changes.',
      pt: 'Para um conserto difícil: 2 ou 3 agentes fazem a mesma tarefa, cada um na sua cópia da pasta. O kywai roda os testes em cada uma e fica só com as mudanças do vencedor.',
      fr: 'Pour une correction difficile : 2 ou 3 agents font la même tâche, chacun dans sa copie du dossier. kywai lance les tests dans chacune et ne garde que les changements du gagnant.',
      zh: '用于难修的问题：2 到 3 个智能体做同一件事，各自在文件夹的副本里。kywai 在每个副本里跑测试，只保留胜出者的改动。',
      hi: 'कठिन सुधार के लिए: 2 या 3 एजेंट एक ही काम करते हैं, हर एक फ़ोल्डर की अपनी कॉपी में। kywai हर कॉपी में टेस्ट चलाता है और सिर्फ़ विजेता के बदलाव रखता है।'
    }
  },
  {
    id: '2026-11-23-aviso-atasco',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'El agente local ya no se queda dando vueltas: si repite lo mismo, cambia de enfoque y, si sigue, te cuenta lo que tiene',
      en: 'The local agent no longer goes in circles: if it repeats itself, it changes approach and, if it keeps at it, tells you what it has',
      pt: 'O agente local não fica mais andando em círculos: se repete o mesmo, muda de abordagem e, se continuar, conta o que tem',
      fr: 'L’agent local ne tourne plus en rond : s’il se répète, il change d’approche et, s’il insiste, il te dit ce qu’il a',
      zh: '本地智能体不再原地打转：如果一直重复，会换个思路；还不行就告诉你已有的结果',
      hi: 'लोकल एजेंट अब गोल-गोल नहीं घूमता: अगर वही दोहराए तो तरीका बदलता है, और फिर भी अटके तो बताता है कि उसके पास क्या है'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-23-gall',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'En un Mac de 24 GB, el agente local también puede usar Inkling 2 Mini con la app gratuita Gall',
      en: 'On a 24 GB Mac, the local agent can also use Inkling 2 Mini with the free Gall app',
      pt: 'Num Mac de 24 GB, o agente local também pode usar o Inkling 2 Mini com o app gratuito Gall',
      fr: 'Sur un Mac de 24 Go, l’agent local peut aussi utiliser Inkling 2 Mini avec l’app gratuite Gall',
      zh: '在 24 GB 的 Mac 上，本地智能体也能通过免费应用 Gall 使用 Inkling 2 Mini',
      hi: '24 GB वाले Mac पर लोकल एजेंट मुफ़्त Gall ऐप से Inkling 2 Mini भी इस्तेमाल कर सकता है'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-23-probar-todos-los-agentes',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: '«Probar» y «Guardar y probar» dicen la verdad con todos los agentes: Aider, Amp, Junie, Crush, Cline, Auggie, Cursor, Mistral Vibe, Goose, Qwen Code y Claude con DeepSeek, Kimi o GLM ya no se quedan esperando ni dan un falso «Activado», y dicen al momento si falta iniciar sesión, si la clave no vale o si no hay saldo. Goose y Qwen Code ya no pierden su clave al reiniciar',
      en: '“Test” and “Save and test” now tell the truth for every agent: Aider, Amp, Junie, Crush, Cline, Auggie, Cursor, Mistral Vibe, Goose, Qwen Code and Claude with DeepSeek, Kimi or GLM no longer hang or show a false “Active”, and say right away if you need to sign in, the key is invalid or there is no credit. Goose and Qwen Code no longer lose their key after a restart',
      pt: '«Testar» e «Guardar e testar» dizem a verdade com todos os agentes: Aider, Amp, Junie, Crush, Cline, Auggie, Cursor, Mistral Vibe, Goose, Qwen Code e Claude com DeepSeek, Kimi ou GLM já não ficam à espera nem dão um falso «Ativado», e dizem logo se falta iniciar sessão, se a chave não vale ou se não há saldo. O Goose e o Qwen Code já não perdem a chave ao reiniciar',
      fr: '« Tester » et « Enregistrer et tester » disent la vérité pour tous les agents : Aider, Amp, Junie, Crush, Cline, Auggie, Cursor, Mistral Vibe, Goose, Qwen Code et Claude avec DeepSeek, Kimi ou GLM ne restent plus bloqués et n’affichent plus un faux « Activé », et disent tout de suite s’il faut se connecter, si la clé n’est pas valide ou s’il n’y a plus de crédit. Goose et Qwen Code ne perdent plus leur clé au redémarrage',
      zh: '“测试”和“保存并测试”对所有智能体都如实显示：Aider、Amp、Junie、Crush、Cline、Auggie、Cursor、Mistral Vibe、Goose、Qwen Code 以及使用 DeepSeek、Kimi 或 GLM 的 Claude 不再卡住或误显示“已启用”，会立刻说明需要登录、密钥无效或余额不足。Goose 和 Qwen Code 重启后不再丢失密钥',
      hi: '«जाँचें» और «सहेजें और जाँचें» अब हर एजेंट के लिए सच बताते हैं: Aider, Amp, Junie, Crush, Cline, Auggie, Cursor, Mistral Vibe, Goose, Qwen Code और DeepSeek, Kimi या GLM वाला Claude अब अटकते नहीं और झूठा «चालू» नहीं दिखाते, तुरंत बताते हैं कि साइन इन करना है, कुंजी अमान्य है या बैलेंस नहीं है। Goose और Qwen Code रीस्टार्ट के बाद अपनी कुंजी नहीं खोते'
    }
  },
  {
    id: '2026-11-23-volver-a-iniciar-sesion',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Conectar agentes en la nube es más fiable: volver a iniciar sesión ya no falla, OpenHands, Crush, Cline, Auggie y Amp responden a la prueba y, si falta entrar, se dice claro',
      en: 'Connecting agents in the cloud is more reliable: signing in again no longer fails, OpenHands, Crush, Cline, Auggie and Amp pass the test, and if you still need to sign in it says so clearly',
      pt: 'Conectar agentes na nuvem ficou mais confiável: entrar de novo já não falha, OpenHands, Crush, Cline, Auggie e Amp respondem ao teste e, se falta entrar, isso é dito com clareza',
      fr: 'Connecter des agents dans le cloud est plus fiable : se reconnecter n’échoue plus, OpenHands, Crush, Cline, Auggie et Amp répondent au test et, s’il faut encore se connecter, c’est dit clairement',
      zh: '在云端连接智能体更可靠了：再次登录不再失败，OpenHands、Crush、Cline、Auggie 和 Amp 都能通过测试；如果还需要登录，会清楚地告诉你',
      hi: 'क्लाउड में एजेंट जोड़ना अब ज़्यादा भरोसेमंद है: दोबारा साइन इन करना अब विफल नहीं होता, OpenHands, Crush, Cline, Auggie और Amp टेस्ट का जवाब देते हैं, और अगर साइन इन बाकी है तो साफ़ बताया जाता है'
    }
  },
  {
    id: '2026-11-23-formas-animadas-39',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: '39 formas animadas para tus agentes (antes 12)',
      en: '39 animated shapes for your agents (12 before)',
      pt: '39 formas animadas para os seus agentes (antes 12)',
      fr: '39 formes animées pour vos agents (12 avant)',
      zh: '39 种智能体动画形状(之前 12 种)',
      hi: 'आपके एजेंटों के लिए 39 एनिमेटेड आकार (पहले 12)'
    },
    texto: {
      es: 'Búho, pulpo, medusa, cangrejo, erizo, alien, engranaje, dron y muchas más, por grupos. Ahora con volumen y ojos que sobresalen, y se mueven igual en 3D y 2D: pulsa un agente → Forma animada.',
      en: 'Owl, octopus, jellyfish, crab, hedgehog, alien, gear, drone and many more, in groups. Now with volume and eyes that pop out, moving the same in 3D and 2D: click an agent → Animated shape.',
      pt: 'Coruja, polvo, água-viva, caranguejo, ouriço, alien, engrenagem, drone e muitas mais, por grupos. Agora com volume e olhos em relevo, e movem-se igual em 3D e 2D: clique num agente → Forma animada.',
      fr: 'Hibou, pieuvre, méduse, crabe, hérisson, alien, engrenage, drone et bien d’autres, par groupes. Désormais en volume avec des yeux en relief, elles bougent pareil en 3D et en 2D : cliquez sur un agent → Forme animée.',
      zh: '猫头鹰、章鱼、水母、螃蟹、刺猬、外星人、齿轮、无人机等,按组排列。现在有立体感和突出的眼睛,在 3D 和 2D 中动作一致:点击智能体 → 动画形状。',
      hi: 'उल्लू, ऑक्टोपस, जेलीफ़िश, केकड़ा, साही, एलियन, गियर, ड्रोन और बहुत कुछ, समूहों में। अब उभार और उभरी आँखों के साथ, 3D और 2D में एक जैसी चाल: किसी एजेंट पर क्लिक करें → एनिमेटेड आकार।'
    }
  },
  {
    id: '2026-11-23-video-personajes-formas',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'En /video, los personajes de kywai ahora son los de «Formas animadas»: la cotorra de Hermes, la gota de Claude y el cubo de Codex. Claude ya no tiene la misma forma que Codex, y los tres salen inflados y brillantes',
      en: 'In /video, the kywai characters are now the “Animated shapes” ones: Hermes’s parrot, Claude’s drop and Codex’s cube. Claude no longer has the same shape as Codex, and all three look puffy and glossy',
      pt: 'No /video, as personagens do kywai agora são as de «Formas animadas»: o papagaio do Hermes, a gota do Claude e o cubo do Codex. O Claude já não tem a mesma forma que o Codex, e os três aparecem inflados e brilhantes',
      fr: 'Dans /video, les personnages de kywai sont désormais ceux des « Formes animées » : la perruche de Hermes, la goutte de Claude et le cube de Codex. Claude n’a plus la même forme que Codex, et les trois sont gonflés et brillants',
      zh: '在 /video 中，kywai 的角色现在是「动画形状」：Hermes 的小鹦鹉、Claude 的水滴和 Codex 的方块。Claude 不再和 Codex 同一个形状，三个都更饱满、有光泽',
      hi: '/video में kywai के किरदार अब «एनिमेटेड आकार» वाले हैं: Hermes का तोता, Claude की बूंद और Codex का क्यूब। Claude का आकार अब Codex जैसा नहीं है, और तीनों फूले हुए और चमकदार दिखते हैं'
    }
  },
  {
    id: '2026-11-23-guion-legible',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'Mientras se escribe el guion de /demo, /video o las portadas, el chat dice por qué plano va en vez de enseñar el código del guion',
      en: 'While the script for /demo, /video or covers is being written, the chat shows which shot it is on instead of the script code',
      pt: 'Enquanto o roteiro de /demo, /video ou das capas é escrito, o chat mostra em que plano está em vez do código do roteiro',
      fr: 'Pendant l’écriture du script de /demo, /video ou des miniatures, le chat indique le plan en cours au lieu d’afficher le code du script',
      zh: '在编写 /demo、/video 或封面的脚本时，聊天里会显示写到第几个镜头，而不是脚本代码',
      hi: '/demo, /video या कवर की स्क्रिप्ट लिखते समय, चैट स्क्रिप्ट का कोड दिखाने की जगह बताता है कि कौन-सा शॉट चल रहा है'
    }
  },
  {
    id: '2026-11-23-gemini-clave-google',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Al poner tu clave de Gemini en la nube, kywai la prueba directamente con Google: ya no se queda en «No respondió a tiempo», dice el motivo real al momento y elige un modelo que responda. Con las claves de los demás agentes también avisa en segundos si no valen o no tienen saldo',
      en: 'When you add your Gemini key in the cloud, kywai checks it directly with Google: no more “Didn’t answer in time”, it tells you the real reason right away and picks a model that answers. With other agents’ keys it also tells you in seconds if they are invalid or out of credit',
      pt: 'Ao colocar a tua chave do Gemini na nuvem, o kywai testa-a diretamente com a Google: já não fica em «Não respondeu a tempo», diz logo o motivo real e escolhe um modelo que responda. Com as chaves dos outros agentes também avisa em segundos se não são válidas ou não têm saldo',
      fr: 'Quand vous ajoutez votre clé Gemini dans le cloud, kywai la vérifie directement auprès de Google : plus de « N’a pas répondu à temps », il donne tout de suite la vraie raison et choisit un modèle qui répond. Pour les clés des autres agents, il prévient aussi en quelques secondes si elles ne sont pas valides ou sans crédit',
      zh: '在云端填写 Gemini 密钥时，kywai 会直接向 Google 验证：不再停在“未及时回复”，会立刻说明真正原因，并选择一个能回复的模型。其他智能体的密钥无效或余额不足时，也会在几秒内提示',
      hi: 'क्लाउड में अपनी Gemini कुंजी डालने पर kywai उसे सीधे Google से जाँचता है: अब «समय पर जवाब नहीं दिया» पर नहीं अटकता, असली कारण तुरंत बताता है और ऐसा मॉडल चुनता है जो जवाब दे। बाकी एजेंटों की कुंजियाँ अमान्य हों या बैलेंस न हो, तो भी कुछ सेकंड में बताता है'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-23-estudio-mac-un-clic',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Instalar el estudio en un Mac sin Homebrew ya funciona en un clic: kywai trae su Node.js y Manim ya compilado',
      en: 'Installing the studio on a Mac without Homebrew now works in one click: kywai brings its own Node.js and a ready-built Manim',
      pt: 'Instalar o estúdio num Mac sem Homebrew já funciona num clique: o kywai traz o seu Node.js e o Manim já compilado',
      fr: 'Installer le studio sur un Mac sans Homebrew marche maintenant en un clic : kywai apporte son Node.js et un Manim déjà compilé',
      zh: '在没有 Homebrew 的 Mac 上一键安装工作室现在可以用了：kywai 自带 Node.js 和已编译好的 Manim',
      hi: 'बिना Homebrew वाले Mac पर स्टूडियो अब एक क्लिक में इंस्टॉल होता है: kywai अपना Node.js और पहले से तैयार Manim लाता है'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-23-barra-fluida',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Abrir y plegar la barra lateral es fluido: el logo y la barra se unen y se separan en un solo movimiento, sin saltos, y los iconos ya no se mueven',
      en: 'Opening and collapsing the sidebar is smooth: the logo and the bar join and part in one motion, with no jumps, and the icons no longer shift',
      pt: 'Abrir e recolher a barra lateral é fluido: o logotipo e a barra se unem e se separam num só movimento, sem saltos, e os ícones já não se mexem',
      fr: 'Ouvrir et replier la barre latérale est fluide : le logo et la barre se rejoignent et se séparent en un seul mouvement, sans à-coups, et les icônes ne bougent plus',
      zh: '侧边栏的展开和收起更流畅了：标志和侧边栏一气呵成地合并与分开，不再跳动，图标也不会再移动',
      hi: 'साइडबार खोलना और समेटना अब सहज है: लोगो और बार एक ही हरकत में जुड़ते और अलग होते हैं, बिना झटके के, और आइकन अब नहीं खिसकते'
    }
  },
  {
    id: '2026-11-23-cotorra-forma-en-la-ficha',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Con «Formas animadas», la cotorra del coordinador también es la forma verde en su ficha, el chat y las listas',
      en: 'With «Animated shapes», the coordinator’s parrot is also the green shape in its card, the chat and the lists',
      pt: 'Com «Formas animadas», o papagaio do coordenador também é a forma verde na ficha, no chat e nas listas',
      fr: 'Avec «Formes animées», le perroquet du coordinateur est aussi la forme verte dans sa fiche, le chat et les listes',
      zh: '使用「动态形状」时，协调者的鹦鹉在资料卡、聊天和列表中也是绿色形状',
      hi: '«एनिमेटेड आकार» में कोऑर्डिनेटर का तोता अब उसके कार्ड, चैट और सूचियों में भी हरी आकृति है'
    }
  },
  {
    id: '2026-11-23-personajes-al-final',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'El aspecto «Personajes» pasa al final de Ajustes → Agentes; de fábrica siguen las «Formas animadas»',
      en: 'The «Characters» look moves to the end of Settings → Agents; «Animated shapes» stays the default',
      pt: 'O visual «Personagens» vai para o fim de Configurações → Agentes; «Formas animadas» continua o padrão',
      fr: 'L’apparence «Personnages» passe à la fin de Réglages → Agents ; «Formes animées» reste par défaut',
      zh: '「角色」外观移到 设置 → 智能体 的最后；默认仍是「动态形状」',
      hi: '«किरदार» लुक Settings → Agents में सबसे आख़िर में चला गया; डिफ़ॉल्ट अब भी «एनिमेटेड आकार» है'
    }
  },
  {
    id: '2026-11-23-2d-formas-ordenado',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Espacio 2D con «Formas animadas»: la cotorra también es una forma, los agentes ya no dejan una copia al caminar y salen más pequeños y separados',
      en: '2D space with “Animated shapes”: the parrot is a shape too, agents no longer leave a copy behind when they walk, and they are smaller and better spaced',
      pt: 'Espaço 2D com «Formas animadas»: o papagaio também é uma forma, os agentes já não deixam uma cópia ao andar e aparecem menores e mais separados',
      fr: 'Espace 2D avec « Formes animées » : le perroquet est aussi une forme, les agents ne laissent plus de copie en marchant et sont plus petits et mieux espacés',
      zh: '“动画形状”下的 2D 空间：鹦鹉也变成形状，智能体走动时不再留下副本，并且更小、间距更大',
      hi: '“एनिमेटेड आकृतियाँ” के साथ 2D स्पेस: तोता भी आकृति है, एजेंट चलते समय अपनी कॉपी पीछे नहीं छोड़ते, और वे छोटे व ज़्यादा दूरी पर हैं'
    }
  },
  {
    id: '2026-11-23-boton-hecho-traducido',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'El botón «Hecho» y la columna «Hecho» del Tablero ya salen bien traducidos en todos los idiomas',
      en: 'The «Done» button and the Board’s «Done» column now show the right word in every language (it said «Fact»)',
      pt: 'O botão «Pronto» e a coluna «Pronto» do Quadro agora aparecem bem traduzidos em todos os idiomas',
      fr: 'Le bouton « Terminé » et la colonne « Terminé » du Tableau sont maintenant bien traduits dans toutes les langues',
      zh: '“完成”按钮和看板的“完成”列现在在所有语言中都翻译正确',
      hi: '«हो गया» बटन और बोर्ड का «हो गया» कॉलम अब हर भाषा में सही अनुवाद के साथ दिखते हैं'
    }
  },
  {
    id: '2026-11-23-modelo-local-cambiar-programa',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Al pulsar «Usar este» en otro programa del Modelo local (por ejemplo Colibri), el agente cambia a ese programa al momento y la tarjeta lo marca «En uso»',
      en: 'Pressing “Use this one” on another Local model program (for example Colibri) now switches the agent to it right away, and the card shows “In use”',
      pt: 'Ao carregar em «Usar este» noutro programa do Modelo local (por exemplo Colibri), o agente muda logo para esse programa e o cartão marca «Em uso»',
      fr: 'En appuyant sur « Utiliser celui-ci » sur un autre programme du Modèle local (par exemple Colibri), l’agent passe tout de suite à ce programme et la carte indique « En cours d’utilisation »',
      zh: '在本地模型的其他程序（例如 Colibri）上点“使用这个”后，代理会立即切换到该程序，卡片上显示“使用中”',
      hi: 'लोकल मॉडल के किसी दूसरे प्रोग्राम (जैसे Colibri) पर “इसे इस्तेमाल करें” दबाने पर एजेंट तुरंत उसी पर चला जाता है और कार्ड पर “इस्तेमाल में” दिखता है'
    }
  },
  {
    id: '2026-11-23-agente-local-no-se-cuelga',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Al añadir el Modelo local en kywai cloud la ventana ya no se queda en «Preparando el agente…», kywai espera más a ver tu equipo y el aviso tiene «Volver a probar»',
      en: 'Adding the Local model in kywai cloud no longer gets stuck on “Getting the agent ready…”, kywai waits longer to see your computer and the notice has “Try again”',
      pt: 'Ao adicionar o Modelo local no kywai cloud a janela já não fica presa em «A preparar o agente…», o kywai espera mais para ver o teu computador e o aviso tem «Tentar de novo»',
      fr: 'En ajoutant le Modèle local dans kywai cloud, la fenêtre ne reste plus bloquée sur « Préparation de l’agent… », kywai attend plus longtemps de voir votre ordinateur et l’avis propose « Réessayer »',
      zh: '在 kywai cloud 添加本地模型时，窗口不再卡在“正在准备代理…”，kywai 会多等一会儿识别你的电脑，提示里也有“再试一次”',
      hi: 'kywai cloud में लोकल मॉडल जोड़ते समय विंडो अब “एजेंट तैयार हो रहा है…” पर नहीं अटकती, kywai आपके कंप्यूटर को देखने के लिए ज़्यादा इंतज़ार करता है और सूचना में “फिर से कोशिश करें” है'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-23-agente-local-por-equipo',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    solo: 'nube',
    titulo: {
      es: 'El agente local sigue al equipo que estás usando: del PC al MacBook y vuelta, sin configurarlo de nuevo',
      en: 'The local agent follows the computer you are using: from your PC to your MacBook and back, without setting it up again',
      pt: 'O agente local segue o computador que você está usando: do PC ao MacBook e de volta, sem configurar de novo',
      fr: 'L’agent local suit l’ordinateur que tu utilises : du PC au MacBook et retour, sans tout reconfigurer',
      zh: '本地智能体会跟随你正在使用的电脑：从 PC 到 MacBook 再回来，无需重新设置',
      hi: 'लोकल एजेंट उसी कंप्यूटर के साथ चलता है जिसे आप इस्तेमाल कर रहे हैं: PC से MacBook और वापस, बिना दोबारा सेट किए'
    },
    texto: {
      es: 'Si prestas tus modelos desde varios equipos con la misma cuenta, kywai cloud usa el que tienes delante. Cada equipo guarda su programa y su modelo (Colibri en el PC, LM Studio en el Mac…), y al cambiar te avisa «Ahora usas tu MacBook» con lo que va a usar. Las imágenes con tus modelos locales también se hacen en ese equipo. Si abres kywai en un equipo que aún no presta sus modelos, se configura solo con lo mejor que tenga.',
      en: 'If you lend your models from several computers with the same account, kywai cloud uses the one in front of you. Each computer keeps its own program and model (Colibri on the PC, LM Studio on the Mac…), and when you switch it tells you “Now using your MacBook” with what it will use. Images with your local models are made on that computer too. If you open kywai on a computer that does not lend its models yet, it sets itself up with the best that computer has.',
      pt: 'Se você empresta seus modelos de vários computadores com a mesma conta, o kywai cloud usa o que está na sua frente. Cada computador guarda seu programa e seu modelo (Colibri no PC, LM Studio no Mac…), e ao trocar ele avisa «Agora você usa seu MacBook» com o que vai usar. As imagens com seus modelos locais também são feitas nesse computador. Se você abre o kywai num computador que ainda não empresta seus modelos, ele se configura sozinho com o melhor que ele tiver.',
      fr: 'Si tu prêtes tes modèles depuis plusieurs ordinateurs avec le même compte, kywai cloud utilise celui que tu as devant toi. Chaque ordinateur garde son programme et son modèle (Colibri sur le PC, LM Studio sur le Mac…), et quand tu changes il t’indique « Vous utilisez maintenant ton MacBook » avec ce qu’il va utiliser. Les images avec tes modèles locaux se font aussi sur cet ordinateur. Si tu ouvres kywai sur un ordinateur qui ne prête pas encore ses modèles, il se configure tout seul avec le meilleur qu’il a.',
      zh: '如果你用同一个账号从多台电脑出借模型，kywai cloud 会使用你眼前的那台。每台电脑保存自己的程序和模型（PC 上的 Colibri、Mac 上的 LM Studio……），切换时会提示「现在使用你的 MacBook」以及将使用什么。用本地模型生成的图片也会在那台电脑上完成。如果你在一台还没出借模型的电脑上打开 kywai，它会自动用这台电脑最合适的配置完成设置。',
      hi: 'अगर आप एक ही खाते से कई कंप्यूटरों से अपने मॉडल देते हैं, तो kywai cloud वही इस्तेमाल करता है जो आपके सामने है। हर कंप्यूटर अपना प्रोग्राम और मॉडल याद रखता है (PC पर Colibri, Mac पर LM Studio…), और बदलने पर बताता है «अब आप अपना MacBook इस्तेमाल कर रहे हैं» और क्या इस्तेमाल होगा। आपके लोकल मॉडल वाली तस्वीरें भी उसी कंप्यूटर पर बनती हैं। अगर आप kywai ऐसे कंप्यूटर पर खोलते हैं जो अभी अपने मॉडल नहीं देता, तो वह उस कंप्यूटर के सबसे अच्छे विकल्प के साथ खुद सेट हो जाता है।'
    }
  },
  {
    id: '2026-11-23-ver-trabajar-en-el-3d',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Ves trabajar a cada agente en el espacio 3D',
      en: 'You can see each agent working in the 3D space',
      pt: 'Você vê cada agente trabalhando no espaço 3D',
      fr: 'Tu vois chaque agent travailler dans l’espace 3D',
      zh: '在 3D 空间里能看到每个智能体在工作',
      hi: '3D स्पेस में हर एजेंट को काम करते देखें'
    },
    texto: {
      es: 'Quien piensa o trabaja lleva a su lado una pantalla con lo que hace, un aro de luz a sus pies y un hilo de luz hasta el Proyecto. Con «Formas animadas» la forma ya no se convierte en puntitos, un agente cuya tarea sigue en marcha (por ejemplo, mientras kywai monta su vídeo) ya no sale en reposo y las etiquetas ya no tapan a los de detrás.',
      en: 'Whoever is thinking or working has a screen beside them showing what they do, a ring of light at their feet and a beam of light to the Project. With «Animated shapes» the shape no longer turns into little dots, an agent whose task is still running (for example while kywai edits its video) no longer shows as resting, and labels no longer cover the agents behind.',
      pt: 'Quem pensa ou trabalha tem ao lado uma tela com o que faz, um anel de luz aos pés e um fio de luz até o Projeto. Com «Formas animadas» a forma já não vira pontinhos, um agente com a tarefa ainda em andamento (por exemplo, enquanto o kywai monta o vídeo) já não aparece em repouso e as etiquetas já não cobrem quem está atrás.',
      fr: 'Celui qui réfléchit ou travaille a à côté de lui un écran montrant ce qu’il fait, un anneau de lumière à ses pieds et un fil de lumière jusqu’au Projet. Avec «Formes animées» la forme ne se transforme plus en petits points, un agent dont la tâche est encore en cours (par exemple pendant que kywai monte sa vidéo) n’apparaît plus au repos et les étiquettes ne cachent plus ceux de derrière.',
      zh: '正在思考或工作的智能体身旁有一块显示它在做什么的屏幕，脚下有一圈光环，还有一道光连到项目。使用「动态形状」时，形状不再变成小点；任务仍在进行的智能体（例如 kywai 正在剪辑它的视频时）不再显示为休息；标签也不再挡住后面的智能体。',
      hi: 'जो सोच या काम कर रहा है, उसके पास एक स्क्रीन होती है जो दिखाती है कि वह क्या कर रहा है, पैरों के पास रोशनी का घेरा और प्रोजेक्ट तक रोशनी की एक लकीर। «एनिमेटेड आकार» में आकार अब छोटे बिंदुओं में नहीं बदलता, जिस एजेंट का काम अभी चल रहा है (जैसे kywai उसका वीडियो जोड़ रहा हो) वह अब आराम करता नहीं दिखता, और लेबल अब पीछे वालों को नहीं ढकते।'
    }
  },
  {
    id: '2026-11-23-demo-en-tu-equipo',
    fecha: '2026-11-23',
    tipo: 'mejora',
    solo: 'nube',
    titulo: {
      es: 'Con «Hacer aquí los vídeos de kywai cloud» encendido, /demo también se monta en tu equipo en vez de en el servidor',
      en: 'With “Make kywai cloud videos here” on, /demo is now also put together on your computer instead of the server',
      pt: 'Com «Fazer aqui os vídeos do kywai cloud» ativado, o /demo também é montado no seu computador em vez do servidor',
      fr: 'Avec « Faire ici les vidéos de kywai cloud » activé, /demo est aussi monté sur ton ordinateur au lieu du serveur',
      zh: '开启「在这里制作 kywai cloud 的视频」后，/demo 也会在你的电脑上制作，而不是在服务器上',
      hi: '«kywai cloud के वीडियो यहीं बनाएं» चालू होने पर /demo भी अब सर्वर की जगह आपके कंप्यूटर पर बनता है'
    }
  },
  {
    id: '2026-11-23-demo-memoria',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: '/demo ya no se corta en «No se pudo montar el plano 3»: cada plano gasta la mitad de memoria y, si aun así falla, te dice qué hacer',
      en: '/demo no longer stops at “No se pudo montar el plano 3”: each shot uses half the memory and, if it still fails, it tells you what to do',
      pt: 'O /demo não para mais em «No se pudo montar el plano 3»: cada plano usa metade da memória e, se ainda falhar, diz o que fazer',
      fr: '/demo ne s’arrête plus sur « No se pudo montar el plano 3 » : chaque plan utilise moitié moins de mémoire et, si ça échoue encore, il te dit quoi faire',
      zh: '/demo 不再卡在「No se pudo montar el plano 3」：每个镜头只用一半内存，如果仍然失败，会告诉你该怎么做',
      hi: '/demo अब «No se pudo montar el plano 3» पर नहीं रुकता: हर शॉट आधी मेमोरी लेता है, और फिर भी विफल हो तो बताता है कि क्या करें'
    }
  },
  {
    id: '2026-11-23-reels-por-el-estudio',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Los reels y vídeos van siempre por el Estudio de vídeo y salen en minutos; si un agente se pone a montarlo a mano, kywai avisa a los 10 min sin novedades y lo corta a los 30 con la orden rápida lista',
      en: 'Reels and videos always go through the Video studio and are ready in minutes; if an agent starts making one by hand, kywai warns after 10 min without news and stops it at 30 with the quick command ready',
      pt: 'Reels e vídeos passam sempre pelo Estúdio de vídeo e ficam prontos em minutos; se um agente começa a montá-lo à mão, o kywai avisa após 10 min sem novidades e o interrompe aos 30 com o comando rápido pronto',
      fr: 'Les reels et vidéos passent toujours par le Studio vidéo et sont prêts en quelques minutes ; si un agent se met à la monter à la main, kywai prévient après 10 min sans nouvelles et l’arrête à 30 avec la commande rapide prête',
      zh: 'Reels 和视频始终通过视频工作室制作，几分钟就好；如果某个智能体开始手动制作，kywai 会在 10 分钟无进展时提醒，并在 30 分钟时停止它，同时给出快捷命令',
      hi: 'Reels और वीडियो अब हमेशा वीडियो स्टूडियो से बनते हैं और कुछ मिनटों में तैयार होते हैं; अगर कोई एजेंट हाथ से बनाने लगे, तो kywai 10 मिनट बिना प्रगति पर चेताता है और 30 पर तेज़ कमांड के साथ रोक देता है'
    }
  },
  {
    id: '2026-11-23-cotorra-formas-3d',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'Con «Formas animadas», la cotorra de kywai en el espacio 3D también es una forma, a juego con el resto del equipo',
      en: 'With «Animated shapes», the kywai parrot in the 3D space is a shape too, matching the rest of the team',
      pt: 'Com «Formas animadas», o periquito do kywai no espaço 3D também é uma forma, combinando com o resto da equipa',
      fr: 'Avec « Formes animées », la perruche de kywai dans l’espace 3D est aussi une forme, assortie au reste de l’équipe',
      zh: '选择“动画形状”时，3D 空间里的 kywai 鹦鹉也变成形状，与团队其他成员风格一致',
      hi: '«एनिमेटेड आकार» चुनने पर 3D जगह में kywai का तोता भी एक आकार बन जाता है, बाकी टीम से मेल खाता हुआ'
    }
  },
  {
    id: '2026-11-23-modelo-local-selector-siempre',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Al configurar el Modelo local ya sale siempre el selector de Ollama, LM Studio, Colibri y AirLLM, y el aviso de modelos tiene «Usar otro programa»',
      en: 'Setting up the Local model now always shows the Ollama, LM Studio, Colibri and AirLLM picker, and the models notice has “Use another program”',
      pt: 'Ao configurar o Modelo local agora sempre aparece o seletor de Ollama, LM Studio, Colibri e AirLLM, e o aviso de modelos tem «Usar outro programa»',
      fr: 'En configurant le Modèle local, le choix entre Ollama, LM Studio, Colibri et AirLLM s’affiche toujours, et l’avis des modèles propose « Utiliser un autre programme »',
      zh: '设置本地模型时现在总会显示 Ollama、LM Studio、Colibri 和 AirLLM 的选择器，模型提示里也有“使用其他程序”',
      hi: 'लोकल मॉडल सेट करते समय अब हमेशा Ollama, LM Studio, Colibri और AirLLM का चुनाव दिखता है, और मॉडल वाली सूचना में «दूसरा प्रोग्राम इस्तेमाल करें» है'
    }
  },
  {
    id: '2026-11-23-servidor-actualizando',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'Mientras kywai cloud se actualiza ya no sale «Error 502»: la app espera, lo intenta otra vez y, si tarda, te dice que el servidor se está actualizando',
      en: 'While kywai cloud updates you no longer see “Error 502”: the app waits, tries again and, if it takes longer, tells you the server is updating',
      pt: 'Enquanto o kywai cloud se atualiza já não aparece «Error 502»: a app espera, tenta outra vez e, se demorar, avisa que o servidor está a atualizar',
      fr: 'Pendant la mise à jour de kywai cloud, plus de « Error 502 » : l’app attend, réessaie et, si ça dure, te dit que le serveur se met à jour',
      zh: 'kywai cloud 更新期间不再显示“Error 502”：应用会等待并重试，如果时间较长，会提示服务器正在更新',
      hi: 'kywai cloud अपडेट होते समय अब «Error 502» नहीं दिखता: ऐप रुकता है, फिर कोशिश करता है और देर हो तो बताता है कि सर्वर अपडेट हो रहा है'
    }
  },
  {
    id: '2026-11-23-cuota-antigravity-codewhale',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'En «Cuota restante», Antigravity CLI enseña su % real (límite de 5 h y semanal) y Codewhale el saldo de tu cuenta de DeepSeek; los que no dan cuota ya no salen con «?»',
      en: 'In «Remaining quota», Antigravity CLI shows its real % (5-hour and weekly limit) and Codewhale your DeepSeek account balance; those without a quota no longer show a «?»',
      pt: 'Em «Cota restante», o Antigravity CLI mostra seu % real (limite de 5 h e semanal) e o Codewhale o saldo da sua conta DeepSeek; os que não informam cota já não aparecem com «?»',
      fr: 'Dans «Quota restant», Antigravity CLI affiche son % réel (limite de 5 h et hebdomadaire) et Codewhale le solde de votre compte DeepSeek ; ceux sans quota n\'affichent plus de «?»',
      zh: '在「剩余配额」中，Antigravity CLI 显示真实百分比（5 小时和每周限额），Codewhale 显示你的 DeepSeek 账户余额；不提供配额的不再显示「?」',
      hi: '«बचा हुआ कोटा» में Antigravity CLI अपना असली % (5 घंटे और साप्ताहिक सीमा) और Codewhale आपके DeepSeek खाते का बैलेंस दिखाता है; जो कोटा नहीं देते उनमें अब «?» नहीं आता'
    }
  },
  {
    id: '2026-11-23-openhands-prueba',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'OpenHands ya responde a la prueba al conectarlo con tu cuenta, y si tu cuenta no tiene saldo te lo dice claro',
      en: 'OpenHands now answers the test when you connect it with your account, and if your account has no balance it tells you clearly',
      pt: 'O OpenHands agora responde ao teste ao conectá-lo com sua conta, e se sua conta não tiver saldo ele avisa claramente',
      fr: 'OpenHands répond enfin au test quand tu le connectes avec ton compte, et si ton compte n’a plus de solde il te le dit clairement',
      zh: '用你的账户连接 OpenHands 后，它现在能通过测试；如果账户没有余额，会明确告诉你',
      hi: 'अपने खाते से जोड़ने पर OpenHands अब टेस्ट का जवाब देता है, और अगर आपके खाते में बैलेंस नहीं है तो साफ़ बताता है'
    }
  },
  {
    id: '2026-11-23-clave-motivo-todos',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    solo: 'nube',
    titulo: {
      es: 'Al poner la clave de NVIDIA y de los demás agentes con clave, si la prueba falla te dice el motivo real; NVIDIA prueba un modelo más ligero si Nemotron 3 Ultra no responde',
      en: 'When adding the key for NVIDIA and other key-based agents, a failed test now tells you the real reason; NVIDIA tries a lighter model if Nemotron 3 Ultra does not answer',
      pt: 'Ao colocar a chave da NVIDIA e dos outros agentes com chave, se o teste falhar você vê o motivo real; a NVIDIA tenta um modelo mais leve se o Nemotron 3 Ultra não responder',
      fr: 'En ajoutant la clé de NVIDIA et des autres agents à clé, un test raté indique la vraie raison ; NVIDIA essaie un modèle plus léger si Nemotron 3 Ultra ne répond pas',
      zh: '为 NVIDIA 及其他使用密钥的智能体添加密钥时，测试失败会显示真正原因；若 Nemotron 3 Ultra 无响应，NVIDIA 会改试更轻的模型',
      hi: 'NVIDIA और दूसरे कुंजी वाले एजेंटों की कुंजी जोड़ते समय परीक्षण विफल होने पर असली कारण दिखता है; Nemotron 3 Ultra जवाब न दे तो NVIDIA हल्का मॉडल आज़माता है'
    }
  },
  {
    id: '2026-11-23-gemini-clave-prueba',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    solo: 'nube',
    titulo: {
      es: 'Al poner la clave de Gemini, si el modelo elegido no va con tu clave se prueba otro, y si falla te dice el motivo real',
      en: 'When adding your Gemini key, if the chosen model does not work with your key another one is tried, and if it fails you are told the real reason',
      pt: 'Ao colocar a chave do Gemini, se o modelo escolhido não funciona com a sua chave tenta-se outro, e se falhar você vê o motivo real',
      fr: 'En ajoutant ta clé Gemini, si le modèle choisi ne marche pas avec ta clé un autre est essayé, et en cas d’échec tu vois la vraie raison',
      zh: '添加 Gemini 密钥时，如果所选模型不适用于你的密钥会自动换一个；若仍失败，会告诉你真正的原因',
      hi: 'Gemini की कुंजी जोड़ते समय, अगर चुना गया मॉडल आपकी कुंजी से नहीं चलता तो दूसरा आज़माया जाता है, और विफल होने पर असली कारण बताया जाता है'
    }
  },
  {
    id: '2026-11-23-deepseek-una-tarjeta',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'DeepSeek sale en una sola tarjeta al añadir un agente: dentro eliges el programa (Claude Code, Aider o DeepSeek Harness)',
      en: 'DeepSeek now shows as a single card when adding an agent: inside you pick the program (Claude Code, Aider or DeepSeek Harness)',
      pt: 'O DeepSeek aparece num só cartão ao adicionar um agente: dentro você escolhe o programa (Claude Code, Aider ou DeepSeek Harness)',
      fr: 'DeepSeek apparaît en une seule carte quand tu ajoutes un agent : à l’intérieur, tu choisis le programme (Claude Code, Aider ou DeepSeek Harness)',
      zh: '添加代理时 DeepSeek 只显示为一张卡片：在里面选择程序（Claude Code、Aider 或 DeepSeek Harness）',
      hi: 'एजेंट जोड़ते समय DeepSeek अब एक ही कार्ड में दिखता है: अंदर प्रोग्राम चुनें (Claude Code, Aider या DeepSeek Harness)'
    }
  },
  {
    id: '2026-11-23-modelo-local-elige-programa',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Elige con qué programa corre tu Modelo local',
      en: 'Choose which program runs your Local model',
      pt: 'Escolha com qual programa seu Modelo local roda',
      fr: 'Choisis le programme qui fait tourner ton Modèle local',
      zh: '选择用哪个程序运行你的本地模型',
      hi: 'चुनें कि आपका लोकल मॉडल किस प्रोग्राम में चले'
    },
    texto: {
      es: 'Al añadir «Modelo local» ya no se instala solo Ollama: eliges Ollama, LM Studio, Colibri o AirLLM, con el que mejor encaja con tu equipo marcado, y kywai lo instala en un clic. Con Ollama también puedes bajar SuperQwen 3.8 27B, un modelo sin filtros que solo se usa si lo eliges.',
      en: 'Adding “Local model” no longer installs Ollama on its own: you choose Ollama, LM Studio, Colibri or AirLLM, with the best fit for your computer marked, and kywai installs it in one click. With Ollama you can also download SuperQwen 3.8 27B, an unfiltered model that is only used if you pick it.',
      pt: 'Ao adicionar «Modelo local», o Ollama não é mais instalado sozinho: você escolhe Ollama, LM Studio, Colibri ou AirLLM, com o mais indicado para seu computador marcado, e o kywai instala com um clique. Com o Ollama você também pode baixar o SuperQwen 3.8 27B, um modelo sem filtros que só é usado se você escolher.',
      fr: 'Ajouter « Modèle local » n’installe plus Ollama tout seul : tu choisis Ollama, LM Studio, Colibri ou AirLLM, avec le plus adapté à ton ordinateur indiqué, et kywai l’installe en un clic. Avec Ollama, tu peux aussi télécharger SuperQwen 3.8 27B, un modèle sans filtres utilisé seulement si tu le choisis.',
      zh: '添加“本地模型”时不再自动只装 Ollama：你可以选择 Ollama、LM Studio、Colibri 或 AirLLM，并标出最适合你电脑的那个，kywai 一键安装。用 Ollama 还可以下载 SuperQwen 3.8 27B，这是一个无过滤模型，只有你选择时才会使用。',
      hi: '«लोकल मॉडल» जोड़ने पर अब अपने आप सिर्फ़ Ollama इंस्टॉल नहीं होता: आप Ollama, LM Studio, Colibri या AirLLM चुनते हैं, आपके कंप्यूटर के लिए सबसे उपयुक्त पर निशान के साथ, और kywai उसे एक क्लिक में इंस्टॉल करता है। Ollama के साथ आप SuperQwen 3.8 27B भी डाउनलोड कर सकते हैं, एक बिना फ़िल्टर वाला मॉडल जो सिर्फ़ आपके चुनने पर इस्तेमाल होता है।'
    }
  },
  {
    id: '2026-11-23-multimedia-en-ajustes',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'Nueva sección Multimedia en Ajustes: imágenes, vídeos y el Estudio de vídeo, todo junto',
      en: 'New Multimedia section in Settings: images, videos and the Video studio, all together',
      pt: 'Nova secção Multimédia nas Definições: imagens, vídeos e o Estúdio de vídeo, tudo junto',
      fr: 'Nouvelle section Multimédia dans les Réglages : images, vidéos et le Studio vidéo, tout ensemble',
      zh: '设置中新增“多媒体”分区：图片、视频和视频工作室都在一起',
      hi: 'सेटिंग्स में नया मल्टीमीडिया हिस्सा: छवियाँ, वीडियो और वीडियो स्टूडियो, सब एक साथ'
    },
    abrir: 'ajustes:media'
  },
  {
    id: '2026-11-23-zernio-clave-pegada',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    titulo: {
      es: 'La clave de Zernio se acepta aunque se pegue con espacios o saltos de línea, y si pegas la vista previa te lo dice',
      en: 'The Zernio key is accepted even if pasted with spaces or line breaks, and you are told if you pasted the preview',
      pt: 'A chave do Zernio é aceita mesmo colada com espaços ou quebras de linha, e avisa se você colou a prévia',
      fr: 'La clé Zernio est acceptée même collée avec des espaces ou des retours à la ligne, et on te prévient si tu as collé l’aperçu',
      zh: '粘贴 Zernio 密钥时即使带空格或换行也能识别；如果粘贴的是预览，会提示你',
      hi: 'Zernio कुंजी रिक्त स्थान या नई पंक्ति के साथ चिपकाने पर भी मानी जाती है, और झलक चिपकाने पर आपको बताया जाता है'
    },
    abrir: 'ajustes:media'
  },
  {
    id: '2026-11-23-instagram-tiktok-un-clic',
    fecha: '2026-11-23',
    tipo: 'destacado',
    titulo: {
      es: 'Conecta Instagram y TikTok con un clic',
      en: 'Connect Instagram and TikTok in one click',
      pt: 'Conecte Instagram e TikTok com um clique',
      fr: 'Connecte Instagram et TikTok en un clic',
      zh: '一键连接 Instagram 和 TikTok',
      hi: 'Instagram और TikTok एक क्लिक में जोड़ें'
    },
    texto: {
      es: 'Ya no hace falta token de Meta ni app de TikTok: pega la clave de tu cuenta gratis de Zernio, pulsa «Conectar» y entra con tu cuenta. «/instagram» y «/tiktok» publican en público desde el primer día.',
      en: 'No more Meta token or TikTok app: paste the key from your free Zernio account, press “Connect” and sign in. “/instagram” and “/tiktok” post publicly from day one.',
      pt: 'Já não é preciso token da Meta nem app do TikTok: cole a chave da sua conta grátis do Zernio, toque em «Conectar» e entre com a sua conta. «/instagram» e «/tiktok» publicam em público desde o primeiro dia.',
      fr: 'Plus besoin de jeton Meta ni d’app TikTok : colle la clé de ton compte gratuit Zernio, appuie sur « Connecter » et connecte-toi. « /instagram » et « /tiktok » publient en public dès le premier jour.',
      zh: '不再需要 Meta 令牌或 TikTok 应用：粘贴你免费 Zernio 账号的密钥，点「连接」并登录。「/instagram」和「/tiktok」第一天就能公开发布。',
      hi: 'अब न Meta टोकन चाहिए, न TikTok ऐप: अपने मुफ़्त Zernio खाते की कुंजी चिपकाएँ, «जोड़ें» दबाएँ और साइन इन करें। «/instagram» और «/tiktok» पहले दिन से सार्वजनिक पोस्ट करते हैं।'
    },
    abrir: 'ajustes:media'
  },
  {
    id: '2026-11-23-formas-animadas-por-defecto',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'Los agentes salen ahora con «Formas animadas» de entrada; si ya elegiste otro aspecto, lo conservas',
      en: 'Agents now start with «Animated shapes»; if you already picked another look, you keep it',
      pt: 'Os agentes agora começam com «Formas animadas»; se você já escolheu outro visual, ele continua',
      fr: 'Les agents commencent désormais avec « Formes animées » ; si vous aviez choisi un autre style, vous le gardez',
      zh: '智能体现在默认使用「动画形状」；如果你已经选了其他外观，会保持不变',
      hi: 'एजेंट अब शुरू से «एनिमेटेड आकृतियाँ» में दिखते हैं; अगर आपने पहले कोई और रूप चुना है, तो वही रहेगा'
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-23-logos-oficiales-selector-agentes',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'Al configurar tus agentes, cada uno sale con su logo oficial (Hermes, Claude, Codex, Gemini…)',
      en: 'When you set up your agents, each one now shows its official logo (Hermes, Claude, Codex, Gemini…)',
      pt: 'Ao configurar os seus agentes, cada um aparece com o seu logótipo oficial (Hermes, Claude, Codex, Gemini…)',
      fr: 'Quand tu configures tes agents, chacun affiche son logo officiel (Hermes, Claude, Codex, Gemini…)',
      zh: '配置智能体时，每个智能体都会显示其官方标志（Hermes、Claude、Codex、Gemini…）',
      hi: 'एजेंट सेट करते समय अब हर एजेंट अपना आधिकारिक लोगो दिखाता है (Hermes, Claude, Codex, Gemini…)'
    }
  },
  {
    id: '2026-11-23-pregunta-con-que-imagen',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'Antes de tu primera imagen, kywai te pregunta con qué hacerla',
      en: 'Before your first image, kywai asks what to make it with',
      pt: 'Antes da sua primeira imagem, o kywai pergunta com o que fazê-la',
      fr: 'Avant ta première image, kywai te demande avec quoi la faire',
      zh: '生成第一张图片前，kywai 会先问你用什么来生成',
      hi: 'आपकी पहली छवि से पहले kywai पूछता है कि उसे किससे बनाएँ'
    },
    texto: {
      es: 'Ya no dibuja con lo primero que pille: te enseña lo que tienes a mano (tu ChatGPT, tus modelos locales, la GPU de kywai con su precio o un borrador gratis) y guarda lo que elijas.',
      en: 'It no longer draws with whatever it finds first: it shows what you have at hand (your ChatGPT, your local models, the kywai GPU with its price or a free draft) and saves your choice.',
      pt: 'Já não desenha com o primeiro que encontra: mostra o que tem à mão (o seu ChatGPT, os seus modelos locais, a GPU do kywai com o preço ou um rascunho grátis) e guarda a sua escolha.',
      fr: 'Il ne dessine plus avec le premier moteur venu : il te montre ce que tu as sous la main (ton ChatGPT, tes modèles locaux, le GPU de kywai avec son prix ou un brouillon gratuit) et garde ton choix.',
      zh: '不再随便用找到的第一个方式：它会列出你手头可用的（你的 ChatGPT、本地模型、带价格的 kywai GPU 或免费草稿），并记住你的选择。',
      hi: 'अब यह जो पहले मिले उससे नहीं बनाता: यह दिखाता है कि आपके पास क्या है (आपका ChatGPT, लोकल मॉडल, कीमत के साथ kywai GPU या मुफ़्त ड्राफ़्ट) और आपकी पसंद सहेज लेता है।'
    }
  },
  {
    id: '2026-11-23-cambiar-uso-equipo',
    fecha: '2026-11-23',
    tipo: 'arreglo',
    solo: 'equipo',
    titulo: {
      es: '«Cambiar…» en Cómo se usa este equipo vuelve a preguntar si es servidor, cliente o kywai Cloud al reiniciar',
      en: '“Change…” in How this computer is used now asks again after restarting whether it is a server, a client or kywai Cloud',
      pt: '«Alterar…» em Como este computador é usado volta a perguntar ao reiniciar se é servidor, cliente ou kywai Cloud',
      fr: '« Changer… » dans Comment cet ordinateur est utilisé redemande au redémarrage s’il est serveur, client ou kywai Cloud',
      zh: '“此电脑的使用方式”中的“更改…”在重启后会再次询问它是服务器、客户端还是 kywai Cloud',
      hi: '«यह कंप्यूटर कैसे इस्तेमाल होता है» में «बदलें…» अब रीस्टार्ट के बाद फिर पूछता है कि यह सर्वर, क्लाइंट या kywai Cloud है'
    }
  },
  {
    id: '2026-11-23-menu-rueda-mas-corto',
    fecha: '2026-11-23',
    tipo: 'mejora',
    titulo: {
      es: 'El menú de la rueda es más corto: Tema, Interfaz e Idioma están solo en Todos los ajustes',
      en: 'The gear menu is shorter: Theme, Interface and Language are now only in All settings',
      pt: 'O menu da roda é mais curto: Tema, Interface e Idioma estão só em Todas as definições',
      fr: 'Le menu de la roue est plus court : Thème, Interface et Langue sont seulement dans Tous les réglages',
      zh: '菜单更简洁了：主题、界面和语言现在只在“所有设置”中',
      hi: 'मेन्यू छोटा हुआ: थीम, इंटरफ़ेस और भाषा अब केवल सभी सेटिंग्स में हैं'
    }
  },
  {
    id: '2026-11-23-imagenes-nube-windows-linux',
    fecha: '2026-11-23',
    tipo: 'mejora',
    solo: 'nube',
    titulo: {
      es: 'kywai cloud: «Mis modelos locales» para imágenes funciona también con tu PC con Windows o Linux',
      en: 'kywai cloud: “My local models” for images now also works with your Windows or Linux PC',
      pt: 'kywai cloud: «Os meus modelos locais» para imagens funciona também com o seu PC Windows ou Linux',
      fr: 'kywai cloud : « Mes modèles locaux » pour les images marche aussi avec ton PC Windows ou Linux',
      zh: 'kywai cloud：图片的「我的本地模型」现在也支持你的 Windows 或 Linux 电脑',
      hi: 'kywai cloud: छवियों के लिए «मेरे लोकल मॉडल» अब आपके Windows या Linux पीसी के साथ भी चलता है'
    },
    texto: {
      es: 'Antes solo valía Draw Things en un Mac. Ahora la nube también dibuja con el ComfyUI de tu equipo conectado: abre la app de escritorio, enciende «Prestar los modelos de este equipo» y elige «Mis modelos locales».',
      en: 'Before, only Draw Things on a Mac worked. Now the cloud also draws with the ComfyUI on your connected computer: open the desktop app, turn on “Lend this computer\'s models” and pick “My local models”.',
      pt: 'Antes só valia o Draw Things num Mac. Agora a nuvem também desenha com o ComfyUI do seu computador ligado: abra a app de computador, ative «Emprestar os modelos deste computador» e escolha «Os meus modelos locais».',
      fr: 'Avant, seul Draw Things sur Mac marchait. Désormais le cloud dessine aussi avec le ComfyUI de ton ordinateur connecté : ouvre l’app de bureau, active « Prêter les modèles de cet ordinateur » et choisis « Mes modèles locaux ».',
      zh: '以前只能用 Mac 上的 Draw Things。现在云端也能用你已连接电脑上的 ComfyUI 画图：打开桌面应用，开启「出借这台电脑的模型」，再选择「我的本地模型」。',
      hi: 'पहले सिर्फ़ Mac पर Draw Things चलता था। अब क्लाउड आपके जुड़े कंप्यूटर के ComfyUI से भी छवि बनाता है: डेस्कटॉप ऐप खोलें, «इस कंप्यूटर के मॉडल उधार दें» चालू करें और «मेरे लोकल मॉडल» चुनें।'
    }
  },
  {
    id: '2026-11-22-elige-con-que-generar-imagenes',
    fecha: '2026-11-22',
    tipo: 'destacado',
    abrir: 'ajustes:media',
    titulo: {
      es: 'Elige con qué se hacen tus imágenes y vídeos',
      en: 'Choose what makes your images and videos',
      pt: 'Escolha com o que são feitas as suas imagens e vídeos',
      fr: 'Choisis avec quoi sont faites tes images et vidéos',
      zh: '选择用什么来生成你的图片和视频',
      hi: 'चुनें कि आपकी छवियाँ और वीडियो किससे बनें'
    },
    texto: {
      es: 'En Ajustes → Multimedia → Imágenes y vídeos: tu ChatGPT (sin gastar créditos), tus modelos locales con el mejor para tu equipo instalado en un clic, tu clave de Gemini o la GPU de kywai. Bajo cada imagen verás con qué salió y «Rehacer con…».',
      en: 'In Settings → Multimedia → Images and videos: your ChatGPT (no credits spent), your local models with the best one for your computer installed in one click, your Gemini key or the kywai GPU. Under each image you’ll see what made it and “Redo with…”.',
      pt: 'Em Definições → Multimédia → Imagens e vídeos: o seu ChatGPT (sem gastar créditos), os seus modelos locais com o melhor para o seu computador instalado num clique, a sua chave do Gemini ou a GPU da kywai. Debaixo de cada imagem vê com o que saiu e «Refazer com…».',
      fr: 'Dans Réglages → Multimédia → Images et vidéos : ton ChatGPT (sans dépenser de crédits), tes modèles locaux avec le meilleur pour ton ordinateur installé en un clic, ta clé Gemini ou le GPU de kywai. Sous chaque image, tu vois avec quoi elle a été faite et « Refaire avec… ».',
      zh: '在 设置 → 多媒体 → 图片和视频 中：你的 ChatGPT（不花积分）、一键安装最适合你电脑的本地模型、你的 Gemini 密钥或 kywai GPU。每张图片下方会显示用什么生成，并可“换个方式重做…”。',
      hi: 'सेटिंग्स → मल्टीमीडिया → छवियाँ और वीडियो में: आपका ChatGPT (बिना क्रेडिट), एक क्लिक में आपके कंप्यूटर के लिए सबसे अच्छा लोकल मॉडल, आपकी Gemini कुंजी या kywai GPU। हर छवि के नीचे दिखेगा कि वह किससे बनी और «इससे फिर बनाओ…»।'
    }
  },
  {
    id: '2026-11-22-cuota-omniroute-espacio',
    fecha: '2026-11-22',
    tipo: 'arreglo',
    solo: 'nube',
    titulo: {
      es: 'kywai cloud: el indicador de cuota de Hermes ya enseña lo que queda de tu Claude o tu ChatGPT conectados en el OmniRoute de tu espacio',
      en: 'kywai cloud: Hermes’ quota indicator now shows what is left of the Claude or ChatGPT you connected in your space’s OmniRoute',
      pt: 'kywai cloud: o indicador de cota do Hermes já mostra o que resta do Claude ou do ChatGPT conectados no OmniRoute do seu espaço',
      fr: 'kywai cloud : l’indicateur de quota d’Hermes affiche enfin ce qu’il reste du Claude ou du ChatGPT connectés dans l’OmniRoute de votre espace',
      zh: 'kywai cloud：Hermes 的额度指示器现在会显示你在空间 OmniRoute 中连接的 Claude 或 ChatGPT 还剩多少',
      hi: 'kywai cloud: Hermes का कोटा संकेतक अब दिखाता है कि आपके स्पेस के OmniRoute में जोड़े गए Claude या ChatGPT में कितना बचा है'
    }
  },
  {
    id: '2026-11-22-omniroute-en-tu-espacio',
    fecha: '2026-11-22',
    tipo: 'mejora',
    solo: 'nube',
    titulo: {
      es: 'kywai cloud: cada espacio tiene su propio OmniRoute. Conecta tu Claude o tu ChatGPT en Mi cuenta y Hermes los usa 24/7 aunque tu ordenador esté apagado',
      en: 'kywai cloud: every space has its own OmniRoute. Connect your Claude or ChatGPT in My account and Hermes uses them 24/7 even with your computer off',
      pt: 'kywai cloud: cada espaço tem seu próprio OmniRoute. Conecte seu Claude ou seu ChatGPT em Minha conta e o Hermes os usa 24/7 mesmo com o computador desligado',
      fr: 'kywai cloud : chaque espace a son propre OmniRoute. Connectez votre Claude ou votre ChatGPT dans Mon compte et Hermes les utilise 24 h/24, même ordinateur éteint',
      zh: 'kywai cloud：每个空间都有自己的 OmniRoute。在「我的账户」中连接你的 Claude 或 ChatGPT，即使电脑关机，Hermes 也能 24/7 使用它们',
      hi: 'kywai cloud: हर स्पेस का अपना OmniRoute है। मेरा खाता में अपना Claude या ChatGPT जोड़ें और कंप्यूटर बंद होने पर भी Hermes उन्हें 24/7 इस्तेमाल करता है'
    }
  },
  {
    id: '2026-11-22-hermes-modelos-de-tu-cuenta',
    fecha: '2026-11-22',
    tipo: 'arreglo',
    titulo: {
      es: 'Hermes con tu cuenta de Claude o de ChatGPT ofrece todos los modelos que deja tu plan en Fácil, Normal y Difícil (antes, tras reiniciar, solo el actual)',
      en: 'Hermes with your Claude or ChatGPT account offers every model your plan allows in Easy, Normal and Hard (before, after a restart, only the current one)',
      pt: 'O Hermes com a tua conta do Claude ou do ChatGPT oferece todos os modelos que o teu plano permite em Fácil, Normal e Difícil (antes, após reiniciar, só o atual)',
      fr: 'Hermes avec ton compte Claude ou ChatGPT propose tous les modèles de ton forfait en Facile, Normal et Difficile (avant, après un redémarrage, seulement l’actuel)',
      zh: '使用你的 Claude 或 ChatGPT 账户的 Hermes，在简单、普通和困难中提供你的套餐允许的所有模型（以前重启后只有当前模型）',
      hi: 'आपके Claude या ChatGPT खाते वाला Hermes आसान, सामान्य और कठिन में आपके प्लान के सभी मॉडल देता है (पहले रीस्टार्ट के बाद सिर्फ़ मौजूदा मॉडल)'
    }
  },
  {
    id: '2026-11-22-demo-con-ejemplos',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'La demo ya no se ve vacía: proyectos de ejemplo en la barra lateral y un tablero de ejemplo con tarjetas en cada columna',
      en: 'The demo no longer looks empty: sample projects in the sidebar and a sample board with cards in every column',
      pt: 'A demo já não parece vazia: projetos de exemplo na barra lateral e um quadro de exemplo com cartões em cada coluna',
      fr: 'La démo n’a plus l’air vide : des projets d’exemple dans la barre latérale et un tableau d’exemple avec des cartes dans chaque colonne',
      zh: '演示不再空荡：侧边栏有示例项目，看板每一列都有示例卡片',
      hi: 'डेमो अब खाली नहीं दिखता: साइडबार में उदाहरण प्रोजेक्ट और हर कॉलम में कार्ड वाला उदाहरण बोर्ड'
    }
  },
  {
    id: '2026-11-22-coordinador-siempre-cotorra',
    fecha: '2026-11-22',
    tipo: 'arreglo',
    titulo: {
      es: 'Siempre hay coordinador: si tu equipo no tenía uno elegido (pasaba en la nube), coordina el primero y sale como «kywai / …» con la cotorra',
      en: 'There is always a coordinator: if your team had none chosen (it happened in the cloud), the first agent coordinates and shows as “kywai / …” with the parrot',
      pt: 'Há sempre coordenador: se a tua equipa não tinha um escolhido (acontecia na nuvem), coordena o primeiro e aparece como «kywai / …» com a catorra',
      fr: 'Il y a toujours un coordinateur : si ton équipe n’en avait pas (cela arrivait dans le cloud), le premier coordonne et s’affiche « kywai / … » avec la perruche',
      zh: '始终有协调者：如果你的团队没有选定协调者（在云端会出现），由第一个代理协调，并显示为「kywai / …」和鹦鹉',
      hi: 'हमेशा एक समन्वयक होता है: अगर आपकी टीम में कोई चुना नहीं था (क्लाउड में होता था), तो पहला एजेंट समन्वय करता है और तोते के साथ «kywai / …» दिखता है'
    }
  },
  {
    id: '2026-11-22-leer-paginas-app-instalada',
    fecha: '2026-11-22',
    tipo: 'arreglo',
    titulo: {
      es: 'Leer páginas web limpias vuelve a funcionar en la app instalada y en la nube (faltaba una pieza al empaquetar)',
      en: 'Reading clean web pages works again in the installed app and in the cloud (a piece was missing from the package)',
      pt: 'Ler páginas web limpas volta a funcionar na app instalada e na nuvem (faltava uma peça no pacote)',
      fr: 'La lecture des pages web épurées refonctionne dans l’app installée et dans le cloud (il manquait une pièce au paquet)',
      zh: '在已安装的应用和云端中，读取干净网页的功能恢复正常（打包时缺了一个组件）',
      hi: 'साफ़ वेब पेज पढ़ना इंस्टॉल ऐप और क्लाउड में फिर से काम करता है (पैकेज में एक हिस्सा छूट गया था)'
    }
  },
  {
    id: '2026-11-22-sin-repeticiones',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Sin repeticiones: Tareas, Tablero, Resultados y Rutinas solo en las pestañas del chat, el tiempo de cada tarea una vez y el Tablero explicado en una línea',
      en: 'No more repeats: Tasks, Board, Results and Routines only in the chat tabs, each task’s time shown once and the Board explained in one line',
      pt: 'Sem repetições: Tarefas, Quadro, Resultados e Rotinas só nas abas do chat, o tempo de cada tarefa uma vez e o Quadro explicado numa linha',
      fr: 'Plus de doublons : Tâches, Tableau, Résultats et Routines seulement dans les onglets du chat, la durée de chaque tâche une seule fois et le Tableau expliqué en une ligne',
      zh: '不再重复：任务、看板、成果和例行任务只在聊天标签里；每个任务的时间只显示一次；看板用一句话说明',
      hi: 'अब दोहराव नहीं: टास्क, बोर्ड, नतीजे और रूटीन सिर्फ़ चैट टैब में, हर टास्क का समय एक बार और बोर्ड की जानकारी एक लाइन में'
    }
  },
  {
    id: '2026-11-22-chat-mas-limpio',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Chat más limpio: Chat, Tareas, Tablero y Resultados a la vista y el resto en «⋯»; la caja de escribir ocupa todo el ancho',
      en: 'Cleaner chat: Chat, Tasks, Board and Results in view and the rest under “⋯”; the message box uses the full width',
      pt: 'Chat mais limpo: Chat, Tarefas, Quadro e Resultados à vista e o resto em «⋯»; a caixa de escrever ocupa toda a largura',
      fr: 'Chat plus clair : Chat, Tâches, Tableau et Résultats en vue, le reste dans « ⋯ » ; la zone de saisie prend toute la largeur',
      zh: '聊天更简洁：聊天、任务、看板和成果直接可见，其余放进「⋯」；输入框占满整个宽度',
      hi: 'साफ़ चैट: चैट, टास्क, बोर्ड और नतीजे सामने, बाकी «⋯» में; लिखने का बॉक्स पूरी चौड़ाई में'
    }
  },
  {
    id: '2026-11-22-demo-y-bocadillos',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Menos avisos repetidos: la demo solo se anuncia en la cabecera, y los bocadillos del espacio ya no tapan las fichas de otros agentes',
      en: 'Fewer repeated notices: the demo is only flagged in the header, and speech bubbles in the space no longer cover other agents’ cards',
      pt: 'Menos avisos repetidos: a demo só aparece no cabeçalho, e os balões do espaço já não tapam as fichas de outros agentes',
      fr: 'Moins d’avis répétés : la démo n’est signalée que dans l’en-tête, et les bulles de l’espace ne cachent plus les fiches des autres agents',
      zh: '重复提示更少：演示模式只在顶部栏标出；空间里的对话气泡不再挡住其他代理的信息卡',
      hi: 'कम दोहराए संदेश: डेमो सिर्फ़ हेडर में दिखता है, और स्पेस के बुलबुले अब दूसरे एजेंटों के कार्ड नहीं ढकते'
    }
  },
  {
    id: '2026-11-22-fichas-3d-en-calma',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Espacio más despejado: los agentes libres solo enseñan su nombre; al pasar el ratón ves su ficha entera',
      en: 'A tidier space: idle agents only show their name; hover to see their full card',
      pt: 'Espaço mais limpo: os agentes livres mostram só o nome; passe o rato para ver a ficha inteira',
      fr: 'Un espace plus dégagé : les agents libres n’affichent que leur nom ; survolez-les pour voir leur fiche complète',
      zh: '空间更清爽：空闲的代理只显示名字，鼠标悬停即可看到完整信息卡',
      hi: 'साफ़ स्पेस: खाली एजेंट सिर्फ़ अपना नाम दिखाते हैं; पूरा कार्ड देखने के लिए माउस ले जाएँ'
    }
  },
  {
    id: '2026-11-22-mis-agentes-menu',
    fecha: '2026-11-22',
    tipo: 'mejora',
    solo: 'nube',
    titulo: {
      es: '«Mis agentes» más limpio: «Pruébame» y «Hacer principal» a la vista y el resto en el menú «⋯»',
      en: 'Tidier “My agents”: “Try me” and “Make main” in view, the rest in the “⋯” menu',
      pt: '«Meus agentes» mais limpo: «Teste-me» e «Tornar principal» à vista e o resto no menu «⋯»',
      fr: '« Mes agents » plus clair : « Essayez-moi » et « Définir comme principal » visibles, le reste dans le menu « ⋯ »',
      zh: '「我的代理」更简洁：「试试我」和「设为主智能体」直接可见，其余放进「⋯」菜单',
      hi: '«मेरे एजेंट» अब साफ़: «मुझे आज़माएँ» और «मुख्य बनाएँ» सामने, बाकी «⋯» मेन्यू में'
    }
  },
  {
    id: '2026-11-22-cabecera-mas-limpia',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Cabecera más limpia: una sola ficha de cuota y, en el espacio, 3D/2D, música y «⋯» con el resto',
      en: 'Cleaner header: a single quota chip and, in the space, 3D/2D, music and “⋯” with the rest',
      pt: 'Cabeçalho mais limpo: uma só ficha de cota e, no espaço, 3D/2D, música e «⋯» com o resto',
      fr: 'En-tête plus épuré : une seule pastille de quota et, dans l’espace, 3D/2D, musique et « ⋯ » pour le reste',
      zh: '更简洁的顶部栏：只保留一个额度标签；空间里只留 3D/2D、音乐和「⋯」，其余收进菜单',
      hi: 'साफ़-सुथरा हेडर: कोटा का एक ही चिप और स्पेस में 3D/2D, संगीत और बाकी के लिए «⋯»'
    }
  },
  {
    id: '2026-11-22-plantilla-fija',
    fecha: '2026-11-22',
    tipo: 'destacado',
    titulo: {
      es: 'Lo que repites, kywai te lo deja fijo',
      en: 'What you repeat, kywai makes fixed',
      pt: 'O que você repete, o kywai deixa fixo',
      fr: 'Ce que tu répètes, kywai le rend fixe',
      zh: '你重复的事，kywai 帮你固定下来',
      hi: 'जो आप बार-बार करते हैं, kywai उसे स्थायी बना देता है'
    },
    texto: {
      es: 'Si pides casi lo mismo por tercera vez, kywai te propone guardarlo como plantilla: un botón encima del chat que va directo al agente que lo hizo bien.',
      en: 'If you ask for almost the same thing a third time, kywai offers to save it as a template: a button above the chat that goes straight to the agent who did it well.',
      pt: 'Se você pede quase o mesmo pela terceira vez, o kywai propõe guardá-lo como modelo: um botão acima do chat que vai direto ao agente que fez bem.',
      fr: 'Si tu demandes presque la même chose une troisième fois, kywai propose de l’enregistrer comme modèle : un bouton au-dessus du chat qui va droit à l’agent qui l’a bien fait.',
      zh: '如果你第三次提出几乎一样的请求，kywai 会建议把它存成模板：聊天上方的一个按钮，直接交给做得好的那个智能体。',
      hi: 'अगर आप तीसरी बार लगभग वही चीज़ माँगते हैं, तो kywai उसे टेम्पलेट के रूप में सहेजने का सुझाव देता है: चैट के ऊपर एक बटन जो सीधे उस एजेंट के पास जाता है जिसने इसे अच्छे से किया।'
    }
  },
  {
    id: '2026-11-22-inkling-2-mini',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'En un Mac de 32 GB o más, el agente local recomienda Inkling 2 Mini, el mejor modelo abierto de su tamaño para programar',
      en: 'On a Mac with 32 GB or more, the local agent recommends Inkling 2 Mini, the best open model of its size for coding',
      pt: 'Num Mac com 32 GB ou mais, o agente local recomenda o Inkling 2 Mini, o melhor modelo aberto do seu tamanho para programar',
      fr: 'Sur un Mac de 32 Go ou plus, l’agent local recommande Inkling 2 Mini, le meilleur modèle ouvert de sa taille pour coder',
      zh: '在 32 GB 或以上内存的 Mac 上，本地智能体会推荐 Inkling 2 Mini，同尺寸里写代码最强的开放模型',
      hi: '32 GB या उससे ज़्यादा वाले Mac पर लोकल एजेंट Inkling 2 Mini सुझाता है, अपने आकार में कोडिंग का सबसे अच्छा खुला मॉडल'
    }
  },
  {
    id: '2026-11-22-recortes-enlace',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: '«/recortes» ya funciona con un enlace de YouTube',
      en: '“/recortes” now works with a YouTube link',
      pt: '«/recortes» agora funciona com um link do YouTube',
      fr: '« /recortes » fonctionne désormais avec un lien YouTube',
      zh: '「/recortes」现在可以直接用 YouTube 链接',
      hi: '«/recortes» अब YouTube लिंक के साथ भी काम करता है'
    },
    texto: {
      es: 'Pega el enlace de un vídeo largo («/recortes 5 https://…») y kywai lo baja y saca los mejores momentos como clips verticales con subtítulos. Ya no hace falta descargarlo y adjuntarlo.',
      en: 'Paste the link of a long video (“/recortes 5 https://…”) and kywai downloads it and cuts the best moments into vertical clips with subtitles. No need to download and attach it anymore.',
      pt: 'Cole o link de um vídeo longo («/recortes 5 https://…») e o kywai o baixa e tira os melhores momentos como clipes verticais com legendas. Não precisa mais baixar e anexar.',
      fr: 'Collez le lien d’une longue vidéo (« /recortes 5 https://… ») : kywai la télécharge et en tire les meilleurs moments en clips verticaux sous-titrés. Plus besoin de la télécharger et de la joindre.',
      zh: '贴上长视频的链接（「/recortes 5 https://…」），kywai 会下载它，并把最精彩的片段剪成带字幕的竖屏短片。不用再自己下载再附加。',
      hi: 'किसी लंबे वीडियो का लिंक डालें («/recortes 5 https://…») और kywai उसे डाउनलोड करके सबसे अच्छे पल सबटाइटल वाली वर्टिकल क्लिप के रूप में निकाल देगा। अब डाउनलोड करके जोड़ने की ज़रूरत नहीं।'
    }
  },
  {
    id: '2026-11-22-codewhale',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Nuevo agente: Codewhale, para programar muy barato con DeepSeek',
      en: 'New agent: Codewhale, for very cheap coding with DeepSeek',
      pt: 'Novo agente: Codewhale, para programar muito barato com DeepSeek',
      fr: 'Nouvel agent : Codewhale, pour programmer à très bas prix avec DeepSeek',
      zh: '新智能体：Codewhale，用 DeepSeek 极低成本编程',
      hi: 'नया एजेंट: Codewhale, DeepSeek के साथ बहुत सस्ते में कोडिंग के लिए'
    },
    texto: {
      es: 'Añádelo en Configurar agentes → Añadir un agente. Funciona con más de 40 proveedores y, con una clave de DeepSeek, cuesta muy poco por tarea.',
      en: 'Add it in Set up agents → Add an agent. It works with 40+ providers and, with a DeepSeek key, costs very little per task.',
      pt: 'Adicione em Configurar agentes → Adicionar um agente. Funciona com mais de 40 provedores e, com uma chave do DeepSeek, custa muito pouco por tarefa.',
      fr: 'Ajoutez-le dans Configurer les agents → Ajouter un agent. Il fonctionne avec plus de 40 fournisseurs et, avec une clé DeepSeek, coûte très peu par tâche.',
      zh: '在 配置智能体 → 添加智能体 中添加。它支持 40 多家服务商，配上 DeepSeek 密钥，每个任务花费很少。',
      hi: 'इसे एजेंट सेट करें → एजेंट जोड़ें में जोड़ें। यह 40 से ज़्यादा प्रदाताओं के साथ चलता है और DeepSeek कुंजी के साथ हर काम पर बहुत कम खर्च होता है।'
    }
  },
  {
    id: '2026-11-22-teams',
    fecha: '2026-11-22',
    tipo: 'destacado',
    abrir: 'ajustes:connection',
    titulo: {
      es: 'Habla con kywai desde Microsoft Teams',
      en: 'Talk to kywai from Microsoft Teams',
      pt: 'Fale com o kywai pelo Microsoft Teams',
      fr: 'Parlez à kywai depuis Microsoft Teams',
      zh: '在 Microsoft Teams 里和 kywai 对话',
      hi: 'Microsoft Teams से kywai से बात करें'
    },
    texto: {
      es: 'Entra con tu cuenta de trabajo en Ajustes → Conexión → Microsoft Teams y elige un chat: el tuyo contigo mismo o uno con tu equipo. Lo que escribas allí llega a kywai y la respuesta vuelve con los archivos.',
      en: 'Sign in with your work account in Settings → Connection → Microsoft Teams and pick a chat: the one with yourself or one with your team. What you write there reaches kywai and the answer comes back with the files.',
      pt: 'Entre com sua conta de trabalho em Ajustes → Conexão → Microsoft Teams e escolha um chat: o seu com você mesmo ou um com sua equipe. O que você escrever lá chega ao kywai e a resposta volta com os arquivos.',
      fr: 'Connectez-vous avec votre compte professionnel dans Réglages → Connexion → Microsoft Teams et choisissez une conversation : celle avec vous-même ou une avec votre équipe. Ce que vous y écrivez arrive à kywai et la réponse revient avec les fichiers.',
      zh: '在 设置 → 连接 → Microsoft Teams 中用工作账号登录，然后选一个聊天：和自己的聊天或和团队的聊天。你在那里写的内容会发给 kywai，回复会带着文件回来。',
      hi: 'सेटिंग्स → कनेक्शन → Microsoft Teams में अपने कार्य खाते से साइन इन करें और एक चैट चुनें: खुद के साथ वाली या अपनी टीम के साथ वाली। वहाँ जो लिखेंगे वह kywai तक पहुँचेगा और जवाब फ़ाइलों के साथ लौटेगा।'
    }
  },
  {
    id: '2026-11-22-slack',
    fecha: '2026-11-22',
    tipo: 'destacado',
    abrir: 'ajustes:connection',
    titulo: {
      es: 'Habla con kywai desde Slack',
      en: 'Talk to kywai from Slack',
      pt: 'Fale com o kywai pelo Slack',
      fr: 'Parlez à kywai depuis Slack',
      zh: '在 Slack 里和 kywai 对话',
      hi: 'Slack से kywai से बात करें'
    },
    texto: {
      es: 'En Ajustes → Conexión → Slack creas la app con un clic y la conectas a un canal o a un mensaje directo. Menciona a @kywai con lo que necesitas y la respuesta, con los archivos, llega en el hilo. Puedes dejar que todo el canal le pida trabajo.',
      en: 'In Settings → Connection → Slack you create the app in one click and connect it to a channel or a direct message. Mention @kywai with what you need and the answer, with the files, arrives in the thread. You can let the whole channel ask it for work.',
      pt: 'Em Ajustes → Conexão → Slack você cria o app com um clique e o conecta a um canal ou a uma mensagem direta. Mencione @kywai com o que precisa e a resposta, com os arquivos, chega na conversa. Você pode deixar o canal todo pedir trabalho.',
      fr: 'Dans Réglages → Connexion → Slack, vous créez l’app en un clic et la connectez à un canal ou à un message direct. Mentionnez @kywai avec ce dont vous avez besoin : la réponse, avec les fichiers, arrive dans le fil. Vous pouvez laisser tout le canal lui demander du travail.',
      zh: '在 设置 → 连接 → Slack 中一键创建应用，并连接到一个频道或私信。提及 @kywai 说出你的需求，回复和文件会出现在帖子里。你也可以让整个频道都来派活。',
      hi: 'सेटिंग्स → कनेक्शन → Slack में एक क्लिक में ऐप बनाएँ और उसे किसी चैनल या सीधे संदेश से जोड़ें। अपनी ज़रूरत के साथ @kywai का ज़िक्र करें और जवाब, फ़ाइलों के साथ, थ्रेड में आएगा। आप पूरे चैनल को भी काम माँगने दे सकते हैं।'
    }
  },
  {
    id: '2026-11-22-introduccion-rehecha',
    fecha: '2026-11-22',
    tipo: 'destacado',
    titulo: {
      es: 'Nueva introducción: lo esencial de kywai en un minuto y «Enseñarme todo» para el resto',
      en: 'New introduction: kywai’s essentials in a minute and “Show me everything” for the rest',
      pt: 'Nova introdução: o essencial do kywai em um minuto e «Mostrar tudo» para o resto',
      fr: 'Nouvelle introduction : l’essentiel de kywai en une minute et « Tout me montrer » pour le reste',
      zh: '全新介绍：一分钟了解 kywai 要点，其余内容点「全部展示给我」',
      hi: 'नया परिचय: एक मिनट में kywai की ज़रूरी बातें और बाकी के लिए «सब कुछ दिखाओ»'
    },
    texto: {
      es: 'Ahora cuenta lo nuevo: «kywai / Hermes» coordina con la cotorra, contesta al instante lo sencillo, las imágenes salen en el chat y Hermes elige el modelo con OmniRoute. Vuelve a verla en menú de la rueda → «Ver la introducción».',
      en: 'It now covers what’s new: “kywai / Hermes” coordinates with the parrot, answers simple things instantly, images show up in the chat and Hermes picks the model with OmniRoute. Watch it again in gear menu → “Watch the introduction”.',
      pt: 'Agora mostra as novidades: «kywai / Hermes» coordena com o papagaio, responde na hora o simples, as imagens aparecem no chat e o Hermes escolhe o modelo com o OmniRoute. Reveja em menu da engrenagem → «Ver a introdução».',
      fr: 'Elle présente les nouveautés : « kywai / Hermes » coordonne avec le perroquet, répond tout de suite au simple, les images s’affichent dans le chat et Hermes choisit le modèle avec OmniRoute. Revoyez-la dans menu de la roue → « Voir l’introduction ».',
      zh: '现在介绍了新功能：「kywai / Hermes」带着鹦鹉负责协调，简单问题即时回答，图片直接显示在聊天里，Hermes 通过 OmniRoute 自动选模型。可在 齿轮菜单 →「查看介绍」重看。',
      hi: 'अब इसमें नई बातें हैं: «kywai / Hermes» तोते के साथ समन्वय करता है, आसान बातों का तुरंत जवाब देता है, तस्वीरें चैट में दिखती हैं और Hermes OmniRoute से मॉडल चुनता है। गियर मेनू → “परिचय देखें” में दोबारा देखें।'
    }
  },
  {
    id: '2026-11-22-tu-dia',
    fecha: '2026-11-22',
    tipo: 'destacado',
    titulo: {
      es: '«Tu día»: al volver a kywai ves de un vistazo lo que espera tu sí, las rutinas de hoy y lo que hicieron tus agentes mientras no estabas',
      en: '“Your day”: when you come back to kywai you see at a glance what needs your OK, today’s routines and what your agents did while you were away',
      pt: '«Seu dia»: ao voltar ao kywai você vê de relance o que espera seu sim, as rotinas de hoje e o que seus agentes fizeram enquanto você estava fora',
      fr: '« Votre journée » : en revenant sur kywai, vous voyez d’un coup d’œil ce qui attend votre accord, les routines du jour et ce que vos agents ont fait en votre absence',
      zh: '「你的一天」：回到 kywai 时，一眼看到等你确认的事、今天的例行任务，以及你不在时智能体完成的工作',
      hi: '«आपका दिन»: kywai पर लौटते ही एक नज़र में देखें कि क्या आपकी हाँ का इंतज़ार कर रहा है, आज के रूटीन और आपकी गैरहाज़िरी में एजेंटों ने क्या किया'
    },
    texto: {
      es: 'Sale encima del chat cuando abres kywai después de unas horas o al empezar el día, con todos tus proyectos juntos y un botón para seguir donde lo dejaste.',
      en: 'It shows above the chat when you open kywai after a few hours or at the start of the day, with all your projects together and a button to pick up where you left off.',
      pt: 'Aparece acima do chat quando você abre o kywai depois de algumas horas ou no começo do dia, com todos os seus projetos juntos e um botão para continuar de onde parou.',
      fr: 'Elle apparaît au-dessus du chat quand vous ouvrez kywai après quelques heures ou en début de journée, avec tous vos projets réunis et un bouton pour reprendre là où vous en étiez.',
      zh: '隔几个小时或新的一天打开 kywai 时，它会出现在聊天上方，汇总所有项目，并有一个按钮让你从上次停下的地方继续。',
      hi: 'कुछ घंटों बाद या दिन की शुरुआत में kywai खोलने पर यह चैट के ऊपर दिखता है, सभी प्रोजेक्ट एक साथ, और जहाँ छोड़ा था वहीं से जारी रखने का बटन।'
    }
  },
  {
    id: '2026-11-22-rehacer-web-parecido',
    fecha: '2026-11-22',
    tipo: 'destacado',
    titulo: {
      es: 'Rehacer una web comprobando que se parece: tus agentes miden el parecido con la original y corrigen hasta igualarla',
      en: 'Rebuild a website and check it matches: your agents measure how close it is to the original and fix it until it matches',
      pt: 'Refazer um site conferindo a semelhança: seus agentes medem o quanto se parece com o original e corrigem até igualar',
      fr: 'Refaire un site en vérifiant la ressemblance : vos agents mesurent l’écart avec l’original et corrigent jusqu’à l’égaler',
      zh: '重做网站并检查相似度：智能体会测量与原网站的相似程度并不断修正，直到一致',
      hi: 'वेबसाइट दोबारा बनाएँ और मिलान जाँचें: आपके एजेंट मूल से समानता मापते हैं और मेल खाने तक सुधारते हैं'
    },
    texto: {
      es: 'Pide «rehaz mi web en React» o pasa una captura: el agente ve las dos lado a lado, con una nota de 0 a 100 en ordenador y móvil. De webs ajenas solo iguala la forma, nunca textos ni logos.',
      en: 'Ask “rebuild my site in React” or share a screenshot: the agent sees both side by side, with a 0–100 score on desktop and mobile. From other people’s sites it only matches the layout, never text or logos.',
      pt: 'Peça «refaça meu site em React» ou envie uma captura: o agente vê os dois lado a lado, com uma nota de 0 a 100 no computador e no celular. De sites de outros só iguala a forma, nunca textos nem logos.',
      fr: 'Demandez « refais mon site en React » ou envoyez une capture : l’agent voit les deux côte à côte, avec une note de 0 à 100 sur ordinateur et mobile. Pour les sites d’autrui, seule la forme est reproduite, jamais les textes ni les logos.',
      zh: '说「用 React 重做我的网站」或发一张截图：智能体会并排查看两者，并给出电脑和手机上 0–100 的分数。对他人的网站只模仿版式，绝不复制文字或标志。',
      hi: '«मेरी वेबसाइट React में दोबारा बनाओ» कहें या स्क्रीनशॉट दें: एजेंट दोनों को साथ-साथ देखता है, कंप्यूटर और मोबाइल पर 0–100 अंक के साथ। दूसरों की साइट से सिर्फ़ ढाँचा, कभी टेक्स्ट या लोगो नहीं।'
    }
  },
  {
    id: '2026-11-22-encargos-en-lote',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Encargos en lote: «busca 30 negocios sin web y hazle una a cada uno» se reparte en una tarea por elemento y acaba en una hoja con todo',
      en: 'Batch jobs: “find 30 businesses without a website and make one for each” is split into one task per item and ends in a sheet with everything',
      pt: 'Pedidos em lote: «encontre 30 negócios sem site e faça um para cada» vira uma tarefa por item e termina numa planilha com tudo',
      fr: 'Travaux en lot : « trouve 30 commerces sans site et fais-en un pour chacun » est réparti en une tâche par élément et se termine par un tableau récapitulatif',
      zh: '批量任务：「找 30 家没有网站的商家并为每家做一个」会拆成每项一个任务，最后汇总成一张表',
      hi: 'बैच काम: «बिना वेबसाइट वाले 30 व्यवसाय ढूँढो और हर एक के लिए एक बनाओ» हर आइटम के लिए एक टास्क में बँटता है और अंत में सब कुछ एक शीट में'
    }
  },
  {
    id: '2026-11-22-detalles-finos-interfaz',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Detalles más finos: los botones ceden igual al pulsarlos y los títulos y párrafos reparten mejor sus líneas',
      en: 'Finer details: buttons give the same way when pressed, and titles and paragraphs balance their lines better',
      pt: 'Detalhes mais finos: os botões cedem igual ao serem tocados e os títulos e parágrafos distribuem melhor as linhas',
      fr: 'Détails plus soignés : les boutons s’enfoncent de la même façon et les titres et paragraphes répartissent mieux leurs lignes',
      zh: '细节更精致：按钮按下时的反馈一致，标题和段落的换行更均衡',
      hi: 'बारीक सुधार: बटन दबाने पर एक जैसे दबते हैं और शीर्षक व पैराग्राफ़ की पंक्तियाँ बेहतर बँटती हैं'
    }
  },
  {
    id: '2026-11-22-leer-pagina-limpia',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Hermes y los agentes leen las webs limpias: solo el contenido, sin menús ni anuncios, gastando muchos menos tokens',
      en: 'Hermes and the agents read web pages clean: just the content, no menus or ads, using far fewer tokens',
      pt: 'O Hermes e os agentes leem as páginas limpas: só o conteúdo, sem menus nem anúncios, gastando muito menos tokens',
      fr: 'Hermes et les agents lisent les pages web épurées : seulement le contenu, sans menus ni publicités, avec bien moins de jetons',
      zh: 'Hermes 和智能体现在读取干净的网页：只有正文，没有菜单和广告，消耗的 token 少得多',
      hi: 'Hermes और एजेंट अब वेब पेज साफ़ पढ़ते हैं: सिर्फ़ सामग्री, बिना मेन्यू या विज्ञापन, बहुत कम टोकन में'
    }
  },
  {
    id: '2026-11-22-skills-interfaz-y-bucles',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Cuatro habilidades nuevas ya puestas: interfaces con mejores detalles, bucles de hacer y comprobar para tareas largas, auditoría SEO a fondo y textos para redes sociales',
      en: 'Four new built-in skills: interfaces with better details, do-and-check loops for long tasks, in-depth SEO audits and social media writing',
      pt: 'Quatro habilidades novas já instaladas: interfaces com detalhes melhores, ciclos de fazer e conferir para tarefas longas, auditoria de SEO completa e textos para redes sociais',
      fr: 'Quatre nouvelles compétences intégrées : des interfaces aux meilleurs détails, des boucles faire-vérifier pour les longues tâches, un audit SEO complet et des textes pour les réseaux sociaux',
      zh: '新增四项内置技能：细节更好的界面、用于长任务的「执行-检查」循环、深度 SEO 审计，以及社交媒体文案',
      hi: 'चार नई पहले से लगी स्किल: बेहतर बारीकियों वाले इंटरफ़ेस, लंबे कामों के लिए करो-और-जाँचो लूप, गहरा SEO ऑडिट और सोशल मीडिया लेखन'
    }
  },
  {
    id: '2026-11-22-hermes-suscripcion-nube',
    fecha: '2026-11-22',
    tipo: 'destacado',
    titulo: {
      es: 'kywai cloud: Hermes entra con tu suscripción de ChatGPT o Claude desde Mi cuenta y trabaja 24/7, aunque tu ordenador esté apagado',
      en: 'kywai cloud: Hermes signs in with your ChatGPT or Claude subscription from My account and works 24/7, even with your computer off',
      pt: 'kywai cloud: o Hermes entra com sua assinatura do ChatGPT ou do Claude pela Minha conta e trabalha 24/7, mesmo com o computador desligado',
      fr: 'kywai cloud : Hermes se connecte avec votre abonnement ChatGPT ou Claude depuis Mon compte et travaille 24 h/24, même ordinateur éteint',
      zh: 'kywai cloud：Hermes 可在「我的账户」中用你的 ChatGPT 或 Claude 订阅登录，即使电脑关机也能 24/7 工作',
      hi: 'kywai cloud: Hermes मेरा खाता से आपकी ChatGPT या Claude सदस्यता से साइन इन करता है और कंप्यूटर बंद होने पर भी 24/7 काम करता है'
    },
    texto: {
      es: 'En la bienvenida (o en Mis agentes), pulsa «Iniciar sesión con ChatGPT» o «con Claude» para Hermes. Si tu suscripción se queda sin cupo, Hermes sigue con los modelos gratis de OpenRouter.',
      en: 'In the welcome (or My agents), press “Sign in with ChatGPT” or “with Claude” for Hermes. If your subscription runs out of quota, Hermes carries on with OpenRouter’s free models.',
      pt: 'Nas boas-vindas (ou em Meus agentes), toque em «Entrar com o ChatGPT» ou «com o Claude» para o Hermes. Se sua assinatura ficar sem cota, o Hermes continua com os modelos grátis do OpenRouter.',
      fr: 'Dans l’accueil (ou Mes agents), appuyez sur « Se connecter avec ChatGPT » ou « avec Claude » pour Hermes. Si votre abonnement n’a plus de quota, Hermes continue avec les modèles gratuits d’OpenRouter.',
      zh: '在欢迎页（或「我的智能体」）中，为 Hermes 点击「用 ChatGPT 登录」或「用 Claude 登录」。如果订阅额度用完，Hermes 会改用 OpenRouter 的免费模型继续。',
      hi: 'स्वागत (या मेरे एजेंट) में Hermes के लिए «ChatGPT से साइन इन करें» या «Claude से» दबाएँ। अगर सदस्यता का कोटा खत्म हो जाए, तो Hermes OpenRouter के मुफ़्त मॉडल के साथ जारी रखता है।'
    }
  },
  {
    id: '2026-11-22-hermes-reserva-openrouter',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Si OmniRoute no responde, Hermes sigue trabajando con los modelos gratis de OpenRouter en vez de pararse',
      en: 'If OmniRoute isn’t responding, Hermes keeps working with OpenRouter’s free models instead of stopping',
      pt: 'Se o OmniRoute não responder, o Hermes continua trabalhando com os modelos grátis do OpenRouter em vez de parar',
      fr: 'Si OmniRoute ne répond pas, Hermes continue avec les modèles gratuits d’OpenRouter au lieu de s’arrêter',
      zh: '如果 OmniRoute 没有响应，Hermes 会改用 OpenRouter 的免费模型继续工作，而不是停下来',
      hi: 'अगर OmniRoute जवाब न दे, तो Hermes रुकने के बजाय OpenRouter के मुफ़्त मॉडल के साथ काम जारी रखता है'
    }
  },
  {
    id: '2026-11-22-hermes-omniroute-bienvenida-nube',
    fecha: '2026-11-22',
    tipo: 'mejora',
    solo: 'nube',
    titulo: {
      es: 'En la bienvenida de kywai cloud, Hermes puede empezar ya con el OmniRoute de tu ordenador y tus suscripciones, sin clave de OpenRouter',
      en: 'In the kywai cloud welcome, Hermes can start right away with your computer’s OmniRoute and your subscriptions, no OpenRouter key needed',
      pt: 'Nas boas-vindas do kywai cloud, o Hermes já pode começar com o OmniRoute do seu computador e suas assinaturas, sem chave do OpenRouter',
      fr: 'Dans l’accueil de kywai cloud, Hermes peut démarrer tout de suite avec l’OmniRoute de votre ordinateur et vos abonnements, sans clé OpenRouter',
      zh: '在 kywai cloud 的欢迎流程中，Hermes 可以直接使用你电脑上的 OmniRoute 和你的订阅开始工作，无需 OpenRouter 密钥',
      hi: 'kywai cloud के स्वागत में Hermes अब आपके कंप्यूटर के OmniRoute और आपकी सदस्यताओं से तुरंत शुरू हो सकता है, OpenRouter कुंजी के बिना'
    }
  },
  {
    id: '2026-11-22-imagenes-en-el-chat',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Las imágenes que te hacen los agentes se ven en el propio chat, no solo como archivo',
      en: 'Images the agents make for you show right in the chat, not just as a file',
      pt: 'As imagens que os agentes fazem para você aparecem no próprio chat, não só como arquivo',
      fr: 'Les images que les agents créent pour vous s’affichent dans le chat, pas seulement comme fichier',
      zh: '智能体为你生成的图片直接显示在聊天里，而不只是一个文件',
      hi: 'एजेंट जो इमेज बनाते हैं वे सीधे चैट में दिखती हैं, सिर्फ़ फ़ाइल के रूप में नहीं'
    }
  },
  {
    id: '2026-11-22-interfaz-vidrio-al-momento',
    fecha: '2026-11-22',
    tipo: 'arreglo',
    titulo: {
      es: 'La Interfaz Vidrio líquido se aplica a la primera, y al volver a Normal el Espacio 3D ya no desaparece',
      en: 'The Liquid Glass interface applies on the first try, and switching back to Normal no longer hides the 3D space',
      pt: 'A interface Vidro líquido aplica-se à primeira, e ao voltar a Normal o Espaço 3D já não desaparece',
      fr: 'L’interface Verre liquide s’applique du premier coup, et en revenant à Normal l’Espace 3D ne disparaît plus',
      zh: '“液态玻璃”界面一选即生效，切回“普通”时 3D 空间不再消失',
      hi: 'लिक्विड ग्लास इंटरफ़ेस पहली बार में ही लागू होता है, और नॉर्मल पर लौटने पर 3D स्पेस अब गायब नहीं होता'
    }
  },
  {
    id: '2026-11-22-hermes-responde-al-instante',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Hermes contesta mucho más rápido lo sencillo: «hola», «¿cómo estás?» o «gracias» al instante, y la charla sin «preparar el plan» ni pararse a razonar; además entiende los mensajes cortos sin tildes',
      en: 'Hermes answers simple things much faster: «hi», «are you there?» or «thanks» instantly, and short questions without stopping to reason; it also understands short messages typed without accents',
      pt: 'O Hermes responde muito mais rápido ao que é simples: «oi», «está aí?» ou «obrigado» na hora, e perguntas curtas sem parar para raciocinar; além disso entende mensagens curtas sem acentos',
      fr: 'Hermes répond bien plus vite aux choses simples : « salut », « tu es là ? » ou « merci » instantanément, et les questions courtes sans s’arrêter pour réfléchir ; il comprend aussi les messages courts sans accents',
      zh: 'Hermes 回答简单问题快多了：「你好」「在吗？」「谢谢」即时回复，简短问题不再先长时间推理；也能看懂没有重音符号的短消息',
      hi: 'Hermes अब आसान बातों का जवाब बहुत तेज़ देता है: «नमस्ते», «हो?» या «धन्यवाद» तुरंत, और छोटे सवाल बिना रुककर सोचे; बिना मात्राओं वाले छोटे संदेश भी समझता है'
    }
  },
  {
    id: '2026-11-22-cuota-hermes-omniroute',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'La cuota de Hermes ya no sale como «N/D»: con OmniRoute ves el % real que queda en tus suscripciones, y si no, lo que ha usado hoy y en los últimos 7 días',
      en: 'Hermes\'s quota no longer shows «N/A»: with OmniRoute you see the real % left on your subscriptions, otherwise what it used today and in the last 7 days',
      pt: 'A cota do Hermes já não aparece como «N/D»: com o OmniRoute você vê o % real que resta nas suas assinaturas e, se não, o que ele usou hoje e nos últimos 7 dias',
      fr: 'Le quota de Hermes n’affiche plus « N/D » : avec OmniRoute, vous voyez le % réel restant sur vos abonnements, sinon ce qu’il a utilisé aujourd’hui et sur les 7 derniers jours',
      zh: 'Hermes 的配额不再显示「N/D」：使用 OmniRoute 时可看到订阅的真实剩余百分比，否则显示今天和最近 7 天的用量',
      hi: 'Hermes का कोटा अब «N/D» नहीं दिखता: OmniRoute के साथ आप अपनी सदस्यताओं में बचा असली % देखते हैं, नहीं तो आज और पिछले 7 दिनों का उपयोग'
    }
  },
  {
    id: '2026-11-22-desinstalar-casilla-en-linea',
    fecha: '2026-11-22',
    tipo: 'arreglo',
    titulo: {
      es: 'En «Desinstalar kywai», las opciones y la casilla de confirmar salen a la izquierda de su texto',
      en: 'In «Uninstall kywai», the options and the confirm checkbox now sit to the left of their text',
      pt: 'Em «Desinstalar o kywai», as opções e a caixa de confirmação aparecem à esquerda do texto',
      fr: 'Dans « Désinstaller kywai », les options et la case de confirmation sont à gauche de leur texte',
      zh: '在“卸载 kywai”中，选项和确认复选框现在位于文字左侧',
      hi: '«kywai अनइंस्टॉल करें» में विकल्प और पुष्टि वाला चेकबॉक्स अब अपने टेक्स्ट के बाईं ओर हैं'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-22-coordinador-kywai-cotorra',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'El coordinador se presenta como «kywai / Hermes» (o el agente que coordine) y con la cotorra de kywai en el chat, su ficha, el 3D y el 2D',
      en: 'The coordinator now shows as «kywai / Hermes» (or whichever agent coordinates) with the kywai parrot in the chat, its card, 3D and 2D',
      pt: 'O coordenador agora aparece como «kywai / Hermes» (ou o agente que coordenar) e com a calopsita do kywai no chat, na ficha, no 3D e no 2D',
      fr: 'Le coordinateur s’affiche désormais comme « kywai / Hermes » (ou l’agent qui coordonne) avec le perroquet de kywai dans le chat, sa fiche, la 3D et la 2D',
      zh: '协调者现在显示为「kywai / Hermes」（或正在协调的智能体），并在聊天、资料卡、3D 和 2D 中使用 kywai 鹦鹉',
      hi: 'समन्वयक अब «kywai / Hermes» (या जो भी एजेंट समन्वय करे) के रूप में और चैट, उसके कार्ड, 3D और 2D में kywai तोते के साथ दिखता है'
    }
  },
  {
    id: '2026-11-22-hermes-mejores-modelos',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Al conectar Hermes con OmniRoute, kywai elige solo el mejor modelo que tengas para tareas fáciles, normales y difíciles',
      en: 'When you connect Hermes to OmniRoute, kywai picks the best model you have for easy, normal and hard tasks',
      pt: 'Ao ligar o Hermes ao OmniRoute, o kywai escolhe sozinho o melhor modelo que tiver para tarefas fáceis, normais e difíceis',
      fr: 'En connectant Hermes à OmniRoute, kywai choisit seul le meilleur modèle dont vous disposez pour les tâches faciles, normales et difficiles',
      zh: '将 Hermes 连接到 OmniRoute 时，kywai 会自动为简单、普通和困难任务选择你可用的最佳模型',
      hi: 'Hermes को OmniRoute से जोड़ने पर kywai आसान, सामान्य और कठिन कामों के लिए आपके पास मौजूद सबसे अच्छा मॉडल खुद चुनता है'
    }
  },
  {
    id: '2026-11-22-panel-omniroute-abre',
    fecha: '2026-11-22',
    tipo: 'arreglo',
    titulo: {
      es: '«Abrir el panel» de OmniRoute ya abre el panel, se ve su contraseña y, si pide clave, te dice dónde crearla',
      en: 'OmniRoute\'s «Open the panel» now opens it, its password is shown and, if it asks for a key, you are told where to create it',
      pt: '«Abrir o painel» do OmniRoute já abre o painel, a senha aparece e, se pedir chave, diz onde criá-la',
      fr: '« Ouvrir le panneau » d\'OmniRoute l\'ouvre enfin, son mot de passe s\'affiche et, s\'il demande une clé, on vous dit où la créer',
      zh: 'OmniRoute 的「打开面板」现在可以打开面板，会显示其密码；如果需要密钥，会告诉你在哪里创建',
      hi: 'OmniRoute का «पैनल खोलें» अब पैनल खोलता है, उसका पासवर्ड दिखता है और कुंजी मांगने पर बताता है कि उसे कहाँ बनाएँ'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-22-ajustes-secciones-recogidas',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Los Ajustes se abren con todas las secciones recogidas: abres solo la que necesitas',
      en: 'Settings now open with every section collapsed: you open only the one you need',
      pt: 'As Configurações agora abrem com todas as seções recolhidas: você abre só a que precisa',
      fr: 'Les Réglages s’ouvrent désormais avec toutes les sections repliées : vous ouvrez seulement celle qu’il vous faut',
      zh: '设置打开时所有分区都已收起：只展开你需要的那一个',
      hi: 'सेटिंग्स अब सभी सेक्शन बंद करके खुलती हैं: आप बस वही खोलें जिसकी ज़रूरत है'
    }
  },
  {
    id: '2026-11-22-tu-primer-agente',
    fecha: '2026-11-22',
    tipo: 'destacado',
    titulo: {
      es: 'Al instalar kywai, te guiamos paso a paso hasta tu primer agente',
      en: 'When you install kywai, we guide you step by step to your first agent',
      pt: 'Ao instalar o kywai, guiamos você passo a passo até o seu primeiro agente',
      fr: 'À l’installation de kywai, nous vous guidons pas à pas jusqu’à votre premier agent',
      zh: '安装 kywai 时，我们一步步带你连接第一个智能体',
      hi: 'kywai इंस्टॉल करते ही हम आपको कदम-दर-कदम आपके पहले एजेंट तक ले चलते हैं'
    },
    texto: {
      es: 'Una instalación nueva empieza sin agentes: eliges uno (Hermes con OmniRoute sale como recomendado), kywai instala lo que falta, lo conectas y compruebas que responde. Y abre en el idioma de tu equipo, también si Windows está en inglés pero tu región es otra.',
      en: 'A new install starts with no agents: you pick one (Hermes with OmniRoute is recommended), kywai installs what’s missing, you connect it and check that it answers. It also opens in your computer’s language, even if Windows is in English but your region is another.',
      pt: 'Uma instalação nova começa sem agentes: você escolhe um (Hermes com OmniRoute aparece como recomendado), o kywai instala o que falta, você conecta e confere que ele responde. E abre no idioma do seu computador, mesmo se o Windows estiver em inglês e a sua região for outra.',
      fr: 'Une nouvelle installation démarre sans agents : vous en choisissez un (Hermes avec OmniRoute est recommandé), kywai installe ce qui manque, vous le connectez et vérifiez qu’il répond. Et kywai s’ouvre dans la langue de votre ordinateur, même si Windows est en anglais mais votre région est autre.',
      zh: '全新安装时没有任何智能体：你选一个（推荐 Hermes + OmniRoute），kywai 安装缺少的程序，你连接并确认它能回复。kywai 也会使用你电脑的语言，即使 Windows 是英文而地区是其他国家。',
      hi: 'नया इंस्टॉल बिना एजेंटों के शुरू होता है: आप एक चुनते हैं (OmniRoute के साथ Hermes अनुशंसित है), kywai जो कमी है उसे इंस्टॉल करता है, आप उसे जोड़ते हैं और देखते हैं कि वह जवाब देता है। और kywai आपके कंप्यूटर की भाषा में खुलता है, भले ही Windows अंग्रेज़ी में हो पर आपका क्षेत्र कोई और हो।'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-22-formas-animadas-en-el-3d',
    fecha: '2026-11-22',
    tipo: 'mejora',
    titulo: {
      es: 'Con «Formas animadas», cada agente se ve igual en el espacio 3D que en su ficha y en el chat: su forma y su color, con las mismas caras y movimientos',
      en: 'With “Animated shapes”, each agent looks the same in the 3D space as in its card and in the chat: its shape and color, with the same faces and moves',
      pt: 'Com «Formas animadas», cada agente aparece igual no espaço 3D, na sua ficha e no chat: a sua forma e a sua cor, com as mesmas caras e movimentos',
      fr: 'Avec « Formes animées », chaque agent a le même aspect dans l’espace 3D que dans sa fiche et dans le chat : sa forme et sa couleur, avec les mêmes visages et mouvements',
      zh: '使用“动画形状”时，每个智能体在 3D 空间里的样子和它的资料卡、聊天中完全一样：同样的形状和颜色，同样的表情和动作',
      hi: '“एनिमेटेड आकार” के साथ हर एजेंट 3D स्पेस में भी वैसा ही दिखता है जैसा उसके कार्ड और चैट में: वही आकार और रंग, वही चेहरे और हरकतें'
    }
  },
  {
    id: '2026-11-22-desinstalar-kywai',
    fecha: '2026-11-22',
    tipo: 'destacado',
    titulo: {
      es: 'Desinstalar kywai, dejando tus datos o borrándolo todo',
      en: 'Uninstall kywai, keeping your data or deleting everything',
      pt: 'Desinstalar o kywai, mantendo seus dados ou apagando tudo',
      fr: 'Désinstaller kywai, en gardant vos données ou en supprimant tout',
      zh: '卸载 kywai：保留你的数据或全部删除',
      hi: 'kywai अनइंस्टॉल करें: अपना डेटा रखें या सब कुछ मिटाएँ'
    },
    texto: {
      es: 'En Ajustes › Avanzado eliges quitar solo el programa (tus chats y ajustes se quedan por si vuelves) o quitarlo y borrar todos tus datos de este equipo. En Windows, el desinstalador de «Aplicaciones» te pregunta lo mismo.',
      en: 'In Settings › Advanced you choose to remove only the app (your chats and settings stay in case you come back) or remove it and delete all your data from this computer. On Windows, the uninstaller in “Apps” asks the same.',
      pt: 'Em Configurações › Avançado você escolhe remover só o programa (seus chats e configurações ficam caso volte) ou removê-lo e apagar todos os seus dados deste computador. No Windows, o desinstalador de «Aplicativos» pergunta o mesmo.',
      fr: 'Dans Réglages › Avancé, vous choisissez de retirer seulement l’application (vos discussions et réglages restent au cas où vous reviendriez) ou de la retirer et de supprimer toutes vos données de cet ordinateur. Sous Windows, le programme de désinstallation des « Applications » pose la même question.',
      zh: '在“设置 › 高级”中，你可以选择只移除程序（聊天和设置会保留，方便以后回来），或移除程序并删除此电脑上的所有数据。在 Windows 上，“应用”里的卸载程序也会这样问你。',
      hi: 'सेटिंग्स › उन्नत में आप चुनते हैं कि सिर्फ़ प्रोग्राम हटाना है (लौटने के लिए आपकी चैट और सेटिंग्स रहेंगी) या उसे हटाकर इस कंप्यूटर से अपना सारा डेटा मिटाना है। Windows पर «ऐप्स» का अनइंस्टॉलर भी यही पूछता है।'
    },
    abrir: 'ajustes:advanced',
    solo: 'equipo'
  },
  {
    id: '2026-11-22-actualizar-servidor-con-muchos-cambios',
    fecha: '2026-11-22',
    tipo: 'arreglo',
    titulo: {
      es: '«Actualizar y reiniciar» ya funciona aunque haya cientos de cambios, y cuenta bien cuántos hay',
      en: '«Update and restart» now works even with hundreds of changes, and counts them correctly',
      pt: '«Atualizar e reiniciar» agora funciona mesmo com centenas de alterações e conta-as corretamente',
      fr: '« Mettre à jour et redémarrer » fonctionne même avec des centaines de changements et les compte correctement',
      zh: '即使有数百项更改，“更新并重启”也能正常工作，并正确显示更改数量',
      hi: '«अपडेट करें और फिर से शुरू करें» अब सैकड़ों बदलावों के साथ भी काम करता है और उन्हें सही गिनता है'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-22-mas-ordenes-que-lanza-el-coordinador',
    fecha: '2026-11-22',
    tipo: 'destacado',
    titulo: {
      es: 'Más órdenes que quien coordina lanza por ti',
      en: 'More commands the coordinator runs for you',
      pt: 'Mais comandos que quem coordena lança por você',
      fr: 'Plus de commandes que le coordinateur lance pour vous',
      zh: '协调者替你运行的指令更多了',
      hi: 'समन्वयक आपके लिए और भी आदेश चलाता है'
    },
    texto: {
      es: 'Ahora también basta con pedirlo con tus palabras para doblar un vídeo a otro idioma, editar o recortar la grabación que adjuntas, un diseño, un sprite, una mascota, una pieza 3D, la ficha de tu cliente ideal o una auditoría de seguridad: sale en el chat como «Orden lanzada por…». Si falta algo (el vídeo, el idioma), te lo pide en vez de lanzarla a medias.',
      en: 'Now you can also just ask in your own words to dub a video into another language, edit or trim the recording you attach, or get a design, a sprite, a mascot, a 3D part, your ideal customer profile or a security audit: it shows up in the chat as “Command run by…”. If something is missing (the video, the language), it asks you for it instead of running it half done.',
      pt: 'Agora também basta pedir com as suas palavras para dublar um vídeo em outro idioma, editar ou recortar a gravação que você anexa, ou ter um design, um sprite, um mascote, uma peça 3D, a ficha do seu cliente ideal ou uma auditoria de segurança: aparece no chat como «Comando lançado por…». Se faltar algo (o vídeo, o idioma), ele pede a você em vez de lançá-lo pela metade.',
      fr: 'Il suffit maintenant aussi de le demander avec vos mots pour doubler une vidéo dans une autre langue, monter ou découper l’enregistrement que vous joignez, ou obtenir un design, un sprite, une mascotte, une pièce 3D, la fiche de votre client idéal ou un audit de sécurité : elle apparaît dans le chat comme « Commande lancée par… ». S’il manque quelque chose (la vidéo, la langue), il vous le demande au lieu de la lancer à moitié.',
      zh: '现在，把视频配音成另一种语言、剪辑或截取你附上的录像，或者要一个设计、像素精灵、吉祥物、3D 零件、你的理想客户档案或一次安全审计，也只要用你自己的话说出来就行：它会在聊天里显示为“由……运行的指令”。如果缺了什么（视频、语言），它会先问你，而不是只运行一半。',
      hi: 'अब किसी वीडियो को दूसरी भाषा में डब करना, आपकी संलग्न रिकॉर्डिंग को संपादित करना या उसकी क्लिप बनाना, या कोई डिज़ाइन, स्प्राइट, शुभंकर, 3D पुर्ज़ा, आपके आदर्श ग्राहक का प्रोफ़ाइल या सुरक्षा ऑडिट माँगना भी बस अपने शब्दों में कहना काफ़ी है: चैट में यह “… द्वारा चलाया गया आदेश” के रूप में दिखता है। अगर कुछ कमी हो (वीडियो, भाषा), तो वह उसे आधा चलाने के बजाय आपसे पूछ लेता है।'
    }
  },
  {
    id: '2026-11-21-preguntas-e-imagenes-comprobadas',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'Si quien coordina te dice «elige abajo» y su pregunta no traía opciones, te promete seis imágenes cuando salen cuatro por respuesta, o quiere añadir algo a una tarea sin decir qué, kywai ya no lo deja pasar en silencio: se lo devuelve para que lo corrija y, si insiste, su mensaje te dice qué no ha salido',
      en: 'If the coordinator tells you “choose below” and its question had no options, promises six images when four come out per reply, or wants to add something to a task without saying what, kywai no longer lets it pass silently: it sends it back to be corrected and, if the coordinator insists, the message tells you what did not come out',
      pt: 'Se quem coordena diz «escolha abaixo» e a pergunta não trazia opções, promete seis imagens quando saem quatro por resposta, ou quer adicionar algo a uma tarefa sem dizer o quê, o kywai já não deixa passar em silêncio: devolve para ser corrigido e, se insistir, a mensagem diz o que não saiu',
      fr: 'Si le coordinateur vous dit « choisissez ci-dessous » alors que sa question n’avait pas d’options, promet six images quand il en sort quatre par réponse, ou veut ajouter quelque chose à une tâche sans dire quoi, kywai ne le laisse plus passer en silence : il le lui renvoie pour correction et, s’il insiste, son message vous dit ce qui n’est pas sorti',
      zh: '如果协调者说“请在下面选择”，但它的问题没有带选项；或者承诺画六张图，而每次回复只出四张；又或者想给某个任务补充内容却没说补充什么，kywai 不会再让它悄悄溜过：先退回让它改正，如果它仍然坚持，消息里会告诉你哪些没有出来',
      hi: 'अगर समन्वयक कहता है “नीचे चुनिए” और उसके सवाल में विकल्प ही नहीं थे, छह चित्रों का वादा करता है जबकि एक जवाब में चार ही बनते हैं, या किसी काम में कुछ जोड़ना चाहता है पर यह नहीं बताता कि क्या, तो kywai अब इसे चुपचाप नहीं जाने देता: वह इसे सुधारने के लिए वापस भेजता है और, अगर समन्वयक फिर भी वही कहे, तो उसका संदेश बताता है कि क्या नहीं हुआ'
    }
  },
  {
    id: '2026-11-21-ordenes-que-lanza-el-coordinador',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Pídelo con tus palabras: quien coordina lanza la orden por ti',
      en: 'Ask in your own words: the coordinator runs the command for you',
      pt: 'Peça com as suas palavras: quem coordena lança o comando por você',
      fr: 'Demandez avec vos mots : le coordinateur lance la commande pour vous',
      zh: '用你自己的话说：协调者替你运行指令',
      hi: 'अपने शब्दों में कहिए: समन्वयक आपके लिए आदेश चला देता है'
    },
    texto: {
      es: 'Si pides una portada para tu vídeo, una demo de tu web, una presentación o un radar de temas, ya no te dice «escribe /miniatura»: la lanza él y la ves en el chat como «Orden lanzada por…». kywai comprueba antes que la orden existe y está completa. Publicar en redes, las rutinas y las claves siguen siendo cosa tuya.',
      en: 'If you ask for a cover for your video, a demo of your website, a presentation or a topic radar, it no longer says “type /miniatura”: it runs the command itself and you see it in the chat as “Command run by…”. kywai first checks that the command exists and is complete. Posting to social networks, routines and keys are still up to you.',
      pt: 'Se você pedir uma capa para o seu vídeo, uma demo do seu site, uma apresentação ou um radar de temas, ele já não diz «escreva /miniatura»: ele mesmo lança o comando e você o vê no chat como «Comando lançado por…». O kywai verifica antes que o comando existe e está completo. Publicar nas redes, as rotinas e as chaves continuam sendo com você.',
      fr: 'Si vous demandez une couverture pour votre vidéo, une démo de votre site, une présentation ou un radar de sujets, il ne vous dit plus « écrivez /miniatura » : il lance la commande lui-même et vous la voyez dans le chat comme « Commande lancée par… ». kywai vérifie d’abord que la commande existe et qu’elle est complète. Publier sur les réseaux, les routines et les clés restent entre vos mains.',
      zh: '如果你想要视频封面、网站演示、演示文稿或话题雷达，它不会再说“请输入 /miniatura”：它会自己运行这条指令，你会在聊天里看到“由……运行的指令”。kywai 会先核对指令确实存在而且写得完整。发布到社交平台、例行任务和密钥仍然由你自己决定。',
      hi: 'अगर आप अपने वीडियो के लिए कवर, अपनी वेबसाइट का डेमो, कोई प्रेज़ेंटेशन या विषयों का रडार माँगते हैं, तो अब वह “/miniatura लिखिए” नहीं कहता: वह आदेश ख़ुद चला देता है और आप उसे चैट में “… द्वारा चलाया गया आदेश” के रूप में देखते हैं। kywai पहले जाँचता है कि आदेश मौजूद है और पूरा है। सोशल नेटवर्क पर पोस्ट करना, रूटीन और कुंजियाँ अब भी आपके हाथ में हैं।'
    }
  },
  {
    id: '2026-11-21-acciones-del-coordinador',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'Cuando quien coordina te dice «ya está en marcha el vídeo», «te lo programo», «se lo paso a quien lleva la tarea» o «te lo adjunto», kywai comprueba antes de enseñártelo que eso se puede hacer de verdad. Si no, se lo devuelve para que lo corrija y, si insiste, su mensaje sale con un aviso claro de lo que no se ha hecho: ya no te quedas esperando algo que nunca empezó',
      en: 'When the coordinator tells you “the video is on its way”, “I’ll schedule it”, “I’ll pass it to whoever has the task” or “here it is, attached”, kywai checks that it can really be done before showing it to you. If not, it sends it back to be corrected and, if the coordinator insists, the message comes with a clear notice of what was not done: you are no longer left waiting for something that never started',
      pt: 'Quando quem coordena te diz «o vídeo já está em andamento», «vou agendar», «passo a quem está com a tarefa» ou «segue em anexo», o kywai verifica, antes de te mostrar, que isso pode mesmo ser feito. Se não puder, devolve para ser corrigido e, se insistir, a mensagem sai com um aviso claro do que não foi feito: já não ficas à espera de algo que nunca começou',
      fr: "Quand le coordinateur vous dit « la vidéo est en cours », « je le programme », « je le transmets à celui qui a la tâche » ou « je vous le joins », kywai vérifie, avant de vous l'afficher, que cela peut vraiment se faire. Sinon, il le lui renvoie pour correction et, s'il insiste, son message arrive avec un avis clair de ce qui n'a pas été fait : vous n'attendez plus quelque chose qui n'a jamais commencé",
      zh: '当协调者告诉你“视频已经在做了”“我来安排定时”“我转给负责这个任务的人”或“已附上”时，kywai 会在显示给你之前先核对这件事是否真的能做。如果不能，就退回让它改正；如果它仍然坚持，消息会附上一条清楚的提示，说明哪些没有执行：你不会再白等一件从未开始的事',
      hi: 'जब समन्वयक आपसे कहता है “वीडियो बन रहा है”, “मैं इसे शेड्यूल कर देता हूँ”, “जिसके पास यह काम है उसे दे देता हूँ” या “इसे संलग्न कर रहा हूँ”, तो kywai आपको दिखाने से पहले जाँचता है कि यह सचमुच हो सकता है। अगर नहीं, तो वह इसे सुधारने के लिए वापस भेजता है और, अगर समन्वयक फिर भी वही कहे, तो उसके संदेश के साथ साफ़ सूचना आती है कि क्या नहीं हुआ: अब आप उस चीज़ का इंतज़ार नहीं करते जो कभी शुरू ही नहीं हुई'
    }
  },
  {
    id: '2026-11-21-subtitulos-mac-homebrew',
    fecha: '2026-11-21',
    tipo: 'arreglo',
    titulo: {
      es: 'En Mac, los subtítulos de «/editar» y los títulos de «/recortes» vuelven a salir aunque tu ffmpeg sea el de Homebrew, que dejó de poder quemarlos: kywai instala el suyo solo, sin tocar el tuyo, la primera vez que hace falta',
      en: 'On Mac, “/editar” subtitles and “/recortes” titles show up again even if your ffmpeg is the Homebrew one, which can no longer burn them in: kywai installs its own, without touching yours, the first time it is needed',
      pt: 'No Mac, as legendas de «/editar» e os títulos de «/recortes» voltam a aparecer mesmo que o seu ffmpeg seja o do Homebrew, que deixou de conseguir gravá-los: o kywai instala o seu sozinho, sem tocar no seu, na primeira vez que for preciso',
      fr: 'Sur Mac, les sous-titres de « /editar » et les titres de « /recortes » réapparaissent même si votre ffmpeg est celui de Homebrew, qui ne peut plus les incruster : kywai installe le sien tout seul, sans toucher au vôtre, la première fois que c’est nécessaire',
      zh: '在 Mac 上，即使你用的是 Homebrew 的 ffmpeg（它已无法烧录字幕），“/editar”的字幕和“/recortes”的标题也会重新出现：kywai 会在第一次需要时自动安装自己的版本，不会改动你的',
      hi: 'Mac पर, «/editar» के सबटाइटल और «/recortes» के शीर्षक फिर से दिखते हैं, भले ही आपका ffmpeg Homebrew वाला हो, जो अब उन्हें जोड़ नहीं पाता: kywai पहली बार ज़रूरत पड़ने पर अपना ffmpeg ख़ुद इंस्टॉल कर लेता है, आपके वाले को छुए बिना'
    }
  },
  {
    id: '2026-11-21-fotos-pantalla-retina',
    fecha: '2026-11-21',
    tipo: 'arreglo',
    titulo: {
      es: 'En un Mac con pantalla Retina (o en Windows con la pantalla ampliada), las portadas de «/miniatura» ya salen a su tamaño y no al doble, y los vídeos de «/demo» encuadran la parte de la web que toca: antes las fotos salían con más píxeles de la cuenta y los planos se descuadraban',
      en: 'On a Mac with a Retina display (or on Windows with display scaling), “/miniatura” covers now come out at their real size instead of double, and “/demo” videos frame the right part of the website: before, captures had too many pixels and the shots were off',
      pt: 'Num Mac com ecrã Retina (ou no Windows com o ecrã ampliado), as capas de «/miniatura» já saem no tamanho certo e não no dobro, e os vídeos de «/demo» enquadram a parte certa do site: antes as fotos saíam com píxeis a mais e os planos ficavam desalinhados',
      fr: "Sur un Mac à écran Retina (ou sous Windows avec l'affichage agrandi), les couvertures de « /miniatura » sortent maintenant à leur taille et non au double, et les vidéos de « /demo » cadrent la bonne partie du site : avant, les captures avaient trop de pixels et les plans étaient décalés",
      zh: '在配备 Retina 显示屏的 Mac 上（或在开启显示缩放的 Windows 上），“/miniatura”的封面现在按正确尺寸生成，不再是两倍大小，“/demo”视频也能对准网站的正确部分：以前截图的像素过多，镜头会错位',
      hi: 'Retina डिस्प्ले वाले Mac पर (या डिस्प्ले स्केलिंग वाले Windows पर), «/miniatura» के कवर अब अपने सही आकार में बनते हैं, दोगुने नहीं, और «/demo» के वीडियो वेबसाइट का सही हिस्सा दिखाते हैं: पहले स्क्रीनशॉट में ज़रूरत से ज़्यादा पिक्सेल आते थे और शॉट अपनी जगह से हट जाते थे'
    }
  },
  {
    id: '2026-11-21-probar-el-estudio',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'Nuevo botón «Probar el estudio» en Ajustes → Avanzado → Pruebas: kywai hace de verdad una edición con subtítulos, un recorte, unas portadas y la demo de una web de muestra en tu equipo y te dice si cada cosa funciona, sin usar ningún agente ni gastar nada',
      en: 'New “Test the studio” button in Settings → Advanced → Tests: kywai really makes an edit with subtitles, a clip, some covers and the demo of a sample website on your computer and tells you whether each one works, using no agent and spending nothing',
      pt: 'Novo botão «Testar o estúdio» em Configurações → Avançado → Testes: o kywai faz mesmo uma edição com legendas, um recorte, umas capas e a demo de um site de amostra no teu computador e diz-te se cada coisa funciona, sem usar nenhum agente nem gastar nada',
      fr: "Nouveau bouton « Tester le studio » dans Réglages → Avancé → Tests : kywai réalise pour de vrai un montage avec sous-titres, un extrait, des couvertures et la démo d'un site d'exemple sur ton ordinateur et te dit si chaque élément fonctionne, sans utiliser d'agent ni rien dépenser",
      zh: '设置 → 高级 → 测试中新增“测试工作室”按钮：kywai 会在你的电脑上真正完成一次带字幕的剪辑、一个片段、几张封面和一个示例网站的演示，并告诉你每一项是否正常，不使用任何智能体，也不产生任何费用',
      hi: 'सेटिंग्स → उन्नत → परीक्षण में नया «स्टूडियो की जाँच करें» बटन: kywai आपके कंप्यूटर पर सचमुच सबटाइटल वाला एक संपादन, एक क्लिप, कुछ कवर और एक नमूना वेबसाइट का डेमो बनाता है और बताता है कि हर चीज़ काम कर रही है या नहीं, बिना कोई एजेंट इस्तेमाल किए और बिना कुछ खर्च किए'
    }
  },
  {
    id: '2026-11-21-strata-local',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'Si tienes Strata encendido, kywai lo encuentra solo y lo puedes usar como motor local',
      en: 'If Strata is running, kywai finds it by itself and you can use it as a local engine',
      pt: 'Se tiveres o Strata ligado, o kywai encontra-o sozinho e podes usá-lo como motor local',
      fr: 'Si Strata est lancé, kywai le trouve tout seul et tu peux l\'utiliser comme moteur local',
      zh: '如果 Strata 正在运行，kywai 会自动找到它，你可以把它当作本地引擎使用',
      hi: 'अगर Strata चालू है, तो kywai उसे खुद ढूँढ लेता है और आप उसे लोकल इंजन की तरह इस्तेमाल कर सकते हैं'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-21-imprimir3d',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'De una foto a una pieza para tu impresora 3D: /imprimir3d',
      en: 'From a photo to a part for your 3D printer: /imprimir3d',
      pt: 'De uma foto a uma peça para a tua impressora 3D: /imprimir3d',
      fr: "D'une photo à une pièce pour ton imprimante 3D : /imprimir3d",
      zh: '从照片到 3D 打印零件：/imprimir3d',
      hi: 'फ़ोटो से आपके 3D प्रिंटर के लिए पुर्ज़ा: /imprimir3d'
    },
    texto: {
      es: 'Adjunta una foto o descríbela («/imprimir3d soporte para el móvil 80 mm») y un agente la diseña en CAD con medidas exactas: STL y 3MF para el laminador, vista previa y cómo imprimirla.',
      en: 'Attach a photo or describe it (“/imprimir3d 80 mm phone stand”) and an agent designs it in CAD with exact measurements: STL and 3MF for the slicer, a preview and how to print it.',
      pt: 'Anexa uma foto ou descreve-a («/imprimir3d suporte para telemóvel 80 mm») e um agente desenha-a em CAD com medidas exatas: STL e 3MF para o laminador, pré-visualização e como imprimi-la.',
      fr: "Joins une photo ou décris-la (« /imprimir3d support de téléphone 80 mm ») et un agent la conçoit en CAO aux cotes exactes : STL et 3MF pour le trancheur, aperçu et comment l'imprimer.",
      zh: '附上照片或描述（“/imprimir3d 80 mm 手机支架”），代理会用 CAD 按精确尺寸设计：供切片软件使用的 STL 和 3MF、预览图以及打印方法。',
      hi: 'फ़ोटो संलग्न करें या बताइए («/imprimir3d 80 mm फ़ोन स्टैंड») और एक एजेंट इसे सटीक माप के साथ CAD में डिज़ाइन करता है: स्लाइसर के लिए STL और 3MF, पूर्वावलोकन और प्रिंट करने का तरीका।'
    }
  },
  {
    id: '2026-11-21-equipos-listos',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Equipos listos para usar: legal, mercado y producto',
      en: 'Ready-made teams: legal, market and product',
      pt: 'Equipas prontas a usar: jurídica, mercado e produto',
      fr: 'Des équipes prêtes à l\'emploi : juridique, marché et produit',
      zh: '现成团队：法务、市场和产品',
      hi: 'तैयार टीमें: कानूनी, बाज़ार और प्रोडक्ट'
    },
    texto: {
      es: 'Tres botones nuevos encima del chat reparten tu petición en papeles, cada uno con un agente: «/equipo-legal» revisa un contrato con tabla de riesgos, «/equipo-mercado» estudia la competencia y «/equipo-producto» convierte una idea en un plan.',
      en: 'Three new buttons above the chat split your request into roles, each with an agent: “/legal-team” reviews a contract with a risk table, “/market-team” studies the competition and “/product-team” turns an idea into a plan.',
      pt: 'Três botões novos por cima do chat repartem o teu pedido em papéis, cada um com um agente: «/equipa-juridica» revê um contrato com tabela de riscos, «/equipa-mercado» estuda a concorrência e «/equipa-produto» transforma uma ideia num plano.',
      fr: "Trois nouveaux boutons au-dessus du chat répartissent ta demande en rôles, chacun avec un agent : « /equipe-juridique » examine un contrat avec un tableau des risques, « /equipe-marche » étudie la concurrence et « /equipe-produit » transforme une idée en plan.",
      zh: '聊天上方新增三个按钮，把你的请求拆成不同角色，各由一个代理负责：“/legal-team”带风险表审阅合同，“/market-team”研究竞争对手，“/product-team”把想法变成计划。',
      hi: 'चैट के ऊपर तीन नए बटन आपके अनुरोध को भूमिकाओं में बाँटते हैं, हर एक एजेंट के साथ: «/legal-team» जोखिम तालिका के साथ अनुबंध की समीक्षा करता है, «/market-team» प्रतिस्पर्धा का अध्ययन करता है और «/product-team» विचार को योजना में बदलता है।'
    }
  },
  {
    id: '2026-11-21-sonido',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Efectos de sonido con una frase: /sonido',
      en: 'Sound effects from one sentence: /sonido',
      pt: 'Efeitos sonoros com uma frase: /sonido',
      fr: 'Des effets sonores en une phrase : /sonido',
      zh: '一句话生成音效：/sonido',
      hi: 'एक वाक्य से साउंड इफ़ेक्ट: /sonido'
    },
    texto: {
      es: 'Escribe «/sonido puerta vieja que cruje» o «/sonido 10 s bucle lluvia» y kywai te deja el MP3 en el chat para escucharlo. Usa tu clave de ElevenLabs del Estudio de vídeo.',
      en: 'Type “/sonido creaking old door” or “/sonido 10 s loop rain” and kywai drops the MP3 in the chat to play. It uses your ElevenLabs key from the Video studio.',
      pt: 'Escreve «/sonido porta velha que range» ou «/sonido 10 s loop chuva» e o kywai deixa o MP3 no chat para ouvir. Usa a tua chave da ElevenLabs do Estúdio de vídeo.',
      fr: "Écris « /sonido vieille porte qui grince » ou « /sonido 10 s boucle pluie » et kywai dépose le MP3 dans le chat. Il utilise ta clé ElevenLabs du Studio vidéo.",
      zh: '输入“/sonido 吱呀作响的旧门”或“/sonido 10 s 循环 雨声”，kywai 会把 MP3 放到聊天里供你试听。使用视频工作室中的 ElevenLabs 密钥。',
      hi: '«/sonido चरमराता पुराना दरवाज़ा» या «/sonido 10 s लूप बारिश» लिखें और kywai MP3 चैट में सुनने के लिए दे देता है। यह वीडियो स्टूडियो की आपकी ElevenLabs कुंजी इस्तेमाल करता है।'
    },
    abrir: 'ajustes:media'
  },
  {
    id: '2026-11-21-rueda-de-color',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Rueda de color para toda la app',
      en: 'A colour wheel for the whole app',
      pt: 'Roda de cores para toda a app',
      fr: "Une roue de couleurs pour toute l'app",
      zh: '整个应用的色轮',
      hi: 'पूरी ऐप के लिए रंगों का पहिया'
    },
    texto: {
      es: 'En Ajustes → General → Apariencia, arrastra el punto por la rueda y los botones, enlaces y selecciones de kywai cambian de color al momento, con cualquier tema. «El del tema» lo deja como estaba.',
      en: 'In Settings → General → Appearance, drag the dot around the wheel and kywai\'s buttons, links and selections change colour instantly, with any theme. «The theme\'s» puts it back.',
      pt: 'Em Ajustes → Geral → Aparência, arrasta o ponto pela roda e os botões, ligações e seleções do kywai mudam de cor na hora, com qualquer tema. «A do tema» deixa como estava.',
      fr: "Dans Réglages → Général → Apparence, fais glisser le point sur la roue : boutons, liens et sélections de kywai changent de couleur aussitôt, avec n'importe quel thème. « Celle du thème » remet comme avant.",
      zh: '在 设置 → 通用 → 外观 中拖动色轮上的圆点，kywai 的按钮、链接和选中项会立即换色，适用于任何主题。「使用主题的」可恢复原样。',
      hi: 'सेटिंग्स → सामान्य → रूप में पहिये पर बिंदु खींचें और kywai के बटन, लिंक और चयन किसी भी थीम के साथ तुरंत रंग बदलते हैं। «थीम वाला» पहले जैसा कर देता है।'
    },
    abrir: 'ajustes:general'
  },
  {
    id: '2026-11-21-formas-animadas',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Formas animadas para tus agentes',
      en: 'Animated shapes for your agents',
      pt: 'Formas animadas para os teus agentes',
      fr: 'Des formes animées pour tes agents',
      zh: '为你的代理加上动画形状',
      hi: 'आपके एजेंटों के लिए एनिमेटेड आकार'
    },
    texto: {
      es: 'Nuevo aspecto «Formas animadas»: cada agente es una gota, un osito, una nube, un gato… con su color, y todos parpadean, piensan, trabajan, celebran o se duermen según lo que hacen. Elige la forma de cada uno en su ficha (gratis y al instante) o trae tu propio personaje de Avatar Lab.',
      en: 'New «Animated shapes» look: each agent is a drop, a teddy, a cloud, a cat… in its colour, and they all blink, think, work, celebrate or fall asleep with what they are doing. Pick each one\'s shape on its card (free and instant) or bring your own character from Avatar Lab.',
      pt: 'Novo aspeto «Formas animadas»: cada agente é uma gota, um ursinho, uma nuvem, um gato… com a sua cor, e todos piscam, pensam, trabalham, celebram ou adormecem conforme o que fazem. Escolhe a forma de cada um na sua ficha (grátis e na hora) ou traz a tua própria personagem do Avatar Lab.',
      fr: 'Nouvelle apparence « Formes animées » : chaque agent est une goutte, un nounours, un nuage, un chat… à sa couleur, et tous clignent des yeux, réfléchissent, travaillent, fêtent ou s\'endorment selon ce qu\'ils font. Choisis la forme de chacun dans sa fiche (gratuit et instantané) ou importe ton propre personnage d\'Avatar Lab.',
      zh: '新外观「动画形状」：每个代理都是一滴水、一只小熊、一朵云、一只猫……带着自己的颜色，并会根据正在做的事眨眼、思考、工作、庆祝或睡觉。在每个代理的卡片中选择形状（免费、立即生效），也可以导入你在 Avatar Lab 设计的角色。',
      hi: 'नया «एनिमेटेड आकार» रूप: हर एजेंट एक बूँद, टेडी, बादल, बिल्ली… अपने रंग में है, और सब अपने काम के हिसाब से पलक झपकाते, सोचते, काम करते, जश्न मनाते या सो जाते हैं। हर एक का आकार उसके कार्ड में चुनें (मुफ़्त और तुरंत) या Avatar Lab से अपना कैरेक्टर लाएँ।'
    },
    abrir: 'ajustes:agents'
  },
  {
    id: "2026-11-21-tomar-el-control",
    fecha: "2026-11-21",
    tipo: "destacado",
    titulo: {
      es: "Mira al agente en el navegador y toma el control cuando quieras",
      en: "Watch the agent in the browser and take control whenever you want",
      pt: "Vê o agente no navegador e assume o controlo quando quiseres",
      fr: "Regarde l'agent dans le navigateur et prends le contrôle quand tu veux",
      zh: "在浏览器中观看智能体，随时接管控制",
      hi: "ब्राउज़र में एजेंट को देखें और जब चाहें नियंत्रण लें"
    },
    texto: {
      es: "En el navegador de kywai, cada clic o texto del agente sale como un punto de su color con su nombre, sin mover tu ratón. Pulsa «Tomar el control» (o simplemente haz clic en la página) y el agente espera hasta que se lo devuelvas.",
      en: "In the kywai browser, every click or text from the agent shows up as a dot in its color with its name, without moving your mouse. Press “Take control” (or just click on the page) and the agent waits until you give it back.",
      pt: "No navegador do kywai, cada clique ou texto do agente aparece como um ponto da sua cor com o seu nome, sem mexer no teu rato. Carrega em «Assumir o controlo» (ou clica simplesmente na página) e o agente espera até lho devolveres.",
      fr: "Dans le navigateur de kywai, chaque clic ou texte de l'agent apparaît comme un point de sa couleur avec son nom, sans bouger ta souris. Appuie sur « Prendre le contrôle » (ou clique simplement dans la page) et l'agent attend que tu le lui rendes.",
      zh: "在 kywai 浏览器中，智能体的每次点击或输入都会显示为带有其名字的彩色圆点，不会移动你的鼠标。点“接管控制”（或直接点击页面），智能体会等你交还控制。",
      hi: "kywai ब्राउज़र में एजेंट का हर क्लिक या लिखा हुआ उसके रंग के बिंदु और नाम के साथ दिखता है, आपका माउस हिलाए बिना। «नियंत्रण लें» दबाएँ (या बस पेज पर क्लिक करें) और एजेंट तब तक रुकता है जब तक आप वापस न दें।"
    }
  },
  {
    id: "2026-11-21-modo-contexto",
    fecha: "2026-11-21",
    tipo: "destacado",
    titulo: {
      es: "Modo contexto: los agentes ya no se ahogan en registros enormes",
      en: "Context mode: agents no longer drown in huge logs",
      pt: "Modo contexto: os agentes já não se afogam em registos enormes",
      fr: "Mode contexte : les agents ne se noient plus dans des journaux énormes",
      zh: "上下文模式：智能体不再被巨大的日志淹没",
      hi: "कॉन्टेक्स्ट मोड: एजेंट अब बड़े लॉग में नहीं डूबते"
    },
    texto: {
      es: "Cuando unas pruebas, una compilación o un archivo sueltan miles de líneas, el agente ya no las lee enteras: kywai le da el principio, el final, los errores y lo que busca. Gasta menos y no olvida lo que le pediste. Viene encendido; se apaga en Ajustes › Agentes.",
      en: "When tests, a build or a file spit out thousands of lines, the agent no longer reads them all: kywai gives it the start, the end, the errors and what it is looking for. It spends less and doesn't forget what you asked. It's on by default; turn it off in Settings › Agents.",
      pt: "Quando testes, uma compilação ou um ficheiro deitam milhares de linhas, o agente já não as lê inteiras: o kywai dá-lhe o início, o fim, os erros e o que procura. Gasta menos e não esquece o que pediste. Vem ligado; desliga-se em Definições › Agentes.",
      fr: "Quand des tests, une compilation ou un fichier crachent des milliers de lignes, l'agent ne les lit plus en entier : kywai lui donne le début, la fin, les erreurs et ce qu'il cherche. Il dépense moins et n'oublie pas ce que tu as demandé. Activé par défaut ; à couper dans Réglages › Agents.",
      zh: "当测试、构建或文件输出成千上万行时，智能体不再全部读取：kywai 只给它开头、结尾、错误和它要找的内容。花费更少，也不会忘记你的要求。默认开启，可在设置 › 智能体中关闭。",
      hi: "जब टेस्ट, बिल्ड या कोई फ़ाइल हज़ारों पंक्तियाँ देती है, तो एजेंट अब सब नहीं पढ़ता: kywai उसे शुरुआत, अंत, त्रुटियाँ और जो वह ढूँढ रहा है वही देता है। कम खर्च होता है और आपका अनुरोध याद रहता है। यह पहले से चालू है; सेटिंग्स › एजेंट में बंद करें।"
    },
    abrir: "ajustes:agents"
  },
  {
    id: "2026-11-21-seguridad-cruzada",
    fecha: "2026-11-21",
    tipo: "destacado",
    titulo: {
      es: "/seguridad: auditoría con dos agentes que se vigilan",
      en: "/seguridad: a security audit where two agents check each other",
      pt: "/seguridad: auditoria com dois agentes que se vigiam",
      fr: "/seguridad : un audit où deux agents se surveillent",
      zh: "/seguridad：两个智能体互相把关的安全审计",
      hi: "/seguridad: दो एजेंट जो एक-दूसरे की जाँच करते हैं"
    },
    texto: {
      es: "Escribe «/seguridad» en el chat: un agente busca fallos de seguridad en tu proyecto y otro de otra familia intenta desmontar cada uno. Recibes los confirmados, los que faltan por validar y los descartados, sin que nadie toque tu código.",
      en: "Type “/seguridad” in the chat: one agent hunts for security flaws in your project and another from a different family tries to disprove each one. You get the confirmed ones, the ones still to validate and the dismissed ones, without anyone touching your code.",
      pt: "Escreve «/seguridad» no chat: um agente procura falhas de segurança no teu projeto e outro de outra família tenta desmontar cada uma. Recebes as confirmadas, as que faltam validar e as descartadas, sem ninguém mexer no teu código.",
      fr: "Tape « /seguridad » dans le chat : un agent cherche les failles de sécurité de ton projet et un autre d'une autre famille essaie de réfuter chacune. Tu reçois les confirmées, celles à valider et les écartées, sans que personne ne touche ton code.",
      zh: "在聊天中输入“/seguridad”：一个智能体查找项目中的安全漏洞，另一个不同家族的智能体逐一尝试推翻。你会得到已确认、待验证和已排除的结果，没有人改动你的代码。",
      hi: "चैट में «/seguridad» लिखें: एक एजेंट आपके प्रोजेक्ट में सुरक्षा खामियाँ ढूँढता है और दूसरे परिवार का एजेंट हर एक को गलत साबित करने की कोशिश करता है। आपको पुष्ट, जाँच बाकी और खारिज खामियाँ मिलती हैं, आपके कोड को कोई नहीं छूता।"
    }
  },
  {
    id: "2026-11-21-ajustar-vidrio",
    fecha: "2026-11-21",
    tipo: "destacado",
    titulo: {
      es: "Ajusta el vidrio líquido a tu gusto",
      en: "Tune the liquid glass to your taste",
      pt: "Ajusta o vidro líquido ao teu gosto",
      fr: "Règle le verre liquide à ton goût",
      zh: "按你的喜好调整液态玻璃",
      hi: "लिक्विड ग्लास को अपनी पसंद से सेट करें"
    },
    texto: {
      es: "Con la Interfaz en Vidrio líquido, Ajustes › General › «Ajustar el vidrio» tiene cinco deslizadores: refracción, arcoíris, escarcha, luz y grosor. El cristal cambia mientras los mueves, y «Restablecer» lo deja como venía.",
      en: "With the Interface set to Liquid glass, Settings › General › “Adjust the glass” has five sliders: refraction, rainbow, frost, light and thickness. The glass changes as you move them, and “Reset” puts it back.",
      pt: "Com a Interface em Vidro líquido, Definições › Geral › «Ajustar o vidro» tem cinco controlos: refração, arco-íris, geada, luz e espessura. O vidro muda enquanto os moves, e «Repor» deixa-o como vinha.",
      fr: "Avec l'Interface en Verre liquide, Réglages › Général › « Régler le verre » propose cinq curseurs : réfraction, arc-en-ciel, givre, lumière et épaisseur. Le verre change pendant que tu les bouges, et « Réinitialiser » le remet comme avant.",
      zh: "界面设为液态玻璃时，设置 › 通用 › “调整玻璃”有五个滑块：折射、彩虹、磨砂、光线和厚度。拖动时玻璃即时变化，“重置”可恢复默认。",
      hi: "इंटरफ़ेस लिक्विड ग्लास पर हो तो सेटिंग्स › सामान्य › «कांच समायोजित करें» में पाँच स्लाइडर हैं: अपवर्तन, इंद्रधनुष, धुंधलापन, रोशनी और मोटाई। स्लाइड करते ही कांच बदलता है, और «रीसेट करें» उसे पहले जैसा कर देता है।"
    },
    abrir: "ajustes:general"
  },
  {
    id: '2026-11-21-openclaw-agente',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'OpenClaw (el antiguo Clawdbot) entra como agente de tu equipo: Hermes le pasa recados, recordatorios, tu correo y tu agenda, y sigue coordinando',
      en: 'OpenClaw (formerly Clawdbot) joins your team as an agent: Hermes hands it errands, reminders, your email and your calendar, and keeps coordinating',
      pt: 'O OpenClaw (antigo Clawdbot) entra como agente da sua equipe: o Hermes passa para ele recados, lembretes, seu e-mail e sua agenda, e continua coordenando',
      fr: 'OpenClaw (anciennement Clawdbot) rejoint votre équipe comme agent : Hermes lui confie les courses, les rappels, vos e-mails et votre agenda, et continue de coordonner',
      zh: 'OpenClaw（原 Clawdbot）作为智能体加入你的团队：Hermes 把跑腿、提醒、邮件和日程交给它，自己继续负责协调',
      hi: 'OpenClaw (पहले Clawdbot) आपकी टीम में एजेंट के रूप में जुड़ता है: Hermes उसे काम-काज, रिमाइंडर, आपका ईमेल और कैलेंडर सौंपता है, और समन्वय करता रहता है'
    }
  },
  {
    id: '2026-11-21-ajustes-al-salir',
    fecha: '2026-11-21',
    tipo: 'arreglo',
    titulo: {
      es: 'En la app de escritorio, lo que cambies justo antes de salir de kywai (la vista 3D o 2D, la escena, el tema, el volumen…) ya se guarda: antes, si salías en ese mismo segundo, al volver a abrir seguía lo de antes',
      en: 'In the desktop app, whatever you change right before quitting kywai (3D or 2D view, scene, theme, volume…) is now saved: before, if you quit within that same second, the old setting was back when you reopened',
      pt: 'Na app de computador, o que mudares mesmo antes de sair do kywai (a vista 3D ou 2D, a cena, o tema, o volume…) já fica guardado: antes, se saísses nesse mesmo segundo, ao voltar a abrir continuava o de antes',
      fr: "Dans l'app de bureau, ce que tu changes juste avant de quitter kywai (la vue 3D ou 2D, la scène, le thème, le volume…) est maintenant enregistré : avant, si tu quittais dans la même seconde, l'ancien réglage revenait à la réouverture",
      zh: '在桌面应用中，退出 kywai 之前刚改的设置（3D 或 2D 视图、场景、主题、音量……）现在会保存下来：以前如果在同一秒内退出，再次打开时还是原来的设置',
      hi: 'डेस्कटॉप ऐप में, kywai बंद करने से ठीक पहले आप जो बदलते हैं (3D या 2D व्यू, दृश्य, थीम, आवाज़…) वह अब सेव हो जाता है: पहले, अगर आप उसी सेकंड में बंद कर देते थे, तो दोबारा खोलने पर पुरानी सेटिंग लौट आती थी'
    }
  },
  {
    id: '2026-11-21-vistas-red-de-seguridad',
    fecha: '2026-11-21',
    tipo: 'arreglo',
    titulo: {
      es: 'Si tu equipo no puede abrir el espacio 3D (o el 3D falla), kywai te lo enseña en 2D y te lo dice, con un botón para volver a probar: antes la ventana entera se quedaba en blanco',
      en: 'If your device cannot open the 3D space (or 3D fails), kywai shows it in 2D and tells you, with a button to try again: before, the whole window went blank',
      pt: 'Se o teu equipamento não consegue abrir o espaço 3D (ou o 3D falha), o kywai mostra-o em 2D e avisa-te, com um botão para tentar outra vez: antes a janela inteira ficava em branco',
      fr: "Si ton appareil ne peut pas ouvrir l'espace 3D (ou si la 3D plante), kywai te le montre en 2D et te le dit, avec un bouton pour réessayer : avant, toute la fenêtre restait blanche",
      zh: '如果你的设备无法打开 3D 空间（或 3D 出错），kywai 会改用 2D 显示并告诉你，还有一个按钮可以重试：以前整个窗口会变成空白',
      hi: 'अगर आपका डिवाइस 3D स्पेस नहीं खोल पाता (या 3D में गड़बड़ी होती है), तो kywai उसे 2D में दिखाता है और आपको बताता है, साथ में दोबारा आज़माने का बटन: पहले पूरी विंडो खाली रह जाती थी'
    }
  },
  {
    id: '2026-11-21-estudio-comprobado',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'El estudio comprueba cada vídeo, recorte, demo, portada e imagen antes de entregártelo (y cada vídeo antes de publicarlo): si salió a medias, te lo dice en vez de un «aquí tienes»',
      en: 'The studio checks every video, clip, demo, cover and image before handing it to you (and every video before publishing it): if it came out incomplete, it tells you instead of saying “here you go”',
      pt: 'O estúdio verifica cada vídeo, recorte, demo, capa e imagem antes de entregar (e cada vídeo antes de publicar): se saiu pela metade, ele avisa em vez de dizer “aqui está”',
      fr: 'Le studio vérifie chaque vidéo, extrait, démo, couverture et image avant de te les remettre (et chaque vidéo avant de la publier) : si le résultat est incomplet, il te le dit au lieu d’un « voilà »',
      zh: '工作室在交付前会检查每个视频、剪辑、演示、封面和图片（发布前也会检查视频）：如果结果不完整，它会如实告诉你，而不是说“给你”',
      hi: 'स्टूडियो हर वीडियो, क्लिप, डेमो, कवर और इमेज को सौंपने से पहले जाँचता है (और हर वीडियो को प्रकाशित करने से पहले): अगर नतीजा अधूरा निकला, तो “यह लीजिए” कहने के बजाय साफ़ बताता है'
    }
  },
  {
    id: '2026-11-21-campana-anuncios',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'Nuevo especialista de anuncios: pide una campaña y te la deja preparada en borrador; gastar siempre lo decides tú',
      en: 'New ads specialist: ask for a campaign and it leaves it ready as a draft; spending is always your call',
      pt: 'Novo especialista em anúncios: peça uma campanha e ela fica pronta em rascunho; gastar é sempre decisão sua',
      fr: 'Nouveau spécialiste des publicités : demande une campagne et elle reste prête en brouillon ; dépenser, c’est toujours toi qui décides',
      zh: '新增广告专家：让它准备一个广告活动，它会以草稿形式备好；是否花钱始终由你决定',
      hi: 'नया विज्ञापन विशेषज्ञ: कैंपेन माँगें और वह ड्राफ़्ट में तैयार मिलेगा; खर्च का फ़ैसला हमेशा आपका'
    }
  },
  {
    id: '2026-11-21-turbo-local',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'Turbo local: con LM Studio y un modelo pequeño de la misma familia, el agente local responde más rápido',
      en: 'Local turbo: with LM Studio and a small model of the same family, the local agent answers faster',
      pt: 'Turbo local: com o LM Studio e um modelo pequeno da mesma família, o agente local responde mais rápido',
      fr: 'Turbo local : avec LM Studio et un petit modèle de la même famille, l’agent local répond plus vite',
      zh: '本地加速：使用 LM Studio 并下载同系列小模型后，本地智能体回答更快',
      hi: 'लोकल टर्बो: LM Studio और उसी परिवार के छोटे मॉडल के साथ लोकल एजेंट तेज़ जवाब देता है'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-21-clips-de-archivo',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Vídeos con clips reales: escribe un tema y cada escena lleva un vídeo de archivo',
      en: 'Videos with real clips: write a topic and every scene gets stock footage',
      pt: 'Vídeos com clipes reais: escreva um tema e cada cena leva um vídeo de arquivo',
      fr: 'Des vidéos avec de vrais clips : écris un sujet et chaque scène reçoit des images d’archive',
      zh: '用真实片段做视频：写下主题，每个场景都会配上素材视频',
      hi: 'असली क्लिप वाले वीडियो: विषय लिखें और हर दृश्य को स्टॉक वीडियो मिलता है'
    },
    texto: {
      es: 'En /video, elige el aspecto «Clips de archivo»: kywai busca en el banco gratuito de Pexels un clip que encaja con cada escena y lo monta con la voz, los subtítulos y la música. Sin tarjeta gráfica y sin gastar créditos de imágenes; solo pide una clave gratis de Pexels.',
      en: 'In /video, pick the “Stock footage” look: kywai finds a matching clip for each scene in Pexels’ free library and edits it with the voice, subtitles and music. No graphics card and no image credits; it only needs a free Pexels key.',
      pt: 'Em /video, escolha o aspeto «Clipes de arquivo»: o kywai procura no banco gratuito da Pexels um clipe que combine com cada cena e monta-o com a voz, as legendas e a música. Sem placa gráfica e sem gastar créditos de imagens; só pede uma chave grátis da Pexels.',
      fr: 'Dans /video, choisis l’aspect « Images d’archive » : kywai cherche dans la banque gratuite de Pexels un clip adapté à chaque scène et le monte avec la voix, les sous-titres et la musique. Sans carte graphique ni crédits d’images ; il faut juste une clé Pexels gratuite.',
      zh: '在 /video 中选择“素材片段”外观：kywai 会从 Pexels 免费素材库为每个场景找到合适的片段，并配上旁白、字幕和音乐剪辑好。无需显卡，也不消耗图片额度；只需一个免费的 Pexels 密钥。',
      hi: '/video में «स्टॉक क्लिप» लुक चुनें: kywai Pexels की मुफ़्त लाइब्रेरी से हर दृश्य के लिए मेल खाता क्लिप ढूँढता है और उसे आवाज़, सबटाइटल और संगीत के साथ जोड़ता है। ग्राफ़िक्स कार्ड नहीं चाहिए और तस्वीरों के क्रेडिट खर्च नहीं होते; बस एक मुफ़्त Pexels कुंजी चाहिए।'
    },
    abrir: 'ajustes:media'
  },
  {
    id: '2026-11-21-consejo-tareas-dificiles',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Las tareas difíciles empiezan con el consejo de otro agente',
      en: 'Hard tasks now start with advice from another agent',
      pt: 'As tarefas difíceis começam com o conselho de outro agente',
      fr: 'Les tâches difficiles commencent avec le conseil d’un autre agent',
      zh: '困难任务开始前会先听取另一个智能体的建议',
      hi: 'कठिन काम अब दूसरे एजेंट की सलाह से शुरू होते हैं'
    },
    texto: {
      es: 'Antes de lanzar una tarea difícil, kywai pregunta a otro agente cómo enfocarla y qué comprobar, sin esperar a que el agente se acuerde. Y con el nuevo «Modo ahorro», el modelo habitual hace el trabajo y el potente solo aconseja: casi la misma calidad por bastante menos.',
      en: 'Before a hard task starts, kywai asks another agent how to approach it and what to check, without waiting for the agent to remember. And with the new “Saver mode”, the usual model does the work and the strong one only advises: almost the same quality for much less.',
      pt: 'Antes de lançar uma tarefa difícil, o kywai pergunta a outro agente como abordá-la e o que verificar, sem esperar que o agente se lembre. E com o novo «Modo economia», o modelo habitual faz o trabalho e o potente só aconselha: quase a mesma qualidade por bem menos.',
      fr: 'Avant de lancer une tâche difficile, kywai demande à un autre agent comment l’aborder et quoi vérifier, sans attendre que l’agent y pense. Et avec le nouveau « Mode économie », le modèle habituel fait le travail et le puissant ne fait que conseiller : presque la même qualité pour bien moins cher.',
      zh: '困难任务开始前，kywai 会主动问另一个智能体如何着手、要检查什么，而不是等智能体自己想起来。新的“省钱模式”让常用模型干活、强模型只提建议：质量几乎相同，花费少得多。',
      hi: 'कठिन काम शुरू होने से पहले kywai दूसरे एजेंट से पूछता है कि उसे कैसे करें और क्या जाँचें, एजेंट के याद करने का इंतज़ार किए बिना। नए «बचत मोड» में सामान्य मॉडल काम करता है और शक्तिशाली मॉडल सिर्फ़ सलाह देता है: लगभग वही गुणवत्ता, काफ़ी कम खर्च।'
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-21-omniroute-un-clic',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'OmniRoute para Hermes con un clic, y se enciende solo',
      en: 'OmniRoute for Hermes in one click, and it turns on by itself',
      pt: 'OmniRoute para o Hermes com um clique, e liga-se sozinho',
      fr: 'OmniRoute pour Hermes en un clic, et il s’allume tout seul',
      zh: '一键为 Hermes 准备 OmniRoute，并且会自动开启',
      hi: 'Hermes के लिए एक क्लिक में OmniRoute, और यह अपने आप चालू होता है'
    },
    texto: {
      es: '«Instalar y preparar OmniRoute» lo instala, le pone una contraseña segura y lo enciende; conectas un proveedor en su panel y kywai deja Hermes listo. Se enciende al abrir kywai y se apaga al cerrarlo. Con kywai cloud, la app de tu equipo lo presta a la nube.',
      en: '“Install and set up OmniRoute” installs it, gives it a secure password and turns it on; you connect a provider in its panel and kywai gets Hermes ready. It turns on when you open kywai and off when you close it. With kywai cloud, the app on your computer lends it to the cloud.',
      pt: '«Instalar e preparar o OmniRoute» instala-o, coloca uma senha segura e liga-o; você conecta um provedor no painel e o kywai deixa o Hermes pronto. Liga-se ao abrir o kywai e desliga-se ao fechar. Com o kywai cloud, a app do seu computador empresta-o à nuvem.',
      fr: '« Installer et préparer OmniRoute » l’installe, lui met un mot de passe sûr et l’allume ; tu connectes un fournisseur dans son panneau et kywai prépare Hermes. Il s’allume à l’ouverture de kywai et s’éteint à sa fermeture. Avec kywai cloud, l’app de ton ordinateur le prête au cloud.',
      zh: '「安装并准备 OmniRoute」会安装它、设置安全密码并开启；你在它的面板里连接一个提供方，kywai 就会让 Hermes 准备就绪。打开 kywai 时自动开启，关闭时自动关闭。使用 kywai cloud 时，你电脑上的应用会把它出借给云端。',
      hi: '«OmniRoute इंस्टॉल और तैयार करें» इसे इंस्टॉल करता है, सुरक्षित पासवर्ड देता है और चालू करता है; आप इसके पैनल में एक प्रदाता जोड़ते हैं और kywai Hermes को तैयार कर देता है। kywai खोलने पर यह चालू और बंद करने पर बंद होता है। kywai cloud के साथ, आपके कंप्यूटर का ऐप इसे क्लाउड को उधार देता है।'
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-21-hermes-omniroute-nous',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Hermes se conecta con OpenRouter, OmniRoute, tu propia dirección o tu cuenta de Nous',
      en: 'Hermes connects with OpenRouter, OmniRoute, your own address or your Nous account',
      pt: 'O Hermes se conecta com OpenRouter, OmniRoute, seu próprio endereço ou sua conta da Nous',
      fr: 'Hermes se connecte avec OpenRouter, OmniRoute, ta propre adresse ou ton compte Nous',
      zh: 'Hermes 可以连接 OpenRouter、OmniRoute、你自己的地址或你的 Nous 账户',
      hi: 'Hermes अब OpenRouter, OmniRoute, आपके अपने पते या आपके Nous खाते से जुड़ता है'
    },
    texto: {
      es: 'En «Configura Hermes», paso «Conéctalo», elige el proveedor: kywai comprueba la clave, le pone el modelo automático y lo prueba. En kywai cloud también puedes entrar con tu cuenta de Nous Portal.',
      en: 'In “Set up Hermes”, step “Connect it”, choose the provider: kywai checks the key, picks the automatic model and tests it. In kywai cloud you can also sign in with your Nous Portal account.',
      pt: 'Em «Configure o Hermes», passo «Conecte», escolha o provedor: o kywai verifica a chave, escolhe o modelo automático e testa. No kywai cloud também dá para entrar com sua conta do Nous Portal.',
      fr: 'Dans « Configure Hermes », étape « Connecte-le », choisis le fournisseur : kywai vérifie la clé, choisit le modèle automatique et le teste. Dans kywai cloud tu peux aussi te connecter avec ton compte Nous Portal.',
      zh: '在“配置 Hermes”的“连接”步骤中选择提供方：kywai 会检查密钥、选好自动模型并测试。在 kywai cloud 中也可以用你的 Nous Portal 账户登录。',
      hi: '“Hermes सेट करें” के “जोड़ें” चरण में प्रदाता चुनें: kywai कुंजी जाँचता है, अपने आप मॉडल चुनता है और उसकी जाँच करता है। kywai cloud में आप अपने Nous Portal खाते से भी साइन इन कर सकते हैं।'
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-21-canal-estable-beta',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Canal Estable o Beta: tú eliges cuándo te llegan las novedades',
      en: 'Stable or Beta channel: you choose when new features reach you',
      pt: 'Canal Estável ou Beta: você escolhe quando as novidades chegam',
      fr: 'Canal Stable ou Bêta : tu choisis quand les nouveautés t’arrivent',
      zh: '稳定版或 Beta 通道：由你决定何时收到新功能',
      hi: 'स्थिर या बीटा चैनल: नई चीज़ें कब मिलें, यह आप चुनते हैं'
    },
    texto: {
      es: 'En Ajustes → Acerca de → Canal de actualizaciones ya puedes elegir Estable (lo que tienes si no tocas nada) o Beta. Muy pronto las versiones nuevas saldrán primero como Beta y a Estable pasará una a la semana: la que supere las pruebas reales de la noche. Hasta entonces los dos canales reciben lo mismo.',
      en: 'In Settings → About → Update channel you can now choose Stable (what you have unless you change it) or Beta. Very soon new versions will ship first as Beta, and one a week will move to Stable: the one that passes the nightly real tests. Until then both channels receive the same versions.',
      pt: 'Em Configurações → Sobre → Canal de atualizações você já pode escolher Estável (o que você tem se não mexer em nada) ou Beta. Muito em breve as versões novas sairão primeiro como Beta e uma por semana passará a Estável: a que passar nos testes reais da noite. Até lá os dois canais recebem o mesmo.',
      fr: 'Dans Réglages → À propos → Canal de mises à jour, tu peux déjà choisir Stable (ce que tu as si tu ne touches à rien) ou Bêta. Très bientôt, les nouvelles versions sortiront d’abord en Bêta et une par semaine passera en Stable : celle qui réussit les tests réels de la nuit. D’ici là, les deux canaux reçoivent la même chose.',
      zh: '现在可以在“设置 → 关于 → 更新通道”中选择稳定版（不做更改时的默认值）或 Beta。很快，新版本会先以 Beta 发布，每周会有一个通过夜间真实测试的版本进入稳定版。在此之前，两个通道收到的版本相同。',
      hi: 'सेटिंग्स → परिचय → अपडेट चैनल में अब आप स्थिर (कुछ न बदलें तो यही रहता है) या बीटा चुन सकते हैं। बहुत जल्द नए संस्करण पहले बीटा के रूप में आएँगे और हफ़्ते में एक, जो रात की असली जाँच में पास हो, स्थिर में जाएगा। तब तक दोनों चैनलों को एक जैसे संस्करण मिलते हैं।'
    },
    abrir: 'ajustes:about',
    solo: 'equipo'
  },
  {
    id: '2026-11-21-sin-parpadeos-3d',
    fecha: '2026-11-21',
    tipo: 'arreglo',
    titulo: {
      es: 'Con Ajustes u otra ventana abierta, desplazar una lista ya no da destellos ni tirones del espacio 3D, y el Vidrio líquido ya no pasa de golpe a esmerilado con el fondo en negro',
      en: 'With Settings or another window open, scrolling a list no longer makes the 3D space flash or stutter, and Liquid Glass no longer suddenly turns frosted with a black background',
      pt: 'Com os Ajustes ou outra janela aberta, deslizar uma lista já não faz o espaço 3D piscar nem dar solavancos, e o Vidro líquido já não passa de repente a fosco com o fundo preto',
      fr: 'Avec les Réglages ou une autre fenêtre ouverte, faire défiler une liste ne fait plus clignoter ni saccader l’espace 3D, et le Verre liquide ne devient plus soudain dépoli avec un fond noir',
      zh: '打开设置或其他窗口时，滚动列表不再让 3D 空间闪烁或卡顿，液态玻璃也不会突然变成磨砂并让背景变黑',
      hi: 'सेटिंग्स या कोई और विंडो खुली होने पर सूची स्क्रॉल करने से अब 3D स्पेस न चमकता है न अटकता है, और लिक्विड ग्लास अब अचानक धुंधला होकर पीछे काला नहीं होता'
    }
  },
  {
    id: '2026-11-21-otra-direccion',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Aider, Qwen Code, Goose y gptme se conectan a OpenRouter, OmniRoute, Ollama o tu propia dirección',
      en: 'Aider, Qwen Code, Goose and gptme connect to OpenRouter, OmniRoute, Ollama or your own address',
      pt: 'Aider, Qwen Code, Goose e gptme ligam-se ao OpenRouter, OmniRoute, Ollama ou ao seu próprio endereço',
      fr: 'Aider, Qwen Code, Goose et gptme se connectent à OpenRouter, OmniRoute, Ollama ou ta propre adresse',
      zh: 'Aider、Qwen Code、Goose 和 gptme 可以连接 OpenRouter、OmniRoute、Ollama 或你自己的地址',
      hi: 'Aider, Qwen Code, Goose और gptme अब OpenRouter, OmniRoute, Ollama या आपके अपने पते से जुड़ते हैं'
    },
    texto: {
      es: 'En «Configura», pestaña «Otra dirección»: elige el servicio, pulsa «Buscar modelos», escoge uno y «Guardar y probar». Vale cualquier servicio compatible con OpenAI, como ya hacía Hermes.',
      en: 'In “Configure”, “Other address” tab: pick the service, press “Find models”, choose one and “Save and test”. Any OpenAI-compatible service works, as Hermes already did.',
      pt: 'Em «Configura», separador «Outro endereço»: escolha o serviço, carregue em «Buscar modelos», escolha um e «Guardar e testar». Serve qualquer serviço compatível com a OpenAI, como já fazia o Hermes.',
      fr: 'Dans « Configure », onglet « Autre adresse » : choisis le service, appuie sur « Chercher les modèles », choisis-en un puis « Enregistrer et tester ». Tout service compatible OpenAI fonctionne, comme Hermes.',
      zh: '在“配置”的“其他地址”标签中：选择服务，点击“查找模型”，选一个后点“保存并测试”。任何兼容 OpenAI 的服务都可以，就像 Hermes 一样。',
      hi: '«कॉन्फ़िगर करें» में «दूसरा पता» टैब: सेवा चुनें, «मॉडल खोजें» दबाएँ, एक चुनें और «सहेजें और जाँचें»। OpenAI के अनुकूल कोई भी सेवा चलती है, जैसे Hermes में।'
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-21-claves-en-la-app',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'Claude Code, Codex, Copilot, Cursor, Goose, Qwen Code y otros siete agentes aceptan también una clave de API en la app de Mac y PC, como en la nube',
      en: 'Claude Code, Codex, Copilot, Cursor, Goose, Qwen Code and seven more agents also accept an API key in the Mac and PC app, as in the cloud',
      pt: 'Claude Code, Codex, Copilot, Cursor, Goose, Qwen Code e mais sete agentes aceitam também uma chave de API na app de Mac e PC, como na nuvem',
      fr: 'Claude Code, Codex, Copilot, Cursor, Goose, Qwen Code et sept autres agents acceptent aussi une clé d’API dans l’app Mac et PC, comme dans le cloud',
      zh: 'Claude Code、Codex、Copilot、Cursor、Goose、Qwen Code 和另外七个智能体在 Mac 和 PC 应用中也能使用 API 密钥，和云端一样',
      hi: 'Claude Code, Codex, Copilot, Cursor, Goose, Qwen Code और सात और एजेंट अब Mac और PC ऐप में भी API कुंजी लेते हैं, जैसे क्लाउड में'
    }
  },
  {
    id: '2026-11-21-cuentas-en-la-nube',
    fecha: '2026-11-21',
    tipo: 'destacado',
    solo: 'nube',
    titulo: {
      es: 'Diez agentes más entran con tu cuenta en kywai cloud',
      en: 'Ten more agents sign in with your account on kywai cloud',
      pt: 'Mais dez agentes entram com a sua conta no kywai cloud',
      fr: 'Dix agents de plus se connectent avec ton compte sur kywai cloud',
      zh: '在 kywai cloud 上又有十个智能体可以用你的账户登录',
      hi: 'kywai cloud में दस और एजेंट अब आपके खाते से साइन इन करते हैं'
    },
    texto: {
      es: 'Cursor, Grok, Factory Droid, Crush, gptme, Letta, Kiro, Qwen Code, Antigravity y Kilo ya no piden una clave: pulsa «Iniciar sesión», abre la web que te enseña y escribe el código.',
      en: 'Cursor, Grok, Factory Droid, Crush, gptme, Letta, Kiro, Qwen Code, Antigravity and Kilo no longer need a key: press “Sign in”, open the website it shows you and type the code.',
      pt: 'Cursor, Grok, Factory Droid, Crush, gptme, Letta, Kiro, Qwen Code, Antigravity e Kilo já não pedem uma chave: carregue em «Iniciar sessão», abra o site que aparece e escreva o código.',
      fr: 'Cursor, Grok, Factory Droid, Crush, gptme, Letta, Kiro, Qwen Code, Antigravity et Kilo ne demandent plus de clé : appuie sur « Se connecter », ouvre le site affiché et saisis le code.',
      zh: 'Cursor、Grok、Factory Droid、Crush、gptme、Letta、Kiro、Qwen Code、Antigravity 和 Kilo 不再需要密钥：点击“登录”，打开显示的网站并输入代码。',
      hi: 'Cursor, Grok, Factory Droid, Crush, gptme, Letta, Kiro, Qwen Code, Antigravity और Kilo को अब कुंजी की ज़रूरत नहीं: «साइन इन करें» दबाएँ, दिखाई गई वेबसाइट खोलें और कोड लिखें।'
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-21-se-puede-aqui',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: '«/puedo»: kywai te dice qué puede hacer en este equipo antes de prometerlo',
      en: '“/puedo”: kywai tells you what it can do on this computer before promising it',
      pt: '«/puedo»: o kywai diz o que consegue fazer neste equipamento antes de prometer',
      fr: '« /puedo » : kywai te dit ce qu’il peut faire sur cet ordinateur avant de le promettre',
      zh: '“/puedo”：kywai 在承诺之前先告诉你它在这台设备上能做什么',
      hi: '«/puedo»: kywai वादा करने से पहले बताता है कि वह इस कंप्यूटर पर क्या कर सकता है'
    },
    texto: {
      es: 'Escribe «/puedo» y sale al momento una tabla comprobada: imágenes, vídeo, voz, manejar apps y lo que falta instalar. Quien coordina la mira antes de aceptar cada encargo: si algo aquí no puede salir, o solo en borrador, te lo dice primero y te ofrece la alternativa.',
      en: 'Type “/puedo” and a checked table appears at once: images, video, voice, controlling apps and what still needs installing. The coordinator reads it before accepting each request: if something cannot be done here, or only as a draft, it tells you first and offers the alternative.',
      pt: 'Escreva «/puedo» e aparece na hora uma tabela verificada: imagens, vídeo, voz, controlar apps e o que falta instalar. Quem coordena a consulta antes de aceitar cada pedido: se algo não pode sair aqui, ou só como rascunho, avisa primeiro e oferece a alternativa.',
      fr: 'Écris « /puedo » et un tableau vérifié s’affiche aussitôt : images, vidéo, voix, contrôle des applis et ce qu’il reste à installer. Le coordinateur le consulte avant d’accepter chaque demande : si quelque chose est impossible ici, ou seulement en brouillon, il te le dit d’abord et propose l’alternative.',
      zh: '输入“/puedo”，立刻显示一张经过检查的表：图片、视频、语音、操控应用，以及还需要安装什么。协调者在接受每个请求前都会查看它：如果某件事在这里做不了，或只能做草稿，它会先告诉你并给出替代方案。',
      hi: '«/puedo» लिखें और तुरंत जाँची हुई तालिका दिखती है: चित्र, वीडियो, आवाज़, ऐप चलाना और क्या इंस्टॉल करना बाकी है। समन्वयक हर अनुरोध स्वीकार करने से पहले इसे देखता है: अगर कुछ यहाँ नहीं हो सकता, या सिर्फ़ ड्राफ़्ट में, तो पहले बताता है और विकल्प देता है।'
    }
  },
  {
    id: '2026-11-21-vigilante-trabajos-largos',
    fecha: '2026-11-21',
    tipo: 'arreglo',
    titulo: {
      es: 'Nada se queda colgado sin avisar: los recortes, las demos de webs, «/aprender» y las instalaciones ya tienen tiempo máximo, se paran con todo lo que abrieron y fallan diciendo por qué; si algo lleva 10 minutos callado, te avisa en «Te necesita»',
      en: 'Nothing hangs silently any more: clips, web demos, “/aprender” and installs now have a time limit, stop together with everything they launched and fail telling you why; if something is silent for 10 minutes, you get a notice in “Needs you”',
      pt: 'Nada fica pendurado sem avisar: os recortes, as demos de sites, «/aprender» e as instalações têm agora tempo máximo, param com tudo o que abriram e falham dizendo porquê; se algo ficar 10 minutos calado, avisa em «Precisa de você»',
      fr: 'Plus rien ne reste bloqué en silence : les extraits, les démos de sites, « /aprender » et les installations ont désormais une durée maximale, s’arrêtent avec tout ce qu’ils ont lancé et échouent en disant pourquoi ; après 10 minutes sans signe de vie, un avis apparaît dans « A besoin de vous »',
      zh: '不再有悄悄卡住的任务：剪辑、网站演示、“/aprender”和安装现在都有时间上限，会连同它们启动的一切一起停止，并在失败时说明原因；如果某项 10 分钟没有动静，会在“需要你”中提醒你',
      hi: 'अब कुछ भी चुपचाप अटका नहीं रहता: क्लिप, वेब डेमो, «/aprender» और इंस्टॉलेशन की अब समय सीमा है, वे अपनी शुरू की हुई हर चीज़ के साथ रुकते हैं और विफल होने पर वजह बताते हैं; कोई चीज़ 10 मिनट चुप रहे तो «आपकी ज़रूरत» में सूचना मिलती है'
    }
  },
  {
    id: '2026-11-21-estados-honestos-chat',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: '«⏳ Aún en marcha»: el chat ya no te dice «listo» antes de tiempo',
      en: '“⏳ Still in progress”: the chat no longer says “done” too early',
      pt: '«⏳ Ainda em andamento»: o chat já não diz «pronto» antes do tempo',
      fr: '« ⏳ Encore en cours » : le chat ne dit plus « terminé » trop tôt',
      zh: '“⏳ 仍在进行”：聊天不会再提前说“完成了”',
      hi: '«⏳ अभी चल रहा है»: चैट अब समय से पहले «हो गया» नहीं कहती'
    },
    texto: {
      es: 'Si quien coordina escribe «aquí tienes» cuando el equipo acaba de empezar, su mensaje lleva debajo lo que falta de verdad. Y si dice entregar un archivo que no adjunta ni encarga, kywai se lo devuelve antes de enseñártelo. El resumen final dice arriba cuántas tareas no salieron bien.',
      en: 'If the coordinator writes “here you go” when the team has only just started, its message shows what is really still pending. And if it claims to deliver a file it neither attaches nor assigns, kywai sends the reply back before you see it. The final summary says up front how many tasks did not go right.',
      pt: 'Se quem coordena escreve «aqui tens» quando a equipa acabou de começar, a mensagem mostra por baixo o que falta de verdade. E se diz entregar um ficheiro que não anexa nem encomenda, o kywai devolve a resposta antes de a mostrar. O resumo final diz logo em cima quantas tarefas não correram bem.',
      fr: 'Si le coordinateur écrit « voici » alors que l’équipe vient de commencer, son message indique en dessous ce qui reste vraiment à faire. Et s’il prétend livrer un fichier qu’il ne joint ni ne commande, kywai lui renvoie la réponse avant de te la montrer. Le résumé final annonce d’emblée combien de tâches ne se sont pas bien passées.',
      zh: '如果协调者在团队刚开始时就写“给你”，它的消息下方会显示真正还没完成的部分。如果它声称交付了一个既没附上也没安排的文件，kywai 会在你看到之前把回复退回去。最终总结会在最上面说明有多少任务没做好。',
      hi: 'अगर समन्वयक टीम के शुरू करते ही «यह लीजिए» लिख दे, तो उसके संदेश के नीचे दिखता है कि असल में क्या बाकी है। और अगर वह ऐसी फ़ाइल देने की बात कहे जो न संलग्न है न सौंपी गई, तो kywai आपको दिखाने से पहले जवाब लौटा देता है। अंतिम सारांश सबसे ऊपर बताता है कि कितने काम ठीक नहीं हुए।'
    }
  },
  {
    id: '2026-11-21-comprobador-de-entregas',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'kywai comprueba cada entrega: se acabó el «aquí tienes» sin archivo',
      en: 'kywai checks every delivery: no more “here you go” with no file',
      pt: 'O kywai verifica cada entrega: acabou o «aqui tens» sem ficheiro',
      fr: 'kywai vérifie chaque livraison : fini le « voici » sans fichier',
      zh: 'kywai 会核对每一次交付：不再有“给你”却没有文件',
      hi: 'kywai हर डिलीवरी जाँचता है: अब बिना फ़ाइल के «यह लीजिए» नहीं'
    },
    texto: {
      es: 'Cuando un agente dice que te deja una imagen, un vídeo, un audio o un documento, kywai mira el disco: que exista, que se abra y que no esté vacío ni en silencio. Si no está, se lo devuelve una vez para que lo haga de verdad; si sigue sin estar, lo verás marcado con «⚠» en vez de un «hecho».',
      en: 'When an agent says it left you an image, a video, an audio file or a document, kywai looks at the disk: it must exist, open, and not be empty or silent. If it is not there, kywai sends it back once to be done for real; if it is still missing, you see it flagged with “⚠” instead of “done”.',
      pt: 'Quando um agente diz que te deixa uma imagem, um vídeo, um áudio ou um documento, o kywai olha para o disco: tem de existir, abrir e não estar vazio nem em silêncio. Se não estiver, devolve-o uma vez para ser feito a sério; se continuar a faltar, aparece marcado com «⚠» em vez de «feito».',
      fr: 'Quand un agent dit te laisser une image, une vidéo, un audio ou un document, kywai regarde le disque : le fichier doit exister, s’ouvrir et n’être ni vide ni silencieux. S’il manque, kywai le renvoie une fois pour qu’il soit vraiment fait ; s’il manque encore, tu le vois marqué « ⚠ » au lieu de « fait ».',
      zh: '当智能体说给你留了图片、视频、音频或文档时，kywai 会查看磁盘：文件必须存在、能打开，且不是空的或无声的。如果没有，kywai 会退回一次让它真正完成；仍然没有的话，你会看到“⚠”标记，而不是“已完成”。',
      hi: 'जब कोई एजेंट कहता है कि उसने आपके लिए चित्र, वीडियो, ऑडियो या दस्तावेज़ रखा है, तो kywai डिस्क देखता है: फ़ाइल मौजूद हो, खुले, और खाली या मौन न हो। न मिले तो kywai उसे एक बार वापस भेजता है ताकि सच में बने; फिर भी न मिले तो «हो गया» की जगह आपको «⚠» का निशान दिखेगा।'
    }
  },
  {
    id: '2026-11-21-imagenes-de-calidad',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Imágenes de calidad en kywai cloud, y «otra versión» la vuelve a dibujar de verdad',
      en: 'Quality images in kywai cloud, and “another version” really draws it again',
      pt: 'Imagens de qualidade no kywai cloud, e “outra versão” desenha de novo de verdade',
      fr: 'Des images de qualité dans kywai cloud, et « une autre version » la redessine vraiment',
      zh: 'kywai cloud 中的高质量图片，说“再来一版”会真的重新画',
      hi: 'kywai cloud में अच्छी क्वालिटी की इमेज, और “दूसरा वर्ज़न” सच में दोबारा बनाता है'
    },
    texto: {
      es: 'En la nube, las imágenes salen con Gemini por 8 créditos kywai cada una. Si dices que una imagen está mal o pides otra, el equipo la vuelve a dibujar y te la adjunta; y cuando solo hay el motor gratis, kywai te avisa de que es un borrador.',
      en: 'In the cloud, images are made with Gemini for 8 kywai credits each. If you say an image is wrong or ask for another, the team draws it again and attaches it; and when only the free engine is available, kywai tells you it’s a draft.',
      pt: 'Na nuvem, as imagens saem com o Gemini por 8 créditos kywai cada. Se você disser que uma imagem está errada ou pedir outra, a equipe desenha de novo e anexa; e quando só há o motor grátis, o kywai avisa que é um rascunho.',
      fr: 'Dans le cloud, les images sont faites avec Gemini pour 8 crédits kywai chacune. Si vous dites qu’une image ne va pas ou en demandez une autre, l’équipe la redessine et la joint ; et quand il n’y a que le moteur gratuit, kywai vous prévient que c’est un brouillon.',
      zh: '在云端，图片用 Gemini 生成，每张 8 个 kywai 积分。如果你说图片不好或想要另一张，团队会重新画并附上；只有免费引擎时，kywai 会提醒你这是草稿。',
      hi: 'क्लाउड में इमेज Gemini से बनती हैं, हर एक 8 kywai क्रेडिट में। अगर आप कहें कि इमेज ठीक नहीं है या दूसरी माँगें, तो टीम उसे दोबारा बनाकर जोड़ देती है; और जब सिर्फ़ मुफ़्त इंजन हो, तो kywai बताता है कि यह ड्राफ़्ट है।'
    }
  },
  {
    id: '2026-11-21-barra-instalar-estudio',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'Al instalar el estudio de vídeo ves una barra con el %, el paso que hace y cuánto lleva',
      en: 'While the video studio installs you see a bar with the %, the current step and how long it has taken',
      pt: 'Ao instalar o estúdio de vídeo você vê uma barra com a %, a etapa atual e quanto tempo leva',
      fr: 'Pendant l’installation du studio vidéo, une barre montre le %, l’étape en cours et le temps écoulé',
      zh: '安装视频工作室时会显示进度条：百分比、当前步骤和已用时间',
      hi: 'वीडियो स्टूडियो इंस्टॉल होते समय एक पट्टी दिखती है: %, अभी का चरण और कितना समय हुआ'
    }
  },
  {
    id: '2026-11-21-voz-cuelga-y-no-inventa',
    fecha: '2026-11-21',
    tipo: 'arreglo',
    titulo: {
      es: '«Hablar con kywai» cuelga de verdad cuando le dices «cuelga» o te despides, y ya no dice que el equipo terminó un encargo que sigue en marcha',
      en: '“Talk to kywai” really hangs up when you say “hang up” or say goodbye, and no longer claims the team finished a task that is still running',
      pt: '«Falar com o kywai» desliga mesmo quando dizes «desliga» ou te despedes, e já não diz que a equipa terminou uma tarefa que ainda está em curso',
      fr: '« Parler à kywai » raccroche vraiment quand tu dis « raccroche » ou dis au revoir, et ne prétend plus que l’équipe a fini une tâche encore en cours',
      zh: '“和 kywai 对话”在你说“挂断”或道别时会真正挂断，也不会再说团队已完成仍在进行的任务',
      hi: '«kywai से बात करें» अब आपके «कॉल काटो» कहने या अलविदा कहने पर सच में कॉल काट देता है, और अब यह नहीं कहता कि टीम ने ऐसा काम पूरा कर दिया जो अभी चल रहा है'
    }
  },
  {
    id: '2026-11-21-voz-sin-modelo-local',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: '«Hablar con kywai» va solo con Gemini Live, la voz más rápida y natural: con tu clave de Gemini o con el Gemini de kywai y tus créditos. Se quitan el modelo de tu equipo, Groq y el gratis por turnos, que eran lentos; si usabas uno, pasas a Gemini solo',
      en: '“Talk to kywai” now runs only on Gemini Live, the fastest and most natural voice: with your own Gemini key or with kywai’s Gemini and your credits. Your computer’s model, Groq and the free turn-based mode were slow and are gone; if you used one, you switch to Gemini automatically',
      pt: '«Falar com o kywai» funciona só com o Gemini Live, a voz mais rápida e natural: com a sua chave do Gemini ou com o Gemini do kywai e os seus créditos. Saem o modelo do seu equipamento, o Groq e o modo grátis por turnos, que eram lentos; se usava um, passa para o Gemini sozinho',
      fr: '« Parler à kywai » fonctionne uniquement avec Gemini Live, la voix la plus rapide et naturelle : avec ta propre clé Gemini ou avec le Gemini de kywai et tes crédits. Le modèle de ton ordinateur, Groq et le mode gratuit au tour par tour, trop lents, disparaissent ; si tu en utilisais un, tu passes à Gemini automatiquement',
      zh: '“和 kywai 对话”现在只用 Gemini Live，最快、最自然的语音：用你自己的 Gemini 密钥，或用 kywai 的 Gemini 加你的积分。你电脑上的模型、Groq 和免费的轮流模式太慢，已移除；之前用这些的会自动切换到 Gemini',
      hi: '«kywai से बात करें» अब सिर्फ़ Gemini Live से चलता है, सबसे तेज़ और स्वाभाविक आवाज़: अपनी Gemini कुंजी से या kywai के Gemini और अपने क्रेडिट से। आपके कंप्यूटर का मॉडल, Groq और मुफ़्त बारी-बारी वाला मोड धीमे थे, इसलिए हटा दिए गए; अगर आप इनमें से कोई इस्तेमाल करते थे, तो आप अपने-आप Gemini पर आ जाते हैं'
    }
  },
  {
    id: '2026-11-21-estudio-al-pedir',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Al pedir un vídeo o una imagen, kywai mira tu equipo y te lo instala con un clic',
      en: 'When you ask for a video or an image, kywai checks your computer and installs it in one click',
      pt: 'Ao pedir um vídeo ou uma imagem, o kywai olha seu computador e instala tudo com um clique',
      fr: 'Quand tu demandes une vidéo ou une image, kywai regarde ton ordinateur et l’installe en un clic',
      zh: '请求视频或图片时，kywai 会检查你的电脑并一键安装',
      hi: 'वीडियो या चित्र माँगते ही kywai आपका कंप्यूटर देखता है और एक क्लिक में इंस्टॉल कर देता है'
    },
    texto: {
      es: 'Escribe «/video …» o «hazme una imagen de…» y encima del cuadro verás qué estudio le va bien a tu equipo y lo que falta. Pulsa «Instalarlo solo».',
      en: 'Type “/video …” or “make me an image of…” and above the box you’ll see which studio suits your computer and what’s missing. Press “Install it for me”.',
      pt: 'Escreva «/video …» ou «faça uma imagem de…» e acima da caixa verá qual estúdio combina com seu computador e o que falta. Toque em «Instalar sozinho».',
      fr: 'Écris « /video … » ou « fais-moi une image de… » et au-dessus de la zone tu verras quel studio convient à ton ordinateur et ce qui manque. Appuie sur « L’installer tout seul ».',
      zh: '输入“/video …”或“帮我画一张…的图”，输入框上方会显示适合你电脑的工作室和缺少的部分。点击“自动安装”。',
      hi: '“/video …” या “मेरे लिए … का चित्र बनाओ” लिखें, बॉक्स के ऊपर दिखेगा कि आपके कंप्यूटर के लिए कौन-सा स्टूडियो सही है और क्या बाकी है। “अपने आप इंस्टॉल करें” दबाएँ।'
    }
  },
  {
    id: '2026-11-21-video-en-tu-equipo',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Vídeos con la potencia de tu equipo: kywai lo analiza e instala el estudio Pro que aguanta',
      en: 'Videos with your computer’s power: kywai checks it and installs the Pro studio it can handle',
      pt: 'Vídeos com a potência do seu computador: o kywai analisa e instala o estúdio Pro que ele aguenta',
      fr: 'Des vidéos avec la puissance de votre ordinateur : kywai l’analyse et installe le studio Pro qu’il supporte',
      zh: '用你电脑的性能做视频：kywai 会分析电脑并安装它能承受的专业工作室',
      hi: 'आपके कंप्यूटर की ताक़त से वीडियो: kywai उसे जाँचकर वह Pro स्टूडियो इंस्टॉल करता है जो वह संभाल सके'
    },
    texto: {
      es: 'En Ajustes → Multimedia → Estudio de vídeo, «Tu equipo» mira la memoria, la gráfica y el disco y lo instala todo con un clic. Con kywai cloud, enciende «Hacer aquí los vídeos de kywai cloud» y lo que la nube no puede (como los robots en 3D) se monta en tu equipo con el botón «Hacerlo en…» del selector de vídeo.',
      en: 'In Settings → Multimedia → Video studio, “Your computer” checks the memory, graphics card and disk and installs everything in one click. With kywai cloud, turn on “Make kywai cloud videos here” and what the cloud can’t do (like the 3D robots) is put together on your computer with the video picker’s “Make it on…” button.',
      pt: 'Em Ajustes → Estúdio de vídeo, “Seu computador” vê a memória, a placa de vídeo e o disco e instala tudo com um clique. Com o kywai cloud, ative “Fazer aqui os vídeos do kywai cloud” e o que a nuvem não consegue (como os robôs em 3D) é montado no seu computador com o botão “Fazer em…” do seletor de vídeo.',
      fr: 'Dans Réglages → Multimédia → Studio vidéo, « Votre ordinateur » regarde la mémoire, la carte graphique et le disque et installe tout en un clic. Avec kywai cloud, activez « Faire ici les vidéos de kywai cloud » et ce que le cloud ne peut pas faire (comme les robots en 3D) est monté sur votre ordinateur avec le bouton « Le faire sur… » du sélecteur vidéo.',
      zh: '在 设置 → 多媒体 → 视频工作室 中，“你的电脑”会查看内存、显卡和磁盘，一键安装全部。使用 kywai cloud 时，开启“在这里制作 kywai cloud 的视频”，云端做不了的（比如 3D 机器人）就用视频选择器里的“在…上制作”按钮在你的电脑上完成。',
      hi: 'सेटिंग्स → मल्टीमीडिया → वीडियो स्टूडियो में “आपका कंप्यूटर” मेमोरी, ग्राफ़िक्स कार्ड और डिस्क देखकर एक क्लिक में सब इंस्टॉल करता है। kywai cloud के साथ “kywai cloud के वीडियो यहाँ बनाएँ” चालू करें, और जो क्लाउड नहीं कर सकता (जैसे 3D रोबोट) वह वीडियो पिकर के “…पर बनाएँ” बटन से आपके कंप्यूटर पर बनता है।'
    },
    abrir: 'ajustes:media'
  },
  {
    id: '2026-11-21-video-comprueba-antes',
    fecha: '2026-11-21',
    tipo: 'destacado',
    titulo: {
      es: 'Los vídeos ya no se quedan horas «trabajando»: kywai mira antes si se pueden hacer',
      en: 'Videos no longer sit “working” for hours: kywai checks first whether they can be made',
      pt: 'Os vídeos já não ficam horas «a trabalhar»: o kywai vê antes se dá para fazê-los',
      fr: 'Les vidéos ne restent plus des heures « en cours » : kywai vérifie d’abord si elles sont faisables',
      zh: '视频不会再“处理中”好几个小时：kywai 会先检查能不能做',
      hi: 'वीडियो अब घंटों "काम चल रहा है" पर नहीं अटकते: kywai पहले देखता है कि वे बन सकते हैं या नहीं'
    },
    texto: {
      es: 'Al elegir el vídeo, el selector te dice si algo no se puede hacer en este equipo (en la nube, los estilos de película o los robots en 3D) y te ofrece la versión ligera, o «Instalar ahora» si solo falta instalar algo. Si el montaje se traba 10 minutos, se para solo, prueba una vez la versión ligera y, si no sale, te dice por qué. La tarjeta enseña el título del guion y el porcentaje del montaje en vez del texto en bruto.',
      en: 'When you pick the video, the picker tells you if something can’t be done on this computer (in the cloud: film styles or the 3D robots) and offers the light version, or “Install now” if something just needs installing. If rendering gets stuck for 10 minutes it stops by itself, tries the light version once and, if that fails, tells you why. The card shows the script title and render percentage instead of raw text.',
      pt: 'Ao escolher o vídeo, o seletor diz-te se algo não se pode fazer neste computador (na nuvem, os estilos de filme ou os robôs em 3D) e oferece a versão leve, ou «Instalar agora» se só falta instalar algo. Se a montagem ficar presa 10 minutos, para sozinha, tenta uma vez a versão leve e, se não sair, diz-te porquê. O cartão mostra o título do guião e a percentagem da montagem em vez do texto em bruto.',
      fr: 'En choisissant la vidéo, le sélecteur te dit si quelque chose n’est pas faisable sur cet ordinateur (dans le cloud : les styles de film ou les robots en 3D) et propose la version légère, ou « Installer maintenant » s’il manque juste quelque chose. Si le montage se bloque 10 minutes, il s’arrête seul, essaie une fois la version légère et, sinon, te dit pourquoi. La carte affiche le titre du script et le pourcentage du montage au lieu du texte brut.',
      zh: '选择视频时，选择器会告诉你这台电脑上有什么做不了（在云端：电影风格或 3D 机器人），并提供轻量版；如果只是缺少某样东西，会显示“立即安装”。如果合成卡住 10 分钟，会自动停止，试一次轻量版，还不行就告诉你原因。卡片显示脚本标题和合成进度，而不是原始文本。',
      hi: 'वीडियो चुनते समय पिकर बताता है कि इस कंप्यूटर पर क्या नहीं बन सकता (क्लाउड में: फ़िल्म स्टाइल या 3D रोबोट) और हल्का संस्करण देता है, या कुछ इंस्टॉल करना बाकी हो तो "अभी इंस्टॉल करें"। अगर वीडियो जोड़ना 10 मिनट अटका रहे तो वह खुद रुकता है, एक बार हल्का संस्करण आज़माता है, और फिर भी न बने तो कारण बताता है। कार्ड कच्चे टेक्स्ट की जगह स्क्रिप्ट का शीर्षक और प्रगति प्रतिशत दिखाता है।'
    }
  },
  {
    id: '2026-11-21-sugerencia-caja-entera',
    fecha: '2026-11-21',
    tipo: 'arreglo',
    titulo: {
      es: 'La sugerencia gris de la caja de escribir ya no se corta por la mitad, y el botón de enviar queda siempre centrado',
      en: 'The grey suggestion in the message box is no longer cut in half, and the send button always stays centred',
      pt: 'A sugestão cinzenta da caixa de escrever já não fica cortada ao meio, e o botão de enviar fica sempre centrado',
      fr: 'La suggestion grise de la zone de saisie n’est plus coupée en deux, et le bouton d’envoi reste toujours centré',
      zh: '输入框里的灰色建议不再被截成一半，发送按钮也始终居中',
      hi: 'लिखने वाले बॉक्स का धूसर सुझाव अब आधा नहीं कटता, और भेजने का बटन हमेशा बीच में रहता है'
    }
  },
  {
    id: '2026-11-21-chat-tu-lado-derecho',
    fecha: '2026-11-21',
    tipo: 'mejora',
    titulo: {
      es: 'Chat más claro: tus mensajes van a la derecha y los de los agentes a la izquierda, con los mismos márgenes; con Vidrio líquido, sus respuestas son la misma burbuja redondeada que la tuya',
      en: 'Clearer chat: your messages sit on the right and the agents’ on the left, with matching margins; with Liquid Glass, their replies use the same rounded bubble as yours',
      pt: 'Chat mais claro: as suas mensagens ficam à direita e as dos agentes à esquerda, com as mesmas margens; com Vidro líquido, as respostas deles usam a mesma bolha arredondada que a sua',
      fr: 'Chat plus clair : vos messages sont à droite et ceux des agents à gauche, avec les mêmes marges ; avec Verre liquide, leurs réponses ont la même bulle arrondie que la vôtre',
      zh: '聊天更清晰：你的消息在右边，智能体的在左边，两边边距相同；使用液态玻璃时，它们的回复与你的消息使用同样的圆角气泡',
      hi: 'साफ़ चैट: आपके संदेश दाईं ओर और एजेंटों के बाईं ओर, दोनों तरफ़ बराबर हाशिया; लिक्विड ग्लास में उनके जवाब भी आपके जैसे गोल बबल में आते हैं'
    }
  },
  {
    id: '2026-11-20-cotorra-cara-segun-respuesta',
    fecha: '2026-11-20',
    tipo: 'arreglo',
    titulo: {
      es: 'La cotorra del chat ya no celebra las malas noticias: si la respuesta es un «no» o una disculpa, pone cara de «lo siento»',
      en: 'The chat parrot no longer celebrates bad news: when the answer is a "no" or an apology, it looks sorry',
      pt: 'A caturrita do chat não comemora mais as más notícias: se a resposta for um «não» ou um pedido de desculpas, ela faz cara de «sinto muito»',
      fr: 'La perruche du chat ne fête plus les mauvaises nouvelles : si la réponse est un « non » ou une excuse, elle prend un air désolé',
      zh: '聊天里的鹦鹉不再为坏消息庆祝：如果回答是“不”或道歉，它会露出抱歉的表情',
      hi: 'चैट का तोता अब बुरी खबर पर जश्न नहीं मनाता: अगर जवाब "नहीं" या माफ़ी है, तो वह "माफ़ करना" वाला चेहरा बनाता है'
    }
  },
  {
    id: '2026-11-20-brillo-pestanas-vidrio',
    fecha: '2026-11-20',
    tipo: 'arreglo',
    titulo: {
      es: 'Vidrio líquido: el brillo al pasar el ratón por las pestañas del chat vuelve a salir sobre el icono',
      en: 'Liquid Glass: the hover glow on the chat tabs shows over the icon again',
      pt: 'Vidro líquido: o brilho ao passar o rato pelas abas do chat volta a aparecer sobre o ícone',
      fr: 'Verre liquide : la surbrillance au survol des onglets du chat réapparaît sur l’icône',
      zh: '液态玻璃：鼠标悬停在聊天标签上时，高亮重新显示在图标上',
      hi: 'लिक्विड ग्लास: चैट टैब पर माउस ले जाने पर चमक फिर से आइकन के ऊपर दिखती है'
    }
  },
  {
    id: '2026-11-20-imagenes-draw-things',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Imágenes gratis con Draw Things en tu Mac',
      en: 'Free images with Draw Things on your Mac',
      pt: 'Imagens grátis com o Draw Things no seu Mac',
      fr: 'Des images gratuites avec Draw Things sur votre Mac',
      zh: '用 Mac 上的 Draw Things 免费生成图像',
      hi: 'अपने Mac पर Draw Things से मुफ़्त चित्र'
    },
    texto: {
      es: 'Pide «hazme una imagen de…» y sale en el chat, lista para abrir y descargar. Si tienes Draw Things abierto con su API Server, kywai dibuja con él, gratis y con el modelo que tengas puesto; también los agentes, el estudio de vídeo y kywai cloud con tu Mac prestado.',
      en: 'Ask “make me an image of…” and it shows up in the chat, ready to open and download. If Draw Things is open with its API Server on, kywai draws with it, for free and with the model you set; so do the agents, the video studio and kywai cloud through your lent Mac.',
      pt: 'Peça “faça uma imagem de…” e ela aparece no chat, pronta para abrir e baixar. Se o Draw Things estiver aberto com o API Server ligado, o kywai desenha com ele, de graça e com o modelo que você escolheu; os agentes, o estúdio de vídeo e o kywai cloud com o seu Mac emprestado também.',
      fr: 'Demandez « fais-moi une image de… » et elle apparaît dans le chat, prête à ouvrir et à télécharger. Si Draw Things est ouvert avec son API Server, kywai dessine avec, gratuitement et avec le modèle que vous avez choisi ; les agents, le studio vidéo et kywai cloud avec votre Mac prêté aussi.',
      zh: '说“帮我画一张……的图”，图片就会出现在聊天中，可直接打开和下载。如果 Draw Things 已打开并开启 API Server，kywai 会用它免费绘图，并使用你设置的模型；智能体、视频工作室以及借用你 Mac 的 kywai cloud 也一样。',
      hi: '«मेरे लिए … की एक तस्वीर बनाओ» कहें और वह चैट में आ जाती है, खोलने और डाउनलोड करने के लिए तैयार। अगर Draw Things अपने API Server के साथ खुला है, तो kywai उसी से मुफ़्त में और आपके चुने मॉडल से बनाता है; एजेंट, वीडियो स्टूडियो और आपके दिए Mac के साथ kywai cloud भी।'
    },
    abrir: 'ajustes:media'
  },
  {
    id: '2026-11-20-interfaz-vidrio-liquido',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Vidrio líquido con cualquier tema',
      en: 'Liquid Glass with any theme',
      pt: 'Vidro líquido com qualquer tema',
      fr: 'Verre liquide avec n’importe quel thème',
      zh: '液态玻璃可搭配任何主题',
      hi: 'किसी भी थीम के साथ लिक्विड ग्लास'
    },
    texto: {
      es: 'Vidrio líquido ya no es un tema: es una opción de «Interfaz» en Apariencia. Elige el fondo y los colores que quieras (Bosque, Perla, la Oficina…) y pon el chat, los Ajustes y los paneles de cristal líquido. Si ya lo usabas, lo verás igual.',
      en: 'Liquid Glass is no longer a theme: it’s an “Interface” option in Appearance. Pick any background and colours (Forest, Pearl, the Office…) and give the chat, Settings and panels liquid glass. If you already used it, it looks the same.',
      pt: 'Vidro líquido não é mais um tema: é uma opção de “Interface” em Aparência. Escolha o fundo e as cores que quiser (Floresta, Pérola, o Escritório…) e deixe o chat, as Configurações e os painéis de vidro líquido. Se você já usava, verá igual.',
      fr: 'Le Verre liquide n’est plus un thème : c’est une option « Interface » dans Apparence. Choisissez le fond et les couleurs que vous voulez (Forêt, Perle, le Bureau…) et passez le chat, les Réglages et les panneaux en verre liquide. Si vous l’utilisiez déjà, rien ne change.',
      zh: '液态玻璃不再是一个主题，而是“外观”中的“界面”选项。随意选择背景和颜色（森林、珍珠、办公室……），让聊天、设置和面板都变成液态玻璃。如果你之前就在用，看起来不会有变化。',
      hi: 'लिक्विड ग्लास अब थीम नहीं है: यह रूप-रंग में «इंटरफ़ेस» का विकल्प है। अपनी पसंद की पृष्ठभूमि और रंग चुनें (जंगल, मोती, ऑफ़िस…) और चैट, सेटिंग्स और पैनलों को लिक्विड ग्लास बनाएँ। अगर आप पहले से इसका उपयोग कर रहे थे, तो सब वैसा ही दिखेगा।'
    },
    abrir: 'ajustes:general'
  },
  {
    id: '2026-11-20-agentes-actuan',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Los agentes hacen lo que pides en kywai y en tu ordenador',
      en: 'Agents do what you ask in kywai and on your computer',
      pt: 'Os agentes fazem o que você pede no kywai e no seu computador',
      fr: 'Les agents font ce que vous demandez dans kywai et sur votre ordinateur',
      zh: '智能体会在 kywai 和你的电脑上完成你要求的事',
      hi: 'एजेंट kywai में और आपके कंप्यूटर पर वही करते हैं जो आप कहते हैं'
    },
    texto: {
      es: 'Ya no te dicen «hazlo tú»: pide «quita el agente que dio error» o «ordena mis Descargas» y un agente lo hace. Pueden cambiar Mis agentes y los ajustes, y usar tu ordenador con la pantalla, el ratón y el teclado. Con «Preguntarme antes» te piden permiso; borrar, pagar, publicar o enviar siempre lo confirmas tú. En el Mac, la primera vez activa kywai en Accesibilidad y Grabación de pantalla.',
      en: 'No more “do it yourself”: ask “remove the agent that failed” or “tidy up my Downloads” and an agent does it. They can change My agents and settings, and use your computer with the screen, mouse and keyboard. With “Ask me first” they ask permission; deleting, paying, publishing or sending is always up to you. On a Mac, the first time, turn kywai on in Accessibility and Screen Recording.',
      pt: 'Chega de “faça você”: peça “remova o agente que deu erro” ou “organize meus Downloads” e um agente faz. Eles podem mudar Meus agentes e as configurações, e usar seu computador com a tela, o mouse e o teclado. Com “Perguntar antes” eles pedem permissão; apagar, pagar, publicar ou enviar você sempre confirma. No Mac, na primeira vez, ative o kywai em Acessibilidade e Gravação de tela.',
      fr: 'Fini les « faites-le vous-même » : demandez « supprime l’agent qui a planté » ou « range mes Téléchargements » et un agent s’en charge. Ils peuvent modifier Mes agents et les réglages, et utiliser votre ordinateur avec l’écran, la souris et le clavier. Avec « Me demander avant », ils demandent la permission ; supprimer, payer, publier ou envoyer, c’est toujours vous qui confirmez. Sur Mac, la première fois, activez kywai dans Accessibilité et Enregistrement de l’écran.',
      zh: '不再让你“自己动手”：说“删掉出错的那个智能体”或“整理我的下载文件夹”，智能体就会去做。它们可以修改“我的智能体”和设置，还能通过屏幕、鼠标和键盘使用你的电脑。开启“先问我”时会先征求许可；删除、付款、发布或发送始终由你确认。在 Mac 上，第一次需要在“辅助功能”和“屏幕录制”中开启 kywai。',
      hi: 'अब “खुद कर लो” नहीं: कहिए “जिस एजेंट में त्रुटि आई उसे हटा दो” या “मेरे डाउनलोड व्यवस्थित करो” और एक एजेंट कर देगा। वे मेरे एजेंट और सेटिंग्स बदल सकते हैं, और स्क्रीन, माउस और कीबोर्ड से आपका कंप्यूटर चला सकते हैं। “पहले मुझसे पूछें” चालू हो तो वे अनुमति मांगते हैं; हटाना, भुगतान, प्रकाशित करना या भेजना हमेशा आप ही पुष्टि करते हैं। Mac पर पहली बार kywai को Accessibility और Screen Recording में चालू करें।'
    },
    abrir: 'ajustes:agents'
  },
  {
    id: '2026-11-20-barra-redondeada-vidrio',
    fecha: '2026-11-20',
    tipo: 'arreglo',
    titulo: {
      es: 'Vidrio líquido: la barra lateral plegada vuelve a ser redonda abajo y sin raya bajo el logo',
      en: 'Liquid Glass: the collapsed sidebar is rounded at the bottom again, with no line under the logo',
      pt: 'Vidro líquido: a barra lateral recolhida volta a ser arredondada embaixo e sem linha sob o logo',
      fr: 'Verre liquide : la barre latérale repliée est de nouveau arrondie en bas, sans trait sous le logo',
      zh: '液态玻璃：收起的侧边栏底部重新变为圆角，标志下方不再有分隔线',
      hi: 'लिक्विड ग्लास: सिमटी हुई साइडबार नीचे फिर से गोल है और लोगो के नीचे कोई रेखा नहीं'
    }
  },
  {
    id: '2026-11-20-se-adelanta',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'kywai se adelanta a lo que necesitas',
      en: 'kywai gets ahead of what you need',
      pt: 'O kywai se antecipa ao que você precisa',
      fr: 'kywai anticipe ce dont vous avez besoin',
      zh: 'kywai 会提前想到你需要什么',
      hi: 'kywai आपकी ज़रूरत पहले ही समझ लेता है'
    },
    texto: {
      es: 'Ya no tienes que saber qué especialista, habilidad u orden usar: el coordinador entiende por la conversación qué quieres conseguir, elige él y añade el paso que faltaba. Si no pides visto bueno lo hace solo; si lo pides, te lo propone en una frase. Publicar, enviar o pagar siempre lo confirmas tú.',
      en: 'You no longer need to know which specialist, skill or command to use: the coordinator understands from the conversation what you want, picks for you and adds the missing step. If you don’t ask for approval it just does it; if you do, it suggests it in one line. Publishing, sending or paying is always up to you.',
      pt: 'Você não precisa mais saber qual especialista, habilidade ou comando usar: o coordenador entende pela conversa o que você quer, escolhe por você e adiciona o passo que faltava. Se você não pede aprovação, ele faz sozinho; se pede, sugere em uma frase. Publicar, enviar ou pagar você sempre confirma.',
      fr: 'Plus besoin de savoir quel spécialiste, compétence ou commande utiliser : le coordinateur comprend d’après la conversation ce que vous voulez, choisit pour vous et ajoute l’étape manquante. Sans validation demandée, il le fait seul ; sinon, il le propose en une phrase. Publier, envoyer ou payer reste toujours votre décision.',
      zh: '你不必再知道该用哪个专家、技能或命令：协调者会从对话中理解你想要什么，替你选好，并补上缺的那一步。没开审批就直接做；开了审批就用一句话向你提议。发布、发送或付款始终由你确认。',
      hi: 'अब आपको यह जानने की ज़रूरत नहीं कि कौन सा विशेषज्ञ, कौशल या कमांड इस्तेमाल करें: समन्वयक बातचीत से समझता है कि आप क्या चाहते हैं, खुद चुनता है और छूटा हुआ कदम जोड़ देता है। अगर आप मंज़ूरी नहीं माँगते तो वह खुद कर देता है; माँगते हैं तो एक वाक्य में सुझाता है। प्रकाशित करना, भेजना या भुगतान हमेशा आप ही पक्का करते हैं।'
    }
  },
  {
    id: '2026-11-20-browse-tu-chrome',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Los agentes ya pueden usar tu Chrome de verdad, con tus sesiones',
      en: 'Agents can now use your real Chrome, with your logins',
      pt: 'Os agentes já podem usar seu Chrome de verdade, com suas sessões',
      fr: 'Les agents peuvent maintenant utiliser votre vrai Chrome, avec vos sessions',
      zh: '智能体现在可以使用你真正的 Chrome，带着你的登录状态',
      hi: 'एजेंट अब आपका असली Chrome, आपके लॉगिन के साथ, इस्तेमाल कर सकते हैं'
    },
    texto: {
      es: 'Añade «browse» en Extensiones: los agentes (también Hermes al coordinar) abren pestañas aparte en tu navegador, leen y pulsan, y te devuelven la pestaña cuando hay que entrar o pagar.',
      en: 'Add “browse” in Extensions: agents (Hermes too, while coordinating) open their own tabs in your browser, read and click, and hand the tab back when you need to log in or pay.',
      pt: 'Adicione «browse» em Extensões: os agentes (o Hermes também, ao coordenar) abrem abas próprias no seu navegador, leem e clicam, e devolvem a aba quando é preciso entrar ou pagar.',
      fr: 'Ajoutez « browse » dans Extensions : les agents (Hermes aussi, en coordonnant) ouvrent leurs propres onglets dans votre navigateur, lisent et cliquent, et vous rendent l’onglet pour vous connecter ou payer.',
      zh: '在“扩展”中添加“browse”：智能体（协调时的 Hermes 也可以）会在你的浏览器里单独开标签页，阅读和点击；需要登录或付款时把标签页交还给你。',
      hi: 'एक्सटेंशन में «browse» जोड़ें: एजेंट (समन्वय करते समय Hermes भी) आपके ब्राउज़र में अपने टैब खोलते हैं, पढ़ते और क्लिक करते हैं, और लॉगिन या भुगतान के समय टैब आपको लौटा देते हैं।'
    },
    abrir: 'ajustes:extensions',
    solo: 'equipo'
  },
  {
    id: '2026-11-20-tope-por-peticion',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'Tope de gasto por petición: si una tarea gasta demasiado en agentes de pago por uso, se pausa y te pregunta',
      en: 'Spending cap per request: if a task spends too much on pay-per-use agents, it pauses and asks you',
      pt: 'Limite de gasto por pedido: se uma tarefa gastar demais em agentes pagos por uso, ela pausa e pergunta',
      fr: 'Plafond de dépense par demande : si une tâche dépense trop en agents payés à l’usage, elle se met en pause et vous demande',
      zh: '单个请求的花费上限：任务在按用量付费的代理上花得太多时，会暂停并询问你',
      hi: 'प्रति अनुरोध खर्च सीमा: अगर कोई काम उपयोग-आधारित एजेंटों पर बहुत खर्च करे, तो वह रुककर आपसे पूछता है'
    }
  },
  {
    id: '2026-11-20-especialistas-tienda',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Especialistas de tienda, negocio, bolsa y SEO, listos para usar',
      en: 'Shop, business, stocks and SEO specialists, ready to use',
      pt: 'Especialistas de loja, negócio, bolsa e SEO, prontos para usar',
      fr: 'Des spécialistes boutique, business, Bourse et SEO, prêts à l’emploi',
      zh: '开箱即用的网店、业务、股票与 SEO 专家',
      hi: 'दुकान, व्यवसाय, शेयर बाज़ार और SEO के विशेषज्ञ, इस्तेमाल के लिए तैयार'
    },
    texto: {
      es: 'Pide «qué producto pruebo en mi tienda», «escribe la ficha y el anuncio», «qué dicen mis reseñas», «analiza mis ventas», «sube un 10 % estos precios», «hazlo como este vídeo», «analiza esta acción» o «por qué no salgo en Google ni en ChatGPT»: el equipo usa el método de cada oficio, te enseña los cambios antes de hacerlos y no inventa datos.',
      en: 'Ask “which product should I test in my shop”, “write the listing and the ad”, “what do my reviews say”, “analyze my sales”, “raise these prices 10%”, “make it like this video”, “analyze this stock” or “why don’t I show up on Google or ChatGPT”: the team uses each trade’s method, shows you changes before making them and never invents data.',
      pt: 'Peça «que produto testo na minha loja», «escreva a ficha e o anúncio», «o que dizem minhas avaliações», «analise minhas vendas», «suba 10 % estes preços», «faça como este vídeo», «analise esta ação» ou «por que não apareço no Google nem no ChatGPT»: a equipe usa o método de cada ofício, mostra as mudanças antes de fazê-las e não inventa dados.',
      fr: 'Demandez « quel produit tester dans ma boutique », « écris la fiche et la pub », « que disent mes avis », « analyse mes ventes », « augmente ces prix de 10 % », « fais-le comme cette vidéo », « analyse cette action » ou « pourquoi je n’apparais ni sur Google ni dans ChatGPT » : l’équipe suit la méthode de chaque métier, vous montre les changements avant de les faire et n’invente aucune donnée.',
      zh: '直接说“我的店该试哪个产品”“写商品详情和广告”“我的评价怎么说”“分析我的销售”“这些价格上调 10%”“照这个视频做一个”“分析这只股票”或“为什么 Google 和 ChatGPT 都找不到我”：团队会按各个行当的方法来做，修改前先给你看，绝不编造数据。',
      hi: '«मेरी दुकान में कौन सा उत्पाद आज़माऊँ», «लिस्टिंग और विज्ञापन लिखो», «मेरी समीक्षाएँ क्या कहती हैं», «मेरी बिक्री का विश्लेषण करो», «इन कीमतों को 10 % बढ़ाओ», «इस वीडियो जैसा बनाओ», «इस शेयर का विश्लेषण करो» या «मैं Google या ChatGPT में क्यों नहीं दिखता» कहें: टीम हर काम का तरीका अपनाती है, बदलाव करने से पहले दिखाती है और कोई डेटा नहीं गढ़ती।'
    }
  },
  {
    id: '2026-11-20-modelos-gpt62-gemini4',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'Nuevos modelos para elegir: GPT-6.2 Sol y Astra, Gemini 4 Hydrogen y Neon, y Fable 5.2 más barato',
      en: 'New models to pick: GPT-6.2 Sol and Astra, Gemini 4 Hydrogen and Neon, and a cheaper Fable 5.2',
      pt: 'Novos modelos para escolher: GPT-6.2 Sol e Astra, Gemini 4 Hydrogen e Neon, e Fable 5.2 mais barato',
      fr: 'Nouveaux modèles au choix : GPT-6.2 Sol et Astra, Gemini 4 Hydrogen et Neon, et Fable 5.2 moins cher',
      zh: '新增可选模型：GPT-6.2 Sol 和 Astra、Gemini 4 Hydrogen 和 Neon，以及更便宜的 Fable 5.2',
      hi: 'चुनने के लिए नए मॉडल: GPT-6.2 Sol और Astra, Gemini 4 Hydrogen और Neon, और सस्ता Fable 5.2'
    }
  },
  {
    id: '2026-11-20-sono-con',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'Voz para leer: al pulsar ▶, debajo de la voz pone con qué motor y voz ha sonado de verdad («Sonó con Piper · Claudia»)',
      en: 'Reading voice: when you press ▶, the voice card shows which engine and voice actually played (“Played with Piper · Claudia”)',
      pt: 'Voz de leitura: ao tocar ▶, aparece embaixo da voz com que motor e voz tocou de verdade («Tocou com Piper · Claudia»)',
      fr: 'Voix de lecture : quand tu appuies sur ▶, la carte indique avec quel moteur et quelle voix l’extrait a vraiment été joué (« Joué avec Piper · Claudia »)',
      zh: '朗读声音：点 ▶ 后，声音卡片下方会显示实际用的引擎和声音（「实际播放：Piper · Claudia」）',
      hi: 'पढ़ने की आवाज़: ▶ दबाने पर आवाज़ के नीचे दिखता है कि असल में कौन-सा इंजन और आवाज़ बजी («इससे बजा: Piper · Claudia»)'
    }
  },
  {
    id: '2026-11-20-copia-en-todas',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Copia de seguridad desde cualquier equipo y en kywai cloud',
      en: 'Backups from any device and in kywai cloud',
      pt: 'Backup de qualquer dispositivo e no kywai cloud',
      fr: 'Sauvegardes depuis n’importe quel appareil et dans kywai cloud',
      zh: '在任何设备和 kywai cloud 中备份',
      hi: 'किसी भी डिवाइस से और kywai cloud में बैकअप'
    },
    texto: {
      es: 'En Ajustes → General → Tus datos, «Guardar copia…» te descarga un archivo con tus chats, proyectos, agentes y ajustes, y «Cargar copia…» lo vuelve a poner. Ahora también desde el navegador, otro equipo conectado o tu cuenta de kywai cloud.',
      en: 'In Settings → General → Your data, “Save backup…” downloads a file with your chats, projects, agents and settings, and “Load backup…” puts it back. Now also from the browser, another connected device or your kywai cloud account.',
      pt: 'Em Ajustes → Geral → Seus dados, «Salvar backup…» baixa um arquivo com seus chats, projetos, agentes e ajustes, e «Carregar backup…» o restaura. Agora também pelo navegador, outro dispositivo conectado ou sua conta do kywai cloud.',
      fr: 'Dans Réglages → Général → Vos données, « Enregistrer une sauvegarde… » télécharge un fichier avec vos chats, projets, agents et réglages, et « Charger une sauvegarde… » le remet en place. Désormais aussi depuis le navigateur, un autre appareil connecté ou votre compte kywai cloud.',
      zh: '在 设置 → 通用 → 你的数据 中，“保存备份…”会下载一个包含你的聊天、项目、智能体和设置的文件，“加载备份…”可以把它恢复回来。现在也可以在浏览器、其他已连接设备或你的 kywai cloud 账号中使用。',
      hi: 'सेटिंग्स → सामान्य → आपका डेटा में, «बैकअप सेव करें…» आपकी चैट, प्रोजेक्ट, एजेंट और सेटिंग्स वाली फ़ाइल डाउनलोड करता है, और «बैकअप लोड करें…» उसे वापस लगाता है। अब ब्राउज़र, दूसरे जुड़े डिवाइस या आपके kywai cloud खाते से भी।'
    },
    abrir: 'ajustes:general'
  },
  {
    id: '2026-11-20-mi-youtube',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Mi YouTube: tus suscripciones y listas en la música',
      en: 'My YouTube: your subscriptions and playlists in Music',
      pt: 'Meu YouTube: suas inscrições e playlists na música',
      fr: 'Mon YouTube : vos abonnements et playlists dans Musique',
      zh: '我的 YouTube：在音乐中查看你的订阅和播放列表',
      hi: 'मेरा YouTube: संगीत में आपकी सदस्यताएँ और प्लेलिस्ट'
    },
    texto: {
      es: 'En Música → YouTube, «Conectar mi cuenta» te da un código para google.com/device. Después ves lo último de tus canales, tus listas y tus «Me gusta». Ya no sale el «Couldn’t sign you in» de Google.',
      en: 'In Music → YouTube, “Connect my account” gives you a code for google.com/device. Then you see the latest from your channels, your playlists and your liked videos. No more Google “Couldn’t sign you in”.',
      pt: 'Em Música → YouTube, «Conectar minha conta» dá um código para google.com/device. Depois você vê o mais recente dos seus canais, suas playlists e seus vídeos curtidos. Acabou o «Couldn’t sign you in» do Google.',
      fr: 'Dans Musique → YouTube, « Connecter mon compte » vous donne un code pour google.com/device. Ensuite vous voyez les nouveautés de vos chaînes, vos playlists et vos « J’aime ». Fini le « Couldn’t sign you in » de Google.',
      zh: '在 音乐 → YouTube 中，点击“连接我的账号”会得到一个用于 google.com/device 的代码。之后就能看到你关注频道的最新视频、你的播放列表和赞过的视频。不会再出现 Google 的“Couldn’t sign you in”。',
      hi: 'संगीत → YouTube में «मेरा खाता जोड़ें» google.com/device के लिए एक कोड देता है। फिर आप अपने चैनलों के नए वीडियो, अपनी प्लेलिस्ट और पसंद किए गए वीडियो देखते हैं। Google का «Couldn’t sign you in» अब नहीं आता।'
    }
  },
  {
    id: '2026-11-20-video-flotante',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Saca el vídeo de YouTube a una ventana flotante',
      en: 'Pop YouTube videos out to a floating window',
      pt: 'Leve o vídeo do YouTube para uma janela flutuante',
      fr: 'Sortez la vidéo YouTube dans une fenêtre flottante',
      zh: '把 YouTube 视频弹出到浮动窗口',
      hi: 'YouTube वीडियो को फ़्लोटिंग विंडो में निकालें'
    },
    texto: {
      es: 'En Música, el botón de imagen en imagen pone el vídeo en una ventanita siempre encima que mueves y redimensionas donde quieras, para ver vídeos mientras trabajas.',
      en: 'In Music, the picture-in-picture button puts the video in a small always-on-top window you can move and resize anywhere, so you can watch while you work.',
      pt: 'Em Música, o botão de imagem em imagem coloca o vídeo numa janelinha sempre por cima, que você move e redimensiona onde quiser, para ver vídeos enquanto trabalha.',
      fr: 'Dans Musique, le bouton image dans l’image place la vidéo dans une petite fenêtre toujours au premier plan, à déplacer et redimensionner où vous voulez, pour regarder en travaillant.',
      zh: '在“音乐”中，点击画中画按钮即可把视频放进一个始终置顶的小窗口，可随意移动和调整大小，边工作边看。',
      hi: 'संगीत में, पिक्चर-इन-पिक्चर बटन वीडियो को हमेशा ऊपर रहने वाली छोटी विंडो में रखता है, जिसे आप कहीं भी ले जा सकते हैं और आकार बदल सकते हैं, ताकि काम करते हुए वीडियो देख सकें।'
    }
  },
  {
    id: '2026-11-20-voces-ligeras-kittentts',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'Cuatro voces ligeras para leer en español (Lucía, Carmen, Javier y Diego, de KittenTTS): gratis, sin internet y también en kywai cloud',
      en: 'Four light Spanish reading voices (Lucía, Carmen, Javier and Diego, by KittenTTS): free, offline and also in kywai cloud',
      pt: 'Quatro vozes leves para ler em espanhol (Lucía, Carmen, Javier e Diego, do KittenTTS): grátis, sem internet e também no kywai cloud',
      fr: 'Quatre voix légères pour lire en espagnol (Lucía, Carmen, Javier et Diego, de KittenTTS) : gratuites, hors ligne et aussi dans kywai cloud',
      zh: '新增四个轻量西班牙语朗读声音（Lucía、Carmen、Javier 和 Diego，来自 KittenTTS）：免费、离线可用，kywai cloud 也有',
      hi: 'स्पेनिश में पढ़ने के लिए चार हल्की आवाज़ें (KittenTTS की Lucía, Carmen, Javier और Diego): मुफ़्त, बिना इंटरनेट और kywai cloud में भी'
    }
  },
  {
    id: '2026-11-20-voz-para-leer-sin-cambiazo',
    fecha: '2026-11-20',
    tipo: 'arreglo',
    titulo: {
      es: 'Voz para leer: si una voz no sale, la muestra ▶ dice por qué en vez de sonar con otra (Claudia, Daniela y Dora ya no suenan igual)',
      en: 'Reading voice: if a voice doesn’t work, the ▶ sample says why instead of playing another one (Claudia, Daniela and Dora no longer sound the same)',
      pt: 'Voz de leitura: se uma voz não funciona, a amostra ▶ diz o porquê em vez de tocar outra (Claudia, Daniela e Dora já não soam iguais)',
      fr: 'Voix de lecture : si une voix ne marche pas, l’extrait ▶ dit pourquoi au lieu d’en jouer une autre (Claudia, Daniela et Dora ne se ressemblent plus)',
      zh: '朗读声音：某个声音无法生成时，▶ 试听会说明原因，而不是换成别的声音（Claudia、Daniela 和 Dora 不再听起来一样）',
      hi: 'पढ़ने की आवाज़: अगर कोई आवाज़ नहीं बनती, तो ▶ नमूना दूसरी आवाज़ बजाने की जगह कारण बताता है (Claudia, Daniela और Dora अब एक जैसी नहीं लगतीं)'
    }
  },
  {
    id: '2026-11-20-pro-max-15-personas',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'kywai Pro Max: comparte cada proyecto con hasta 15 personas (antes 10)',
      en: 'kywai Pro Max: share each project with up to 15 people (was 10)',
      pt: 'kywai Pro Max: compartilhe cada projeto com até 15 pessoas (antes 10)',
      fr: 'kywai Pro Max : partagez chaque projet avec jusqu’à 15 personnes (10 avant)',
      zh: 'kywai Pro Max：每个项目最多可与 15 人共享（之前为 10 人）',
      hi: 'kywai Pro Max: हर प्रोजेक्ट 15 लोगों तक के साथ साझा करें (पहले 10)'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-20-mejorar-plan-2-clics',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'Mi cuenta → Plan y pagos: mejora tu plan en 2 clics, viendo lo que ganas y lo que pagas hoy',
      en: 'My account → Plan and payments: upgrade your plan in 2 clicks, seeing what you get and what you pay today',
      pt: 'Minha conta → Plano e pagamentos: faça upgrade em 2 cliques, vendo o que ganha e quanto paga hoje',
      fr: 'Mon compte → Forfait et paiements : passez au forfait supérieur en 2 clics, en voyant ce que vous gagnez et ce que vous payez aujourd’hui',
      zh: '我的账户 → 套餐与付款：两次点击即可升级，清楚看到新增内容和今天要付的金额',
      hi: 'मेरा खाता → प्लान और भुगतान: 2 क्लिक में अपना प्लान अपग्रेड करें, देखें कि क्या मिलता है और आज कितना देना है'
    },
    solo: 'nube'
  },
  {
    id: '2026-11-20-hindi-y-chino',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'kywai ya habla hindi (हिन्दी)',
      en: 'kywai now speaks Hindi (हिन्दी)',
      pt: 'O kywai agora fala hindi (हिन्दी)',
      fr: 'kywai parle maintenant hindi (हिन्दी)',
      zh: 'kywai 现在支持印地语（हिन्दी）',
      hi: 'kywai अब हिन्दी बोलता है'
    },
    texto: {
      es: 'Elige hindi en menú de la rueda → Idioma: la app, Órbita, Mi cuenta, la web, los correos y el instalador salen en hindi, con voces en hindi. El chino y el devanagari se leen bien en todos los temas.',
      en: 'Pick Hindi in gear menu → Language: the app, Órbita, My account, the website, the emails and the installer show in Hindi, with Hindi voices. Chinese and Devanagari now read well in every theme.',
      pt: 'Escolha hindi em menu da engrenagem → Idioma: o app, o Órbita, Minha conta, o site, os e-mails e o instalador aparecem em hindi, com vozes em hindi. O chinês e o devanágari ficam legíveis em todos os temas.',
      fr: 'Choisissez le hindi dans menu de la roue → Langue : l’app, Órbita, Mon compte, le site, les e-mails et l’installateur s’affichent en hindi, avec des voix en hindi. Le chinois et le devanagari se lisent bien dans tous les thèmes.',
      zh: '在 齿轮菜单 → 语言 中选择印地语：应用、Órbita、我的账户、网站、邮件和安装程序都会显示印地语，并配有印地语语音。中文和天城文在所有主题中都清晰易读。',
      hi: 'गियर मेनू → भाषा में हिन्दी चुनें: ऐप, Órbita, मेरा खाता, वेबसाइट, ईमेल और इंस्टॉलर हिन्दी में दिखते हैं, हिन्दी आवाज़ों के साथ। चीनी और देवनागरी अब हर थीम में साफ़ पढ़ी जाती हैं।'
    },
    abrir: 'ajustes:general'
  },
  {
    id: '2026-11-20-whatsapp',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Habla con kywai por WhatsApp',
      en: 'Talk to kywai on WhatsApp',
      pt: 'Fale com o kywai pelo WhatsApp',
      fr: 'Parle à kywai sur WhatsApp',
      zh: '通过 WhatsApp 和 kywai 对话',
      hi: 'WhatsApp पर kywai से बात करें'
    },
    texto: {
      es: 'Vincúlalo con un QR en Ajustes, como WhatsApp Web, y escribe en tu chat contigo mismo: tu equipo te contesta allí, con los archivos. Nunca lee ni escribe a tus contactos.',
      en: 'Link it with a QR code in Settings, like WhatsApp Web, and write in your chat with yourself: your team replies there, with the files. It never reads or writes to your contacts.',
      pt: 'Vincule com um QR em Ajustes, como o WhatsApp Web, e escreva no seu chat com você mesmo: sua equipe responde ali, com os arquivos. Nunca lê nem escreve para seus contatos.',
      fr: 'Associe-le avec un QR code dans Réglages, comme WhatsApp Web, et écris dans ta discussion avec toi-même : ton équipe te répond là, avec les fichiers. Il ne lit ni n’écrit jamais à tes contacts.',
      zh: '在设置里像 WhatsApp Web 一样扫码关联，然后在“给自己发消息”的聊天里写：团队会在那里回复你，附带文件。它从不读取或给你的联系人发消息。',
      hi: 'इसे सेटिंग्स में QR से जोड़ें, WhatsApp Web की तरह, और ख़ुद से अपनी चैट में लिखें: आपकी टीम वहीं फ़ाइलों के साथ जवाब देती है। यह आपके संपर्कों को कभी नहीं पढ़ता और न ही उन्हें लिखता है।'
    },
    abrir: 'ajustes:connection'
  },
  {
    id: '2026-11-20-actualizar-sin-clon',
    fecha: '2026-11-20',
    tipo: 'arreglo',
    titulo: {
      es: 'Las instalaciones compiladas en tu equipo vuelven a encontrar las versiones nuevas, sin pedir el código',
      en: 'Installs built on your computer find new versions again, without asking for the code',
      pt: 'As instalações compiladas no seu computador voltam a encontrar as versões novas, sem pedir o código',
      fr: 'Les installations compilées sur votre ordinateur retrouvent les nouvelles versions, sans demander le code',
      zh: '在你电脑上编译的安装又能找到新版本了，不再需要代码',
      hi: 'आपके कंप्यूटर पर कंपाइल किए इंस्टॉलेशन फिर से नए वर्शन ढूँढ लेते हैं, कोड माँगे बिना'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-20-novedades-notas-de-parche',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: '«Novedades» sale como notas de parche, también en kywai cloud y en la web',
      en: '“What’s new” now looks like patch notes, also in kywai cloud and on the web',
      pt: '«Novidades» aparece como notas de atualização, também no kywai cloud e na web',
      fr: '« Nouveautés » s’affiche comme des notes de version, aussi dans kywai cloud et sur le web',
      zh: '「新功能」改为更新说明的样式，kywai cloud 和网页版也会显示',
      hi: '“नया क्या है” अब पैच नोट्स जैसा दिखता है, kywai cloud और वेब पर भी'
    }
  },
  {
    id: '2026-11-20-espacio-2d-escenas',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Espacio 2D con escenas',
      en: '2D space with scenes',
      pt: 'Espaço 2D com cenários',
      fr: 'Espace 2D avec des scènes',
      zh: '带场景的 2D 空间',
      hi: 'दृश्यों वाला 2D स्पेस'
    },
    texto: {
      es: 'Además del 3D, ahora puedes ver a tu equipo en cuatro escenas dibujadas: Flujo, Mesa de ideas, Aldea y Tren nocturno. Los agentes caminan y se visitan mientras trabajan.',
      en: 'Besides 3D, you can now watch your team in four illustrated scenes: Flow, Idea table, Village and Night train. Agents walk around and visit each other while they work.',
      pt: 'Além do 3D, agora você pode ver sua equipe em quatro cenários ilustrados: Fluxo, Mesa de ideias, Aldeia e Trem noturno. Os agentes andam e se visitam enquanto trabalham.',
      fr: 'En plus de la 3D, tu peux voir ton équipe dans quatre scènes dessinées : Flux, Table à idées, Village et Train de nuit. Les agents marchent et se rendent visite en travaillant.',
      zh: '除了 3D，现在还能在四个手绘场景里看你的团队：流程、创意桌、村庄和夜行列车。智能体工作时会四处走动、互相串门。',
      hi: '3D के अलावा, अब आप अपनी टीम को चार चित्रित दृश्यों में देख सकते हैं: प्रवाह, विचारों की मेज़, गाँव और रात की ट्रेन। एजेंट काम करते हुए घूमते हैं और एक-दूसरे से मिलने जाते हैं।'
    }
  },
  {
    id: '2026-11-20-equipo-a-fondo',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Esfuerzo «Equipo a fondo»',
      en: '“Full team” effort',
      pt: 'Esforço «Equipe a fundo»',
      fr: 'Effort « Équipe à fond »',
      zh: '「全队出力」模式',
      hi: '“पूरी टीम” मेहनत'
    },
    texto: {
      es: 'Agentes de empresas distintas trabajan la misma tarea y se corrigen entre ellos. Si no están de acuerdo, lo dicen en la pizarra y el coordinador decide.',
      en: 'Agents from different companies work on the same task and check each other. If they disagree, they say so on the board and the coordinator decides.',
      pt: 'Agentes de empresas diferentes trabalham na mesma tarefa e corrigem uns aos outros. Se discordarem, dizem no quadro e o coordenador decide.',
      fr: 'Des agents de sociétés différentes travaillent sur la même tâche et se corrigent entre eux. S’ils ne sont pas d’accord, ils l’écrivent au tableau et le coordinateur tranche.',
      zh: '来自不同公司的智能体一起做同一个任务并互相纠错。意见不一时会写在白板上，由协调者决定。',
      hi: 'अलग-अलग कंपनियों के एजेंट एक ही काम पर काम करते हैं और एक-दूसरे को जाँचते हैं। अगर वे असहमत हों, तो बोर्ड पर कहते हैं और कोऑर्डिनेटर तय करता है।'
    }
  },
  {
    id: '2026-11-20-compartir-resultado',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Comparte un resultado con un enlace',
      en: 'Share a result with a link',
      pt: 'Compartilhe um resultado com um link',
      fr: 'Partage un résultat avec un lien',
      zh: '用链接分享结果',
      hi: 'नतीजा लिंक से शेयर करें'
    },
    texto: {
      es: 'Cualquier respuesta se puede compartir con un enlace: quien lo abre ve la respuesta, sus archivos y cómo se hizo.',
      en: 'Any answer can be shared with a link: whoever opens it sees the answer, its files and how it was made.',
      pt: 'Qualquer resposta pode ser compartilhada com um link: quem abre vê a resposta, os arquivos e como foi feita.',
      fr: 'N’importe quelle réponse se partage avec un lien : qui l’ouvre voit la réponse, ses fichiers et comment elle a été faite.',
      zh: '任何回答都能用链接分享：打开的人能看到回答、相关文件以及完成过程。',
      hi: 'कोई भी जवाब लिंक से शेयर किया जा सकता है: जो इसे खोलता है, वह जवाब, उसकी फ़ाइलें और यह कैसे बना, देखता है।'
    }
  },
  {
    id: '2026-11-20-telegram',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Habla con kywai por Telegram',
      en: 'Talk to kywai on Telegram',
      pt: 'Fale com o kywai pelo Telegram',
      fr: 'Parle à kywai sur Telegram',
      zh: '通过 Telegram 和 kywai 对话',
      hi: 'Telegram पर kywai से बात करें'
    },
    texto: {
      es: 'Conecta tu bot de Telegram en Ajustes y pide cosas a tu equipo desde allí; te contesta en el mismo chat.',
      en: 'Connect your Telegram bot in Settings and ask your team for things from there; it replies in the same chat.',
      pt: 'Conecte seu bot do Telegram em Ajustes e peça coisas à sua equipe por lá; ela responde no mesmo chat.',
      fr: 'Connecte ton bot Telegram dans Réglages et demande des choses à ton équipe depuis là-bas ; elle répond dans le même chat.',
      zh: '在设置里连接你的 Telegram 机器人，就能在那里给团队派活，回复也会发到同一个聊天里。',
      hi: 'सेटिंग्स में अपना Telegram बॉट जोड़ें और वहीं से अपनी टीम से चीज़ें माँगें; यह उसी चैट में जवाब देता है।'
    },
    abrir: 'ajustes:connection'
  },
  {
    id: '2026-11-20-voces-kittentts',
    fecha: '2026-11-20',
    tipo: 'destacado',
    titulo: {
      es: 'Leer en voz alta sin internet',
      en: 'Read aloud without internet',
      pt: 'Ler em voz alta sem internet',
      fr: 'Lecture à voix haute sans internet',
      zh: '无需联网即可朗读',
      hi: 'बिना इंटरनेट के पढ़कर सुनाएँ'
    },
    texto: {
      es: 'Cuatro voces ligeras nuevas que leen las respuestas gratis y sin conexión, también en kywai cloud.',
      en: 'Four new lightweight voices read answers for free and offline, also in kywai cloud.',
      pt: 'Quatro vozes leves novas leem as respostas de graça e sem conexão, também no kywai cloud.',
      fr: 'Quatre nouvelles voix légères lisent les réponses gratuitement et hors ligne, aussi dans kywai cloud.',
      zh: '四个新的轻量语音，免费离线朗读回答，kywai cloud 也能用。',
      hi: 'चार नई हल्की आवाज़ें जवाब मुफ़्त और ऑफ़लाइन पढ़ती हैं, kywai cloud में भी।'
    },
    abrir: 'ajustes:general'
  },
  {
    id: '2026-11-20-default-skills',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'El paquete «kywai default skills» viene puesto y trae 10 skills más',
      en: 'The “kywai default skills” pack comes installed with 10 more skills',
      pt: 'O pacote «kywai default skills» já vem instalado e traz 10 skills a mais',
      fr: 'Le pack « kywai default skills » est installé d’office et apporte 10 skills de plus',
      zh: '「kywai default skills」技能包默认安装，并新增 10 个技能',
      hi: '“kywai default skills” पैक 10 और स्किल के साथ इंस्टॉल आता है'
    }
  },
  {
    id: '2026-11-20-rutinas-vigia',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'Rutinas que solo despiertan a la IA si la página cambió o si pasa algo en tus apps',
      en: 'Routines that only wake the AI when a page changed or something happens in your apps',
      pt: 'Rotinas que só acordam a IA se a página mudou ou se algo acontece nos seus apps',
      fr: 'Des routines qui ne réveillent l’IA que si la page a changé ou s’il se passe quelque chose dans tes apps',
      zh: '例行任务只在网页有变化或你的应用里发生事情时才唤醒 AI',
      hi: 'रूटीन जो AI को तभी जगाते हैं जब कोई पेज बदले या आपके ऐप में कुछ हो'
    }
  },
  {
    id: '2026-11-20-investigacion-amplia',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'Investigación amplia: pide lo mismo para muchas cosas y cada una la investiga un agente',
      en: 'Wide research: ask the same about many things and each one gets its own agent',
      pt: 'Pesquisa ampla: peça o mesmo para muitas coisas e cada uma é pesquisada por um agente',
      fr: 'Recherche large : demande la même chose pour plusieurs sujets et chacun est étudié par un agent',
      zh: '广泛调研：对很多对象提同一个问题，每个对象由一个智能体去查',
      hi: 'विस्तृत रिसर्च: कई चीज़ों के बारे में एक ही सवाल पूछें और हर एक को अपना एजेंट मिलता है'
    }
  },
  {
    id: '2026-11-20-word-pdf',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'Los agentes hacen documentos Word y PDF de verdad',
      en: 'Agents make real Word and PDF documents',
      pt: 'Os agentes fazem documentos Word e PDF de verdade',
      fr: 'Les agents produisent de vrais documents Word et PDF',
      zh: '智能体能生成真正的 Word 和 PDF 文档',
      hi: 'एजेंट असली Word और PDF दस्तावेज़ बनाते हैं'
    }
  },
  {
    id: '2026-11-20-sugerencia-tab',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'El cuadro de escribir sugiere en gris lo siguiente que pedirías (Tab para aceptarlo)',
      en: 'The text box suggests in grey what you might ask next (Tab to accept)',
      pt: 'A caixa de texto sugere em cinza o que você pediria a seguir (Tab para aceitar)',
      fr: 'La zone de saisie suggère en gris ce que tu demanderais ensuite (Tab pour accepter)',
      zh: '输入框会用灰字提示你下一步可能想说的话（按 Tab 采用）',
      hi: 'टेक्स्ट बॉक्स धूसर रंग में सुझाता है कि आप आगे क्या पूछ सकते हैं (स्वीकार करने के लिए Tab)'
    }
  },
  {
    id: '2026-11-20-estilos-cotorra',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: '13 estilos nuevos para la cotorra en Ajustes y un Vidrio líquido más cristalino',
      en: '13 new styles for the parrot in Settings and a clearer Liquid glass theme',
      pt: '13 estilos novos para a caturrita em Ajustes e um Vidro líquido mais cristalino',
      fr: '13 nouveaux styles pour la perruche dans Réglages et un Verre liquide plus transparent',
      zh: '设置里新增 13 种鹦鹉风格，「液态玻璃」主题更通透',
      hi: 'सेटिंग्स में तोते की 13 नई शैलियाँ और ज़्यादा साफ़ लिक्विड ग्लास थीम'
    }
  },
  {
    id: '2026-11-20-pr-desde-cambios',
    fecha: '2026-11-20',
    tipo: 'mejora',
    titulo: {
      es: 'Comenta una línea del cambio de una tarea y crea su PR en GitHub con un clic',
      en: 'Comment on a line of a task’s changes and open its GitHub PR in one click',
      pt: 'Comente uma linha da mudança de uma tarefa e crie o PR no GitHub com um clique',
      fr: 'Commente une ligne des changements d’une tâche et crée sa PR GitHub en un clic',
      zh: '可以评论任务改动中的某一行，并一键创建 GitHub PR',
      hi: 'किसी काम के बदलावों की एक पंक्ति पर टिप्पणी करें और एक क्लिक में उसका GitHub PR खोलें'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-20-mac-compila',
    fecha: '2026-11-20',
    tipo: 'arreglo',
    titulo: {
      es: 'La versión de Mac vuelve a compilarse',
      en: 'The Mac version builds again',
      pt: 'A versão de Mac volta a compilar',
      fr: 'La version Mac se compile à nouveau',
      zh: 'Mac 版本恢复正常编译',
      hi: 'Mac वर्शन फिर से बनता है'
    },
    solo: 'equipo'
  },
  {
    id: '2026-11-20-webgl-2d',
    fecha: '2026-11-20',
    tipo: 'arreglo',
    titulo: {
      es: 'Si el equipo no puede abrir el 3D, el espacio arranca en 2D en vez de quedarse en blanco',
      en: 'If your computer can’t open 3D, the space starts in 2D instead of staying blank',
      pt: 'Se o computador não consegue abrir o 3D, o espaço começa em 2D em vez de ficar em branco',
      fr: 'Si l’ordinateur ne peut pas ouvrir la 3D, l’espace démarre en 2D au lieu de rester vide',
      zh: '如果电脑打不开 3D，空间会以 2D 启动，不再一片空白',
      hi: 'अगर आपका कंप्यूटर 3D नहीं खोल पाता, तो स्पेस ख़ाली रहने के बजाय 2D में शुरू होता है'
    }
  }
]
