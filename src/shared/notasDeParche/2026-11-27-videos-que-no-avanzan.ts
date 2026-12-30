import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-27-videos-que-no-avanzan',
  fecha: '2026-11-27',
  tipo: 'arreglo',
  titulo: {
    es: 'Los vídeos que no avanzan se cortan solos y se pueden reintentar',
    en: 'Videos that stop moving are cut automatically and can be retried',
    pt: 'Os vídeos que não avançam são cortados sozinhos e podem ser repetidos',
    fr: 'Les vidéos qui n’avancent plus sont arrêtées toutes seules et peuvent être relancées',
    zh: '没有进展的视频会自动停止，并且可以重试',
    hi: 'जो वीडियो आगे नहीं बढ़ते वे अपने-आप रुक जाते हैं और दोबारा चलाए जा सकते हैं'
  },
  texto: {
    es: 'Si una tarea de /video pasa 12 min sin novedades, el chat te avisa; a los 25 min kywai la corta y en «Te necesita» puedes pulsar «Reintentar» o pasársela a otro agente. Si tu PC está haciendo otra película, la siguiente dice «En cola en tu equipo» en vez de parecer colgada, y los avances del PC ya no salen como «sin novedades».',
    en: 'If a /video task goes 12 min without news, the chat warns you; at 25 min kywai stops it and in “Needs you” you can press “Retry” or pass it to another agent. If your PC is making another film, the next one says “Queued on your computer” instead of looking stuck, and the PC’s progress no longer shows as “no news”.',
    pt: 'Se uma tarefa de /video ficar 12 min sem novidades, o chat avisa; aos 25 min o kywai corta-a e em «Precisa de si» pode carregar em «Tentar de novo» ou passá-la a outro agente. Se o seu PC estiver a fazer outro filme, o seguinte diz «Na fila no seu equipamento» em vez de parecer preso, e o progresso do PC já não aparece como «sem novidades».',
    fr: 'Si une tâche /video reste 12 min sans nouvelles, le chat vous prévient ; à 25 min kywai l’arrête et, dans « Vous êtes attendu », vous pouvez appuyer sur « Réessayer » ou la confier à un autre agent. Si votre PC fait un autre film, le suivant indique « En file d’attente sur votre ordinateur » au lieu de sembler bloqué, et l’avancement du PC ne s’affiche plus comme « sans nouvelles ».',
    zh: '如果 /video 任务 12 分钟没有动静，聊天会提醒你；到 25 分钟 kywai 会自动停止它，你可以在“需要你”里点“重试”，或交给另一个智能体。如果你的电脑正在做另一部影片，下一部会显示“在你的电脑上排队”，而不是看起来卡住；电脑上的进度也不再显示为“没有动静”。',
    hi: 'अगर /video का कोई कार्य 12 मिनट तक बिना खबर रहे, तो चैट आपको बताता है; 25 मिनट पर kywai उसे रोक देता है और «आपकी ज़रूरत है» में आप «फिर कोशिश करें» दबा सकते हैं या उसे किसी दूसरे एजेंट को दे सकते हैं। अगर आपका PC कोई दूसरी फ़िल्म बना रहा है, तो अगली «आपके कंप्यूटर पर कतार में» दिखाती है, अटकी हुई नहीं लगती, और PC की प्रगति अब «बिना खबर» नहीं दिखती।'
  }
} satisfies PatchNote
