import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-orden-ordenar-app',
  fecha: '2026-11-30',
  tipo: 'destacado',
  titulo: {
    es: 'Nueva orden «/ordenar-app»: un agente mira tu código y te dice qué 3 cosas lo dejarían más ordenado, sin cambiar nada',
    en: 'New “/ordenar-app” command: an agent reads your code and tells you which 3 things would tidy it up the most, without changing anything',
    pt: 'Nova ordem “/ordenar-app”: um agente lê seu código e diz quais 3 coisas o deixariam mais organizado, sem mudar nada',
    fr: 'Nouvelle commande « /ordenar-app » : un agent lit votre code et vous dit quelles 3 choses le rangeraient le mieux, sans rien changer',
    zh: '新命令“/ordenar-app”：智能体阅读你的代码，告诉你哪 3 件事最能让它更整洁，而且不会改动任何东西',
    hi: 'नया आदेश “/ordenar-app”: एजेंट आपका कोड पढ़कर बताता है कि कौन-सी 3 चीज़ें उसे सबसे ज़्यादा व्यवस्थित करेंगी, बिना कुछ बदले'
  },
  texto: {
    es: 'Escribe «/ordenar-app» (y, si quieres, una carpeta o lo que más te molesta). Te deja un informe con las 3 mejoras que más ordenarían el proyecto, cada una con su antes y su después, y te pregunta cuál quieres explorar. No cambia ningún archivo hasta que tú lo pidas. Disponible también en Órbita.',
    en: 'Type “/ordenar-app” (and, if you like, a folder or whatever bothers you most). It leaves you a report with the 3 improvements that would tidy the project up the most, each with its before and after, and asks which one you want to explore. It changes no file until you ask. Also available in Órbita.',
    pt: 'Escreva “/ordenar-app” (e, se quiser, uma pasta ou o que mais te incomoda). Ele deixa um relatório com as 3 melhorias que mais organizariam o projeto, cada uma com o antes e o depois, e pergunta qual você quer explorar. Não muda nenhum arquivo até você pedir. Disponível também no Órbita.',
    fr: 'Écrivez « /ordenar-app » (et, si vous voulez, un dossier ou ce qui vous gêne le plus). Il vous laisse un rapport avec les 3 améliorations qui rangeraient le plus le projet, chacune avec son avant et son après, et demande laquelle vous voulez explorer. Il ne change aucun fichier tant que vous ne le demandez pas. Disponible aussi dans Órbita.',
    zh: '输入“/ordenar-app”（如果愿意，可以再加一个文件夹或你最头疼的地方）。它会留下一份报告，列出最能让项目更整洁的 3 项改进，每项都有改动前后的对比，并问你想先看哪一个。在你开口之前不会改动任何文件。Órbita 里也有。',
    hi: '“/ordenar-app” लिखें (चाहें तो कोई फ़ोल्डर या जो चीज़ सबसे ज़्यादा परेशान करती है वह भी)। यह एक रिपोर्ट छोड़ता है जिसमें प्रोजेक्ट को सबसे ज़्यादा व्यवस्थित करने वाले 3 सुधार होते हैं, हर एक के पहले और बाद के साथ, और पूछता है कि आप कौन-सा देखना चाहते हैं। आप कहें तब तक कोई फ़ाइल नहीं बदलती। Órbita में भी उपलब्ध।'
  }
} satisfies PatchNote
