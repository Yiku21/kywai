import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-28-agente-kywai-primero',
  fecha: '2026-11-28',
  tipo: 'destacado',
  solo: 'nube',
  titulo: {
    es: 'El Agente kywai contesta lo sencillo y se lleva lo corto de texto: más rápido y sin gastar la cuota de tus otros agentes',
    en: 'The kywai Agent answers the simple questions and takes the short text jobs: faster, and without using up your other agents’ quota',
    pt: 'O Agente kywai responde ao que é simples e fica com as tarefas curtas de texto: mais rápido e sem gastar a cota dos seus outros agentes',
    fr: 'L’Agent kywai répond aux questions simples et prend les petites tâches de texte : plus rapide, sans entamer le quota de vos autres agents',
    zh: 'kywai 智能体直接回答简单问题，并优先接手简短的文字任务：更快，也不占用其他智能体的额度',
    hi: 'kywai एजेंट अब आसान सवालों के जवाब देता है और छोटे टेक्स्ट काम सँभालता है: तेज़, और आपके बाकी एजेंटों का कोटा खर्च किए बिना'
  },
  texto: {
    es: 'En kywai Cloud, las preguntas sencillas las contesta ahora el Agente kywai al momento, y resumir, clasificar, reescribir, traducir o sacar datos de un texto va primero a él. También pone los títulos de los chats antiguos. Lo difícil sigue con Claude, Codex y los demás. Cada respuesta cuenta en sus créditos (1 crédito cada 20 respuestas); si no puede o no te quedan créditos, sigue tu coordinador como antes.',
    en: 'In kywai Cloud, the kywai Agent now answers simple questions right away, and summarizing, sorting, rewriting, translating or pulling data out of a text goes to it first. It also titles your older chats. Hard work still goes to Claude, Codex and the rest. Each reply counts toward its credits (1 credit per 20 replies); if it can’t answer or you’re out of credits, your coordinator carries on as before.',
    pt: 'No kywai Cloud, o Agente kywai agora responde na hora às perguntas simples, e resumir, classificar, reescrever, traduzir ou extrair dados de um texto vai primeiro para ele. Ele também dá título aos chats antigos. O que é difícil continua com Claude, Codex e os demais. Cada resposta conta nos créditos dele (1 crédito a cada 20 respostas); se ele não puder ou você ficar sem créditos, o seu coordenador segue como antes.',
    fr: 'Dans kywai Cloud, l’Agent kywai répond désormais tout de suite aux questions simples, et résumer, classer, réécrire, traduire ou extraire des données d’un texte lui revient en premier. Il donne aussi un titre aux anciennes conversations. Le travail difficile reste pour Claude, Codex et les autres. Chaque réponse compte dans ses crédits (1 crédit toutes les 20 réponses) ; s’il ne peut pas répondre ou si vous n’avez plus de crédits, votre coordinateur continue comme avant.',
    zh: '在 kywai Cloud 中，简单的问题现在由 kywai 智能体即时回答；总结、分类、改写、翻译或从文本中提取数据也会先交给它。它还会为旧对话起标题。困难的工作仍由 Claude、Codex 等完成。每次回答都计入它的积分（每 20 次回答 1 积分）；如果它无法回答或积分用完，仍由你的协调者照常处理。',
    hi: 'kywai Cloud में अब आसान सवालों के जवाब kywai एजेंट तुरंत देता है, और किसी टेक्स्ट का सार बनाना, छाँटना, दोबारा लिखना, अनुवाद करना या उससे जानकारी निकालना पहले उसी के पास जाता है। वह पुरानी चैट के शीर्षक भी रखता है। मुश्किल काम पहले की तरह Claude, Codex और बाकी एजेंट करते हैं। हर जवाब उसके क्रेडिट में गिना जाता है (हर 20 जवाब पर 1 क्रेडिट); अगर वह जवाब न दे पाए या क्रेडिट खत्म हों, तो आपका समन्वयक पहले की तरह काम करता है।'
  }
} satisfies PatchNote
