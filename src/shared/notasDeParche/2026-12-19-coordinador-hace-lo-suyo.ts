import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-19-coordinador-hace-lo-suyo',
  fecha: '2026-12-19',
  tipo: 'mejora',
  titulo: {
    es: 'El coordinador hace él lo suyo y no se pierden tus respuestas',
    en: 'The coordinator does its own work and your answers are no longer lost',
    pt: 'O coordenador faz o próprio trabalho e as suas respostas já não se perdem',
    fr: 'Le coordinateur fait lui-même son travail et vos réponses ne se perdent plus',
    zh: '协调者亲自完成自己的工作，你的回答不再丢失',
    hi: 'समन्वयक अपना काम खुद करता है और आपके जवाब अब खोते नहीं'
  },
  texto: {
    es: 'Si preguntas qué dice un documento del proyecto, lo lee quien coordina en vez de pasárselo a otro agente. Cuando dice que anota tus respuestas él mismo, lo hace él y sin pedirte otra vez el visto bueno. Las preguntas que quedan por contestar salen escritas en su resumen, y la voz puede leerlas, igual que los documentos largos por partes. Además, la voz ya no dice «anotado» sin haberlo mandado de verdad.',
    en: 'If you ask what a project document says, the coordinator reads it instead of passing it to another agent. When it says it will note your answers itself, it does so without asking for your approval again. Questions still waiting for an answer are written out in its summary, and the voice can read them, as well as long documents in parts. The voice also no longer says “noted” without actually sending it.',
    pt: 'Se perguntar o que diz um documento do projeto, quem coordena lê-o em vez de o passar a outro agente. Quando diz que anota as suas respostas, fá-lo ele mesmo e sem voltar a pedir a sua aprovação. As perguntas por responder aparecem escritas no resumo, e a voz pode lê-las, tal como documentos longos por partes. Além disso, a voz já não diz «anotado» sem o ter enviado de verdade.',
    fr: 'Si vous demandez ce que dit un document du projet, le coordinateur le lit au lieu de le confier à un autre agent. Quand il dit qu’il note lui-même vos réponses, il le fait sans redemander votre accord. Les questions encore sans réponse sont écrites dans son résumé, et la voix peut les lire, ainsi que les longs documents par parties. La voix ne dit plus « noté » sans l’avoir vraiment envoyé.',
    zh: '当你询问项目文档的内容时，由协调者亲自阅读，而不是交给其他智能体。它说会亲自记录你的回答时，就会直接去做，不再重复请你批准。仍待回答的问题会完整写进它的总结里，语音也能读出这些问题，并能分段朗读长文档。语音也不会在没有真正发送的情况下说“已记下”。',
    hi: 'अगर आप पूछते हैं कि प्रोजेक्ट का कोई दस्तावेज़ क्या कहता है, तो समन्वयक उसे खुद पढ़ता है, किसी और एजेंट को नहीं देता। जब वह कहता है कि आपके जवाब खुद लिखेगा, तो वह बिना दोबारा मंज़ूरी माँगे ऐसा करता है। जिन सवालों का जवाब बाकी है वे उसके सारांश में लिखे आते हैं, और आवाज़ उन्हें पढ़ सकती है, साथ ही लंबे दस्तावेज़ हिस्सों में। आवाज़ अब सच में भेजे बिना «नोट कर लिया» नहीं कहती।'
  }
} satisfies PatchNote
