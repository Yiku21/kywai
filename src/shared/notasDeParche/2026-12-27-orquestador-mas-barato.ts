import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-orquestador-mas-barato',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Organizar tus peticiones gasta mucho menos',
    en: 'Organizing your requests costs far less',
    pt: 'Organizar seus pedidos gasta muito menos',
    fr: 'Organiser vos demandes consomme beaucoup moins',
    zh: '安排你的请求，消耗大幅减少',
    hi: 'आपके अनुरोधों को व्यवस्थित करने का खर्च बहुत कम'
  },
  texto: {
    es: 'Quien coordina recibe solo lo que necesita para cada petición. La memoria se elige por lo que pides y no solo por lo más reciente, y si algo no cabe, se dice. Si las pruebas fallan, el trabajo vuelve a su autor antes de gastar una revisión. Una tarea fácil ya no se cuenta dos veces. Dos tareas del mismo plan nunca cambian el mismo archivo a la vez, y un fallo a mitad ya no deja a un agente ocupado.',
    en: 'The coordinator gets only what each request needs. Memory is chosen by what you ask, not just by what is most recent, and if something does not fit, it says so. If tests fail, the work goes back to its author before spending a review. An easy task is no longer reported twice. Two tasks in the same plan never change the same file at once, and a failure halfway no longer leaves an agent stuck as busy.',
    pt: 'Quem coordena recebe só o que precisa para cada pedido. A memória é escolhida pelo que você pede, e não só pelo mais recente, e se algo não couber, isso é dito. Se os testes falham, o trabalho volta ao autor antes de gastar uma revisão. Uma tarefa fácil não é mais contada duas vezes. Duas tarefas do mesmo plano nunca alteram o mesmo arquivo ao mesmo tempo, e uma falha no meio não deixa mais um agente ocupado.',
    fr: 'Le coordinateur ne reçoit que ce dont il a besoin pour chaque demande. La mémoire est choisie selon ce que vous demandez, et pas seulement la plus récente, et si quelque chose ne tient pas, c’est indiqué. Si les tests échouent, le travail revient à son auteur avant de dépenser une relecture. Une tâche facile n’est plus racontée deux fois. Deux tâches d’un même plan ne modifient jamais le même fichier en même temps, et une panne en cours de route ne laisse plus un agent occupé.',
    zh: '协调者只会收到每个请求所需的内容。记忆会按你的请求来挑选，而不只看最近的内容；放不下时会说明。测试失败时，工作会先退回给作者，而不会先花费一次审查。简单任务不再重复汇报。同一计划中的两个任务绝不会同时修改同一个文件，中途出错也不会再让代理一直显示忙碌。',
    hi: 'समन्वयक को हर अनुरोध के लिए केवल ज़रूरी चीज़ें मिलती हैं। मेमोरी आपके अनुरोध के हिसाब से चुनी जाती है, केवल सबसे नई नहीं, और कुछ न समाए तो बताया जाता है। टेस्ट फेल हों तो समीक्षा खर्च करने से पहले काम उसके लेखक के पास लौटता है। आसान टास्क अब दो बार नहीं बताया जाता। एक ही योजना के दो टास्क एक ही फ़ाइल को कभी साथ में नहीं बदलते, और बीच की गड़बड़ी से कोई एजेंट व्यस्त अटका नहीं रहता।'
  }
} satisfies PatchNote
