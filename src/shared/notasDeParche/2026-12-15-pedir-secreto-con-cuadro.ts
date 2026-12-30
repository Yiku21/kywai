import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-15-pedir-secreto-con-cuadro',
  fecha: '2026-12-15',
  tipo: 'destacado',
  titulo: {
    es: 'Las claves se piden con un cuadro',
    en: 'Keys are requested with a box',
    pt: 'As chaves são pedidas com uma caixa',
    fr: 'Les clés se demandent avec un cadre',
    zh: '用输入框索取密钥',
    hi: 'कुंजियाँ एक बॉक्स से माँगी जाती हैं'
  },
  texto: {
    es: 'Cuando un agente necesita una clave de API, un token o una contraseña que el proyecto no tiene, te sale un cuadro en el chat (y en «Te necesita») para escribirla. kywai la guarda cifrada en Secretos con su nombre y el agente sigue con ella sin verla. Ya no hay que crear el secreto a mano.',
    en: 'When an agent needs an API key, a token or a password the project doesn’t have, a box appears in the chat (and in “Needs you”) to type it. kywai saves it encrypted in Secrets under its name and the agent carries on with it without seeing it. No need to create the secret by hand anymore.',
    pt: 'Quando um agente precisa de uma chave de API, um token ou uma senha que o projeto não tem, aparece uma caixa no chat (e em «Precisa de você») para escrevê-la. O kywai a salva criptografada em Segredos com o nome dela e o agente continua com ela sem vê-la. Não é mais preciso criar o segredo à mão.',
    fr: 'Quand un agent a besoin d’une clé d’API, d’un jeton ou d’un mot de passe que le projet n’a pas, un cadre apparaît dans le chat (et dans « A besoin de toi ») pour l’écrire. kywai l’enregistre chiffrée dans Secrets sous son nom et l’agent continue avec elle sans la voir. Plus besoin de créer le secret à la main.',
    zh: '当智能体需要项目里没有的 API 密钥、令牌或密码时，聊天中（以及“需要你”中）会出现一个输入框让你填写。kywai 会按名称将其加密保存在机密中，智能体在看不到它的情况下继续工作。不再需要手动创建机密。',
    hi: 'जब किसी एजेंट को ऐसी API कुंजी, टोकन या पासवर्ड चाहिए जो प्रोजेक्ट में नहीं है, तो चैट में (और «आपकी ज़रूरत है» में) उसे लिखने के लिए एक बॉक्स आता है। kywai उसे उसके नाम से सीक्रेट्स में एन्क्रिप्ट करके सहेजता है और एजेंट उसे देखे बिना आगे बढ़ता है। अब सीक्रेट हाथ से बनाने की ज़रूरत नहीं।'
  }
} satisfies PatchNote
