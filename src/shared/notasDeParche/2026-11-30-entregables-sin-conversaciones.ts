import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-entregables-sin-conversaciones',
  fecha: '2026-11-30',
  tipo: 'arreglo',
  titulo: {
    es: 'Ya no salen archivos que no pediste al final de la respuesta',
    en: 'No more files you did not ask for at the end of a reply',
    pt: 'Já não aparecem arquivos que você não pediu no fim da resposta',
    fr: 'Plus de fichiers non demandés à la fin d’une réponse',
    zh: '回复末尾不再出现你没要求的文件',
    hi: 'जवाब के अंत में अब वे फ़ाइलें नहीं दिखतीं जो आपने नहीं माँगी थीं'
  },
  texto: {
    es: 'Los chats guardados de kywai (carpeta «conversaciones») dejan de contarse como entregas de un agente; solo sale lo que realmente entregó.',
    en: 'kywai’s saved chats (the “conversaciones” folder) no longer count as an agent’s deliverables; only what it really delivered shows up.',
    pt: 'Os chats salvos do kywai (pasta «conversaciones») deixam de contar como entregas de um agente; só aparece o que ele realmente entregou.',
    fr: 'Les chats enregistrés de kywai (dossier « conversaciones ») ne comptent plus comme des livrables d’un agent ; seul ce qu’il a vraiment livré apparaît.',
    zh: 'kywai 保存的聊天（“conversaciones” 文件夹）不再被算作代理的交付物，只显示它真正交付的内容。',
    hi: 'kywai की सहेजी हुई चैट (“conversaciones” फ़ोल्डर) अब किसी एजेंट की डिलिवरी में नहीं गिनी जातीं; केवल वही दिखता है जो उसने सच में दिया।'
  }
} satisfies PatchNote
