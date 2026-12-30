import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-panel-de-omniroute-del-espacio',
  fecha: '2026-11-27',
  tipo: 'mejora',
  titulo: {
    es: 'Abre el panel de OmniRoute de tu espacio desde la app',
    en: 'Open your space’s OmniRoute panel from the app',
    pt: 'Abra o painel do OmniRoute do seu espaço pelo app',
    fr: 'Ouvrez le panneau OmniRoute de votre espace depuis l’application',
    zh: '在应用里打开你空间的 OmniRoute 面板',
    hi: 'ऐप से अपने स्पेस का OmniRoute पैनल खोलें'
  },
  texto: {
    es: 'En «Configura Hermes → OmniRoute» de la nube, el botón «Abrir el panel de OmniRoute» abre el panel real del OmniRoute de tu espacio para que añadas proveedores, reglas y claves. No se pone en internet: se abre por un túnel privado desde la app de escritorio.',
    en: 'In the cloud’s “Configure Hermes → OmniRoute”, the “Open the OmniRoute panel” button opens the real panel of your space’s OmniRoute so you can add providers, rules and keys. It isn’t put on the internet: it opens through a private tunnel from the desktop app.',
    pt: 'Em «Configurar Hermes → OmniRoute» na nuvem, o botão «Abrir o painel do OmniRoute» abre o painel real do OmniRoute do seu espaço para você adicionar provedores, regras e chaves. Ele não fica na internet: abre por um túnel privado a partir do app de computador.',
    fr: 'Dans « Configurer Hermes → OmniRoute » du cloud, le bouton « Ouvrir le panneau d’OmniRoute » ouvre le vrai panneau de l’OmniRoute de votre espace pour ajouter fournisseurs, règles et clés. Il n’est pas exposé sur internet : il s’ouvre par un tunnel privé depuis l’application de bureau.',
    zh: '在云端的“配置 Hermes → OmniRoute”里，点“打开 OmniRoute 面板”即可打开你空间里 OmniRoute 的真实面板，添加提供商、规则和密钥。它不会暴露在互联网上：通过桌面应用的私有隧道打开。',
    hi: 'क्लाउड के “Hermes कॉन्फ़िगर करें → OmniRoute” में “OmniRoute पैनल खोलें” बटन आपके स्पेस के OmniRoute का असली पैनल खोलता है, ताकि आप प्रोवाइडर, नियम और कुंजियाँ जोड़ सकें। यह इंटरनेट पर नहीं रखा जाता: डेस्कटॉप ऐप से निजी टनल के ज़रिए खुलता है।'
  }
} satisfies PatchNote
