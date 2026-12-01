// Portada: «el relato». Un solo momento de scroll que cuenta kywai en cuatro tiempos:
// tu mensaje → kywai reparte el trabajo → los agentes (peluches) trabajan → el resultado.
// Todo sale de recursos que la web ya tiene (capturas reales, peluches, miniaturas): coste 0 $ y 0 KB nuevos de vídeo.
// El avance lo pone el script de paginas/inicio.html en --p (0 a 1). Sin JS o con movimiento reducido queda el estado final, sin sticky.

export const RELATO = {
  es: {
    kicker: 'Así trabaja kywai', title: 'Escribes una frase. Tu equipo hace el resto.',
    label: 'Cómo kywai convierte un mensaje en resultados', note: 'Ilustración con agentes simulados.',
    msg: 'Lanza mi app: un vídeo de 30 s, 5 imágenes y un informe de ventas.', you: 'Tú',
    steps: [
      ['Tú lo pides', 'Una frase, como se lo dirías a una persona.'],
      ['kywai lo reparte', 'El orquestador de kywai, que puede ser cualquier agente, lo divide y da cada parte al agente que mejor la hace.'],
      ['Tu equipo trabaja', 'Cada agente avanza en lo suyo y tú lo ves en vivo.'],
      ['Tienes el resultado', 'Imagen, vídeo e informe, listos para abrir y descargar.'],
    ],
    agents: [['Claude', '5 imágenes', 'Dibujando…'], ['Codex', 'Vídeo de 30 s', 'Montando…'], ['Gemini', 'Informe de ventas', 'Analizando…']],
    split: 'Lo he dividido en 3 tareas', done: '¡Listo! 3 de 3', outs: ['Imágenes', 'Vídeo', 'Informe'],
  },
  en: {
    kicker: 'How kywai works', title: 'You write one sentence. Your team does the rest.',
    label: 'How kywai turns one message into results', note: 'Illustration with simulated agents.',
    msg: 'Launch my app: a 30 s video, 5 images and a sales report.', you: 'You',
    steps: [
      ['You ask', 'One sentence, the way you would tell a person.'],
      ['kywai splits it', 'kywai’s orchestrator, which can be any agent, divides it and gives each part to the agent that does it best.'],
      ['Your team works', 'Each agent moves on its own part and you watch it live.'],
      ['You get the result', 'Image, video and report, ready to open and download.'],
    ],
    agents: [['Claude', '5 images', 'Drawing…'], ['Codex', '30 s video', 'Editing…'], ['Gemini', 'Sales report', 'Analyzing…']],
    split: 'I split it into 3 tasks', done: 'Done! 3 of 3', outs: ['Images', 'Video', 'Report'],
  },
  pt: {
    kicker: 'Como o kywai trabalha', title: 'Você escreve uma frase. Sua equipe faz o resto.',
    label: 'Como o kywai transforma uma mensagem em resultados', note: 'Ilustração com agentes simulados.',
    msg: 'Lance meu app: um vídeo de 30 s, 5 imagens e um relatório de vendas.', you: 'Você',
    steps: [
      ['Você pede', 'Uma frase, do jeito que diria a uma pessoa.'],
      ['O kywai divide', 'O orquestrador do kywai, que pode ser qualquer agente, divide e entrega cada parte ao agente que faz melhor.'],
      ['Sua equipe trabalha', 'Cada agente avança na sua parte e você acompanha ao vivo.'],
      ['Você recebe o resultado', 'Imagem, vídeo e relatório, prontos para abrir e baixar.'],
    ],
    agents: [['Claude', '5 imagens', 'Desenhando…'], ['Codex', 'Vídeo de 30 s', 'Montando…'], ['Gemini', 'Relatório de vendas', 'Analisando…']],
    split: 'Dividi em 3 tarefas', done: 'Pronto! 3 de 3', outs: ['Imagens', 'Vídeo', 'Relatório'],
  },
  fr: {
    kicker: 'Comment kywai travaille', title: 'Vous écrivez une phrase. Votre équipe fait le reste.',
    label: 'Comment kywai transforme un message en résultats', note: 'Illustration avec des agents simulés.',
    msg: 'Lance mon appli : une vidéo de 30 s, 5 images et un rapport de ventes.', you: 'Vous',
    steps: [
      ['Vous demandez', 'Une phrase, comme vous le diriez à une personne.'],
      ['kywai répartit', 'L’orchestrateur de kywai, qui peut être n’importe quel agent, découpe la demande et confie chaque partie à l’agent qui la réussit le mieux.'],
      ['Votre équipe travaille', 'Chaque agent avance sur sa partie et vous le voyez en direct.'],
      ['Vous avez le résultat', 'Images, vidéo et rapport, prêts à ouvrir et à télécharger.'],
    ],
    agents: [['Claude', '5 images', 'Dessine…'], ['Codex', 'Vidéo de 30 s', 'Monte…'], ['Gemini', 'Rapport de ventes', 'Analyse…']],
    split: 'Je l’ai découpé en 3 tâches', done: 'Terminé ! 3 sur 3', outs: ['Images', 'Vidéo', 'Rapport'],
  },
  zh: {
    kicker: 'kywai 如何工作', title: '你只写一句话，团队完成其余的事。',
    label: 'kywai 如何把一条消息变成成果', note: '使用模拟智能体的示意图。',
    msg: '帮我发布应用：一段 30 秒视频、5 张图片和一份销售报告。', you: '你',
    steps: [
      ['你提出需求', '一句话，就像对一个人说话那样。'],
      ['kywai 来分工', 'kywai 的编排者（可以是任何智能体）拆分任务，把每一部分交给最擅长的智能体。'],
      ['团队开始工作', '每个智能体负责自己的部分，你可以实时查看。'],
      ['成果到手', '图片、视频和报告，随时打开、下载。'],
    ],
    agents: [['Claude', '5 张图片', '绘制中…'], ['Codex', '30 秒视频', '剪辑中…'], ['Gemini', '销售报告', '分析中…']],
    split: '我把它拆成了 3 个任务', done: '完成！3/3', outs: ['图片', '视频', '报告'],
  },
  hi: {
    kicker: 'kywai कैसे काम करता है', title: 'आप एक वाक्य लिखते हैं। बाकी आपकी टीम करती है।',
    label: 'kywai एक संदेश को नतीजों में कैसे बदलता है', note: 'सिम्युलेटेड एजेंटों वाला चित्रण।',
    msg: 'मेरा ऐप लॉन्च करो: 30 सेकंड का वीडियो, 5 तस्वीरें और बिक्री की रिपोर्ट।', you: 'आप',
    steps: [
      ['आप माँगते हैं', 'एक वाक्य, जैसे किसी इंसान से कहते हैं।'],
      ['kywai बाँटता है', 'kywai का ऑर्केस्ट्रेटर, जो कोई भी एजेंट हो सकता है, काम बाँटता है और हर हिस्सा उस एजेंट को देता है जो उसे सबसे अच्छा करता है।'],
      ['आपकी टीम काम करती है', 'हर एजेंट अपने हिस्से पर आगे बढ़ता है और आप उसे लाइव देखते हैं।'],
      ['नतीजा आपके हाथ में', 'तस्वीर, वीडियो और रिपोर्ट, खोलने और डाउनलोड करने के लिए तैयार।'],
    ],
    agents: [['Claude', '5 तस्वीरें', 'बना रहा है…'], ['Codex', '30 सेकंड का वीडियो', 'एडिट कर रहा है…'], ['Gemini', 'बिक्री रिपोर्ट', 'विश्लेषण कर रहा है…']],
    split: 'मैंने इसे 3 कामों में बाँटा', done: 'हो गया! 3 में से 3', outs: ['तस्वीरें', 'वीडियो', 'रिपोर्ट'],
  },
}

// Peluche de cada agente (los mismos de la app) y su color: Claude naranja, Codex verde, Gemini azul.
const AGENTES = ['claude', 'codex', 'gemini']
const MINIATURAS = ['galeria/kywai.webp', 'galeria/oficina.webp']

export function renderRelato({ r, lang, base, esc }) {
  const carpeta = lang === 'es' ? 'es' : 'en'
  const pasos = r.steps.map(([t, p], i) => `<li class="rl-paso${i === 3 ? ' on' : ''}" data-paso="${i + 1}"><span class="rl-num" aria-hidden="true">${i + 1}</span><div><h3>${esc(t)}</h3><p>${esc(p)}</p></div></li>`).join('')
  const agentes = AGENTES.map((id, i) => `<div class="rl-ag rl-ag-${id}"><img class="rob" src="${base}assets/peluche/${id}.webp" alt="" width="200" height="190" loading="lazy" decoding="async"><b>${esc(r.agents[i][0])}</b><span class="rl-tarea">${esc(r.agents[i][1])}</span><span class="rl-barra"><i></i></span><small><em class="rl-haciendo">${esc(r.agents[i][2])}</em><em class="rl-hecho">✓</em></small></div>`).join('')
  const salidas = [
    `<img src="${base}assets/${MINIATURAS[0]}" alt="${esc(r.outs[0])}" width="360" height="225" loading="lazy" decoding="async"><i>PNG</i>`,
    `<img src="${base}assets/${MINIATURAS[1]}" alt="${esc(r.outs[1])}" width="360" height="225" loading="lazy" decoding="async"><i>MP4</i><u aria-hidden="true"></u>`,
    `<span class="rl-pdf" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg></span><i>PDF</i>`,
  ].map((c, i) => `<div class="rl-out rl-out-${AGENTES[i]}">${c}<b>${esc(r.outs[i])}</b></div>`).join('')
  return `<section class="section relato-sec" id="relato-sec" aria-labelledby="relato-h"><div class="wrap"><div class="section-head relato-cab"><p class="eyebrow">${esc(r.kicker)}</p><h2 id="relato-h">${esc(r.title)}</h2></div></div>`
    + `<div class="relato" id="relato" data-msg="${esc(r.msg)}"><div class="rl-sticky"><div class="wrap rl-grid"><ol class="rl-pasos">${pasos}</ol>`
    + `<div class="rl-escena" role="img" aria-label="${esc(r.label)}">`
    + `<img class="rl-mundo" src="${base}assets/img/recorrido/${carpeta}/3d.webp" alt="" width="899" height="816" loading="lazy" decoding="async">`
    + `<div class="rl-msg"><small>${esc(r.you)}</small><p class="rl-msg-txt"><span class="rl-a">${esc(r.msg)}</span><span class="rl-b"></span></p></div>`
    + `<div class="rl-hermes"><img class="rob" src="${base}assets/peluche/hermes.webp" alt="" width="200" height="192" loading="lazy" decoding="async"><span class="rl-globo"><em class="rl-split">${esc(r.split)}</em><em class="rl-fin">${esc(r.done)}</em></span></div>`
    + `<svg class="rl-lineas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M50 40 C50 52 18 56 18 70"/><path pathLength="1" d="M50 40 L50 70"/><path pathLength="1" d="M50 40 C50 52 82 56 82 70"/></svg>`
    + `<div class="rl-salidas">${salidas}</div><div class="rl-agentes">${agentes}</div></div></div>`
    + `<p class="wrap rl-nota">${esc(r.note)}</p></div></div></section>`
}
