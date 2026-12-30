import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-25-aviso-equipo-conectado',
  fecha: '2026-11-25',
  tipo: 'arreglo',
  titulo: {
    es: 'Al pedir un vídeo «en tu equipo», si tu equipo está conectado pero no puede hacerlo, kywai ya no dice «Tu equipo no está conectado»: dice qué le falta y, si es el agente que dirige las películas, te ofrece instalar Claude Code o Codex con un clic',
    en: 'When you ask for a video “on your computer” and it’s connected but can’t make it, kywai no longer says “Your computer isn’t connected”: it says what it’s missing and, if it’s the agent that directs films, offers to install Claude Code or Codex in one click',
    pt: 'Ao pedir um vídeo «no seu computador», se ele estiver conectado mas não puder fazê-lo, o kywai não diz mais «Seu computador não está conectado»: diz o que falta e, se for o agente que dirige os filmes, oferece instalar o Claude Code ou o Codex com um clique',
    fr: 'Quand tu demandes une vidéo « sur ton ordinateur » et qu’il est connecté mais ne peut pas la faire, kywai ne dit plus « Votre ordinateur n’est pas connecté » : il dit ce qui lui manque et, si c’est l’agent qui réalise les films, propose d’installer Claude Code ou Codex en un clic',
    zh: '在要求“在你的电脑上”做视频时，如果电脑已连接但做不了，kywai 不再显示“你的电脑没有连接”，而是说明缺少什么；如果缺的是执导影片的智能体，还会提供一键安装 Claude Code 或 Codex',
    hi: '«आपके कंप्यूटर पर» वीडियो माँगने पर, अगर कंप्यूटर जुड़ा है पर बना नहीं सकता, तो kywai अब «आपका कंप्यूटर जुड़ा नहीं है» नहीं कहता: बताता है कि क्या कमी है और, अगर फ़िल्में निर्देशित करने वाला एजेंट नहीं है, तो एक क्लिक में Claude Code या Codex इंस्टॉल करने की पेशकश करता है'
  }
} satisfies PatchNote
