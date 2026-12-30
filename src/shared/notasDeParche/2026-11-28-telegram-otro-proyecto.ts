import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-telegram-otro-proyecto',
  fecha: '2026-11-28',
  tipo: 'mejora',
  titulo: {
    es: 'Manda un encargo a cualquier proyecto desde Telegram',
    en: 'Send a task to any project from Telegram',
    pt: 'Envie uma tarefa para qualquer projeto pelo Telegram',
    fr: 'Envoyez une tâche à n’importe quel projet depuis Telegram',
    zh: '在 Telegram 里把任务发给任意项目',
    hi: 'Telegram से किसी भी प्रोजेक्ट को काम भेजें'
  },
  texto: {
    es: 'Ya no hace falta cambiar de proyecto para pedir algo en otro. Escribe «/proyecto 2 sube el precio» o «en el proyecto Tienda: sube el precio» y el encargo va a ese proyecto, sin cambiar el que tenías elegido. El bot te confirma a cuál lo mandó y la respuesta vuelve al mismo chat.',
    en: 'You no longer need to switch projects to ask for something in another one. Write “/proyecto 2 raise the price” or “en el proyecto Tienda: raise the price” and the task goes to that project, without changing the one you had selected. The bot confirms which one it went to and the answer comes back to the same chat.',
    pt: 'Você não precisa mais trocar de projeto para pedir algo em outro. Escreva «/proyecto 2 aumente o preço» ou «en el proyecto Tienda: aumente o preço» e a tarefa vai para esse projeto, sem mudar o que você tinha escolhido. O bot confirma para qual foi e a resposta volta ao mesmo chat.',
    fr: 'Plus besoin de changer de projet pour demander quelque chose dans un autre. Écrivez « /proyecto 2 augmente le prix » ou « en el proyecto Tienda: augmente le prix » et la tâche part dans ce projet, sans changer celui que vous aviez choisi. Le bot confirme lequel et la réponse revient dans le même chat.',
    zh: '不用再切换项目，就能在另一个项目里提出需求。发送“/proyecto 2 把价格调高”或“en el proyecto Tienda: 把价格调高”，任务就会发到那个项目，而不会改变你当前选择的项目。机器人会告诉你发到了哪里，回复仍然回到同一个聊天。',
    hi: 'किसी दूसरे प्रोजेक्ट में कुछ माँगने के लिए अब प्रोजेक्ट बदलने की ज़रूरत नहीं। लिखें «/proyecto 2 कीमत बढ़ाओ» या «en el proyecto Tienda: कीमत बढ़ाओ» और काम उसी प्रोजेक्ट में जाएगा, आपका चुना हुआ प्रोजेक्ट नहीं बदलेगा। बॉट बताएगा कि कहाँ भेजा, और जवाब उसी चैट में लौट आएगा।'
  }
} satisfies PatchNote
