import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-subir-solo-con-tu-permiso',
  fecha: '2026-12-30',
  tipo: 'mejora',
  titulo: {
    es: 'Si pides ver los cambios antes de subirlos, al terminar sale el botón de permiso y ninguna otra tarea puede subirlos mientras no digas que sí.',
    en: 'If you ask to see changes before they are pushed, a permission button appears when they are ready and no other task can push them until you say yes.',
    pt: 'Se pedir para ver as alterações antes de serem enviadas, ao terminar aparece o botão de permissão e nenhuma outra tarefa as pode enviar até dizer que sim.',
    fr: 'Si vous demandez à voir les changements avant leur envoi, un bouton d’autorisation apparaît à la fin et aucune autre tâche ne peut les envoyer avant votre accord.',
    zh: '如果你要求在推送前查看更改，完成后会出现权限按钮，在你同意之前其他任务都不能推送这些更改。',
    hi: 'अगर आप बदलाव भेजे जाने से पहले देखना चाहें, तो काम पूरा होने पर अनुमति का बटन आता है और आपके हाँ कहने तक कोई दूसरा कार्य उन्हें नहीं भेज सकता।'
  }
} satisfies PatchNote
