import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-google-colab',
  fecha: '2026-12-15',
  tipo: 'destacado',
  abrir: 'ajustes:extensions',
  solo: 'equipo',
  titulo: {
    es: 'Tus agentes con la GPU de Google Colab',
    en: 'Your agents with Google Colab’s GPU',
    pt: 'Seus agentes com a GPU do Google Colab',
    fr: 'Vos agents avec le GPU de Google Colab',
    zh: '让你的智能体使用 Google Colab 的 GPU',
    hi: 'आपके एजेंट Google Colab के GPU के साथ'
  },
  texto: {
    es: 'En Extensiones → Catálogo está «Google Colab»: enciéndelo para el agente que quieras y podrá ejecutar trabajos pesados en un cuaderno de Colab abierto en tu navegador, con las unidades de tu plan de Google (no es GPU gratis). La habilidad nueva «gpu-prestada» le enseña a elegir la tarjeta más pequeña que baste, preguntarte antes de las caras y apagar siempre la sesión al terminar. Solo en la app de escritorio.',
    en: 'Extensions → Catalog now has “Google Colab”: turn it on for any agent and it can run heavy jobs in a Colab notebook open in your browser, using your Google plan’s units (it isn’t a free GPU). The new “gpu-prestada” skill teaches it to pick the smallest GPU that will do, ask you before the expensive ones and always shut the session down when done. Desktop app only.',
    pt: 'Em Extensões → Catálogo está «Google Colab»: ative-o para o agente que quiser e ele poderá executar trabalhos pesados num notebook do Colab aberto no seu navegador, com as unidades do seu plano do Google (não é GPU grátis). A nova habilidade «gpu-prestada» ensina a escolher a menor GPU que baste, perguntar antes das caras e sempre desligar a sessão ao terminar. Só no app para computador.',
    fr: 'Extensions → Catalogue propose « Google Colab » : activez-le pour l’agent de votre choix et il pourra lancer des tâches lourdes dans un notebook Colab ouvert dans votre navigateur, avec les unités de votre forfait Google (ce n’est pas un GPU gratuit). La nouvelle compétence « gpu-prestada » lui apprend à choisir le plus petit GPU suffisant, à vous demander avant les plus chers et à toujours arrêter la session à la fin. Application de bureau uniquement.',
    zh: '“扩展 → 目录”中新增“Google Colab”：为任意智能体开启后，它可以在你浏览器中打开的 Colab 笔记本里运行重任务，使用你 Google 套餐的计算单元（不是免费 GPU）。新技能“gpu-prestada”教它选择够用的最小 GPU、在使用昂贵 GPU 前先问你，并在结束时始终关闭会话。仅限桌面应用。',
    hi: 'एक्सटेंशन → कैटलॉग में अब «Google Colab» है: इसे किसी भी एजेंट के लिए चालू करें और वह आपके ब्राउज़र में खुली Colab नोटबुक में भारी काम चला सकेगा, आपके Google प्लान की यूनिट से (यह मुफ़्त GPU नहीं है)। नई «gpu-prestada» स्किल उसे सबसे छोटा काफ़ी GPU चुनना, महंगे वाले से पहले आपसे पूछना और काम खत्म होने पर हमेशा सेशन बंद करना सिखाती है। सिर्फ़ डेस्कटॉप ऐप में।'
  }
} satisfies PatchNote
