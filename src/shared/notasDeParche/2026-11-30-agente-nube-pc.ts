import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-agente-nube-pc',
  fecha: '2026-11-30',
  tipo: 'arreglo',
  titulo: {
    es: 'Los agentes de la nube ya saben que pueden usar tu PC',
    en: 'Cloud agents now know they can use your PC',
    pt: 'Os agentes da nuvem já sabem que podem usar o teu PC',
    fr: 'Les agents du cloud savent maintenant qu’ils peuvent utiliser votre PC',
    zh: '云端代理现在知道可以使用你的电脑',
    hi: 'क्लाउड एजेंट अब जानते हैं कि वे आपका PC इस्तेमाल कर सकते हैं'
  },
  texto: {
    es: 'En kywai cloud, un agente ya no contesta «no tengo acceso a tu Windows»: si tu PC está conectado lo maneja, y si no, te dice que abras la app de escritorio y enciendas «Conectar kywai cloud con este PC».',
    en: 'In kywai cloud, an agent no longer says “I have no access to your Windows”: if your PC is connected it uses it, and if not it tells you to open the desktop app and turn on “Connect kywai cloud with this PC”.',
    pt: 'No kywai cloud, um agente já não responde «não tenho acesso ao teu Windows»: se o teu PC estiver ligado, usa-o; se não, diz-te para abrires a app de ambiente de trabalho e ativares «Ligar o kywai cloud a este PC».',
    fr: 'Dans kywai cloud, un agent ne répond plus « je n’ai pas accès à votre Windows » : si votre PC est connecté, il l’utilise, sinon il vous dit d’ouvrir l’appli de bureau et d’activer « Connecter kywai cloud à ce PC ».',
    zh: '在 kywai cloud 中，代理不再回答“我无法访问你的 Windows”：如果你的电脑已连接，它会直接使用；否则会提示你打开桌面应用并开启“将 kywai cloud 连接到这台电脑”。',
    hi: 'kywai cloud में एजेंट अब यह नहीं कहता कि “मेरे पास आपके Windows की पहुँच नहीं है”: अगर आपका PC जुड़ा है तो वह उसे चलाता है, वरना आपसे डेस्कटॉप ऐप खोलकर “इस PC से kywai cloud जोड़ें” चालू करने को कहता है।'
  }
} satisfies PatchNote
