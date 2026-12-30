import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-25-hilos-que-no-se-estorban',
  fecha: '2026-12-25',
  tipo: 'destacado',
  titulo: {
    es: 'Los hilos ya no se estorban: turno propio, equipo a la vista y una rama cada uno',
    en: 'Threads no longer get in each other’s way: their own turn, a visible team and a branch each',
    pt: 'As conversas não se atrapalham mais: vez própria, equipe à vista e um branch para cada uma',
    fr: 'Les fils ne se gênent plus : leur propre tour, l’équipe visible et une branche chacun',
    zh: '线程不再互相妨碍：各有轮次、团队一目了然、每个线程一个分支',
    hi: 'थ्रेड अब एक-दूसरे को नहीं रोकते: अपनी बारी, दिखती टीम और हर एक की अपनी ब्रांच'
  },
  texto: {
    es: 'Un encargo pequeño ya no espera a que acabe uno grande: cada hilo tiene su turno. En cada hilo ves qué agente lleva cada parte y quién lo revisa. Con varios encargos, el orquestador planifica una sola vez, un hilo puede esperar a otros y empezar con sus resultados, y dos hilos que tocan los mismos archivos van en orden. Al terminar, los cambios de cada hilo quedan en su propia rama y, con GitHub, en un PR en borrador que se arregla solo si fallan las pruebas. Caben hasta 6 hilos por mensaje.',
    en: 'A small request no longer waits for a big one to finish: each thread gets its turn. In each thread you see which agent does each part and who reviews it. With several requests, the orchestrator plans only once, a thread can wait for others and start with their results, and two threads that touch the same files take turns. When done, each thread’s changes are on their own branch and, with GitHub, in a draft PR that fixes itself if the tests fail. Up to 6 threads per message.',
    pt: 'Um pedido pequeno não espera mais um grande terminar: cada conversa tem sua vez. Em cada conversa você vê qual agente faz cada parte e quem revisa. Com vários pedidos, o orquestrador planeja uma só vez, uma conversa pode esperar outras e começar com seus resultados, e duas conversas que mexem nos mesmos arquivos vão em ordem. Ao terminar, as mudanças de cada conversa ficam no seu próprio branch e, com GitHub, num PR em rascunho que se corrige sozinho se os testes falharem. Cabem até 6 conversas por mensagem.',
    fr: 'Une petite demande n’attend plus qu’une grande se termine : chaque fil a son tour. Dans chaque fil, tu vois quel agent fait chaque partie et qui la relit. Avec plusieurs demandes, l’orchestrateur planifie une seule fois, un fil peut attendre les autres et commencer avec leurs résultats, et deux fils qui touchent les mêmes fichiers passent l’un après l’autre. À la fin, les changements de chaque fil sont sur leur propre branche et, avec GitHub, dans une PR en brouillon qui se corrige seule si les tests échouent. Jusqu’à 6 fils par message.',
    zh: '小任务不再等大任务做完：每个线程都有自己的轮次。在每个线程里能看到哪个智能体负责哪一部分、由谁审核。有多个任务时，协调者只规划一次；一个线程可以等其他线程完成后带着结果开始；改动相同文件的两个线程按顺序进行。完成后，每个线程的改动都在自己的分支上，使用 GitHub 时会进入草稿 PR，测试失败会自动修复。每条消息最多 6 个线程。',
    hi: 'छोटा काम अब बड़े काम के खत्म होने का इंतज़ार नहीं करता: हर थ्रेड को उसकी बारी मिलती है। हर थ्रेड में दिखता है कि कौन सा एजेंट कौन सा हिस्सा करता है और कौन जाँचता है। कई कामों में समन्वयक एक ही बार योजना बनाता है, एक थ्रेड दूसरों का इंतज़ार कर उनके नतीजों के साथ शुरू हो सकता है, और एक ही फ़ाइलें बदलने वाले दो थ्रेड बारी-बारी चलते हैं। पूरा होने पर हर थ्रेड के बदलाव उसकी अपनी ब्रांच में रहते हैं और GitHub के साथ एक ड्राफ़्ट PR में, जो टेस्ट विफल होने पर खुद ठीक होता है। एक संदेश में 6 थ्रेड तक।'
  }
} satisfies PatchNote
