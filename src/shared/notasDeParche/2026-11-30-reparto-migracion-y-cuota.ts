import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-reparto-migracion-y-cuota',
  fecha: '2026-11-30',
  tipo: 'arreglo',
  titulo: {
    es: 'Migración real de fichas y reparto por carga',
    en: 'Profile migration fix and load-aware balancing',
    pt: 'Migração real de fichas e divisão por carga',
    fr: 'Migration effective des fiches et répartition par charge',
    zh: '修复档案迁移与按负载分配',
    hi: 'प्रोफ़ाइल माइग्रेशन सुधार और लोड के अनुसार बंटवारा'
  },
  texto: {
    es: 'Las instalaciones que ya estaban actualizadas reciben ahora las fichas sin comparaciones pro-Claude (incluidos Agente kywai y NVIDIA), la cuota sin medir cuenta como saludable (80 %), la consulta rápida rota hacia el agente libre con menos tareas del día y los agentes ocupados ceden a un libre antes de abrir copias.',
    en: 'Existing installations now migrate to unbiased agent profiles (including Agente kywai and NVIDIA), unmeasured quota counts as healthy (80%), quick lookups prefer the free agent with fewer tasks today, and busy agents yield to a free peer before spawning copies.',
    pt: 'Instalações existentes agora migram para fichas sem vieses (incluindo Agente kywai e NVIDIA), cota não medida conta como saudável (80%), consultas rápidas preferem o agente livre com menos tarefas no dia e agentes ocupados cedem a um livre antes de abrir cópias.',
    fr: 'Les installations existantes migrent désormais vers des fiches sans biais (y compris Agente kywai et NVIDIA), les quotas non mesurés comptent comme sains (80 %), les consultations rapides privilégient l’agent libre ayant fait moins de tâches aujourd’hui et les agents occupés cèdent la place à un agent libre avant d’ouvrir une copie.',
    zh: '现有安装现在会自动迁移到无偏向的代理档案（包括 Agente kywai 和 NVIDIA），未测量的配额按健康水平（80%）计算，快速询问优先交给当天任务更少的空闲代理，忙碌代理会先让给空闲代理再开启副本。',
    hi: 'मौजूदा इंस्टॉलेशन अब बिना पक्षपात वाली एजेंट प्रोफ़ाइल (Agente kywai और NVIDIA सहित) पर माइग्रेट होती हैं, न मापा गया कोटा स्वस्थ (80%) माना जाता है, त्वरित सवाल आज कम काम करने वाले खाली एजेंट को मिलते हैं और व्यस्त एजेंट कॉपी बनाने से पहले खाली एजेंट को मौका देते हैं।'
  }
} satisfies PatchNote
