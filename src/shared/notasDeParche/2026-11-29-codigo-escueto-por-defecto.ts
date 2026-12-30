import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-codigo-escueto-por-defecto',
  fecha: '2026-11-29',
  tipo: 'mejora',
  titulo: {
    es: 'Código escueto, encendido de fábrica',
    en: 'Lean code, on by default',
    pt: 'Código enxuto, ativado por padrão',
    fr: 'Code sobre, activé par défaut',
    zh: '精简代码，默认开启',
    hi: 'कसा हुआ कोड अब डिफ़ॉल्ट रूप से चालू'
  },
  texto: {
    es: 'Los agentes ahora escriben el código mínimo que resuelve la tarea, sin extras que nadie pidió, en todos tus chats y proyectos, y el verificador señala lo que sobra. No recorta pruebas ni verificación. Si prefieres lo de antes, apágalo en Memoria → «Código escueto (Ponytail)»: tu elección se respeta.',
    en: 'Agents now write the minimum code that solves the task, with no extras nobody asked for, in all your chats and projects, and the verifier points out what is superfluous. It never cuts tests or verification. If you prefer the old behaviour, turn it off in Memory → “Lean code (Ponytail)”: your choice is respected.',
    pt: 'Os agentes agora escrevem o código mínimo que resolve a tarefa, sem extras que ninguém pediu, em todos os seus chats e projetos, e o verificador aponta o que sobra. Não corta testes nem verificação. Se preferir o comportamento anterior, desative em Memória → «Código enxuto (Ponytail)»: sua escolha é respeitada.',
    fr: 'Les agents écrivent désormais le code minimum qui résout la tâche, sans extras que personne n’a demandés, dans tous vos chats et projets, et le vérificateur signale ce qui est en trop. Il ne réduit jamais les tests ni la vérification. Si vous préférez l’ancien comportement, désactivez-le dans Mémoire → « Code sobre (Ponytail) » : votre choix est respecté.',
    zh: '现在所有聊天和项目里的智能体都会只写解决任务所需的最少代码，不加没人要求的额外内容，验证器会指出多余的部分。它不会削减测试或验证。如果你更喜欢以前的方式，可在“记忆 → 精简代码 (Ponytail)”中关闭：你的选择会被保留。',
    hi: 'अब आपके सभी चैट और प्रोजेक्ट में एजेंट कार्य हल करने लायक न्यूनतम कोड लिखते हैं, बिना उन अतिरिक्त चीज़ों के जो किसी ने नहीं माँगीं, और सत्यापनकर्ता फ़ालतू हिस्से बता देता है। यह परीक्षण या सत्यापन में कटौती नहीं करता। पहले जैसा चाहिए तो मेमोरी → «कसा हुआ कोड (Ponytail)» में बंद कर दें: आपकी पसंद का सम्मान किया जाता है।'
  }
} satisfies PatchNote
