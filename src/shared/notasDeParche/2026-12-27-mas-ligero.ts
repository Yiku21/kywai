import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-27-mas-ligero',
  fecha: '2026-12-27',
  tipo: 'mejora',
  titulo: {
    es: 'kywai pesa menos y abre con menos carga',
    en: 'kywai is lighter and opens with less to load',
    pt: 'O kywai está mais leve e abre com menos carga',
    fr: 'kywai est plus léger et s’ouvre avec moins de choses à charger',
    zh: 'kywai 更轻，打开时加载更少',
    hi: 'kywai हल्का हुआ और खुलते समय कम लोड करता है'
  },
  texto: {
    es: 'La app instalada ocupa unos 150 MB menos, kywai Colab se carga solo al abrirlo, el buscador de chats usa la mitad de memoria y los chats con muchos hilos van más fluidos. En kywai Cloud, los agentes que llevas media hora sin usar se apagan solos y vuelven con su siguiente encargo.',
    en: 'The installed app takes about 150 MB less, kywai Colab only loads when you open it, chat search uses half the memory, and chats with many threads run more smoothly. In kywai Cloud, agents you have not used for half an hour turn off by themselves and come back with their next task.',
    pt: 'O app instalado ocupa cerca de 150 MB a menos, o kywai Colab só carrega quando você o abre, a busca de chats usa metade da memória e os chats com muitos threads ficam mais fluidos. No kywai Cloud, os agentes sem uso há meia hora se desligam sozinhos e voltam na próxima tarefa.',
    fr: 'L’app installée prend environ 150 Mo de moins, kywai Colab ne se charge qu’à l’ouverture, la recherche dans les chats utilise moitié moins de mémoire et les chats avec beaucoup de fils sont plus fluides. Dans kywai Cloud, les agents inutilisés depuis une demi-heure s’éteignent seuls et reviennent à leur prochaine tâche.',
    zh: '安装后的应用少占约 150 MB，kywai Colab 只在打开时加载，聊天搜索的内存占用减半，线程较多的聊天也更流畅。在 kywai Cloud 中，半小时未使用的智能体会自动关闭，下次有任务时再启动。',
    hi: 'इंस्टॉल किया गया ऐप लगभग 150 MB कम जगह लेता है, kywai Colab सिर्फ़ खोलने पर लोड होता है, चैट खोज आधी मेमोरी लेती है और बहुत सारे थ्रेड वाली चैट ज़्यादा सहज चलती हैं। kywai Cloud में आधे घंटे से इस्तेमाल न हुए एजेंट अपने आप बंद हो जाते हैं और अगले काम पर लौट आते हैं।'
  }
} satisfies PatchNote
