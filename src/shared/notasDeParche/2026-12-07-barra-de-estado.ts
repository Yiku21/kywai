import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-07-barra-de-estado',
  fecha: '2026-12-07',
  tipo: 'destacado',
  titulo: {
    es: 'Barra de estado y aviso de quién te espera',
    en: 'Status bar and a “waiting for you” pill',
    pt: 'Barra de status e aviso de quem espera por você',
    fr: 'Barre d’état et pastille « vous attend »',
    zh: '状态栏和“正在等你”提示',
    hi: 'स्टेटस बार और «आपका इंतज़ार» संकेत'
  },
  texto: {
    es: 'Abajo hay ahora una barra fina con cuántos agentes trabajan, los avisos que te esperan, las tareas que fallaron hoy y la CPU y memoria del equipo. Arriba, junto a la cuota, una píldora ámbar dice qué te está esperando; al pulsarla se abre «Te necesita». Vuelve a verse también en Inicio, Calendario y Colab con el estilo nuevo.',
    en: 'A slim bar at the bottom now shows how many agents are working, the notices waiting for you, the tasks that failed today and the computer’s CPU and memory. At the top, next to the quota, an amber pill says what is waiting for you; click it to open “Needs you”. It shows again on Start, Calendar and Colab with the new style.',
    pt: 'Agora há uma barra fina embaixo com quantos agentes trabalham, os avisos que esperam por você, as tarefas que falharam hoje e a CPU e memória do computador. Em cima, ao lado da cota, uma pílula âmbar diz o que espera por você; ao clicar, abre «Precisa de você». Volta a aparecer também em Início, Calendário e Colab com o novo estilo.',
    fr: 'Une fine barre en bas indique combien d’agents travaillent, les avis qui vous attendent, les tâches échouées aujourd’hui et le CPU et la mémoire de l’ordinateur. En haut, près du quota, une pastille ambre dit ce qui vous attend ; un clic ouvre « Vous attend ». Elle s’affiche de nouveau dans Accueil, Calendrier et Colab avec le nouveau style.',
    zh: '底部新增一条细栏，显示有几个智能体在工作、等你处理的提醒、今天失败的任务，以及电脑的 CPU 和内存。顶部配额旁边有一个琥珀色提示，告诉你什么在等你；点一下就打开“需要你”。在新样式下，首页、日历和 Colab 中也重新显示。',
    hi: 'नीचे अब एक पतली पट्टी है जिसमें दिखता है कितने एजेंट काम कर रहे हैं, आपके लिए रुकी सूचनाएँ, आज विफल हुए काम और कंप्यूटर का CPU व मेमोरी। ऊपर कोटा के पास एक एम्बर पिल बताती है कि क्या आपका इंतज़ार कर रहा है; उस पर क्लिक करने से «आपकी ज़रूरत है» खुलता है। नई शैली में यह होम, कैलेंडर और Colab में भी फिर से दिखती है।'
  }
} satisfies PatchNote
