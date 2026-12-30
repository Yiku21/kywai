import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-22-corregir-por-voz',
  fecha: '2026-12-22',
  tipo: 'destacado',
  titulo: {
    es: 'Corrige el texto hablando',
    en: 'Edit your text by speaking',
    pt: 'Corrija o texto falando',
    fr: 'Corrigez votre texte à la voix',
    zh: '用说话来修改文字',
    hi: 'बोलकर टेक्स्ट सुधारें'
  },
  texto: {
    es: 'Junto al micrófono del chat hay una varita cuando ya has escrito o dictado algo. Púlsala y di qué cambio quieres: «acórtalo», «más amable», «cambia lunes por martes». Si no te convence, Deshacer.',
    en: 'Next to the chat microphone there is now a wand once you have typed or dictated something. Click it and say what to change: “make it shorter”, “friendlier”, “change Monday to Tuesday”. Not happy with it? Undo.',
    pt: 'Ao lado do microfone do chat há uma varinha quando você já escreveu ou ditou algo. Clique e diga o que mudar: «encurte», «mais amável», «troque segunda por terça». Se não gostar, Desfazer.',
    fr: 'À côté du micro du chat, une baguette apparaît dès que vous avez écrit ou dicté quelque chose. Cliquez et dites quoi changer : « raccourcis », « plus aimable », « remplace lundi par mardi ». Pas convaincu ? Annuler.',
    zh: '写下或听写内容后，聊天麦克风旁会出现一根魔棒。点一下，说出要改什么：“短一点”“更友好”“把周一改成周二”。不满意就撤销。',
    hi: 'कुछ लिखने या बोलकर लिखवाने के बाद चैट माइक्रोफ़ोन के पास एक जादुई छड़ी दिखती है। उसे दबाएँ और बताएँ क्या बदलना है: «छोटा करो», «और विनम्र», «सोमवार को मंगलवार करो»। पसंद न आए तो पलटें।'
  }
} satisfies PatchNote
