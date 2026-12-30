import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-19-nuevo-proyecto-con-contexto',
  fecha: '2026-12-19',
  tipo: 'destacado',
  titulo: {
    es: 'Crea proyectos con su nombre, de qué tratan y tus documentos',
    en: 'Create projects with a name, what they are about and your documents',
    pt: 'Crie projetos com o nome, do que tratam e os seus documentos',
    fr: 'Créez des projets avec leur nom, leur sujet et vos documents',
    zh: '创建项目时填写名称、内容说明并附上你的文档',
    hi: 'प्रोजेक्ट बनाते समय नाम, वह किस बारे में है और अपने दस्तावेज़ दें'
  },
  texto: {
    es: 'Al pulsar «Nuevo proyecto» se abre una ventana que pide el nombre, de qué trata el proyecto y, si quieres, archivos o carpetas de contexto. Lo que cuentes queda en las instrucciones del proyecto y los agentes leen tus documentos como referencia desde el primer encargo.',
    en: 'Clicking “New project” opens a window that asks for the name, what the project is about and, if you like, context files or folders. What you write goes into the project instructions, and the agents read your documents as reference from the very first task.',
    pt: 'Ao clicar em «Novo projeto» abre-se uma janela que pede o nome, do que trata o projeto e, se quiser, arquivos ou pastas de contexto. O que escrever fica nas instruções do projeto e os agentes leem os seus documentos como referência desde a primeira tarefa.',
    fr: 'Un clic sur « Nouveau projet » ouvre une fenêtre qui demande le nom, le sujet du projet et, si vous voulez, des fichiers ou dossiers de contexte. Ce que vous écrivez va dans les instructions du projet et les agents lisent vos documents comme référence dès la première tâche.',
    zh: '点击“新建项目”会打开一个窗口，填写名称、项目内容，并可添加作为背景资料的文件或文件夹。你写的内容会存入项目说明，智能体从第一个任务起就会参考你的文档。',
    hi: '“नया प्रोजेक्ट” दबाने पर एक विंडो खुलती है जो नाम, प्रोजेक्ट किस बारे में है और चाहें तो संदर्भ के लिए फ़ाइलें या फ़ोल्डर माँगती है। आप जो लिखते हैं वह प्रोजेक्ट के निर्देशों में जाता है, और एजेंट पहले काम से ही आपके दस्तावेज़ों को संदर्भ के रूप में पढ़ते हैं।'
  }
} satisfies PatchNote
