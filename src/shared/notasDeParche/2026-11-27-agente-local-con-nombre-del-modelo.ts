import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-agente-local-con-nombre-del-modelo',
  fecha: '2026-11-27',
  tipo: 'arreglo',
  titulo: {
    es: 'El agente local se llama como su modelo',
    en: 'The local agent is named after its model',
    pt: 'O agente local tem o nome do seu modelo',
    fr: 'L’agent local porte le nom de son modèle',
    zh: '本地智能体以其模型命名',
    hi: 'लोकल एजेंट का नाम उसके मॉडल के नाम पर रखा जाता है'
  },
  texto: {
    es: 'Si el agente local usa Inkling 2 Mini, ya no dice «Configura Qwen»: su nombre (título, ficha, etiqueta del 3D y @) es el del modelo y cambia solo si eliges otro modelo o cambias de equipo. Si lo renombras tú, se respeta.',
    en: 'If the local agent uses Inkling 2 Mini, it no longer says “Set up Qwen”: its name (title, card, 3D label and @) is the model’s and changes by itself if you pick another model or switch computers. If you rename it yourself, that name is kept.',
    pt: 'Se o agente local usa o Inkling 2 Mini, já não diz «Configurar Qwen»: o seu nome (título, ficha, etiqueta do 3D e @) é o do modelo e muda sozinho se escolher outro modelo ou mudar de equipamento. Se o renomear, esse nome é respeitado.',
    fr: 'Si l’agent local utilise Inkling 2 Mini, il n’affiche plus « Configurer Qwen » : son nom (titre, fiche, étiquette 3D et @) est celui du modèle et change tout seul si vous choisissez un autre modèle ou changez d’ordinateur. Si vous le renommez, ce nom est conservé.',
    zh: '如果本地智能体使用 Inkling 2 Mini，就不再显示“配置 Qwen”：它的名字（标题、卡片、3D 标签和 @）就是模型的名字，换模型或换电脑时会自动更新。如果你自己改了名字，则保留你的名字。',
    hi: 'अगर लोकल एजेंट Inkling 2 Mini इस्तेमाल करता है, तो अब «Qwen सेट करें» नहीं दिखता: उसका नाम (शीर्षक, कार्ड, 3D लेबल और @) मॉडल का नाम होता है और दूसरा मॉडल चुनने या कंप्यूटर बदलने पर अपने-आप बदल जाता है। अगर आप खुद नाम बदलते हैं, तो वही नाम रहता है।'
  }
} satisfies PatchNote
