import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-hilos-por-estado',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'El panel de hilos, ordenado como en Claude',
    en: 'The threads panel, sorted like in Claude',
    pt: 'O painel de threads, organizado como no Claude',
    fr: 'Le panneau des fils, classé comme dans Claude',
    zh: '线程面板按 Claude 的方式分类',
    hi: 'थ्रेड पैनल, Claude की तरह छँटा हुआ'
  },
  texto: {
    es: 'Los hilos del panel van en tres secciones que se pliegan: «Esperando tu respuesta», «Trabajando» y «Sin actividad», cada una con su número. Cada hilo dice cuándo fue, qué hace o qué te pide, y debajo su PR. Arriba hay un buscador.',
    en: 'Threads in the panel are in three sections you can fold: «Waiting for your reply», «Working» and «No activity», each with its count. Each thread shows when it last moved, what it is doing or what it needs from you, and its PR below. There is a search box at the top.',
    pt: 'Os threads do painel ficam em três seções que se recolhem: «Esperando sua resposta», «Trabalhando» e «Sem atividade», cada uma com seu número. Cada thread mostra quando foi, o que está fazendo ou o que pede a você, e embaixo o seu PR. Em cima há uma busca.',
    fr: 'Les fils du panneau sont rangés en trois sections repliables : « En attente de votre réponse », « En cours » et « Sans activité », chacune avec son nombre. Chaque fil indique quand il a bougé, ce qu’il fait ou ce qu’il vous demande, et sa PR en dessous. Une recherche se trouve en haut.',
    zh: '面板里的线程分成三个可折叠的部分：「等待你的回复」「工作中」和「无活动」，每部分都有数量。每个线程显示最近一次的时间、正在做什么或需要你做什么，下面是它的 PR。顶部有搜索框。',
    hi: 'पैनल के थ्रेड तीन मुड़ने वाले हिस्सों में हैं: «आपके जवाब का इंतज़ार», «काम चल रहा है» और «कोई गतिविधि नहीं», हर एक के साथ उसकी गिनती। हर थ्रेड बताता है कि आख़िरी बार कब हिला, क्या कर रहा है या आपसे क्या चाहिए, और नीचे उसका PR। ऊपर खोज बॉक्स है।'
  }
} satisfies PatchNote
