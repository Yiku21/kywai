import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-02-contexto-equipo',
  fecha: '2026-12-02',
  tipo: 'destacado',
  solo: 'nube',
  titulo: {
    es: 'Contexto compartido del equipo',
    en: 'Shared team context',
    pt: 'Contexto compartilhado da equipe',
    fr: 'Contexte partagé de l’équipe',
    zh: '团队共享上下文',
    hi: 'टीम का साझा संदर्भ'
  },
  texto: {
    es: 'En «Colaboradores en vivo…» hay una pestaña «Contexto»: quien compartió el proyecto fija decisiones, resúmenes y archivos de contexto para todo el equipo, y quien colabora puede proponer una nota que el dueño aprueba o rechaza. Si una nota habla de un archivo y ese archivo cambia, sale «Caducó» hasta que alguien confirme que sigue valiendo. Los agentes lo leen con equipo_contexto_leer y proponen con equipo_contexto_proponer; cada persona puede apagar que sus agentes lo lean. Nada nuevo sale de tu espacio sin que el dueño lo marque y nunca sale una clave. También está en Órbita (Android e iPhone).',
    en: 'In “Live collaborators…” there is a “Context” tab: whoever shared the project pins decisions, summaries and context files for the whole team, and collaborators can propose a note that the owner approves or rejects. If a note refers to a file and that file changes, it shows “Outdated” until someone confirms it still applies. Agents read it with equipo_contexto_leer and propose with equipo_contexto_proponer; each person can stop their agents from reading it. Nothing new leaves your space unless the owner marks it, and no key ever leaves. It is also in Órbita (Android and iPhone).',
    pt: 'Em “Colaboradores ao vivo…” há uma aba “Contexto”: quem compartilhou o projeto fixa decisões, resumos e arquivos de contexto para toda a equipe, e quem colabora pode propor uma nota que o dono aprova ou rejeita. Se uma nota fala de um arquivo e esse arquivo muda, aparece “Caducou” até alguém confirmar que ainda vale. Os agentes leem com equipo_contexto_leer e propõem com equipo_contexto_proponer; cada pessoa pode impedir que seus agentes leiam. Nada novo sai do seu espaço sem o dono marcar e nenhuma chave sai. Também está no Órbita (Android e iPhone).',
    fr: 'Dans « Collaborateurs en direct… » il y a un onglet « Contexte » : la personne qui a partagé le projet épingle des décisions, des résumés et des fichiers de contexte pour toute l’équipe, et les collaborateurs peuvent proposer une note que le propriétaire approuve ou rejette. Si une note parle d’un fichier et que ce fichier change, elle s’affiche « Périmée » jusqu’à ce que quelqu’un confirme qu’elle est toujours valable. Les agents la lisent avec equipo_contexto_leer et proposent avec equipo_contexto_proponer ; chacun peut empêcher ses agents de la lire. Rien de nouveau ne sort de votre espace sans que le propriétaire le marque, et aucune clé ne sort. C’est aussi dans Órbita (Android et iPhone).',
    zh: '“实时协作者…”里新增“上下文”标签：共享项目的人可以为整个团队固定决定、总结和上下文文件，协作者可以提议笔记，由所有者批准或拒绝。如果笔记提到的文件发生了变化，会显示“已过期”，直到有人确认它仍然适用。智能体通过 equipo_contexto_leer 读取、通过 equipo_contexto_proponer 提议；每个人都可以关闭自己的智能体读取它。未经所有者标记，不会有新内容离开你的空间，也绝不会发出密钥。Órbita（Android 和 iPhone）里也有。',
    hi: '“लाइव सहयोगी…” में एक “संदर्भ” टैब है: प्रोजेक्ट साझा करने वाला पूरी टीम के लिए फ़ैसले, सारांश और संदर्भ फ़ाइलें पिन करता है, और सहयोगी नोट प्रस्तावित कर सकते हैं जिसे मालिक मंज़ूर या अस्वीकार करता है। अगर नोट किसी फ़ाइल के बारे में है और वह फ़ाइल बदल जाए, तो वह “पुराना हो गया” दिखता है जब तक कोई पुष्टि न करे कि वह अब भी लागू है। एजेंट इसे equipo_contexto_leer से पढ़ते और equipo_contexto_proponer से प्रस्तावित करते हैं; हर व्यक्ति अपने एजेंटों का पढ़ना बंद कर सकता है। मालिक के चिह्नित किए बिना आपके स्पेस से कुछ नया बाहर नहीं जाता और कोई कुंजी बाहर नहीं जाती। यह Órbita (Android और iPhone) में भी है।'
  }
} satisfies PatchNote
