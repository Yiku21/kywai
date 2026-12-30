import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-25-cuadro-seguro-siempre',
  fecha: '2026-12-25',
  tipo: 'arreglo',
  titulo: {
    es: 'Tus claves se piden siempre en el cuadro seguro',
    en: 'Your keys are always asked for in the secure box',
    pt: 'Suas chaves são sempre pedidas no quadro seguro',
    fr: 'Tes clés sont toujours demandées dans le cadre sécurisé',
    zh: '密钥始终在安全输入框中填写',
    hi: 'आपकी कुंजियाँ हमेशा सुरक्षित बॉक्स में माँगी जाती हैं'
  },
  texto: {
    es: 'Conectar una base de datos, un servidor MCP o una API ya no te manda a Ajustes: el equipo te pide cada dato en el cuadro seguro, monta la conexión y la prueba. Si anuncia el cuadro, sale de verdad, también por voz. Y si la clave guardada no vale, vuelve a salir para cambiarla.',
    en: 'Connecting a database, an MCP server or an API no longer sends you to Settings: the team asks for each detail in the secure box, sets up the connection and tests it. When it says the box is coming, it really appears, by voice too. And if the saved key does not work, it comes back so you can change it.',
    pt: 'Conectar um banco de dados, um servidor MCP ou uma API já não manda você para Configurações: a equipe pede cada dado no quadro seguro, monta a conexão e a testa. Se anuncia o quadro, ele aparece de verdade, também por voz. E se a chave guardada não serve, volta a aparecer para você trocá-la.',
    fr: 'Connecter une base de données, un serveur MCP ou une API ne te renvoie plus aux Réglages : l’équipe demande chaque donnée dans le cadre sécurisé, établit la connexion et la teste. Si le cadre est annoncé, il s’affiche vraiment, à la voix aussi. Et si la clé enregistrée ne marche pas, il revient pour la changer.',
    zh: '连接数据库、MCP 服务器或 API 时，不再让你去设置里操作：团队会在安全输入框中逐项询问，建立连接并测试。说会弹出输入框，就一定会弹出，语音也一样。已保存的密钥无效时，输入框会再次出现，方便你更换。',
    hi: 'डेटाबेस, MCP सर्वर या API जोड़ने के लिए अब आपको सेटिंग्स में नहीं जाना पड़ता: टीम हर जानकारी सुरक्षित बॉक्स में माँगती है, कनेक्शन बनाती है और जाँचती है। बॉक्स बताया जाए तो वह सच में दिखता है, आवाज़ से भी। और सहेजी हुई कुंजी काम न करे, तो बदलने के लिए बॉक्स फिर आता है।'
  }
} satisfies PatchNote
