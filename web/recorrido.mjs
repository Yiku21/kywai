// Portada: recorrido por las pantallas de kywai (capturas reales) y el sello de versión (que enlaza a la página Actualizaciones).
// Las capturas viven en assets/img/recorrido/<es|en>/ (el resto de idiomas usa las inglesas); las de SOLO_ES son de la app
// instalada y solo existen en español. «estudio» y «ordenador» son tarjetas HTML (no salen en el modo demo) y Órbita usa
// assets/img/movil-chat.jpg. Capturas de kywai 2.0 (8 dic 2026): estilo grafito con acento cobre, sin temas.
import { readFileSync } from 'node:fs'
// El sello de la portada sale de la versión que se descarga (descargas.json lo pone al día solo cada día): ya no se queda fija.
const _descargas = JSON.parse(readFileSync(new URL('./descargas.json', import.meta.url), 'utf8'))
export const VERSION_WEB = (_descargas.assets.map(a => /kywai-(\d+\.\d+)\.\d+/.exec(a.name)?.[1]).find(Boolean)) || '1.35'
export const PANTALLAS = ['inicio', 'chat', '3d', '2d', 'tablero', 'calendario', 'envivo', 'estudio', 'ordenador', 'nube', 'orbita']
const SOLO_ES = []
const ENTERAS = []

export const RECORRIDO = {
  es: {
    badge: 'Ya disponible', badgeMore: 'Mira lo nuevo',
    kicker: 'kywai por dentro', title: 'Todas sus pantallas, en un minuto.', note: 'Capturas reales de la app, con agentes simulados.', pause: 'Pausar el recorrido', play: 'Seguir el recorrido',
    tabs: [
      ["Inicio", "Lo primero al abrir kywai: un saludo, la caja para pedir lo que quieras, tus próximos eventos y lo último que hizo tu equipo.", ["Ideas", "Próximo", "Recientes"]],
      ['Chat y coordinador', 'Escribe una tarea. kywai / Hermes la divide, se la da a cada agente según lo que hace mejor y te enseña el plan en marcha.', ['Plan', 'Archivos', 'Voz']],
      ['Espacio 3D', 'Ves a tu equipo trabajar: quién tiene cada tarea, a quién espera y qué acaba de entregar.', ['Avisos en vivo', 'Música', 'Pantalla completa']],
      ['Espacio 2D', 'El mismo equipo dibujado, ligero para cualquier ordenador. Cuatro escenas: Flujo, Mesa, Aldea y Tren.', ['Sin tarjeta gráfica', '4 escenas']],
      ['Tablero', 'Deja tareas en «Por hacer» y el equipo las va moviendo hasta «Hecho». Lo que espera tu sí sale aparte.', ['Por hacer', 'Te espera', 'Hecho']],
      ["Calendario", "Rutinas, tareas, notas y recordatorios de tu equipo en un mes. Un clic en el día y ves qué toca y qué ya se hizo.", ["Rutinas", "Recordatorios", "Detalle del día"]],
      ["En vivo", "Cada agente en su tarjeta, con su terminal en directo: quién trabaja, quién espera y quién terminó. Amplía una y escríbele.", ["Terminales", "Estado", "@Agente"]],
      ['Estudio y reels', 'Vídeos, voces, imágenes y reels desde el chat. «/crecer» prepara una tanda de reels, la revisas en una rejilla y salen solos a su mejor hora.', ['/video', '/crecer', 'Película de producto', 'Mapa de reels']],
      ['Tu ordenador', 'Tus agentes usan los programas de tu PC: leen cada botón por su nombre, lo ves en vivo y lo paras cuando quieras. También desde la web o el móvil.', ['En vivo', 'Parar', 'Desde el móvil']],
      ['kywai Cloud', 'Tu kywai encendido las 24 horas en el navegador, con Mi cuenta para tus agentes, tu consumo y tus créditos.', ['24/7', 'Mi cuenta', 'Créditos']],
      ['Órbita en el móvil', 'Tu equipo en Android: escribe una tarea, mira el mundo y recibe los resultados.', ['Android', 'Avisos']],
    ],
    studio: [['/video', 'un vídeo de 30 s para presentar la tienda'], ['/crecer', '20 reels para que nos descubra gente nueva'], ['/video', 'película de producto de mi app, con estas capturas']],
    engines: 'Generar con', engineNames: ['Mi ChatGPT', 'Modelos locales', 'Nube'], studioNote: 'Ejemplos de órdenes del estudio.',
    pc: { title: 'Claude está usando tu ordenador', step: 'Escribiendo «Lista de la compra» en el Bloc de notas…', stop: 'Parar', note: 'Ejemplo de lo que ves mientras un agente usa tu PC.' },
  },
  en: {
    badge: 'Out now', badgeMore: 'See what’s new',
    kicker: 'Inside kywai', title: 'Every screen, in one minute.', note: 'Real app screenshots, with simulated agents.', pause: 'Pause the tour', play: 'Resume the tour',
    tabs: [
      ["Home", "The first thing when you open kywai: a greeting, the box to ask for anything, your upcoming events and what your team did last.", ["Ideas", "Coming up", "Recent"]],
      ['Chat and coordinator', 'Write a task. kywai / Hermes splits it, gives each agent what it does best and shows you the plan as it runs.', ['Plan', 'Files', 'Voice']],
      ['3D space', 'Watch your team work: who has each task, who they are waiting for and what they just delivered.', ['Live updates', 'Music', 'Full screen']],
      ['2D space', 'The same team, drawn and light enough for any computer. Four scenes: Flow, Desk, Village and Train.', ['No graphics card', '4 scenes']],
      ['Board', 'Drop tasks in “To do” and the team moves them to “Done”. Anything waiting for your OK is set apart.', ['To do', 'Waiting on you', 'Done']],
      ["Calendar", "Your team's routines, tasks, notes and reminders in one month. Click a day to see what's due and what's done.", ["Routines", "Reminders", "Day detail"]],
      ["Live", "Every agent on its own card with its terminal live: who is working, who is waiting and who is done. Open one and write to it.", ["Terminals", "Status", "@Agent"]],
      ['Studio and reels', 'Videos, voices, images and reels from the chat. “/crecer” prepares a batch of reels, you review it in a grid and they post themselves at their best time.', ['/video', '/crecer', 'Product film', 'Reel map']],
      ['Your computer', 'Your agents use the programs on your PC: they read every button by name, you watch it live and stop it whenever you want. From the web or your phone too.', ['Live', 'Stop', 'From your phone']],
      ['kywai Cloud', 'Your kywai running 24 hours a day in the browser, with My account for your agents, usage and credits.', ['24/7', 'My account', 'Credits']],
      ['Órbita on your phone', 'Your team on Android: write a task, watch the world and get the results.', ['Android', 'Notifications']],
    ],
    studio: [['/video', 'a 30-second video to present the shop'], ['/crecer', '20 reels so new people discover us'], ['/video', 'product film of my app, with these screenshots']],
    engines: 'Create with', engineNames: ['My ChatGPT', 'Local models', 'Cloud'], studioNote: 'Example studio commands.',
    pc: { title: 'Claude is using your computer', step: 'Typing “Shopping list” in Notepad…', stop: 'Stop', note: 'Example of what you see while an agent uses your PC.' },
  },
  pt: {
    badge: 'Já disponível', badgeMore: 'Veja as novidades',
    kicker: 'kywai por dentro', title: 'Todas as telas, em um minuto.', note: 'Capturas reais do app, com agentes simulados.', pause: 'Pausar o tour', play: 'Continuar o tour',
    tabs: [
      ["Início", "A primeira coisa ao abrir o kywai: uma saudação, a caixa para pedir o que quiser, seus próximos eventos e o que sua equipe fez por último.", ["Ideias", "Próximo", "Recentes"]],
      ['Chat e coordenador', 'Escreva uma tarefa. kywai / Hermes a divide, entrega a cada agente o que ele faz melhor e mostra o plano em andamento.', ['Plano', 'Arquivos', 'Voz']],
      ['Espaço 3D', 'Veja sua equipe trabalhar: quem tem cada tarefa, por quem espera e o que acabou de entregar.', ['Avisos ao vivo', 'Música', 'Tela cheia']],
      ['Espaço 2D', 'A mesma equipe desenhada, leve para qualquer computador. Quatro cenas: Fluxo, Mesa, Aldeia e Trem.', ['Sem placa de vídeo', '4 cenas']],
      ['Quadro', 'Deixe tarefas em «A fazer» e a equipe as leva até «Feito». O que espera o seu sim fica à parte.', ['A fazer', 'Espera por você', 'Feito']],
      ["Calendário", "Rotinas, tarefas, notas e lembretes da sua equipe em um mês. Um clique no dia e você vê o que falta e o que já foi feito.", ["Rotinas", "Lembretes", "Detalhe do dia"]],
      ["Ao vivo", "Cada agente no seu cartão, com o terminal ao vivo: quem trabalha, quem espera e quem terminou. Amplie um e escreva para ele.", ["Terminais", "Estado", "@Agente"]],
      ['Estúdio e reels', 'Vídeos, vozes, imagens e reels no chat. «/crecer» prepara um lote de reels, você revisa numa grade e eles saem sozinhos no melhor horário.', ['/video', '/crecer', 'Filme de produto', 'Mapa de reels']],
      ['Seu computador', 'Seus agentes usam os programas do seu PC: leem cada botão pelo nome, você vê ao vivo e para quando quiser. Também pela web ou pelo celular.', ['Ao vivo', 'Parar', 'Pelo celular']],
      ['kywai Cloud', 'Seu kywai ligado 24 horas no navegador, com Minha conta para agentes, consumo e créditos.', ['24/7', 'Minha conta', 'Créditos']],
      ['Órbita no celular', 'Sua equipe no Android: escreva uma tarefa, veja o mundo e receba os resultados.', ['Android', 'Avisos']],
    ],
    studio: [['/video', 'um vídeo de 30 s para apresentar a loja'], ['/crecer', '20 reels para gente nova nos descobrir'], ['/video', 'filme de produto do meu app, com estas capturas']],
    engines: 'Gerar com', engineNames: ['Meu ChatGPT', 'Modelos locais', 'Nuvem'], studioNote: 'Exemplos de comandos do estúdio.',
    pc: { title: 'Claude está usando seu computador', step: 'Escrevendo «Lista de compras» no Bloco de notas…', stop: 'Parar', note: 'Exemplo do que você vê enquanto um agente usa seu PC.' },
  },
  fr: {
    badge: 'Disponible', badgeMore: 'Voir les nouveautés',
    kicker: 'kywai de l’intérieur', title: 'Tous ses écrans, en une minute.', note: 'Captures réelles de l’app, avec des agents simulés.', pause: 'Mettre la visite en pause', play: 'Reprendre la visite',
    tabs: [
      ["Accueil", "La première chose en ouvrant kywai : un bonjour, la zone pour demander ce que vous voulez, vos prochains événements et le dernier travail de votre équipe.", ["Idées", "À venir", "Récents"]],
      ['Chat et coordinateur', 'Écrivez une tâche. kywai / Hermes la découpe, confie à chaque agent ce qu’il fait le mieux et montre le plan en cours.', ['Plan', 'Fichiers', 'Voix']],
      ['Espace 3D', 'Regardez votre équipe travailler : qui a chaque tâche, qui elle attend et ce qu’elle vient de livrer.', ['En direct', 'Musique', 'Plein écran']],
      ['Espace 2D', 'La même équipe dessinée, légère pour tout ordinateur. Quatre scènes : Flux, Bureau, Village et Train.', ['Sans carte graphique', '4 scènes']],
      ['Tableau', 'Déposez des tâches dans « À faire » et l’équipe les mène jusqu’à « Fait ». Ce qui attend votre accord est à part.', ['À faire', 'Vous attend', 'Fait']],
      ["Calendrier", "Routines, tâches, notes et rappels de votre équipe sur un mois. Un clic sur un jour et vous voyez ce qui est prévu et ce qui est fait.", ["Routines", "Rappels", "Détail du jour"]],
      ["En direct", "Chaque agent sur sa carte, avec son terminal en direct : qui travaille, qui attend, qui a fini. Agrandissez-en une et écrivez-lui.", ["Terminaux", "État", "@Agent"]],
      ['Studio et reels', 'Vidéos, voix, images et reels depuis le chat. « /crecer » prépare une série de reels, vous la vérifiez dans une grille et ils sortent seuls à la meilleure heure.', ['/video', '/crecer', 'Film produit', 'Carte des reels']],
      ['Votre ordinateur', 'Vos agents utilisent les programmes de votre PC : ils lisent chaque bouton par son nom, vous regardez en direct et arrêtez quand vous voulez. Aussi depuis le web ou le mobile.', ['En direct', 'Arrêter', 'Depuis le mobile']],
      ['kywai Cloud', 'Votre kywai allumé 24 h/24 dans le navigateur, avec Mon compte pour vos agents, votre consommation et vos crédits.', ['24/7', 'Mon compte', 'Crédits']],
      ['Órbita sur mobile', 'Votre équipe sur Android : écrivez une tâche, regardez le monde et recevez les résultats.', ['Android', 'Notifications']],
    ],
    studio: [['/video', 'une vidéo de 30 s pour présenter la boutique'], ['/crecer', '20 reels pour que de nouvelles personnes nous découvrent'], ['/video', 'film produit de mon app, avec ces captures']],
    engines: 'Créer avec', engineNames: ['Mon ChatGPT', 'Modèles locaux', 'Cloud'], studioNote: 'Exemples de commandes du studio.',
    pc: { title: 'Claude utilise votre ordinateur', step: 'Écrit « Liste de courses » dans le Bloc-notes…', stop: 'Arrêter', note: 'Exemple de ce que vous voyez pendant qu’un agent utilise votre PC.' },
  },
  zh: {
    badge: '现已推出', badgeMore: '查看新功能',
    kicker: '走进 kywai', title: '一分钟看完所有界面。', note: '应用的真实截图，智能体为模拟数据。', pause: '暂停浏览', play: '继续浏览',
    tabs: [
      ["首页", "打开 kywai 的第一屏：问候、想要什么都能提的输入框、接下来的日程，以及团队最近做了什么。", ["灵感", "接下来", "最近"]],
      ['聊天与协调者', '写下一个任务。kywai / Hermes 会拆分任务，按各自所长分配给每个智能体，并实时展示计划。', ['计划', '文件', '语音']],
      ['3D 空间', '看着你的团队工作：谁负责哪个任务、在等谁、刚交付了什么。', ['实时提醒', '音乐', '全屏']],
      ['2D 空间', '同一个团队的手绘版本，任何电脑都能流畅运行。四个场景：流程、桌面、村庄和火车。', ['无需显卡', '4 个场景']],
      ['看板', '把任务放进“待办”，团队会一路推进到“完成”。等你确认的事项单独列出。', ['待办', '等你确认', '完成']],
      ["日历", "团队的例行任务、任务、笔记和提醒，一个月一目了然。点一天就能看到要做什么、做完了什么。", ["例行任务", "提醒", "当天详情"]],
      ["实时", "每个智能体一张卡片，终端实时显示：谁在工作、谁在等待、谁已完成。放大一张就能直接给它写消息。", ["终端", "状态", "@智能体"]],
      ['工作室与短视频', '在聊天里制作视频、语音、图片和短视频。“/crecer”准备一批短视频，你在网格里检查，它们会在最佳时间自动发布。', ['/video', '/crecer', '产品影片', '短视频地图']],
      ['你的电脑', '你的智能体使用你电脑上的程序：按名称识别每个按钮，你可以实时观看并随时停止。也能从网页或手机操作。', ['实时', '停止', '从手机']],
      ['kywai Cloud', '你的 kywai 在浏览器中 24 小时运行，“我的账户”里管理智能体、用量和点数。', ['24/7', '我的账户', '点数']],
      ['手机上的 Órbita', '在 Android 上使用你的团队：写任务、看世界、收结果。', ['Android', '通知']],
    ],
    studio: [['/video', '做一个 30 秒的店铺介绍视频'], ['/crecer', '20 条短视频，让新的人发现我们'], ['/video', '用这些截图做我的应用的产品影片']],
    engines: '生成方式', engineNames: ['我的 ChatGPT', '本地模型', '云端'], studioNote: '工作室指令示例。',
    pc: { title: 'Claude 正在使用你的电脑', step: '正在记事本里输入“购物清单”…', stop: '停止', note: '智能体使用你的电脑时你看到的画面示例。' },
  },
  hi: {
    badge: 'अब उपलब्ध', badgeMore: 'नया क्या है देखें',
    kicker: 'kywai के अंदर', title: 'हर स्क्रीन, एक मिनट में।', note: 'ऐप के असली स्क्रीनशॉट, सिम्युलेटेड एजेंटों के साथ।', pause: 'टूर रोकें', play: 'टूर जारी रखें',
    tabs: [
      ["होम", "kywai खोलते ही सबसे पहले: अभिवादन, कुछ भी माँगने का बॉक्स, आपके अगले इवेंट और आपकी टीम ने आख़िरी में क्या किया।", ["आइडिया", "आगे", "हाल के"]],
      ['चैट और कोऑर्डिनेटर', 'एक काम लिखें। kywai / Hermes उसे बाँटता है, हर एजेंट को वही देता है जो वह सबसे अच्छा करता है और चलती योजना दिखाता है।', ['योजना', 'फ़ाइलें', 'आवाज़']],
      ['3D स्पेस', 'अपनी टीम को काम करते देखें: कौन सा काम किसके पास है, वह किसका इंतज़ार कर रहा है और उसने अभी क्या सौंपा।', ['लाइव सूचनाएँ', 'संगीत', 'पूरी स्क्रीन']],
      ['2D स्पेस', 'वही टीम, चित्रों में, किसी भी कंप्यूटर पर हल्की। चार दृश्य: फ़्लो, मेज़, गाँव और ट्रेन।', ['ग्राफ़िक्स कार्ड की ज़रूरत नहीं', '4 दृश्य']],
      ['बोर्ड', 'काम «करना है» में रखें और टीम उन्हें «हो गया» तक ले जाती है। आपकी मंज़ूरी वाले काम अलग दिखते हैं।', ['करना है', 'आपका इंतज़ार', 'हो गया']],
      ["कैलेंडर", "आपकी टीम की रूटीन, टास्क, नोट्स और रिमाइंडर एक महीने में। किसी दिन पर क्लिक करें और देखें क्या बाकी है और क्या हो गया।", ["रूटीन", "रिमाइंडर", "दिन का ब्योरा"]],
      ["लाइव", "हर एजेंट अपने कार्ड पर, अपने टर्मिनल के साथ लाइव: कौन काम कर रहा है, कौन इंतज़ार में है और किसने पूरा किया। किसी को बड़ा करें और उसे लिखें।", ["टर्मिनल", "स्थिति", "@एजेंट"]],
      ['स्टूडियो और रील', 'चैट से वीडियो, आवाज़, तस्वीरें और रील। «/crecer» रीलों का एक बैच बनाता है, आप उसे ग्रिड में देखते हैं और वे अपने सबसे अच्छे समय पर खुद पोस्ट होती हैं।', ['/video', '/crecer', 'प्रोडक्ट फ़िल्म', 'रील मैप']],
      ['आपका कंप्यूटर', 'आपके एजेंट आपके PC के प्रोग्राम चलाते हैं: हर बटन को उसके नाम से पढ़ते हैं, आप लाइव देखते हैं और जब चाहें रोक देते हैं। वेब या फ़ोन से भी।', ['लाइव', 'रोकें', 'फ़ोन से']],
      ['kywai Cloud', 'आपका kywai ब्राउज़र में 24 घंटे चालू, एजेंटों, उपयोग और क्रेडिट के लिए «मेरा खाता» के साथ।', ['24/7', 'मेरा खाता', 'क्रेडिट']],
      ['फ़ोन पर Órbita', 'Android पर आपकी टीम: काम लिखें, दुनिया देखें और नतीजे पाएँ।', ['Android', 'सूचनाएँ']],
    ],
    studio: [['/video', 'दुकान के परिचय के लिए 30 सेकंड का वीडियो'], ['/crecer', '20 रील ताकि नए लोग हमें खोजें'], ['/video', 'इन स्क्रीनशॉट से मेरे ऐप की प्रोडक्ट फ़िल्म']],
    engines: 'इससे बनाएँ', engineNames: ['मेरा ChatGPT', 'लोकल मॉडल', 'क्लाउड'], studioNote: 'स्टूडियो कमांड के उदाहरण।',
    pc: { title: 'Claude आपका कंप्यूटर चला रहा है', step: 'नोटपैड में «खरीदारी की सूची» लिख रहा है…', stop: 'रोकें', note: 'जब कोई एजेंट आपका PC चलाता है तब आप जो देखते हैं उसका उदाहरण।' },
  },
}

/** El recorrido de 12 pestañas y el sello de la versión. */
export function renderRecorrido({ r, lang, base, esc, badgeUrl }) {
  const carpeta = lang === 'es' ? 'es' : 'en'
  const imagen = id => id === 'orbita' ? `${base}assets/img/movil-chat.jpg` : `${base}assets/img/recorrido/${SOLO_ES.includes(id) ? 'es' : carpeta}/${id}.webp`
  const estudio = `<div class="tour-studio">${r.studio.map(([cmd, txt]) => `<p><code>${esc(cmd)}</code>${esc(txt)}</p>`).join('')}<p class="tour-engines"><span>${esc(r.engines)}</span>${r.engineNames.map(n => `<b>${esc(n)}</b>`).join('')}</p><small>${esc(r.studioNote)}</small></div>`
  const ordenador = `<div class="tour-pc"><p class="tour-pc-bar"><span aria-hidden="true"></span>${esc(r.pc.title)}</p><div class="tour-pc-screen" aria-hidden="true"><i></i><b></b></div><p class="tour-pc-step">${esc(r.pc.step)}</p><p class="tour-pc-row"><span class="tour-pc-stop">${esc(r.pc.stop)}</span><kbd>⌃⌥⎋</kbd></p><small>${esc(r.pc.note)}</small></div>`
  const alto = { orbita: 727 }
  const ancho = { orbita: 460 }
  const tabs = PANTALLAS.map((id, i) => `<button type="button" role="tab" id="tour-tab-${id}" aria-controls="tour-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(r.tabs[i][0])}</button>`).join('')
  const panels = PANTALLAS.map((id, i) => {
    const [name, body, chips] = r.tabs[i]
    const shot = id === 'estudio' ? estudio : id === 'ordenador' ? ordenador : `<img src="${imagen(id)}" alt="${esc(name + '. ' + body)}" width="${ancho[id] || 1600}" height="${alto[id] || 900}" loading="${i === 0 ? 'eager' : 'lazy'}"${i === 0 ? ' fetchpriority="high"' : ''}>`
    return `<div class="tour-panel" id="tour-${id}" role="tabpanel" aria-labelledby="tour-tab-${id}" tabindex="0"${i ? ' hidden' : ''}><div class="tour-shot tour-shot-${id}${ENTERAS.includes(id) ? ' tour-shot-entera' : ''}">${shot}</div><div class="tour-copy"><h3>${esc(name)}</h3><p>${esc(body)}</p><ul class="tour-chips">${chips.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div></div>`
  }).join('')
  const tour = `<figure class="product-tour" id="video" data-tour><div class="product-stage-bar"><span class="stage-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(r.kicker)} · ${esc(r.title)}</span><button type="button" class="tour-toggle" data-tour-toggle data-label-pause="${esc(r.pause)}" data-label-play="${esc(r.play)}" aria-label="${esc(r.pause)}" title="${esc(r.pause)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="tour-ico-pause" d="M8 5v14M16 5v14"/><path class="tour-ico-play" d="m8 5 11 7-11 7Z"/></svg></button></div><div class="tour-tabs" role="tablist" aria-label="${esc(r.kicker)}">${tabs}</div>${panels}<figcaption>${esc(r.note)}</figcaption></figure>`
  const badge = `<a class="release-badge" href="${badgeUrl}"><strong>kywai 2.0</strong><span>${esc(r.badge)}</span><span class="release-badge-more">${esc(r.badgeMore)} →</span></a>`
  return { tour, badge }
}
