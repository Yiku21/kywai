import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-07-barra-uso-y-disco',
  fecha: '2026-12-07',
  tipo: 'mejora',
  titulo: {
    es: 'La barra de abajo enseña lo gastado hoy (tokens y coste, abre «Uso y coste») y el disco libre, en rojo cuando queda poco.',
    en: 'The bottom bar shows what was used today (tokens and cost, opens “Usage and cost”) and free disk space, in red when it runs low.',
    pt: 'A barra de baixo mostra o gasto de hoje (tokens e custo, abre «Uso e custo») e o disco livre, em vermelho quando falta pouco.',
    fr: 'La barre du bas affiche la consommation du jour (jetons et coût, ouvre « Usage et coût ») et l’espace disque libre, en rouge quand il en reste peu.',
    zh: '底部栏显示今天的用量（token 和费用，点击打开“用量与费用”）以及剩余磁盘空间，空间不足时变红。',
    hi: 'नीचे की पट्टी आज का खर्च (टोकन और लागत, «उपयोग और लागत» खोलता है) और खाली डिस्क दिखाती है, कम होने पर लाल।'
  }
} satisfies PatchNote
