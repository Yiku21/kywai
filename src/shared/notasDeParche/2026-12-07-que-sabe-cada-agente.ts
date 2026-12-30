import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-07-que-sabe-cada-agente',
  fecha: '2026-12-07',
  tipo: 'destacado',
  titulo: {
    es: 'Qué sabe cada agente, con nota',
    en: 'What each agent knows, with a grade',
    pt: 'O que cada agente sabe, com nota',
    fr: 'Ce que sait chaque agent, avec une note',
    zh: '每个智能体知道什么，并附评分',
    hi: 'हर एजेंट क्या जानता है, ग्रेड के साथ'
  },
  texto: {
    es: 'En el menú hay una ventana nueva, «Qué sabe cada agente»: enseña lo que le llega a cada agente antes de empezar (instrucciones, AGENTS.md, memoria, habilidades y extensiones), una nota sobre 100 y qué la baja. Sirve para entender por qué un agente hace algo raro y arreglarlo.',
    en: 'The menu has a new “What each agent knows” window: it shows what each agent receives before starting (instructions, AGENTS.md, memory, skills and extensions), a grade out of 100 and what lowers it. Use it to understand why an agent does something odd and fix it.',
    pt: 'O menu tem uma nova janela, «O que cada agente sabe»: mostra o que cada agente recebe antes de começar (instruções, AGENTS.md, memória, habilidades e extensões), uma nota de 0 a 100 e o que a baixa. Serve para entender por que um agente faz algo estranho e corrigir.',
    fr: 'Le menu a une nouvelle fenêtre, « Ce que sait chaque agent » : ce que chaque agent reçoit avant de commencer (instructions, AGENTS.md, mémoire, compétences et extensions), une note sur 100 et ce qui la fait baisser. Pour comprendre pourquoi un agent fait quelque chose de bizarre et corriger.',
    zh: '菜单里新增“每个智能体知道什么”窗口：显示每个智能体开始前收到的内容（说明、AGENTS.md、记忆、技能和扩展）、一个百分制评分以及扣分原因。用来弄清智能体为什么做了奇怪的事并修好它。',
    hi: 'मेन्यू में नई विंडो «हर एजेंट क्या जानता है»: शुरू करने से पहले हर एजेंट को क्या मिलता है (निर्देश, AGENTS.md, मेमोरी, स्किल और एक्सटेंशन), 100 में से ग्रेड और उसे क्या घटाता है। इससे समझें कि एजेंट कुछ अजीब क्यों कर रहा है और उसे ठीक करें।'
  }
} satisfies PatchNote
