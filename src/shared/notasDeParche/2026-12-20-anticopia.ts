import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-20-anticopia',
  fecha: '2026-12-20',
  tipo: 'destacado',
  titulo: {
    es: '¿Se puede copiar tu app? «/seguridad clonar»',
    en: 'Can your app be copied? «/security clone»',
    pt: 'A sua app pode ser copiada? «/seguridad clonar»',
    fr: 'Votre app peut-elle être copiée ? « /seguridad clonar »',
    zh: '你的应用能被复制吗？「/seguridad clonar」',
    hi: 'क्या आपके ऐप की कॉपी बन सकती है? «/seguridad clonar»'
  },
  texto: {
    es: 'Escribe «/seguridad clonar» y la dirección de tu web publicada. Un agente que no ve tu código intenta copiarla solo desde fuera, como haría cualquiera con una IA, y otro de otra familia lo cruza con tu código y una lista anti-copia de 16 puntos. Te dice qué se lleva una copia hoy (solo la fachada o también la lógica) y qué cambiar, de más a menos grave. Solo lee: no crea cuentas ni cambia tu código.',
    en: 'Type «/security clone» and the address of your published website. An agent that cannot see your code tries to copy it from the outside only, like anyone with an AI would, and another agent from a different family checks the result against your code and a 16-point anti-copy list. It tells you what a copy gets today (just the front end or the logic too) and what to change, from most to least serious. It only reads: it creates no accounts and does not change your code.',
    pt: 'Escreva «/seguridad clonar» e o endereço do seu site publicado. Um agente que não vê o seu código tenta copiá-lo só de fora, como faria qualquer pessoa com uma IA, e outro de outra família compara com o seu código e uma lista anticópia de 16 pontos. Diz o que uma cópia leva hoje (só a fachada ou também a lógica) e o que mudar, do mais ao menos grave. Só lê: não cria contas nem altera o seu código.',
    fr: 'Écrivez « /seguridad clonar » et l’adresse de votre site publié. Un agent qui ne voit pas votre code essaie de le copier uniquement de l’extérieur, comme n’importe qui avec une IA, puis un autre d’une autre famille confronte le résultat à votre code et à une liste anti-copie de 16 points. Il vous dit ce qu’une copie récupère aujourd’hui (seulement la façade ou aussi la logique) et ce qu’il faut changer, du plus au moins grave. Il ne fait que lire : il ne crée aucun compte et ne modifie pas votre code.',
    zh: '输入「/seguridad clonar」和你已发布网站的地址。一个看不到你代码的代理只从外部尝试复制它，就像任何人用 AI 那样；另一个不同家族的代理再把结果与你的代码和一份 16 项防复制清单对照。它会告诉你如今一份副本能拿到什么（只有外壳，还是连逻辑也有），以及按严重程度从高到低该改什么。它只读取：不创建账号，也不修改你的代码。',
    hi: '«/seguridad clonar» और अपनी प्रकाशित वेबसाइट का पता लिखें। आपका कोड न देख सकने वाला एक एजेंट उसे सिर्फ़ बाहर से कॉपी करने की कोशिश करता है, जैसे AI वाला कोई भी करेगा, और दूसरे परिवार का एक एजेंट नतीजे को आपके कोड और 16 बिंदुओं वाली एंटी-कॉपी सूची से मिलाता है। वह बताता है कि आज एक कॉपी को क्या मिलता है (सिर्फ़ ऊपरी रूप या लॉजिक भी) और सबसे गंभीर से कम गंभीर तक क्या बदलना है। यह सिर्फ़ पढ़ता है: न खाते बनाता है, न आपका कोड बदलता है।'
  }
} satisfies PatchNote
