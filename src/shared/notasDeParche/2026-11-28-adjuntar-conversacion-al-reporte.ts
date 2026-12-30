import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-adjuntar-conversacion-al-reporte',
  fecha: '2026-11-28',
  tipo: 'destacado',
  titulo: {
    es: 'Reportar un problema: adjunta la conversación si quieres, y cita un session id en el chat',
    en: 'Report a problem: attach the conversation if you want, and cite a session ID in the chat',
    pt: 'Reportar um problema: anexe a conversa se quiser e cite um ID de sessão no chat',
    fr: 'Signaler un problème : joignez la conversation si vous le souhaitez, et citez un ID de session dans le chat',
    zh: '报告问题：可选择附上对话，并在聊天中引用会话 ID',
    hi: 'समस्या की रिपोर्ट करें: चाहें तो बातचीत जोड़ें, और चैट में सेशन ID लिखें'
  },
  texto: {
    es: 'En «Reportar un problema» hay una casilla nueva, apagada por defecto: «Adjuntar esta conversación para que el soporte la vea». Con «Ver lo que se enviará» ves la copia exacta (solo esa conversación, los últimos mensajes, sin archivos y con las claves tapadas). Solo la ve el equipo de kywai, en modo lectura y quedando registrado, y se borra a los 14 días. Además, si le pegas a Hermes el session id de otra conversación de tu equipo, de cualquier proyecto, kywai le adjunta una copia para que la lea.',
    en: 'There is a new checkbox in “Report a problem”, off by default: “Attach this conversation so support can see it”. “See what will be sent” shows the exact copy (only that conversation, the latest messages, without files and with keys hidden). Only the kywai team sees it, read-only and with a log, and it is deleted after 14 days. Also, if you paste to Hermes the session ID of another conversation on your computer, from any project, kywai attaches a copy so it can read it.',
    pt: 'Em «Reportar um problema» há uma caixa nova, desligada por padrão: «Anexar esta conversa para o suporte poder vê-la». Com «Ver o que será enviado» você vê a cópia exata (só essa conversa, as últimas mensagens, sem arquivos e com as chaves ocultas). Só a equipe do kywai a vê, em modo de leitura e com registro, e ela é apagada após 14 dias. Além disso, se você colar para o Hermes o ID de sessão de outra conversa do seu equipamento, de qualquer projeto, o kywai anexa uma cópia para ele ler.',
    fr: 'Dans « Signaler un problème », une nouvelle case, décochée par défaut : « Joindre cette conversation pour que le support puisse la voir ». « Voir ce qui sera envoyé » montre la copie exacte (seulement cette conversation, les derniers messages, sans fichiers et avec les clés masquées). Seule l’équipe kywai la voit, en lecture seule et avec un journal, et elle est supprimée au bout de 14 jours. De plus, si vous collez à Hermes l’ID de session d’une autre conversation de votre ordinateur, de n’importe quel projet, kywai lui en joint une copie pour qu’il la lise.',
    zh: '“报告问题”里新增了一个复选框，默认关闭：“附上此对话，方便支持团队查看”。点“查看将发送的内容”可看到确切的副本（仅限该对话、最近的消息，不含文件，密钥已隐藏）。只有 kywai 团队能以只读方式查看并留有记录，14 天后删除。另外，如果你把本机其他对话（任何项目）的会话 ID 发给 Hermes，kywai 会附上一份副本供它阅读。',
    hi: '«समस्या की रिपोर्ट करें» में एक नया चेकबॉक्स है, जो पहले से बंद रहता है: «इस बातचीत को जोड़ें ताकि सपोर्ट इसे देख सके»। «जो भेजा जाएगा उसे देखें» से आप सटीक प्रति देखते हैं (केवल वही बातचीत, आख़िरी संदेश, बिना फ़ाइलों के और छिपी हुई कुंजियों के साथ)। इसे केवल kywai की टीम देखती है, सिर्फ़ पढ़ने के लिए और रिकॉर्ड के साथ, और 14 दिन बाद हटा दी जाती है। साथ ही, अगर आप Hermes को अपने कंप्यूटर की किसी और बातचीत (किसी भी प्रोजेक्ट) का सेशन ID देते हैं, तो kywai उसकी प्रति जोड़ देता है ताकि वह उसे पढ़ सके।'
  }
} satisfies PatchNote
