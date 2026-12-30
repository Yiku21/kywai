import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-crear-pruebas',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Si el equipo cambia código sin pruebas nuevas, te ofrece crearlas con un botón',
    en: 'If the team changes code without new tests, it offers to create them with one button',
    pt: 'Se a equipe muda código sem testes novos, oferece criá-los com um botão',
    fr: 'Si l’équipe change du code sans nouveaux tests, elle propose de les créer en un bouton',
    zh: '如果团队改了代码却没有新测试，会提供一个按钮来创建测试',
    hi: 'अगर टीम नए टेस्ट के बिना कोड बदलती है, तो एक बटन से उन्हें बनाने का सुझाव देती है'
  }
} satisfies PatchNote
