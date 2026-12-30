import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-contesto-en-el-chat',
  fecha: '2026-12-27',
  tipo: 'arreglo',
  titulo: {
    es: '«Lo contesto en el chat» te lleva a ese chat',
    en: '“I\'ll answer in the chat” takes you to that chat',
    pt: '«Vou responder no chat» leva você a esse chat',
    fr: '« Je répondrai dans le chat » t’emmène à ce chat',
    zh: '“我会在聊天中回答”会带你到那个聊天',
    hi: '“मैं चैट में जवाब दूँगा” आपको उसी चैट पर ले जाता है'
  },
  texto: {
    es: 'Antes el botón solo cerraba el aviso. Ahora abre la conversación donde te preguntan, justo en la pregunta. Si la pregunta no estaba escrita en el chat, te la deja citada en el cuadro de escribir.',
    en: 'The button used to just close the notice. Now it opens the conversation where you were asked, right at the question. If the question was not written in the chat, it is quoted for you in the message box.',
    pt: 'Antes o botão só fechava o aviso. Agora abre a conversa onde perguntaram, direto na pergunta. Se a pergunta não estava escrita no chat, ela aparece citada na caixa de mensagem.',
    fr: 'Avant, le bouton fermait seulement l’avis. Il ouvre maintenant la conversation où l’on te pose la question, juste à cet endroit. Si la question n’était pas écrite dans le chat, elle est citée dans la zone de saisie.',
    zh: '以前这个按钮只会关闭通知。现在它会打开提问所在的对话，并直接定位到问题。如果问题没有写在聊天里，会在输入框中为你引用。',
    hi: 'पहले यह बटन सिर्फ़ सूचना बंद करता था। अब यह वही बातचीत खोलता है जहाँ आपसे पूछा गया, सीधे सवाल पर। अगर सवाल चैट में नहीं लिखा था, तो वह संदेश बॉक्स में उद्धृत मिलता है।'
  }
} satisfies PatchNote
