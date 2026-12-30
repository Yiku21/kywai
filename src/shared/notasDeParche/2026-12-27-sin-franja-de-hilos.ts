import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-sin-franja-de-hilos',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'Sin la franja de hilos, y «Detener» solo donde se trabaja',
    en: 'No threads strip, and «Stop» only where the work is',
    pt: 'Sem a faixa de threads, e «Parar» só onde se trabalha',
    fr: 'Plus de bandeau des fils, et « Arrêter » seulement là où l’on travaille',
    zh: '不再显示线程栏，「停止」只出现在正在工作的地方',
    hi: 'थ्रेड की पट्टी नहीं, और «रोकें» सिर्फ़ वहाँ जहाँ काम चल रहा है'
  },
  texto: {
    es: 'Los hilos los abre quien coordina, así que la franja «Hilos» con el botón «+ Hilo» ya no sale encima de la caja de escribir, y el panel tampoco tiene «+ Hilo». Los hilos se siguen viendo en el panel de la derecha y en las tarjetas del chat. Y «Detener» sale solo donde se trabaja: si trabaja un hilo, en el hilo, no en el chat principal.',
    en: 'Threads are opened by the coordinator, so the «Threads» strip with the «+ Thread» button no longer shows above the message box, and the panel has no «+ Thread» either. You still see threads in the right panel and in the cards in the chat. And «Stop» only shows where the work is happening: if a thread is working, in that thread, not in the main chat.',
    pt: 'Os threads são abertos por quem coordena, então a faixa «Threads» com o botão «+ Thread» não aparece mais acima da caixa de mensagem, e o painel também não tem mais «+ Thread». Os threads continuam no painel da direita e nos cartões do chat. E «Parar» só aparece onde se está trabalhando: se um thread está trabalhando, nele, não no chat principal.',
    fr: 'Les fils sont ouverts par le coordinateur, donc le bandeau « Fils » avec le bouton « + Fil » n’apparaît plus au-dessus de la zone de saisie, et le panneau n’a plus de « + Fil » non plus. Les fils restent visibles dans le panneau de droite et dans les cartes du chat. Et « Arrêter » n’apparaît que là où l’on travaille : si un fil travaille, dans ce fil, pas dans le chat principal.',
    zh: '线程由协调者打开，所以输入框上方不再显示带「+ 线程」按钮的「线程」栏，面板里也不再有「+ 线程」。线程仍可在右侧面板和聊天中的卡片里查看。「停止」也只出现在正在工作的地方：线程在工作时，只在该线程里显示，不在主聊天里。',
    hi: 'थ्रेड समन्वयक खोलता है, इसलिए «+ थ्रेड» बटन वाली «थ्रेड» पट्टी अब संदेश बॉक्स के ऊपर नहीं दिखती, और पैनल में भी «+ थ्रेड» नहीं है। थ्रेड दाईं ओर के पैनल और चैट के कार्ड में दिखते रहते हैं। और «रोकें» सिर्फ़ वहीं दिखता है जहाँ काम चल रहा है: अगर कोई थ्रेड काम कर रहा है, तो उसी थ्रेड में, मुख्य चैट में नहीं।'
  }
} satisfies PatchNote
