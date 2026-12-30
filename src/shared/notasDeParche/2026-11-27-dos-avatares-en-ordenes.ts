import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-dos-avatares-en-ordenes',
  fecha: '2026-11-27',
  tipo: 'mejora',
  titulo: {
    es: 'Se ven kywai y el agente juntos en el chat',
    en: 'kywai and the agent show up together in the chat',
    pt: 'kywai e o agente aparecem juntos no chat',
    fr: 'kywai et l’agent apparaissent ensemble dans le chat',
    zh: '聊天里同时显示 kywai 和执行的代理',
    hi: 'चैट में kywai और एजेंट साथ दिखते हैं'
  },
  texto: {
    es: 'Cuando kywai y un agente trabajan juntos («/crecer», «/video», «/seo»…), salen los dos avatares: la cotorra de kywai y, pegado a ella, el robot del agente. Si el agente trabaja solo («@Agente» o «/directo»), sale solo su avatar.',
    en: 'When kywai and an agent work together (“/crecer”, “/video”, “/seo”…), both avatars show: kywai’s parrot with the agent’s robot next to it. If the agent works alone (“@Agent” or “/directo”), only its avatar shows.',
    pt: 'Quando o kywai e um agente trabalham juntos («/crecer», «/video», «/seo»…), aparecem os dois avatares: a cotorra do kywai e, junto a ela, o robô do agente. Se o agente trabalha sozinho («@Agente» ou «/directo»), aparece só o avatar dele.',
    fr: 'Quand kywai et un agent travaillent ensemble (« /crecer », « /video », « /seo »…), les deux avatars apparaissent : la perruche de kywai et, à côté, le robot de l’agent. Si l’agent travaille seul (« @Agent » ou « /directo »), seul son avatar apparaît.',
    zh: 'kywai 和代理一起工作时（“/crecer”“/video”“/seo”…），会同时显示两个头像：kywai 的鹦鹉，旁边是代理的机器人。代理单独工作时（“@代理”或“/directo”），只显示它自己的头像。',
    hi: 'जब kywai और कोई एजेंट साथ काम करते हैं (“/crecer”, “/video”, “/seo”…), तो दोनों अवतार दिखते हैं: kywai का तोता और उसके पास एजेंट का रोबोट। अकेला एजेंट काम करे (“@एजेंट” या “/directo”) तो सिर्फ़ उसका अवतार दिखता है।'
  }
} satisfies PatchNote
