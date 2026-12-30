import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-03-guia-paso-a-paso-en-tu-pc',
  fecha: '2026-12-03',
  tipo: 'destacado',
  titulo: {
    es: 'Guía paso a paso en tu PC cuando tus agentes trabajan en la nube',
    en: 'Step-by-step guide on your PC when your agents work in the cloud',
    pt: 'Guia passo a passo no seu PC quando seus agentes trabalham na nuvem',
    fr: 'Guide pas à pas sur votre PC quand vos agents travaillent dans le cloud',
    zh: '智能体在云端工作时，也能在你的电脑上录制分步指南',
    hi: 'जब आपके एजेंट क्लाउड में काम करते हैं, तब भी आपके PC पर चरण-दर-चरण गाइड'
  },
  texto: {
    es: 'Si tus agentes trabajan donde no hay navegador de kywai (por ejemplo, en la nube) y tu PC está conectado con «Ratón y teclado», Claude hace cada paso de la guía en tu PC, en el programa que nombres (por ejemplo, Microsoft Teams), y cada captura de tu pantalla va al documento.',
    en: 'If your agents work where there’s no kywai browser (for example, in the cloud) and your PC is connected with “Mouse and keyboard”, Claude does each step of the guide on your PC, in the app you name (for example, Microsoft Teams), and every screenshot of your screen goes into the document.',
    pt: 'Se seus agentes trabalham onde não há navegador do kywai (por exemplo, na nuvem) e seu PC está conectado com «Mouse e teclado», o Claude faz cada passo do guia no seu PC, no programa que você indicar (por exemplo, Microsoft Teams), e cada captura da sua tela vai para o documento.',
    fr: 'Si vos agents travaillent là où il n’y a pas de navigateur kywai (par exemple dans le cloud) et que votre PC est connecté avec « Souris et clavier », Claude fait chaque étape du guide sur votre PC, dans l’app que vous nommez (par exemple Microsoft Teams), et chaque capture de votre écran va dans le document.',
    zh: '如果你的智能体在没有 kywai 浏览器的地方工作（例如云端），而你的电脑开启了“鼠标和键盘”连接，Claude 会在你的电脑上、在你指定的程序里（例如 Microsoft Teams）完成指南的每一步，每张屏幕截图都会放进文档。',
    hi: 'अगर आपके एजेंट वहाँ काम करते हैं जहाँ kywai का ब्राउज़र नहीं है (जैसे क्लाउड में) और आपका PC “माउस और कीबोर्ड” से जुड़ा है, तो Claude गाइड का हर चरण आपके PC पर, आपके बताए प्रोग्राम में (जैसे Microsoft Teams) करता है, और आपकी स्क्रीन की हर कैप्चर दस्तावेज़ में जाती है।'
  }
} satisfies PatchNote
