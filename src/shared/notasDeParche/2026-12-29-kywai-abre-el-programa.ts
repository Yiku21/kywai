import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-kywai-abre-el-programa',
  fecha: '2026-12-29',
  tipo: 'mejora',
  titulo: {
    es: 'Cuando varios agentes hacen las partes de un programa con página, kywai lo pone en marcha al juntarlas y se lo enseña a quien revisa, sin que cada agente pierda tiempo buscando un navegador.',
    en: 'When several agents build the parts of a program with a page, kywai starts it once they are joined and shows it to the reviewer, so no agent wastes time looking for a browser.',
    pt: 'Quando vários agentes fazem as partes de um programa com página, o kywai põe-no a funcionar ao juntá-las e mostra-o a quem revê, sem que cada agente perca tempo à procura de um navegador.',
    fr: 'Quand plusieurs agents réalisent les parties d’un programme avec une page, kywai le démarre une fois assemblé et le montre à celui qui vérifie, sans qu’aucun agent perde du temps à chercher un navigateur.',
    zh: '当多个智能体分别完成带页面的程序的各个部分时，kywai 会在合并后启动程序并展示给审查者，智能体不必再花时间寻找浏览器。',
    hi: 'जब कई एजेंट पेज वाले प्रोग्राम के हिस्से बनाते हैं, तो kywai उन्हें जोड़कर प्रोग्राम चलाता है और जाँचने वाले को दिखाता है; किसी एजेंट का समय ब्राउज़र ढूँढने में नहीं जाता।'
  }
} satisfies PatchNote
