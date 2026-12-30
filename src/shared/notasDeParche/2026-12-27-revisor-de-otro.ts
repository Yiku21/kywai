import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-revisor-de-otro',
  fecha: '2026-12-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Quien revisa un arreglo nunca es el mismo agente que lo hizo, aunque el arreglo haya pasado a otro a mitad',
    en: 'Whoever reviews a fix is never the agent that made it, even if the fix moved to another agent halfway',
    pt: 'Quem revisa uma correção nunca é o mesmo agente que a fez, mesmo que a correção tenha passado para outro no meio',
    fr: 'Celui qui relit une correction n’est jamais l’agent qui l’a faite, même si la correction est passée à un autre en cours de route',
    zh: '审查修复的永远不会是做修复的同一个智能体，即使修复中途转给了别人',
    hi: 'किसी सुधार की समीक्षा कभी वही एजेंट नहीं करता जिसने उसे किया, भले ही सुधार बीच में किसी और को चला गया हो'
  }
} satisfies PatchNote
