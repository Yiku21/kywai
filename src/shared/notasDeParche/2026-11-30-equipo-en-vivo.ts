import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-equipo-en-vivo',
  fecha: '2026-11-30',
  tipo: 'destacado',
  solo: 'nube',
  titulo: {
    es: 'Colaboradores en vivo: mira qué hace cada agente de tu equipo en un proyecto compartido',
    en: 'Live collaborators: see what each agent on your team is doing in a shared project',
    pt: 'Colaboradores ao vivo: veja o que cada agente da sua equipe faz em um projeto compartilhado',
    fr: 'Collaborateurs en direct : voyez ce que fait chaque agent de votre équipe dans un projet partagé',
    zh: '实时协作者：在共享项目里看到团队中每个智能体在做什么',
    hi: 'लाइव सहयोगी: साझा प्रोजेक्ट में देखें कि आपकी टीम का हर एजेंट क्या कर रहा है'
  },
  texto: {
    es: 'En un proyecto compartido, el menú del proyecto trae «Colaboradores en vivo…»: un grafo con las personas y sus agentes, qué archivo toca cada uno y un aviso si dos agentes tocan el mismo. Los agentes también lo leen (con «pizarra_leer») para no pisarse. Viene encendido: quien compartió el proyecto puede apagarlo, y cada persona puede ponerse en modo discreto. Nunca salen claves ni rutas de fuera del proyecto. Órbita (Android e iPhone) lo muestra en «Colaboradores en vivo», solo para mirar.',
    en: 'In a shared project, the project menu has “Live collaborators…”: a graph of the people and their agents, which file each one is touching, and a warning when two agents touch the same one. Agents read it too (with “pizarra_leer”) so they don’t step on each other. It starts on: whoever shared the project can turn it off, and each person can go discreet. Keys and paths outside the project never leave. Órbita (Android and iPhone) shows it under “Live collaborators”, view only.',
    pt: 'Em um projeto compartilhado, o menu do projeto traz “Colaboradores ao vivo…”: um grafo com as pessoas e seus agentes, qual arquivo cada um mexe e um aviso se dois agentes mexem no mesmo. Os agentes também leem isso (com “pizarra_leer”) para não se atrapalharem. Vem ligado: quem compartilhou o projeto pode desligar, e cada pessoa pode ficar em modo discreto. Chaves e caminhos fora do projeto nunca saem. O Órbita (Android e iPhone) mostra em “Colaboradores ao vivo”, só para olhar.',
    fr: 'Dans un projet partagé, le menu du projet propose « Collaborateurs en direct… » : un graphe des personnes et de leurs agents, le fichier que touche chacun et une alerte si deux agents touchent le même. Les agents le lisent aussi (avec « pizarra_leer ») pour ne pas se marcher dessus. Activé par défaut : la personne qui a partagé le projet peut le désactiver, et chacun peut passer en mode discret. Les clés et les chemins hors du projet ne sortent jamais. Órbita (Android et iPhone) l’affiche dans « Collaborateurs en direct », en lecture seule.',
    zh: '在共享项目里，项目菜单有“实时协作者…”：一张人员和他们智能体的图，显示每个人正在改哪个文件，两个智能体改同一个文件时会提醒。智能体也会读取这些信息（通过“pizarra_leer”），避免互相覆盖。默认开启：共享项目的人可以关闭，每个人也可以选择低调模式。密钥和项目以外的路径绝不会发出。Órbita（Android 和 iPhone）在“实时协作者”里显示，仅供查看。',
    hi: 'साझा प्रोजेक्ट में, प्रोजेक्ट मेन्यू में “लाइव सहयोगी…” मिलता है: लोगों और उनके एजेंटों का ग्राफ़, हर कोई कौन-सी फ़ाइल छू रहा है, और दो एजेंट एक ही फ़ाइल छुएँ तो चेतावनी। एजेंट भी इसे पढ़ते हैं (“pizarra_leer” से) ताकि एक-दूसरे का काम न बिगाड़ें। यह चालू से शुरू होता है: प्रोजेक्ट साझा करने वाला इसे बंद कर सकता है, और हर व्यक्ति गोपनीय मोड चुन सकता है। कुंजियाँ और प्रोजेक्ट के बाहर के पाथ कभी बाहर नहीं जाते। Órbita (Android और iPhone) इसे “लाइव सहयोगी” में दिखाता है, सिर्फ़ देखने के लिए।'
  }
} satisfies PatchNote
