import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-28-turno-de-noche',
  fecha: '2026-12-28',
  tipo: 'destacado',
  titulo: {
    es: 'Turno de noche en el Tablero: marca tareas con la luna, pon un tope de cuota y por la mañana tienes un resumen',
    en: 'Night shift on the Board: mark tasks with the moon, set a quota limit and get a summary in the morning',
    pt: 'Turno da noite no Quadro: marque tarefas com a lua, defina um limite de cota e receba um resumo pela manhã',
    fr: 'Service de nuit dans le Tableau : marquez des tâches avec la lune, fixez une limite de quota et recevez un résumé le matin',
    zh: '看板新增夜班：用月亮标记任务，设定额度上限，早上收到摘要',
    hi: 'बोर्ड में रात की पाली: चाँद से काम चुनें, कोटा सीमा तय करें और सुबह सारांश पाएँ'
  },
  texto: {
    es: 'Viene apagado: enciéndelo en el Tablero y elige las horas. El equipo no borra, paga, publica ni envía nada; al llegar al tope, para.',
    en: 'It’s off by default: turn it on in the Board and choose the hours. The team doesn’t delete, pay, publish or send anything, and it stops at the limit.',
    pt: 'Vem desligado: ligue no Quadro e escolha as horas. A equipe não apaga, paga, publica nem envia nada; ao atingir o limite, para.',
    fr: 'Désactivé par défaut : activez-le dans le Tableau et choisissez les heures. L’équipe ne supprime, ne paie, ne publie ni n’envoie rien, et s’arrête à la limite.',
    zh: '默认关闭：在看板中开启并选择时间。团队不会删除、付款、发布或发送任何内容；达到上限就停止。',
    hi: 'यह पहले से बंद है: बोर्ड में चालू करें और समय चुनें। टीम कुछ भी मिटाती, भुगतान करती, प्रकाशित करती या भेजती नहीं; सीमा पर रुक जाती है।'
  }
} satisfies PatchNote
