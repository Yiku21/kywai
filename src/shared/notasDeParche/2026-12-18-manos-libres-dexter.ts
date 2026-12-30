import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-18-manos-libres-dexter',
  fecha: '2026-12-18',
  tipo: 'mejora',
  titulo: {
    es: 'Manos libres: clics más certeros con Dexter',
    en: 'Hands-free: more accurate clicks with Dexter',
    pt: 'Mãos livres: cliques mais certeiros com o Dexter',
    fr: 'Mains libres : des clics plus précis avec Dexter',
    zh: '免手动：借助 Dexter 点击更准',
    hi: 'हैंड्स-फ़्री: Dexter से ज़्यादा सटीक क्लिक'
  },
  texto: {
    es: 'Al pulsar algo, Manos libres ya no adivina el sitio con una sola captura: Dexter, un modelo de los servidores de kywai, lleva el ratón hasta el botón mirando la pantalla mientras se mueve, y corrige sobre la marcha. Lo usa la app de escritorio en Windows y Mac; la primera vez se prepara sola (un minuto o dos) y, mientras tanto o si no puede, el clic va como antes. Cuenta como una respuesta más del Agente kywai por cada clic.',
    en: 'When it clicks something, Hands-free no longer guesses the spot from a single screenshot: Dexter, a model on kywai’s servers, moves the mouse to the button while watching the screen, and corrects itself on the way. The desktop app uses it on Windows and Mac; the first time it sets itself up (a minute or two) and, meanwhile or if it can’t, the click works as before. Each click counts as one more kywai Agent response.',
    pt: 'Ao carregar em algo, o Mãos livres já não adivinha o sítio com uma só captura: o Dexter, um modelo dos servidores da kywai, leva o rato até ao botão a olhar para o ecrã enquanto se move, e corrige pelo caminho. A app de computador usa-o no Windows e no Mac; da primeira vez prepara-se sozinha (um ou dois minutos) e, entretanto ou se não puder, o clique funciona como antes. Cada clique conta como mais uma resposta do Agente kywai.',
    fr: 'Pour cliquer, Mains libres ne devine plus l’endroit à partir d’une seule capture : Dexter, un modèle des serveurs de kywai, amène la souris jusqu’au bouton en regardant l’écran pendant qu’elle bouge, et se corrige en route. L’app de bureau l’utilise sous Windows et Mac ; la première fois, elle se prépare seule (une ou deux minutes) et, en attendant ou si ce n’est pas possible, le clic fonctionne comme avant. Chaque clic compte comme une réponse de plus de l’Agent kywai.',
    zh: '点击时，免手动不再只凭一张截图猜位置：Dexter（kywai 服务器上的模型）会一边看屏幕一边把鼠标移到按钮上，并在途中自行修正。桌面应用在 Windows 和 Mac 上使用它；第一次会自动准备（一两分钟），在此期间或无法使用时，点击照旧进行。每次点击算作 kywai 智能体的一次回复。',
    hi: 'कुछ दबाते समय हैंड्स-फ़्री अब एक ही स्क्रीनशॉट से जगह का अंदाज़ा नहीं लगाता: Dexter, kywai के सर्वर पर चलने वाला मॉडल, स्क्रीन देखते हुए माउस को बटन तक ले जाता है और रास्ते में खुद को सुधारता है। डेस्कटॉप ऐप इसे Windows और Mac पर इस्तेमाल करता है; पहली बार यह अपने आप तैयार होता है (एक-दो मिनट), और तब तक या न हो पाने पर क्लिक पहले जैसा ही होता है। हर क्लिक kywai एजेंट के एक और जवाब के रूप में गिना जाता है।'
  }
} satisfies PatchNote
