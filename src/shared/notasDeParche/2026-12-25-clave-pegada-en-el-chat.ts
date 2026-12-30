import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-25-clave-pegada-en-el-chat',
  fecha: '2026-12-25',
  tipo: 'arreglo',
  titulo: {
    es: 'Contesta en el chat y tu respuesta llega a quien preguntó',
    en: 'Answer in the chat and your reply reaches whoever asked',
    pt: 'Responda no chat e sua resposta chega a quem perguntou',
    fr: 'Réponds dans le chat et ta réponse arrive à qui a demandé',
    zh: '在聊天中回复，答案会送到提问者那里',
    hi: 'चैट में जवाब दें और वह पूछने वाले तक पहुँचता है'
  },
  texto: {
    es: 'Si pegas en el chat la clave que espera el cuadro seguro, kywai la guarda en Secretos, la tapa y cierra el cuadro. Con varios hilos esperándote, el orquestador ve qué preguntó cada uno antes de repartir tu respuesta. Y la tarjeta de preguntas se cierra también si contestas escribiendo.',
    en: 'If you paste into the chat the key the secure box is waiting for, kywai saves it in Secrets, hides it and closes the box. With several threads waiting for you, the orchestrator sees what each one asked before passing on your reply. And the question card also closes when you answer by typing.',
    pt: 'Se você colar no chat a chave que o quadro seguro espera, o kywai a salva em Segredos, a oculta e fecha o quadro. Com várias conversas esperando você, o orquestrador vê o que cada uma perguntou antes de repassar sua resposta. E o cartão de perguntas também se fecha quando você responde escrevendo.',
    fr: 'Si tu colles dans le chat la clé qu’attend le cadre sécurisé, kywai l’enregistre dans Secrets, la masque et ferme le cadre. Quand plusieurs fils t’attendent, l’orchestrateur voit ce que chacun a demandé avant de transmettre ta réponse. Et la carte de questions se ferme aussi quand tu réponds par écrit.',
    zh: '如果你把安全输入框等待的密钥粘贴到聊天中，kywai 会将其保存到机密、隐藏并关闭输入框。有多个线程在等你时，协调者会先看清每个线程问了什么，再转交你的回答。用文字作答时，问题卡片也会关闭。',
    hi: 'अगर आप सुरक्षित बॉक्स की कुंजी चैट में चिपकाते हैं, तो kywai उसे सीक्रेट्स में सहेजता है, छिपाता है और बॉक्स बंद करता है। कई थ्रेड आपका इंतज़ार कर रहे हों, तो समन्वयक आपका जवाब भेजने से पहले देखता है कि किसने क्या पूछा। लिखकर जवाब देने पर प्रश्न कार्ड भी बंद हो जाता है।'
  }
} satisfies PatchNote
