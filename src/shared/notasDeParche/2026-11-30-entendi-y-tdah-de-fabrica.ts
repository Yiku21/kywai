import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-entendi-y-tdah-de-fabrica',
  fecha: '2026-11-30',
  tipo: 'destacado',
  titulo: {
    es: '«Repetir lo que entendí» y «Respuestas para TDAH», encendidos de fábrica',
    en: '“Repeat what I understood” and “Replies for ADHD”, on by default',
    pt: '«Repetir o que entendi» e «Respostas para TDAH», ativados por padrão',
    fr: '« Reformuler ce que j’ai compris » et « Réponses pour le TDAH », activés par défaut',
    zh: '“复述我的理解”和“为 ADHD 优化的回复”默认开启',
    hi: '«मैंने जो समझा उसे दोहराएँ» और «ADHD के लिए जवाब» डिफ़ॉल्ट रूप से चालू'
  },
  texto: {
    es: 'Dos interruptores nuevos en la pestaña Memoria, encendidos en todos los proyectos sin que escribas ninguna orden. «Repetir lo que entendí»: si tu petición es larga o ambigua, la respuesta empieza con una línea «Entendí: …» con las palabras de la IA, para que corrijas a tiempo (no sale en consultas rápidas ni en peticiones cortas). «Respuestas para TDAH»: las respuestas empiezan por lo que puedes hacer ya, con pasos numerados, un solo tema y sin rodeos; escribe «stop adhd mode» en un chat para quitarlas solo ahí. Vienen de las habilidades In your own words e I Have ADHD, que también están en el paquete (con /in-your-own-words y /i-have-adhd). Puedes apagar cada una en Memoria.',
    en: 'Two new switches in the Memory tab, on in every project without typing any command. “Repeat what I understood”: if your request is long or ambiguous, the reply starts with a line “Entendí: …” in the AI’s own words so you can correct it in time (not shown for quick questions or short requests). “Replies for ADHD”: replies start with what you can do right now, with numbered steps, one topic and no detours; type “stop adhd mode” in a chat to turn it off just there. They come from the In your own words and I Have ADHD skills, which are also in the pack (with /in-your-own-words and /i-have-adhd). You can turn each one off in Memory.',
    pt: 'Dois novos interruptores na aba Memória, ativados em todos os projetos sem digitar nenhum comando. «Repetir o que entendi»: se o seu pedido for longo ou ambíguo, a resposta começa com uma linha «Entendí: …» com as palavras da IA, para você corrigir a tempo (não aparece em consultas rápidas nem em pedidos curtos). «Respostas para TDAH»: as respostas começam pelo que você pode fazer agora, com passos numerados, um só assunto e sem rodeios; escreva «stop adhd mode» em um chat para desligar só ali. Vêm das habilidades In your own words e I Have ADHD, que também estão no pacote (com /in-your-own-words e /i-have-adhd). Você pode desligar cada uma em Memória.',
    fr: 'Deux nouveaux interrupteurs dans l’onglet Mémoire, activés dans tous les projets sans taper aucune commande. « Reformuler ce que j’ai compris » : si votre demande est longue ou ambiguë, la réponse commence par une ligne « Entendí : … » avec les mots de l’IA, pour que vous puissiez corriger à temps (absente des questions rapides et des demandes courtes). « Réponses pour le TDAH » : les réponses commencent par ce que vous pouvez faire tout de suite, avec des étapes numérotées, un seul sujet et sans détour ; écrivez « stop adhd mode » dans un chat pour le désactiver seulement là. Ils viennent des compétences In your own words et I Have ADHD, aussi présentes dans le pack (avec /in-your-own-words et /i-have-adhd). Vous pouvez désactiver chacun dans Mémoire.',
    zh: '“记忆”标签页新增两个开关，所有项目默认开启，无需输入任何命令。“复述我的理解”：如果你的请求很长或含糊，回复会先用 AI 自己的话写一行“Entendí: …”，方便你及时纠正（快速提问和简短请求不会出现）。“为 ADHD 优化的回复”：回复先说你现在就能做的事，步骤编号、只谈一个主题、不绕弯；在某个聊天里输入“stop adhd mode”可只在该聊天中关闭。它们来自 In your own words 和 I Have ADHD 两个技能，技能也在技能包里（用 /in-your-own-words 和 /i-have-adhd）。你可以在“记忆”里分别关闭。',
    hi: 'मेमोरी टैब में दो नए स्विच, सभी प्रोजेक्ट में बिना कोई कमांड लिखे चालू। «मैंने जो समझा उसे दोहराएँ»: अगर आपका अनुरोध लंबा या अस्पष्ट है, तो जवाब AI के अपने शब्दों में «Entendí: …» की एक पंक्ति से शुरू होता है, ताकि आप समय रहते सुधार सकें (त्वरित सवालों और छोटे अनुरोधों में नहीं आता)। «ADHD के लिए जवाब»: जवाब उससे शुरू होते हैं जो आप अभी कर सकते हैं, क्रमांकित चरणों में, एक विषय पर और बिना इधर-उधर की बात के; किसी चैट में «stop adhd mode» लिखें तो वह सिर्फ़ वहीं बंद होगा। ये In your own words और I Have ADHD स्किल्स से आते हैं, जो पैक में भी हैं (/in-your-own-words और /i-have-adhd के साथ)। आप मेमोरी में हर एक को बंद कर सकते हैं।'
  }
} satisfies PatchNote
