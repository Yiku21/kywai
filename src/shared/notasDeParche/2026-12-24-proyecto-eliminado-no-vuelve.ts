import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-proyecto-eliminado-no-vuelve',
  fecha: '2026-12-24',
  tipo: 'arreglo',
  titulo: {
    es: 'Un proyecto que eliminas mientras lo tienes abierto ya no puede volver a aparecer en la lista',
    en: 'A project you delete while it is open can no longer come back to the list',
    pt: 'Um projeto que você exclui enquanto está aberto não volta mais a aparecer na lista',
    fr: 'Un projet supprimé alors qu’il est ouvert ne peut plus réapparaître dans la liste',
    zh: '在打开状态下删除的项目不会再重新出现在列表中',
    hi: 'खुला होने पर हटाया गया प्रोजेक्ट अब सूची में वापस नहीं आ सकता',
  },
} satisfies PatchNote
