import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-web-sin-peticiones-en-bucle',
  fecha: '2026-11-28',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai Cloud en el navegador ya no va a tirones',
    en: 'kywai Cloud in the browser no longer stutters',
    pt: 'O kywai Cloud no navegador não engasga mais',
    fr: 'kywai Cloud dans le navigateur ne saccade plus',
    zh: '浏览器里的 kywai Cloud 不再卡顿',
    hi: 'ब्राउज़र में kywai Cloud अब अटकता नहीं'
  },
  texto: {
    es: 'En la versión web, la página pedía al servidor el estado de «Mi YouTube» unas 16 veces por segundo sin parar, aunque no lo usaras. Eso daba pequeños parones y gastaba red y servidor para nada. Ahora lo pide una sola vez al abrirse. La app de escritorio no se veía afectada.',
    en: 'In the web version, the page asked the server for the “My YouTube” status about 16 times a second, non-stop, even if you never used it. That caused small hiccups and wasted network and server work. Now it asks just once when it opens. The desktop app was not affected.',
    pt: 'Na versão web, a página pedia ao servidor o estado do «Meu YouTube» umas 16 vezes por segundo, sem parar, mesmo sem você usar. Isso causava pequenos travamentos e gastava rede e servidor à toa. Agora pede uma única vez ao abrir. O app de desktop não era afetado.',
    fr: 'Dans la version web, la page demandait au serveur l’état de « Mon YouTube » environ 16 fois par seconde, sans arrêt, même si vous ne l’utilisiez pas. Cela provoquait de petites saccades et gaspillait réseau et serveur pour rien. Maintenant elle ne le demande qu’une fois à l’ouverture. L’application de bureau n’était pas touchée.',
    zh: '在网页版里，页面每秒大约向服务器询问 16 次“我的 YouTube”的状态，一直不停，即使你根本没用它。这会造成轻微卡顿，还白白占用网络和服务器。现在它只在打开时询问一次。桌面版不受影响。',
    hi: 'वेब संस्करण में पेज हर सेकंड लगभग 16 बार सर्वर से «मेरा YouTube» की स्थिति पूछता रहता था, भले ही आप उसे इस्तेमाल न करें। इससे हल्के झटके लगते थे और नेटवर्क व सर्वर बेकार खर्च होते थे। अब वह खुलते समय सिर्फ़ एक बार पूछता है। डेस्कटॉप ऐप पर इसका असर नहीं था।'
  }
} satisfies PatchNote
