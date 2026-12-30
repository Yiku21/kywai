import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-programas-que-faltan-en-la-nube',
  fecha: '2026-12-24',
  tipo: 'arreglo',
  solo: 'nube',
  titulo: {
    es: 'Si a tu espacio le falta un programa de terminal, como el de AWS, el agente lo instala y sigue en vez de pasarte los comandos',
    en: 'If your space is missing a terminal program, such as the AWS one, the agent installs it and carries on instead of handing you the commands',
    pt: 'Se faltar um programa de terminal no seu espaço, como o da AWS, o agente o instala e continua em vez de passar os comandos para você',
    fr: 'S’il manque un programme de terminal dans votre espace, comme celui d’AWS, l’agent l’installe et continue au lieu de vous donner les commandes',
    zh: '如果你的空间缺少某个终端程序（例如 AWS 的程序），智能体会自行安装并继续，而不是把命令交给你执行',
    hi: 'अगर आपके स्पेस में कोई टर्मिनल प्रोग्राम नहीं है, जैसे AWS का, तो एजेंट उसे इंस्टॉल करके काम जारी रखता है, आपको कमांड नहीं थमाता',
  },
} satisfies PatchNote
