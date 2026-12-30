import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-01-en-vivo-con-agentes-apagado',
  fecha: '2026-12-01',
  tipo: 'mejora',
  titulo: {
    es: '«En vivo» también sale con «Agentes» apagado',
    en: '“Live” now shows even with “Agents” turned off',
    pt: '«Em direto» também aparece com «Agentes» desligado',
    fr: '« En direct » apparaît aussi avec « Agents » désactivé',
    zh: '即使关闭“智能体”，也能看到“实时”',
    hi: '«एजेंट» बंद होने पर भी «लाइव» दिखता है'
  },
  texto: {
    es: 'El botón «En vivo» de la barra del panel derecho ya no depende del interruptor «Agentes» de Ajustes → General. Con «Agentes» apagado (sin 3D ni 2D) sigue ahí y abre la pantalla de lo que hace cada agente del proyecto y chat que miras, sobre el fondo de ondas. En ventana estrecha sale solo con su icono de pantalla.',
    en: 'The “Live” button in the right panel’s bar no longer depends on the “Agents” switch in Settings → General. With “Agents” off (no 3D or 2D) it is still there and opens the screen of what each agent of the project and chat you are looking at is doing, over the waves background. In a narrow window it shows only its screen icon.',
    pt: 'O botão «Em direto» da barra do painel da direita já não depende do interruptor «Agentes» em Ajustes → Geral. Com «Agentes» desligado (sem 3D nem 2D) continua lá e abre o ecrã do que cada agente do projeto e do chat que está a ver está a fazer, sobre o fundo de ondas. Numa janela estreita aparece só com o ícone de ecrã.',
    fr: 'Le bouton « En direct » de la barre du panneau de droite ne dépend plus de l’interrupteur « Agents » dans Réglages → Général. Avec « Agents » désactivé (sans 3D ni 2D), il reste là et ouvre l’écran de ce que fait chaque agent du projet et du chat que vous regardez, sur le fond d’ondes. Dans une fenêtre étroite, il n’affiche que son icône d’écran.',
    zh: '右侧面板工具栏里的“实时”按钮不再取决于“设置 → 通用”里的“智能体”开关。关闭“智能体”（没有 3D 和 2D）时它仍然存在，并在波纹背景上打开你正在查看的项目和聊天中每个智能体正在做什么的屏幕。窗口较窄时只显示屏幕图标。',
    hi: 'दाएँ पैनल की बार का «लाइव» बटन अब सेटिंग्स → सामान्य के «एजेंट» स्विच पर निर्भर नहीं है। «एजेंट» बंद होने पर (3D और 2D के बिना) भी यह वहीं रहता है और आप जिस प्रोजेक्ट और चैट को देख रहे हैं उसके हर एजेंट के काम की स्क्रीन लहरों वाले बैकग्राउंड पर खोलता है। संकरी विंडो में यह केवल स्क्रीन आइकन के साथ दिखता है।'
  }
} satisfies PatchNote
