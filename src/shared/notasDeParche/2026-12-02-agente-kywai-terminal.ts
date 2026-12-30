import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-02-agente-kywai-terminal',
  fecha: '2026-12-02',
  tipo: 'destacado',
  titulo: {
    es: 'El Agente kywai ya tiene terminal',
    en: 'The kywai Agent now has a terminal',
    pt: 'O Agente kywai agora tem terminal',
    fr: 'L’Agent kywai a maintenant un terminal',
    zh: 'kywai 智能体现在有终端了',
    hi: 'kywai एजेंट के पास अब टर्मिनल है'
  },
  texto: {
    es: 'El Agente kywai trabaja ahora con las herramientas de Claude Code (terminal, leer, buscar y editar archivos) y el modelo de kywai detrás, sin cuenta de Claude ni claves. Puede ejecutar comandos, pruebas y programas en la carpeta del proyecto. Cuesta lo mismo: 1 crédito kywai cada 20 respuestas. La respuesta rápida ⚡ sigue siendo una sola respuesta, sin herramientas.',
    en: 'The kywai Agent now works with Claude Code’s tools (terminal, reading, searching and editing files) with the kywai model behind it, with no Claude account or keys. It can run commands, tests and programs in the project folder. The price is the same: 1 kywai credit every 20 replies. The quick reply ⚡ is still a single reply without tools.',
    pt: 'O Agente kywai agora trabalha com as ferramentas do Claude Code (terminal, ler, buscar e editar arquivos) e o modelo da kywai por trás, sem conta do Claude nem chaves. Pode executar comandos, testes e programas na pasta do projeto. Custa o mesmo: 1 crédito kywai a cada 20 respostas. A resposta rápida ⚡ continua sendo uma só resposta, sem ferramentas.',
    fr: 'L’Agent kywai travaille désormais avec les outils de Claude Code (terminal, lire, chercher et modifier des fichiers) et le modèle de kywai derrière, sans compte Claude ni clés. Il peut lancer des commandes, des tests et des programmes dans le dossier du projet. Le prix ne change pas : 1 crédit kywai toutes les 20 réponses. La réponse rapide ⚡ reste une seule réponse, sans outils.',
    zh: 'kywai 智能体现在使用 Claude Code 的工具（终端、读取、搜索和编辑文件），背后是 kywai 的模型，无需 Claude 账号或密钥。它可以在项目文件夹里运行命令、测试和程序。价格不变：每 20 次回复 1 个 kywai 积分。快速回复 ⚡ 仍然是一次不带工具的回复。',
    hi: 'kywai एजेंट अब Claude Code के टूल (टर्मिनल, फ़ाइलें पढ़ना, खोजना और बदलना) के साथ काम करता है, पीछे kywai का मॉडल है, बिना Claude खाते या कुंजी के। यह प्रोजेक्ट फ़ोल्डर में कमांड, टेस्ट और प्रोग्राम चला सकता है। कीमत वही है: हर 20 जवाबों पर 1 kywai क्रेडिट। तेज़ जवाब ⚡ अब भी बिना टूल के एक ही जवाब है।'
  }
} satisfies PatchNote
