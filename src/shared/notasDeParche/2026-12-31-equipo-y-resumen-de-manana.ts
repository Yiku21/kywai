import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-31-equipo-y-resumen-de-manana',
  fecha: '2026-12-31',
  tipo: 'destacado',
  dibujo: 'equipo',
  titulo: {
    es: 'Mira a tu equipo de un vistazo y empieza el día con un resumen',
    en: 'See your team at a glance and start the day with a summary',
    pt: 'Veja sua equipe de relance e comece o dia com um resumo',
    fr: 'Voyez votre équipe d’un coup d’œil et commencez la journée avec un résumé',
    zh: '一眼看清团队，并以摘要开启一天',
    hi: 'अपनी टीम को एक नज़र में देखें और दिन की शुरुआत सारांश से करें'
  },
  texto: {
    es: '«Equipo», en «Añadir al panel», enseña qué hace cada agente y quién lo relevaría. En Ajustes → Agentes puedes encender el «Resumen de mañana», a tu hora y sin gastar cuota. En Memoria puedes hacer que las notas de un agente sean privadas hasta que las compartas, y en Conexión → Salud ves si algo dejó de sincronizar.',
    en: '“Team”, under “Add to panel”, shows what each agent does and who would take over. In Settings → Agents you can turn on the “Morning summary”, at your time and using no quota. In Memory you can keep an agent’s notes private until you share them, and Connection → Health shows if something stopped syncing.',
    pt: '“Equipe”, em “Adicionar ao painel”, mostra o que cada agente faz e quem assumiria. Em Configurações → Agentes você pode ligar o “Resumo da manhã”, na sua hora e sem gastar cota. Em Memória, as notas de um agente podem ficar privadas até você compartilhar, e em Conexão → Saúde você vê se algo parou de sincronizar.',
    fr: '« Équipe », dans « Ajouter au panneau », montre ce que fait chaque agent et qui prendrait le relais. Dans Réglages → Agents, activez le « Résumé du matin », à votre heure et sans consommer de quota. Dans Mémoire, les notes d’un agent peuvent rester privées jusqu’à ce que vous les partagiez, et Connexion → Santé montre si quelque chose ne se synchronise plus.',
    zh: '“添加到面板”中的“团队”显示每个智能体在做什么以及由谁接替。在“设置 → 智能体”中可开启“早间摘要”，时间由你定，不消耗配额。在“记忆”中，可让智能体的笔记在你共享前保持私密；“连接 → 健康状况”会显示是否有内容停止同步。',
    hi: '“पैनल में जोड़ें” में “टीम” दिखाती है कि हर एजेंट क्या करता है और उसकी जगह कौन लेगा। सेटिंग्स → एजेंट में “सुबह का सारांश” चालू करें, अपने समय पर और बिना कोटा खर्च किए। मेमोरी में एजेंट के नोट आपके शेयर करने तक निजी रह सकते हैं, और कनेक्शन → सेहत बताता है कि कुछ सिंक होना बंद तो नहीं हुआ।'
  }
} satisfies PatchNote
