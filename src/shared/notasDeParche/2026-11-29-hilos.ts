import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-hilos',
  fecha: '2026-11-29',
  tipo: 'destacado',
  titulo: {
    es: 'Hilos: el chat principal sigue libre mientras lo grande se hace aparte',
    en: 'Threads: the main chat stays free while big jobs run on the side',
    pt: 'Threads: o chat principal fica livre enquanto o trabalho grande é feito à parte',
    fr: 'Fils : le chat principal reste libre pendant que les gros travaux avancent à côté',
    zh: '线程：大任务在一旁进行，主聊天保持空闲',
    hi: 'थ्रेड: बड़ा काम अलग चलता है और मुख्य चैट खाली रहती है'
  },
  texto: {
    es: 'Con «Hilos» encendido (menú de la rueda → Agentes), el coordinador puede abrir un hilo para un encargo grande: una conversación propia, con su equipo, que cuelga de tu chat en la barra lateral con un punto de estado (te necesita, trabajando, falló, listo). Cuando el equipo termina, abajo del chat sale el enlace al hilo. Tus mensajes que continúan un hilo le llegan tal cual los escribiste. También puedes abrir uno tú con «+ Hilo» y darlo por terminado con «Resolver». Viene apagado; además puedes medir cómo va hoy tu chat para comparar después.',
    en: 'With “Threads” turned on (gear menu → Agents), the coordinator can open a thread for a big job: its own conversation, with its own team, hanging off your chat in the sidebar with a status dot (needs you, working, failed, done). When the team finishes, a link to the thread appears at the bottom of the chat. Your messages that continue a thread reach it exactly as you wrote them. You can also open one yourself with “+ Thread” and close it with “Resolve”. It ships off; you can also measure how your chat does today to compare later.',
    pt: 'Com «Threads» ligado (menu da engrenagem → Agentes), o coordenador pode abrir uma thread para um trabalho grande: uma conversa própria, com sua equipe, pendurada no seu chat na barra lateral com um ponto de estado (precisa de você, trabalhando, falhou, pronto). Quando a equipe termina, aparece embaixo do chat o link da thread. Suas mensagens que continuam uma thread chegam a ela exatamente como você escreveu. Você também pode abrir uma com «+ Thread» e encerrá-la com «Resolver». Vem desligado; dá para medir como seu chat vai hoje para comparar depois.',
    fr: 'Avec « Fils » activé (menu de la roue → Agents), le coordinateur peut ouvrir un fil pour un gros travail : une conversation à part, avec son équipe, accrochée à votre chat dans la barre latérale avec un point d’état (a besoin de vous, en cours, échoué, prêt). Quand l’équipe a fini, un lien vers le fil apparaît en bas du chat. Vos messages qui prolongent un fil lui arrivent tels que vous les avez écrits. Vous pouvez aussi en ouvrir un avec « + Fil » et le clore avec « Résoudre ». Désactivé par défaut ; vous pouvez aussi mesurer le chat aujourd’hui pour comparer ensuite.',
    zh: '开启“线程”（齿轮菜单 → 智能体）后，协调者可以为大任务开一个线程：一个独立的对话，有自己的团队，挂在侧边栏你的聊天下面，并带有状态点（需要你、进行中、失败、完成）。团队完成后，聊天下方会出现该线程的链接。你接着某个线程说的话会原样转给它。你也可以用“+ 线程”自己开一个，并用“已解决”收尾。默认关闭；你还可以先测一下现在聊天的表现，以便之后对比。',
    hi: '“थ्रेड” चालू करने पर (गियर मेनू → एजेंट) कोऑर्डिनेटर किसी बड़े काम के लिए थ्रेड खोल सकता है: अपनी टीम वाली अलग बातचीत, जो साइडबार में आपकी चैट के नीचे स्थिति-बिंदु (आपकी ज़रूरत, चल रहा, विफल, तैयार) के साथ दिखती है। टीम का काम पूरा होने पर चैट के नीचे थ्रेड का लिंक दिखता है। थ्रेड को आगे बढ़ाने वाले आपके संदेश उसे वैसे ही पहुँचते हैं जैसे आपने लिखे। आप “+ थ्रेड” से खुद भी खोल सकते हैं और “हल हुआ” से बंद कर सकते हैं। यह बंद आता है; बाद में तुलना के लिए आज की चैट को नाप भी सकते हैं।'
  }
} satisfies PatchNote
