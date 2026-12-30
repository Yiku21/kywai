import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-revisar-codigo',
  fecha: '2026-12-24',
  tipo: 'destacado',
  titulo: {
    es: 'Revisa tus pull requests sin salir de kywai',
    en: 'Review your pull requests without leaving kywai',
    pt: 'Revise seus pull requests sem sair do kywai',
    fr: 'Passe en revue tes pull requests sans quitter kywai',
    zh: '不离开 kywai 即可审查你的拉取请求',
    hi: 'kywai छोड़े बिना अपनी पुल रिक्वेस्ट की समीक्षा करें',
  },
  texto: {
    es: 'En la barra lateral, «Revisar código» reúne los de toda tu cuenta de GitHub: qué le falta a cada uno para fusionarse, qué cambia en cada archivo y una revisión hecha por el agente que elijas. Con el «Piloto automático», kywai los revisa y los arregla solo, sin fusionarlos nunca.',
    en: 'In the sidebar, “Code review” brings together those from your whole GitHub account: what each one still needs before merging, what changes in every file, and a review by the agent you choose. With “Autopilot”, kywai reviews and fixes them on its own, and never merges them.',
    pt: 'Na barra lateral, «Revisar código» reúne os de toda a sua conta do GitHub: o que falta em cada um para mesclar, o que muda em cada arquivo e uma revisão feita pelo agente que você escolher. Com o «Piloto automático», o kywai revisa e corrige sozinho, sem nunca fazer o merge.',
    fr: 'Dans la barre latérale, « Revue de code » réunit celles de tout ton compte GitHub : ce qu’il manque à chacune avant la fusion, ce qui change dans chaque fichier et une revue par l’agent de ton choix. Avec le « Pilote automatique », kywai les vérifie et les corrige tout seul, sans jamais les fusionner.',
    zh: '侧边栏中的“代码审查”汇集你整个 GitHub 账户的拉取请求：每个请求合并前还缺什么、每个文件改了什么，以及由你选择的智能体进行的审查。开启“自动驾驶”后，kywai 会自行审查和修复，但从不合并。',
    hi: 'साइडबार की «कोड समीक्षा» में आपके पूरे GitHub खाते की पुल रिक्वेस्ट एक जगह हैं: मर्ज से पहले क्या बाकी है, हर फ़ाइल में क्या बदला, और आपके चुने हुए एजेंट की समीक्षा। «ऑटोपायलट» के साथ kywai खुद समीक्षा और सुधार करता है, पर कभी मर्ज नहीं करता।',
  },
} satisfies PatchNote
