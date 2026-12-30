import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-no-releer-el-repositorio',
  fecha: '2026-12-29',
  tipo: 'mejora',
  titulo: {
    es: 'Los agentes ya no vuelven a leer el proyecto entero en cada petición de un hilo',
    en: 'Agents no longer re-read the whole project on every request in a thread',
    pt: 'Os agentes não leem mais o projeto inteiro de novo a cada pedido em um tópico',
    fr: 'Les agents ne relisent plus tout le projet à chaque demande dans un fil',
    zh: '在同一话题中，智能体不再每次请求都重新阅读整个项目',
    hi: 'थ्रेड में हर अनुरोध पर एजेंट अब पूरा प्रोजेक्ट दोबारा नहीं पढ़ते'
  }
} satisfies PatchNote
