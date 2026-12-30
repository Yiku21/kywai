import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-responder-sin-historial',
  fecha: '2026-11-30',
  tipo: 'mejora',
  titulo: {
    es: 'Responder y agentes nuevos',
    en: 'Reply and newer agents',
    pt: 'Responder e agentes novos',
    fr: 'Répondre et agents récents',
    zh: '回复与新代理',
    hi: 'जवाब देना और नए एजेंट'
  },
  texto: {
    es: 'Si respondes a un agente que está trabajando y no tiene hueco, el coordinador decide a quién le toca la nueva petición. Los agentes con poco historial ya no quedan apartados: reciben tareas normales de su especialidad para ganar historial.',
    en: 'If you reply to an agent that is busy with no free slot, the coordinator decides who takes the new request. Agents with little history are no longer set aside: they get normal tasks in their specialty to build a track record.',
    pt: 'Se respondes a um agente que está ocupado e sem vaga, o coordenador decide quem fica com o novo pedido. Os agentes com pouco histórico deixam de ficar de lado: recebem tarefas normais da sua especialidade para ganhar histórico.',
    fr: 'Si vous répondez à un agent occupé sans place libre, le coordinateur décide qui prendra la nouvelle demande. Les agents ayant peu d’historique ne sont plus écartés : ils reçoivent des tâches normales de leur spécialité pour en constituer un.',
    zh: '如果你回复一个正在忙碌且没有空位的代理，协调者会决定由谁处理新请求。历史记录少的代理不再被搁置：它们会获得其专长范围内的常规任务来积累记录。',
    hi: 'अगर आप किसी ऐसे एजेंट को जवाब देते हैं जो व्यस्त है और जिसमें जगह नहीं है, तो समन्वयक तय करता है कि नया अनुरोध किसे मिलेगा। कम इतिहास वाले एजेंट अब किनारे नहीं किए जाते: उन्हें अपनी विशेषता के सामान्य काम मिलते हैं ताकि वे इतिहास बना सकें।'
  }
} satisfies PatchNote
