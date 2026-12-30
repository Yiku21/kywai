import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-en-vivo-pestana-del-panel',
  fecha: '2026-12-01',
  tipo: 'destacado',
  titulo: {
    es: '«En vivo» ahora es una opción de la barra, y sigue al chat que miras',
    en: '“Live” is now an option in the bar, and follows the chat you are looking at',
    pt: '«Em direto» agora é uma opção da barra e acompanha o chat que está a ver',
    fr: '« En direct » devient une option de la barre et suit le chat que vous regardez',
    zh: '“实时”现在是工具栏里的一个选项，并跟随你正在看的聊天',
    hi: '«लाइव» अब बार का एक विकल्प है और आप जिस चैट को देख रहे हैं उसके साथ चलता है'
  },
  texto: {
    es: 'Junto a 3D, 2D y la música, la barra del panel de la derecha tiene el botón «En vivo». Al pulsarlo ocupa todo el panel y enseña, agente por agente, el código que escribe y los comandos que ejecuta, aunque ahora no esté pasando nada: quien ya terminó se queda con su último paso. Si cambias de proyecto o de chat, se actualiza solo y enseña el equipo de ese. Volver a pulsarlo (o 3D / 2D) te devuelve al espacio. Con «Agentes» apagado en Ajustes, «En vivo» tampoco sale. En Órbita y el iPhone, la tarjeta «Equipo en vivo» también se ve sin actividad y sigue al chat abierto.',
    en: 'Next to 3D, 2D and music, the right panel’s bar has a “Live” button. Press it and it fills the whole panel, showing agent by agent the code they type and the commands they run, even when nothing is happening right now: anyone who has finished keeps their last step on screen. If you switch project or chat it updates by itself and shows that team. Press it again (or 3D / 2D) to go back to the space. With “Agents” turned off in Settings, “Live” is hidden too. In Órbita and on iPhone, the “Live team” card also shows when nothing is happening and follows the open chat.',
    pt: 'Ao lado de 3D, 2D e da música, a barra do painel da direita tem o botão «Em direto». Ao tocar, ocupa todo o painel e mostra, agente a agente, o código que escreve e os comandos que executa, mesmo que agora não esteja a acontecer nada: quem já terminou fica com o seu último passo. Se mudar de projeto ou de chat, atualiza-se sozinho e mostra a equipa desse. Tocar de novo (ou em 3D / 2D) devolve-o ao espaço. Com «Agentes» desligado nas Definições, «Em direto» também não aparece. Na Órbita e no iPhone, o cartão «Equipa em direto» também aparece sem atividade e acompanha o chat aberto.',
    fr: 'À côté de 3D, 2D et de la musique, la barre du panneau de droite a un bouton « En direct ». Il occupe tout le panneau et montre, agent par agent, le code qu’il écrit et les commandes qu’il exécute, même quand rien ne se passe pour l’instant : celui qui a terminé garde sa dernière étape à l’écran. Si vous changez de projet ou de chat, il se met à jour tout seul et montre l’équipe de celui-ci. Appuyez de nouveau (ou sur 3D / 2D) pour revenir à l’espace. Avec « Agents » désactivé dans les Réglages, « En direct » n’apparaît pas non plus. Dans Órbita et sur iPhone, la carte « Équipe en direct » s’affiche aussi sans activité et suit le chat ouvert.',
    zh: '在 3D、2D 和音乐旁边，右侧面板的工具栏新增了“实时”按钮。点击后它会占满整个面板，逐个智能体显示它正在输入的代码和运行的命令；即使现在什么都没发生也能看到——已完成的智能体会保留它最后一步。切换项目或聊天时会自动刷新，显示对应的团队。再次点击（或点 3D / 2D）即可回到空间。如果在设置里关闭了“智能体”，“实时”也不会出现。在 Órbita 和 iPhone 上，“团队实时动态”卡片在没有活动时也会显示，并跟随当前打开的聊天。',
    hi: '3D, 2D और संगीत के बगल में दाएँ पैनल की बार में «लाइव» बटन है। दबाने पर यह पूरे पैनल में खुलता है और एजेंट-दर-एजेंट दिखाता है कि वे कौन-सा कोड लिख रहे हैं और कौन-से कमांड चला रहे हैं, भले ही अभी कुछ न हो रहा हो: जो पूरा कर चुका है उसका आख़िरी चरण स्क्रीन पर रहता है। प्रोजेक्ट या चैट बदलने पर यह अपने आप अपडेट होकर उसकी टीम दिखाता है। दोबारा दबाने (या 3D / 2D दबाने) पर स्पेस पर लौट आते हैं। सेटिंग्स में «एजेंट» बंद हों तो «लाइव» भी नहीं दिखता। Órbita और iPhone पर «लाइव टीम» कार्ड बिना गतिविधि के भी दिखता है और खुली चैट के साथ चलता है।'
  }
} satisfies PatchNote
