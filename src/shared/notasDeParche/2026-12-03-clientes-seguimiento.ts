import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-03-clientes-seguimiento',
  fecha: '2026-12-03',
  tipo: 'destacado',
  titulo: {
    es: 'Clientes nuevos: seguimiento hasta agendar la llamada',
    en: 'New clients: follow-ups until the call is booked',
    pt: 'Clientes novos: acompanhamento até agendar a ligação',
    fr: 'Nouveaux clients : relances jusqu’à l’appel réservé',
    zh: '新客户：持续跟进直到约好通话',
    hi: 'नए ग्राहक: कॉल बुक होने तक फ़ॉलो-अप'
  },
  texto: {
    es: 'Si un negocio no contesta, kywai te deja listo un recordatorio corto a los 3 días hábiles y el último a los 7, en la pestaña «Toca seguimiento». Nunca más de 3 mensajes, siempre con la opción de darse de baja, y lo envías tú como el primero. Cuando alguien responde, kywai te escribe la propuesta de una llamada de 15 minutos con tu enlace para agendar.',
    en: 'If a business doesn’t reply, kywai prepares a short reminder after 3 business days and a last one after 7, in the “Follow-up due” tab. Never more than 3 messages, always with an opt-out, and you send it yourself like the first one. When someone replies, kywai writes a 15-minute call proposal with your booking link.',
    pt: 'Se um negócio não responder, o kywai deixa pronto um lembrete curto após 3 dias úteis e o último após 7, na aba «Acompanhamento pendente». Nunca mais de 3 mensagens, sempre com a opção de sair, e você envia como a primeira. Quando alguém responde, o kywai escreve a proposta de uma ligação de 15 minutos com seu link de agendamento.',
    fr: 'Si une entreprise ne répond pas, kywai prépare un court rappel après 3 jours ouvrés et un dernier après 7, dans l’onglet « Relance à faire ». Jamais plus de 3 messages, toujours avec une option de désinscription, et c’est vous qui l’envoyez comme le premier. Quand quelqu’un répond, kywai rédige une proposition d’appel de 15 minutes avec votre lien de réservation.',
    zh: '如果商家没有回复，kywai 会在 3 个工作日后准备一条简短提醒，7 个工作日后再准备最后一条，都在「待跟进」标签里。最多 3 条消息，始终附带退订方式，并且和第一条一样由你自己发送。有人回复时，kywai 会帮你写好 15 分钟通话的提议，附上你的预约链接。',
    hi: 'अगर कोई व्यवसाय जवाब नहीं देता, तो kywai 3 कार्य दिवस बाद एक छोटा रिमाइंडर और 7 के बाद आख़िरी रिमाइंडर «फ़ॉलो-अप बाकी» टैब में तैयार कर देता है। कभी 3 से ज़्यादा संदेश नहीं, हमेशा मना करने का विकल्प, और पहले संदेश की तरह आप ही भेजते हैं। जब कोई जवाब देता है, तो kywai आपके बुकिंग लिंक के साथ 15 मिनट की कॉल का प्रस्ताव लिख देता है।'
  }
} satisfies PatchNote
