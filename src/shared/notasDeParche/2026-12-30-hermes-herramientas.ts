import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-hermes-herramientas',
  fecha: '2026-12-30',
  tipo: 'arreglo',
  titulo: {
    es: 'Hermes empieza cada tarea a la primera, sin el aviso «no admite esas herramientas», y sus pasos ya no se quedan en «En marcha…».',
    en: 'Hermes starts each task on the first try, without the “does not accept those tools” notice, and its steps no longer stay on “Running…”.',
    pt: 'O Hermes começa cada tarefa à primeira, sem o aviso «não aceita essas ferramentas», e os seus passos já não ficam em «Em andamento…».',
    fr: 'Hermes démarre chaque tâche du premier coup, sans l’avis « n’accepte pas ces outils », et ses étapes ne restent plus sur « En cours… ».',
    zh: 'Hermes 现在一次就能开始每个任务，不再出现“不接受这些工具”的提示，它的步骤也不会一直停在“进行中…”。',
    hi: 'Hermes अब हर काम पहली बार में शुरू करता है, «वे टूल स्वीकार नहीं करता» वाली सूचना के बिना, और उसके चरण «जारी है…» पर अटके नहीं रहते।'
  }
} satisfies PatchNote
