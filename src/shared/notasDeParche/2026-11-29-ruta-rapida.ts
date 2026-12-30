import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-ruta-rapida',
  fecha: '2026-11-29',
  tipo: 'mejora',
  titulo: {
    es: 'Nueva «Ruta rápida» (apagada de fábrica): un mensaje corto de trabajo para un solo agente se salta el plan completo si hay confianza',
    en: 'New “Fast route” (off by default): a short work message for a single agent skips the full plan when confidence is high',
    pt: 'Nova “Rota rápida” (desligada por padrão): uma mensagem curta de trabalho para um só agente pula o plano completo quando há confiança',
    fr: 'Nouvelle « Voie rapide » (éteinte par défaut) : un court message de travail pour un seul agent saute le plan complet quand la confiance est haute',
    zh: '新增“快速通道”（默认关闭）：只交给一个智能体的简短工作消息在把握足够时跳过完整计划',
    hi: 'नया «तेज़ रास्ता» (डिफ़ॉल्ट रूप से बंद): एक ही एजेंट के लिए छोटा काम-संदेश भरोसा होने पर पूरी योजना छोड़ देता है'
  }
} satisfies PatchNote
