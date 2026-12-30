import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-actualizar-con-vuelta-atras',
  fecha: '2026-12-24',
  tipo: 'arreglo',
  titulo: {
    es: 'En Windows, si una actualización se corta o falla, kywai vuelve sola a la versión que tenías',
    en: 'On Windows, if an update is interrupted or fails, kywai goes back to the version you had',
    pt: 'No Windows, se uma atualização for interrompida ou falhar, o kywai volta sozinho à versão que você tinha',
    fr: 'Sous Windows, si une mise à jour est interrompue ou échoue, kywai revient seule à votre version précédente',
    zh: '在 Windows 上，如果更新中断或失败，kywai 会自动恢复到原来的版本',
    hi: 'Windows पर, अगर अपडेट रुक जाए या विफल हो, तो kywai अपने आप आपके पिछले संस्करण पर लौट आता है'
  }
} satisfies PatchNote
