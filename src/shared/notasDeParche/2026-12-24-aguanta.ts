import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-aguanta',
  fecha: '2026-12-24',
  tipo: 'mejora',
  titulo: {
    es: 'kywai aguanta hasta terminar',
    en: 'kywai keeps going until it is done',
    pt: 'O kywai continua até terminar',
    fr: 'kywai tient jusqu’au bout',
    zh: 'kywai 会坚持到完成为止',
    hi: 'kywai काम पूरा होने तक टिका रहता है',
  },
  texto: {
    es: 'El ordenador ya no se suspende mientras un agente trabaja, y un encargo cortado por un reinicio se retoma solo hasta tres veces. Además, los encargos cortos van directos a un solo agente, sin esperar al plan, y si falla un pull request que abrió kywai, lo arregla solo. Los programas de tus agentes también se ponen al día solos. Si te vas, enciende «No estoy» en Ajustes, en Agentes, y seguirá sin preguntarte.',
    en: 'Your computer no longer goes to sleep while an agent is working, and a request cut off by a restart resumes on its own up to three times. Short requests also go straight to a single agent, without waiting for a plan, and if a pull request kywai opened fails, it fixes it on its own. Your agents’ programs also stay up to date on their own. If you step away, turn on “I’m away” in Settings, under Agents, and it carries on without asking.',
    pt: 'O computador não é mais suspenso enquanto um agente trabalha, e um pedido interrompido por uma reinicialização é retomado sozinho até três vezes. Além disso, os pedidos curtos vão direto para um só agente, sem esperar pelo plano, e se um pull request aberto pelo kywai falhar, ele o corrige sozinho. Os programas dos seus agentes também se atualizam sozinhos. Se for sair, ligue “Não estou” em Ajustes, em Agentes, e ele continua sem perguntar.',
    fr: 'L’ordinateur ne se met plus en veille pendant qu’un agent travaille, et une demande coupée par un redémarrage reprend seule jusqu’à trois fois. Les demandes courtes vont aussi directement à un seul agent, sans attendre le plan, et si une pull request ouverte par kywai échoue, il la corrige seul. Les programmes de vos agents se mettent aussi à jour seuls. Si vous partez, activez « Je suis absent » dans les réglages, dans Agents, et il continue sans vous interroger.',
    zh: '代理工作时，电脑不再休眠；因重启而中断的任务会自动恢复，最多三次。简短的任务也会直接交给一个代理，无需等待计划；如果 kywai 创建的拉取请求失败，它会自行修复。你的代理程序也会自动保持最新。离开时，在设置的“代理”中打开“我不在”，它就会继续工作而不打扰你。',
    hi: 'एजेंट के काम करते समय कंप्यूटर अब स्लीप में नहीं जाता, और रीस्टार्ट से रुका काम तीन बार तक अपने आप फिर शुरू होता है। छोटे काम योजना का इंतज़ार किए बिना सीधे एक एजेंट को जाते हैं, और kywai का खोला पुल रिक्वेस्ट विफल हो तो वह उसे खुद ठीक करता है। आपके एजेंट के प्रोग्राम भी अपने आप अपडेट होते हैं। जाते समय सेटिंग्स में एजेंट के अंदर “मैं यहाँ नहीं हूँ” चालू करें, और वह बिना पूछे काम करता रहेगा।',
  },
} satisfies PatchNote
