import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-agente-sin-procesos',
  fecha: '2026-11-30',
  tipo: 'arreglo',
  titulo: {
    es: 'Si un agente se cierra por falta de procesos, ahora lo dice claro',
    en: 'If an agent closes because it ran out of processes, it now says so clearly',
    pt: 'Se um agente fecha por falta de processos, agora isso fica claro',
    fr: 'Si un agent s’arrête faute de processus, c’est désormais indiqué clairement',
    zh: '智能体因进程不足而关闭时，现在会明确说明',
    hi: 'अगर कोई एजेंट प्रोसेस कम पड़ने से बंद हो जाए, तो अब साफ़ बताया जाता है'
  },
  texto: {
    es: 'Antes salía solo «Aborted (core dumped)». Ahora el aviso explica que se agotaron los procesos o hilos del equipo (en kywai cloud, el límite de tu espacio, que además ya sube con tu plan) y qué hacer.',
    en: 'It used to show just “Aborted (core dumped)”. Now the message explains that the computer ran out of processes or threads (in kywai cloud, your space’s limit, which now also grows with your plan) and what to do.',
    pt: 'Antes aparecia só «Aborted (core dumped)». Agora o aviso explica que os processos ou threads do computador se esgotaram (no kywai cloud, o limite do seu espaço, que agora também cresce com o seu plano) e o que fazer.',
    fr: 'Avant, on voyait seulement « Aborted (core dumped) ». Maintenant le message explique que les processus ou threads de l’ordinateur sont épuisés (dans kywai cloud, la limite de votre espace, qui augmente désormais avec votre offre) et quoi faire.',
    zh: '以前只显示“Aborted (core dumped)”。现在提示会说明电脑的进程或线程已用完（在 kywai cloud 中是你空间的上限，它现在也会随套餐提高）以及该怎么做。',
    hi: 'पहले सिर्फ़ «Aborted (core dumped)» दिखता था। अब संदेश बताता है कि कंप्यूटर के प्रोसेस या थ्रेड खत्म हो गए (kywai cloud में आपके स्पेस की सीमा, जो अब आपके प्लान के साथ बढ़ती है) और क्या करना है।'
  }
} satisfies PatchNote
