import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-nombre-equipo-en-el-menu',
  fecha: '2026-11-29',
  tipo: 'arreglo',
  titulo: {
    es: 'El menú de la rueda enseña el nombre que le pusiste al equipo, no un id técnico',
    en: 'The gear menu shows the name you gave the computer, not a technical id',
    pt: 'O menu da engrenagem mostra o nome que você deu ao computador, não um id técnico',
    fr: 'Le menu de la roue affiche le nom que vous avez donné à l’ordinateur, pas un identifiant technique',
    zh: '菜单显示你给电脑起的名字，而不是技术编号',
    hi: 'मेन्यू में कंप्यूटर को दिया गया आपका नाम दिखता है, तकनीकी आईडी नहीं'
  },
  texto: {
    es: 'Al cambiar el nombre del equipo, la primera fila del menú de la rueda y Ajustes → Conexión lo usan al momento en lugar del nombre técnico (en la nube, un id largo).',
    en: 'When you rename the computer, the first row of the gear menu and Settings → Connection use the new name right away instead of the technical one (in the cloud, a long id).',
    pt: 'Ao mudar o nome do computador, a primeira linha do menu da engrenagem e Ajustes → Conexão usam o novo nome na hora, em vez do nome técnico (na nuvem, um id longo).',
    fr: 'Quand vous renommez l’ordinateur, la première ligne du menu de la roue et Réglages → Connexion utilisent aussitôt le nouveau nom au lieu du nom technique (dans le cloud, un long identifiant).',
    zh: '重命名电脑后，菜单第一行和“设置 → 连接”会立即使用新名字，而不是技术名称（在云端是一长串编号）。',
    hi: 'कंप्यूटर का नाम बदलते ही मेन्यू की पहली पंक्ति और सेटिंग्स → कनेक्शन तुरंत नया नाम दिखाते हैं, तकनीकी नाम (क्लाउड में लंबी आईडी) नहीं।'
  }
} satisfies PatchNote
