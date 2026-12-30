import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-tablero-que-pregunta',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Si una tarjeta del Tablero dice poco («Arregla el botón»), kywai te hace dos preguntas como mucho antes de empezar',
    en: 'If a Board card says too little (“Fix the button”), kywai asks you two questions at most before starting',
    pt: 'Se um cartão do Quadro diz pouco (“Corrija o botão”), o kywai faz no máximo duas perguntas antes de começar',
    fr: 'Si une carte du Tableau est trop vague (« Corrige le bouton »), kywai vous pose deux questions au maximum avant de commencer',
    zh: '如果看板卡片说得太少（“修复按钮”），kywai 会在开始前最多问你两个问题',
    hi: 'अगर बोर्ड का कार्ड बहुत कम बताता है («बटन ठीक करो»), तो kywai शुरू करने से पहले ज़्यादा से ज़्यादा दो सवाल पूछता है'
  }
} satisfies PatchNote
