import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-github-por-terminal',
  fecha: '2026-12-30',
  tipo: 'mejora',
  titulo: {
    es: 'Si pides usar GitHub por terminal, los agentes de ese proyecto dejan de usar Composio para GitHub y lo recuerdan.',
    en: 'If you ask to use GitHub from the terminal, the agents in that project stop using Composio for GitHub and remember it.',
    pt: 'Se pedir para usar o GitHub pelo terminal, os agentes desse projeto deixam de usar o Composio para o GitHub e lembram-se disso.',
    fr: 'Si vous demandez d’utiliser GitHub depuis le terminal, les agents de ce projet n’utilisent plus Composio pour GitHub et s’en souviennent.',
    zh: '如果你要求通过终端使用 GitHub，该项目的智能体就不再用 Composio 访问 GitHub，并会记住这一点。',
    hi: 'अगर आप GitHub को टर्मिनल से इस्तेमाल करने को कहें, तो उस प्रोजेक्ट के एजेंट GitHub के लिए Composio का इस्तेमाल बंद कर देते हैं और इसे याद रखते हैं।'
  }
} satisfies PatchNote
