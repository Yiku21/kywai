import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-agentes-caidos-descansan',
  fecha: '2026-12-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Un agente sin cuota o con su modelo caído deja de recibir trabajo durante horas, y su error ya no cuenta como hecho',
    en: 'An agent out of quota or with a broken model stops getting work for hours, and its error no longer counts as done',
    pt: 'Um agente sem cota ou com o modelo fora do ar deixa de receber trabalho por horas, e o erro dele já não conta como feito',
    fr: 'Un agent sans quota ou dont le modèle ne marche plus ne reçoit plus de travail pendant des heures, et son erreur ne compte plus comme faite',
    zh: '配额用完或模型失效的智能体会在数小时内不再接到任务，它的错误也不再算作已完成',
    hi: 'जिस एजेंट का कोटा खत्म हो या मॉडल बंद हो, उसे घंटों तक काम नहीं मिलता, और उसकी त्रुटि अब पूरा हुआ नहीं मानी जाती'
  }
} satisfies PatchNote
