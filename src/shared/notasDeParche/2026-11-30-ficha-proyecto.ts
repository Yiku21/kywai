import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-ficha-proyecto',
  fecha: '2026-11-30',
  tipo: 'destacado',
  titulo: {
    es: 'Ficha de estado de cada proyecto',
    en: 'A status card for every project',
    pt: 'Ficha de estado de cada projeto',
    fr: 'Une fiche d’état pour chaque projet',
    zh: '每个项目的状态卡片',
    hi: 'हर प्रोजेक्ट का स्टेटस कार्ड'
  },
  texto: {
    es: 'En el selector de proyectos, «Estado» enseña cuáles están activos, lentos o dormidos, qué quedó a medias, qué carpetas ya se pueden quitar y qué reglas no se tocan. «Continuar» abre un chat nuevo con todo eso ya escrito. Solo lee: no cambia ni borra nada.',
    en: 'In the project picker, “Status” shows which projects are active, slow or dormant, what was left unfinished, which folders can already be removed and which rules must not be touched. “Continue” opens a new chat with all of that already written. It only reads: it changes and deletes nothing.',
    pt: 'No seletor de projetos, «Estado» mostra quais estão ativos, lentos ou dormentes, o que ficou pela metade, quais pastas já podem ser removidas e quais regras não se tocam. «Continuar» abre um chat novo com tudo isso já escrito. Só lê: não altera nem apaga nada.',
    fr: 'Dans le sélecteur de projets, « État » montre lesquels sont actifs, lents ou endormis, ce qui est resté en cours, quels dossiers peuvent déjà être supprimés et quelles règles ne se touchent pas. « Continuer » ouvre un nouveau chat avec tout cela déjà écrit. Lecture seule : rien n’est modifié ni supprimé.',
    zh: '在项目选择器里点「状态」，就能看到哪些项目活跃、缓慢或休眠，哪些工作做到一半，哪些文件夹已经可以移除，以及哪些规则不能动。点「继续」会打开一个新聊天，并把这些内容写好。它只读取，不会更改或删除任何东西。',
    hi: 'प्रोजेक्ट चुनने वाले मेनू में «स्थिति» दिखाती है कि कौन-से प्रोजेक्ट सक्रिय, धीमे या निष्क्रिय हैं, क्या अधूरा रह गया, कौन-से फ़ोल्डर अब हटाए जा सकते हैं और कौन-से नियम छूने नहीं हैं। «जारी रखें» यह सब पहले से लिखकर नया चैट खोलता है। यह केवल पढ़ता है: कुछ बदलता या मिटाता नहीं।'
  }
} satisfies PatchNote
