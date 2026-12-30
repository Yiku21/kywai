import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-24-lo-lanza-de-verdad',
  fecha: '2026-12-24',
  tipo: 'destacado',
  titulo: {
    es: 'Si dice que lo hace, lo hace',
    en: 'If it says it’s on it, it is',
    pt: 'Se diz que faz, faz',
    fr: 'S’il dit qu’il s’en occupe, il s’en occupe',
    zh: '说了去做，就真的去做',
    hi: 'कहा है तो करेगा भी',
  },
  texto: {
    es: 'Cuando quien coordina dice «voy a lanzar un agente», kywai comprueba que lo ha lanzado. Si no, se lo devuelve para que lo haga, y si aun así no hay nadie trabajando, te lo dice. También al hablar con kywai por voz.',
    en: 'When your coordinator says “I’ll launch an agent”, kywai checks that it did. If not, it sends it back to get it done, and if still nobody is working on it, it tells you. Also when you talk to kywai by voice.',
    pt: 'Quando quem coordena diz “vou lançar um agente”, o kywai verifica se lançou. Se não, devolve para que faça, e se mesmo assim ninguém estiver trabalhando, avisa você. Também ao falar com o kywai por voz.',
    fr: 'Quand ton coordinateur dit « je vais lancer un agent », kywai vérifie qu’il l’a fait. Sinon, il le lui renvoie pour qu’il le fasse, et si personne ne travaille malgré tout, il te le dit. Aussi quand tu parles à kywai à la voix.',
    zh: '当协调者说“我这就启动一个智能体”时，kywai 会核实是否真的启动了。如果没有，会退回让它去做；如果仍然没有人在处理，会如实告诉你。用语音与 kywai 交谈时也一样。',
    hi: 'जब समन्वयक कहता है “मैं एक एजेंट शुरू करता हूँ”, तो kywai जाँचता है कि उसने सच में किया या नहीं। नहीं किया तो काम करवाने के लिए वापस भेजता है, और फिर भी कोई काम नहीं कर रहा हो तो आपको बता देता है। आवाज़ से kywai से बात करते समय भी।',
  },
} satisfies PatchNote
