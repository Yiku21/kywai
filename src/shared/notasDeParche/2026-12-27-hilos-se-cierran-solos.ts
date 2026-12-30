import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-hilos-se-cierran-solos',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Los hilos se cierran solos cuando el trabajo está terminado',
    en: 'Threads close on their own when the work is done',
    pt: 'Os threads se fecham sozinhos quando o trabalho termina',
    fr: 'Les fils se ferment tout seuls quand le travail est terminé',
    zh: '工作完成后线程会自动关闭',
    hi: 'काम पूरा होने पर थ्रेड अपने आप बंद हो जाते हैं'
  },
  texto: {
    es: 'Ya no hay botón para darlos por terminados. Cuando un hilo acaba, quien coordina lo lee y lo cierra si el trabajo está hecho. Si te entregó algo para revisar, si te espera o si tiene un PR sin fusionar, sigue abierto; el del PR se cierra solo al fusionarse. Si escribes en un hilo cerrado, o cuentas en el chat principal un fallo de algo que hizo, se reabre y sigue ahí mismo.',
    en: 'There is no longer a button to mark them done. When a thread finishes, the coordinator reads it and closes it if the work is done. If it handed you something to review, is waiting on you, or has an unmerged PR, it stays open; one with a PR closes on its own once the PR is merged. If you write in a closed thread, or report in the main chat a bug in something it did, it reopens and carries on right there.',
    pt: 'Não há mais botão para dar o thread por terminado. Quando um thread acaba, quem coordena o lê e o fecha se o trabalho estiver feito. Se ele te entregou algo para revisar, se está esperando por você ou se tem um PR sem mesclar, continua aberto; o do PR se fecha sozinho ao ser mesclado. Se você escreve em um thread fechado, ou conta no chat principal um erro em algo que ele fez, ele se reabre e continua ali mesmo.',
    fr: 'Il n’y a plus de bouton pour les marquer comme terminés. Quand un fil se termine, le coordinateur le lit et le ferme si le travail est fait. S’il t’a remis quelque chose à relire, s’il t’attend ou s’il a une PR non fusionnée, il reste ouvert ; celui avec une PR se ferme tout seul une fois la PR fusionnée. Si tu écris dans un fil fermé, ou signales dans le chat principal un bug dans ce qu’il a fait, il se rouvre et continue au même endroit.',
    zh: '不再有标记完成的按钮。线程结束后，协调者会阅读它，如果工作已完成就关闭它。如果它交给你需要审阅的内容、正在等你，或有尚未合并的 PR，就会保持打开；有 PR 的线程在 PR 合并后会自动关闭。如果你在已关闭的线程里写消息，或在主聊天里报告它做的东西有问题，它会重新打开并在原处继续。',
    hi: 'अब उन्हें पूरा मानने का बटन नहीं है। जब कोई थ्रेड खत्म होता है, समन्वयक उसे पढ़ता है और काम पूरा होने पर उसे बंद कर देता है। अगर उसने आपको कुछ जाँचने के लिए दिया है, आपका इंतज़ार कर रहा है या उसका PR मर्ज नहीं हुआ है, तो वह खुला रहता है; PR वाला थ्रेड PR मर्ज होते ही अपने आप बंद हो जाता है। अगर आप बंद थ्रेड में लिखते हैं, या मुख्य चैट में उसके किए काम में कोई गड़बड़ी बताते हैं, तो वह फिर से खुलकर वहीं आगे बढ़ता है।'
  }
} satisfies PatchNote
