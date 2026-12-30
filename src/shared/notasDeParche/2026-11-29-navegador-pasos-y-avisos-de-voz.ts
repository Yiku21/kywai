import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-navegador-pasos-y-avisos-de-voz',
  fecha: '2026-11-29',
  tipo: 'mejora',
  titulo: {
    es: 'Los agentes hacen varios pasos en el navegador de una vez (más rápido y gastando menos), y si algo lleva más de 30 min esperándote en «Te necesita», kywai te manda una nota de voz por Telegram',
    en: 'Agents do several browser steps at once (faster and cheaper), and if something has waited more than 30 min for you in “Needs you”, kywai sends you a voice note on Telegram',
    pt: 'Os agentes fazem vários passos no navegador de uma vez (mais rápido e gastando menos), e se algo espera por você há mais de 30 min em «Precisa de você», o kywai te manda uma mensagem de voz no Telegram',
    fr: 'Les agents font plusieurs étapes dans le navigateur d’un coup (plus vite et moins cher), et si quelque chose t’attend depuis plus de 30 min dans « A besoin de vous », kywai t’envoie un message vocal sur Telegram',
    zh: '智能体可以在浏览器里一次完成多个步骤（更快、更省）；如果“需要你”里有事等了你超过 30 分钟，kywai 会通过 Telegram 给你发一条语音消息',
    hi: 'एजेंट ब्राउज़र में कई कदम एक साथ करते हैं (तेज़ और कम खर्च में), और अगर «आपकी ज़रूरत है» में कुछ 30 मिनट से ज़्यादा से आपका इंतज़ार कर रहा है, तो kywai आपको Telegram पर एक वॉइस नोट भेजता है'
  }
} satisfies PatchNote
