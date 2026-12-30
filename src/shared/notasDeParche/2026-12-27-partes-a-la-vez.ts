import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-partes-a-la-vez',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Las partes de un encargo, hasta cuatro a la vez con un solo agente',
    en: 'Parts of a job, up to four at once with a single agent',
    pt: 'As partes de um pedido, até quatro ao mesmo tempo com um só agente',
    fr: 'Les parties d’une demande, jusqu’à quatre à la fois avec un seul agent',
    zh: '一个请求的多个部分，单个代理最多可同时处理四个',
    hi: 'एक काम के हिस्से, एक ही एजेंट से एक साथ चार तक'
  },
  texto: {
    es: 'Si pides algo grande («revisa todo el proyecto») y solo tienes un programa conectado, sus copias hacen hasta cuatro partes a la vez en lugar de dos, y al final se juntan en un solo resultado. En la lista de hilos ves cuántas van a la vez y qué hace cada una. Si eliges un número en «Tareas a la vez de…», manda ese; con poca cuota no se crean copias.',
    en: 'If you ask for something big (“review the whole project”) with only one program connected, its copies now do up to four parts at once instead of two, then everything comes together in a single result. The thread list shows how many are running at once and what each one is doing. A number you choose in “Tasks at once” always wins, and no copies are created when little quota is left.',
    pt: 'Se você pede algo grande («revise todo o projeto») e só tem um programa conectado, as cópias dele fazem até quatro partes ao mesmo tempo em vez de duas, e no fim tudo se junta em um só resultado. Na lista de conversas você vê quantas estão em andamento e o que cada uma faz. Um número escolhido nos Ajustes sempre manda; com pouca cota, não se criam cópias.',
    fr: 'Si vous demandez quelque chose de grand (« relis tout le projet ») avec un seul programme connecté, ses copies font jusqu’à quatre parties à la fois au lieu de deux, puis tout est réuni en un seul résultat. La liste des fils montre combien avancent en même temps et ce que fait chacune. Un nombre choisi dans les réglages l’emporte toujours ; avec peu de quota, aucune copie n’est créée.',
    zh: '如果你提出较大的请求（“检查整个项目”），而只连接了一个程序，它的副本现在最多可同时处理四个部分（以前是两个），最后合并成一个结果。会话列表会显示有多少部分正在同时进行，以及各自在做什么。你在设置中选择的数量始终优先；配额不足时不会创建副本。',
    hi: 'अगर आप कोई बड़ा काम माँगते हैं («पूरा प्रोजेक्ट जाँचो») और सिर्फ़ एक प्रोग्राम जुड़ा है, तो उसकी कॉपियाँ अब दो की जगह चार हिस्से तक एक साथ करती हैं, और अंत में सब एक ही नतीजे में जुड़ जाता है। थ्रेड की सूची में दिखता है कि कितने हिस्से एक साथ चल रहे हैं और हर एक क्या कर रहा है। सेटिंग्स में चुनी संख्या हमेशा मान्य रहती है; कोटा कम हो तो कॉपी नहीं बनती।'
  }
} satisfies PatchNote
