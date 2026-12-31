import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-31-rutinas-guardan-todo',
  fecha: '2026-12-31',
  tipo: 'arreglo',
  titulo: {
    es: 'Las rutinas ya guardan «Primero observa» y «Objetivo del equipo»',
    en: 'Routines now save “Observe first” and “Team goal”',
    pt: 'As rotinas já guardam “Primeiro observa” e “Objetivo da equipe”',
    fr: 'Les routines enregistrent désormais « Observer d’abord » et « Objectif de l’équipe »',
    zh: '例行任务现在会保存“先观察”和“团队目标”',
    hi: 'दिनचर्याएँ अब “पहले देखे” और “टीम का लक्ष्य” सहेजती हैं'
  },
  texto: {
    es: 'Se marcaban en el formulario, pero se perdían al guardar. Si creaste una rutina con alguna de las dos, ábrela, vuelve a marcarla y guarda.',
    en: 'You could tick them in the form, but they were lost when saving. If you created a routine with either one, open it, tick it again and save.',
    pt: 'Dava para marcá-las no formulário, mas elas se perdiam ao salvar. Se você criou uma rotina com alguma delas, abra-a, marque de novo e salve.',
    fr: 'On pouvait les cocher dans le formulaire, mais elles se perdaient à l’enregistrement. Si vous avez créé une routine avec l’une des deux, ouvrez-la, cochez-la de nouveau et enregistrez.',
    zh: '之前可以在表单里勾选，但保存时会丢失。如果你创建的例行任务用了其中一项，请打开它，重新勾选并保存。',
    hi: 'इन्हें फ़ॉर्म में चुना जा सकता था, पर सहेजते समय ये खो जाती थीं। अगर आपने इनमें से किसी के साथ दिनचर्या बनाई थी, तो उसे खोलें, दोबारा चुनें और सहेजें।'
  }
} satisfies PatchNote
