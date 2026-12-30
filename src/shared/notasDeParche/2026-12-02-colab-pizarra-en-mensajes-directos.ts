import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-02-colab-pizarra-en-mensajes-directos',
  fecha: '2026-12-02',
  tipo: 'arreglo',
  titulo: {
    es: 'Si le escribes a un agente sobre la pizarra de kywai Colab, ya tiene las herramientas de la pizarra (antes decía que no había ninguna y se iba a Miro), y el archivo interno «compartido.json» de los proyectos compartidos ya no sale como si lo hubiera creado el agente.',
    en: 'When you message an agent about the kywai Colab board it now has the board tools (before it said there were none and went to Miro), and the internal «compartido.json» file of shared projects no longer shows up as if the agent had created it.',
    pt: 'Se escreves a um agente sobre o quadro do kywai Colab, ele já tem as ferramentas do quadro (antes dizia que não havia nenhuma e ia para o Miro), e o ficheiro interno «compartido.json» dos projetos partilhados já não aparece como se o agente o tivesse criado.',
    fr: 'Si tu écris à un agent à propos du tableau de kywai Colab, il a maintenant les outils du tableau (avant il disait qu’il n’y en avait aucun et allait sur Miro), et le fichier interne « compartido.json » des projets partagés ne s’affiche plus comme s’il avait été créé par l’agent.',
    zh: '当你给智能体发消息谈到 kywai Colab 白板时，它现在有白板工具了（以前它说没有，然后跑去 Miro），共享项目的内部文件「compartido.json」也不再显示成智能体创建的。',
    hi: 'जब तुम किसी एजेंट को kywai Colab बोर्ड के बारे में लिखते हो, तो उसके पास अब बोर्ड के टूल होते हैं (पहले वह कहता था कि कोई नहीं है और Miro चला जाता था), और साझा प्रोजेक्ट की अंदरूनी फ़ाइल «compartido.json» अब ऐसे नहीं दिखती जैसे एजेंट ने बनाई हो।'
  }
} satisfies PatchNote
