import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-08-reloj-deslizar-atras',
  fecha: '2026-12-08',
  tipo: 'mejora',
  titulo: {
    es: 'Reloj: deslizar hacia abajo es «atrás»',
    en: 'Watch: swipe down to go back',
    pt: 'Relógio: deslizar para baixo é «voltar»',
    fr: 'Montre : glisser vers le bas pour revenir',
    zh: '手表：向下滑动即“返回”',
    hi: 'घड़ी: नीचे स्वाइप करना «वापस» है'
  },
  texto: {
    es: 'En cualquier pantalla de la app del reloj, desliza de arriba abajo para volver al robotito. En una llamada en directo, cuelga.',
    en: 'On any screen of the watch app, swipe from top to bottom to go back to the robot. During a live call, it hangs up.',
    pt: 'Em qualquer tela do app do relógio, deslize de cima para baixo para voltar ao robozinho. Numa chamada ao vivo, desliga.',
    fr: 'Sur n’importe quel écran de l’app de la montre, glisse de haut en bas pour revenir au petit robot. Pendant un appel en direct, ça raccroche.',
    zh: '在手表应用的任何界面，从上往下滑动即可回到小机器人。实时通话中则会挂断。',
    hi: 'घड़ी ऐप की किसी भी स्क्रीन पर ऊपर से नीचे स्वाइप करके रोबोट पर वापस जाएँ। लाइव कॉल में यह कॉल काट देता है।'
  }
} satisfies PatchNote
