import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-conectar-con-aws-lo-hace-el-agente',
  fecha: '2026-12-24',
  tipo: 'arreglo',
  solo: 'nube',
  titulo: {
    es: 'Al pedir que te conecte con AWS, el agente lo hace en tu espacio y te da el enlace, en vez de una lista de comandos',
    en: 'When you ask to connect to AWS, the agent does it in your space and gives you the link instead of a list of commands',
    pt: 'Ao pedir para conectar à AWS, o agente faz isso no seu espaço e dá o link, em vez de uma lista de comandos',
    fr: 'Quand vous demandez à vous connecter à AWS, l’agent le fait dans votre espace et vous donne le lien au lieu d’une liste de commandes',
    zh: '当你要求连接 AWS 时，智能体会在你的空间中完成操作并给你链接，而不是给出一串命令',
    hi: 'AWS से कनेक्ट करने को कहने पर एजेंट आपके स्पेस में यह खुद करता है और कमांड की सूची की जगह लिंक देता है',
  },
} satisfies PatchNote
