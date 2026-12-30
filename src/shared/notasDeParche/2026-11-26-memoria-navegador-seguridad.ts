import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-26-memoria-navegador-seguridad',
  fecha: '2026-11-26',
  tipo: 'destacado',
  titulo: {
    es: 'Memoria entre agentes, Browser Use y seguridad del código',
    en: 'Memory shared between agents, Browser Use and code security',
    pt: 'Memória entre agentes, Browser Use e segurança do código',
    fr: 'Mémoire partagée entre agents, Browser Use et sécurité du code',
    zh: '智能体共享记忆、Browser Use 和代码安全',
    hi: 'एजेंटों के बीच साझा मेमोरी, Browser Use और कोड की सुरक्षा'
  },
  texto: {
    es: 'En Ajustes → Extensiones → Catálogo hay dos servidores nuevos, gratis y sin clave: «agentmemory» (lo que un agente aprende lo encuentran los demás en la siguiente tarea) y «Browser Use» (el agente maneja tu Chrome o uno propio escribiendo Python). Además, el paquete de habilidades trae ya unas 250 de seguridad para web, APIs, nube, contenedores y dependencias, y las de ciencia ya no se quedan cortas.',
    en: 'In Settings → Extensions → Catalog there are two new servers, free and keyless: “agentmemory” (what one agent learns, the others find in the next task) and “Browser Use” (the agent drives your Chrome or its own by writing Python). The skills pack also now ships about 250 security skills for the web, APIs, cloud, containers and dependencies, and the science ones are no longer cut short.',
    pt: 'Em Definições → Extensões → Catálogo há dois servidores novos, grátis e sem chave: «agentmemory» (o que um agente aprende, os outros encontram na tarefa seguinte) e «Browser Use» (o agente maneja o teu Chrome ou um próprio escrevendo Python). Além disso, o pacote de habilidades já traz cerca de 250 de segurança para web, APIs, nuvem, contentores e dependências, e as de ciência já não ficam pela metade.',
    fr: 'Dans Réglages → Extensions → Catalogue, deux nouveaux serveurs, gratuits et sans clé : « agentmemory » (ce qu’un agent apprend, les autres le retrouvent à la tâche suivante) et « Browser Use » (l’agent pilote ton Chrome ou le sien en écrivant du Python). Le paquet de compétences apporte aussi environ 250 compétences de sécurité pour le web, les API, le cloud, les conteneurs et les dépendances, et celles de science ne sont plus tronquées.',
    zh: '在 设置 → 扩展 → 目录 中新增两个免费且无需密钥的服务器：“agentmemory”（一个智能体学到的东西，其他智能体在下一个任务里就能找到）和“Browser Use”（智能体通过编写 Python 来操作你的 Chrome 或自带浏览器）。此外，技能包现在自带约 250 项面向网页、API、云、容器和依赖项的安全技能，科学类技能也不再被截断。',
    hi: 'सेटिंग्स → एक्सटेंशन → कैटलॉग में दो नए सर्वर हैं, मुफ़्त और बिना कुंजी के: “agentmemory” (एक एजेंट जो सीखता है, बाकी अगले काम में पा लेते हैं) और “Browser Use” (एजेंट Python लिखकर आपका Chrome या अपना ब्राउज़र चलाता है)। साथ ही स्किल पैक में अब वेब, API, क्लाउड, कंटेनर और निर्भरताओं की लगभग 250 सुरक्षा स्किल्स आती हैं, और विज्ञान वाली स्किल्स अब अधूरी नहीं रहतीं।'
  }
} satisfies PatchNote
