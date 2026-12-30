import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-video-guion-grafico-avisa-si-falla',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'Si falla el guion gráfico, «Video kywai» te lo dice',
    en: 'If the storyboard fails, “Video kywai” tells you',
    pt: 'Se o storyboard falhar, o «Video kywai» avisa',
    fr: 'Si le storyboard échoue, « Video kywai » vous le dit',
    zh: '分镜脚本失败时，“Video kywai”会告诉你',
    hi: 'स्टोरीबोर्ड विफल होने पर «Video kywai» आपको बताता है'
  },
  texto: {
    es: 'Mientras «Video kywai» espera el guion gráfico, si llega un error al chat ya no se queda girando: el cartel cuenta lo que pasó y deja volver a intentarlo.',
    en: 'While “Video kywai” waits for the storyboard, an error arriving in the chat no longer leaves it spinning: the notice says what happened and lets you try again.',
    pt: 'Enquanto o «Video kywai» espera o storyboard, se um erro chegar ao chat ele não fica mais girando: o aviso conta o que houve e deixa tentar de novo.',
    fr: 'Pendant que « Video kywai » attend le storyboard, si une erreur arrive dans le chat, il ne tourne plus dans le vide : l’avis explique ce qui s’est passé et permet de réessayer.',
    zh: '“Video kywai”等待分镜脚本期间，如果聊天里出现错误，不再一直转圈：提示会说明发生了什么，并可以重试。',
    hi: '«Video kywai» जब स्टोरीबोर्ड का इंतज़ार करता है, तब चैट में त्रुटि आने पर वह घूमता नहीं रहता: संदेश बताता है कि क्या हुआ और दोबारा कोशिश करने देता है।'
  }
} satisfies PatchNote
