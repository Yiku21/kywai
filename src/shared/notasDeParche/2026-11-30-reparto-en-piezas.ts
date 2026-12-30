import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-reparto-en-piezas',
  fecha: '2026-11-30',
  tipo: 'destacado',
  titulo: {
    es: 'El coordinador reparte las piezas entre varios agentes a la vez',
    en: 'The coordinator now splits work into pieces for several agents at once',
    pt: 'O coordenador agora divide o trabalho em partes para vários agentes ao mesmo tempo',
    fr: 'Le coordinateur répartit désormais le travail entre plusieurs agents à la fois',
    zh: '协调者现在会把工作拆成多部分，同时交给多个代理',
    hi: 'कोऑर्डिनेटर अब काम को कई एजेंटों में एक साथ बाँटता है'
  },
  texto: {
    es: 'Antes, casi todo caía en Claude porque el coordinador solo partía el trabajo en casos muy claros. Ahora, si una petición tiene dos o más piezas separables (código, textos, investigación…), cada pieza va a un agente distinto según su especialidad y todas empiezan a la vez. Si una pieza cae en un solo agente y otro con cuota libre puede hacerla, kywai la reparte y lo cuenta en el chat. Si un agente falla, su pieza pasa a otro; si fallaba el agente que tú nombraste, se para en «Te necesita» y tú decides.',
    en: 'Before, almost everything landed on Claude because the coordinator only split work in very clear cases. Now, if a request has two or more separable pieces (code, texts, research…), each piece goes to a different agent that suits it best, and they all start at the same time. If a piece lands on a single agent and another agent with spare quota can do it, kywai moves it and says so in the chat. If an agent fails, its piece goes to another one; if the agent you named failed, it stops in “Needs you” and you decide.',
    pt: 'Antes, quase tudo ia para o Claude, porque o coordenador só dividia o trabalho em casos muito claros. Agora, se um pedido tem duas ou mais partes separáveis (código, textos, pesquisa…), cada parte vai para um agente diferente, o mais adequado, e todas começam ao mesmo tempo. Se uma parte cai num só agente e outro com cota livre pode fazê-la, o kywai a passa e avisa no chat. Se um agente falha, a parte passa a outro; se falhou o agente que você nomeou, para em «Precisa de você» e você decide.',
    fr: 'Avant, presque tout tombait sur Claude, car le coordinateur ne découpait le travail que dans des cas très nets. Maintenant, si une demande a deux pièces séparables ou plus (code, textes, recherche…), chaque pièce va à un agent différent, le plus adapté, et toutes démarrent en même temps. Si une pièce tombe sur un seul agent et qu’un autre avec du quota libre peut la faire, kywai la déplace et le dit dans le chat. Si un agent échoue, sa pièce passe à un autre ; si l’agent que vous avez nommé échoue, cela s’arrête dans « Vous attend » et c’est vous qui décidez.',
    zh: '以前几乎所有工作都交给 Claude，因为协调者只在非常明确的情况下才会拆分工作。现在，如果一个请求有两个或更多可分开的部分（代码、文本、调研……），每个部分都会交给最合适的不同代理，并同时开始。如果某个部分只落在一个代理身上，而另一个配额充足的代理能完成它，kywai 会把它转过去并在聊天中说明。如果某个代理失败，它的部分会交给别人；如果你指定的代理失败，任务会停在「需要你」，由你决定。',
    hi: 'पहले लगभग सारा काम Claude को जाता था, क्योंकि कोऑर्डिनेटर केवल बहुत साफ़ मामलों में काम बाँटता था। अब अगर किसी अनुरोध में दो या अधिक अलग-अलग हिस्से हैं (कोड, लेख, शोध…), तो हर हिस्सा उसके लिए सबसे उपयुक्त अलग एजेंट को जाता है और सब एक साथ शुरू होते हैं। अगर कोई हिस्सा एक ही एजेंट पर आ गया और दूसरा खाली कोटे वाला एजेंट उसे कर सकता है, तो kywai उसे उसके पास भेजता है और चैट में बताता है। अगर कोई एजेंट विफल हो, तो उसका हिस्सा दूसरे के पास जाता है; अगर वह एजेंट विफल हुआ जिसे आपने नाम से चुना था, तो काम «आपकी ज़रूरत है» में रुकता है और फैसला आपका होता है।'
  }
} satisfies PatchNote
