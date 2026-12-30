import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-asistente-de-video-creditos-siempre',
  fecha: '2026-11-27',
  tipo: 'arreglo',
  titulo: {
    es: '«/video» en kywai Cloud siempre dice cuántos créditos gastará',
    en: '“/video” in kywai Cloud always says how many credits it will spend',
    pt: 'O «/video» no kywai Cloud sempre diz quantos créditos vai gastar',
    fr: '« /video » dans kywai Cloud indique toujours combien de crédits il dépensera',
    zh: 'kywai Cloud 中的“/video”总会显示将花费多少积分',
    hi: 'kywai Cloud में “/video” हमेशा बताता है कि कितने क्रेडिट खर्च होंगे'
  },
  texto: {
    es: 'En la última diapositiva, junto a «Listo», ahora sale el gasto de créditos kywai con cualquier tipo de vídeo en kywai Cloud (antes solo con Cine IA). Si no gasta, lo dice.',
    en: 'On the last slide, next to “Done”, the kywai credits cost now shows for every video type in kywai Cloud (before, only for Cine IA). If it costs nothing, it says so.',
    pt: 'No último slide, ao lado de «Pronto», agora aparece o gasto de créditos kywai com qualquer tipo de vídeo no kywai Cloud (antes só com Cine IA). Se não gasta, diz isso.',
    fr: 'Sur la dernière diapositive, à côté de « Terminé », la dépense en crédits kywai s’affiche maintenant pour tous les types de vidéo dans kywai Cloud (avant, seulement pour Cine IA). S’il ne coûte rien, il le dit.',
    zh: '在最后一张幻灯片的“完成”旁边，kywai Cloud 中所有视频类型现在都会显示 kywai 积分花费（以前只有 Cine IA 会显示）。不花费时也会明确说明。',
    hi: 'आख़िरी स्लाइड पर «हो गया» के पास अब kywai Cloud में हर वीडियो प्रकार के लिए kywai क्रेडिट का खर्च दिखता है (पहले सिर्फ़ Cine IA के लिए)। अगर खर्च नहीं होता, तो यह भी बताता है।'
  }
} satisfies PatchNote
