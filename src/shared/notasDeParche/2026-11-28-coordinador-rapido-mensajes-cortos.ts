import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-coordinador-rapido-mensajes-cortos',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Los mensajes cortos ya no esperan a un coordinador lento',
    en: 'Short messages no longer wait for a slow coordinator',
    pt: 'As mensagens curtas já não esperam por um coordenador lento',
    fr: 'Les messages courts n’attendent plus un coordinateur lent',
    zh: '简短消息不再等待缓慢的协调者',
    hi: 'छोटे संदेश अब धीमे समन्वयक का इंतज़ार नहीं करते'
  },
  texto: {
    es: 'Con Hermes y un modelo grande de coordinador, cada mensaje esperaba de 18 a 35 s solo para planificar, y a veces dos veces (triaje y plan). Ahora, un mensaje corto y sin adjuntos lo coordina el primer coordinador rápido de tu lista (Codex, Claude, el Agente kywai…) en vez de Hermes, y un coordinador lento ya no hace el triaje previo: va directo al plan. Lo largo, con adjuntos, con trabajo en marcha o con «/» y «@» sigue como lo tengas elegido.',
    en: 'With Hermes and a large model as coordinator, every message waited 18 to 35 s just to be planned, and sometimes twice (triage and plan). Now a short message without attachments is coordinated by the first fast coordinator in your list (Codex, Claude, the kywai Agent…) instead of Hermes, and a slow coordinator no longer does the earlier triage: it goes straight to the plan. Long messages, messages with attachments, with work in progress or with “/” and “@” stay as you chose.',
    pt: 'Com o Hermes e um modelo grande como coordenador, cada mensagem esperava de 18 a 35 s só para ser planejada, e às vezes duas vezes (triagem e plano). Agora uma mensagem curta e sem anexos é coordenada pelo primeiro coordenador rápido da sua lista (Codex, Claude, o Agente kywai…) em vez do Hermes, e um coordenador lento já não faz a triagem prévia: vai direto ao plano. O que é longo, tem anexos, trabalho em andamento ou «/» e «@» continua como você escolheu.',
    fr: 'Avec Hermes et un grand modèle comme coordinateur, chaque message attendait de 18 à 35 s rien que pour être planifié, parfois deux fois (tri et plan). Désormais, un court message sans pièce jointe est coordonné par le premier coordinateur rapide de votre liste (Codex, Claude, l’Agent kywai…) au lieu d’Hermes, et un coordinateur lent ne fait plus le tri préalable : il va droit au plan. Le long, avec pièces jointes, avec un travail en cours ou avec « / » et « @ » reste comme vous l’avez choisi.',
    zh: '用 Hermes 搭配大模型做协调者时，每条消息光是制定计划就要等 18 到 35 秒，有时还要等两次（分诊和计划）。现在，不带附件的简短消息由你列表中第一个速度快的协调者（Codex、Claude、kywai 智能体等）负责，而不是 Hermes；缓慢的协调者也不再先做分诊，而是直接制定计划。较长的消息、带附件、已有任务在进行或含“/”和“@”的消息仍按你的选择处理。',
    hi: 'Hermes और बड़े मॉडल को समन्वयक रखने पर हर संदेश को सिर्फ़ योजना बनाने में 18 से 35 सेकंड लगते थे, कभी-कभी दो बार (छंटाई और योजना)। अब बिना अटैचमेंट वाला छोटा संदेश Hermes की जगह आपकी सूची के पहले तेज़ समन्वयक (Codex, Claude, kywai एजेंट…) को मिलता है, और धीमा समन्वयक अब पहले छंटाई नहीं करता, सीधे योजना बनाता है। लंबे संदेश, अटैचमेंट वाले, चल रहे काम के साथ या «/» और «@» वाले संदेश वैसे ही चलते हैं जैसा आपने चुना है।'
  }
} satisfies PatchNote
