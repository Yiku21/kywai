import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-leer-pagina',
  fecha: '2026-12-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Los agentes vuelven a leer páginas web limpias',
    en: 'Agents can read clean web pages again',
    pt: 'Os agentes voltam a ler páginas web limpas',
    fr: 'Les agents lisent de nouveau les pages web au propre',
    zh: '智能体又能读取干净的网页内容了',
    hi: 'एजेंट फिर से वेब पेज साफ़ रूप में पढ़ सकते हैं'
  },
  texto: {
    es: 'En la app instalada y en kywai Cloud faltaban dos piezas y «leer página» no sacaba el contenido.',
    en: 'Two pieces were missing in the installed app and in kywai Cloud, so “read page” could not extract the content.',
    pt: 'Faltavam duas peças no app instalado e no kywai Cloud, e «ler página» não extraía o conteúdo.',
    fr: 'Il manquait deux éléments dans l’app installée et dans kywai Cloud, et « lire la page » n’extrayait pas le contenu.',
    zh: '安装版应用和 kywai Cloud 缺少两个组件，导致“读取页面”无法提取内容。',
    hi: 'इंस्टॉल किए गए ऐप और kywai Cloud में दो हिस्से गायब थे, इसलिए «पेज पढ़ें» सामग्री नहीं निकाल पाता था।'
  }
} satisfies PatchNote
