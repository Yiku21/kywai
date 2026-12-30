import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-sabe-que-esta-subido',
  fecha: '2026-12-29',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai sabe qué hilos ya están subidos a GitHub y, si le pides subir algo, lo encarga a un agente en vez de decir que no tiene terminal',
    en: 'kywai knows which threads are already on GitHub and, when you ask it to push something, hands it to an agent instead of saying it has no terminal',
    pt: 'O kywai sabe quais conversas já estão no GitHub e, se você pedir para enviar algo, passa a um agente em vez de dizer que não tem terminal',
    fr: 'kywai sait quels fils sont déjà sur GitHub et, si vous lui demandez d’envoyer quelque chose, il le confie à un agent au lieu de dire qu’il n’a pas de terminal',
    zh: 'kywai 知道哪些线程已上传到 GitHub；让它上传内容时，会交给智能体去做，而不是说自己没有终端',
    hi: 'kywai को पता है कि कौन से थ्रेड GitHub पर पहले से हैं; कुछ अपलोड करने को कहने पर वह टर्मिनल न होने की बात कहने के बजाय काम एजेंट को देता है'
  }
} satisfies PatchNote
