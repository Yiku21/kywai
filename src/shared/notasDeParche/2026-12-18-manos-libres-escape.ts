import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-18-manos-libres-escape',
  fecha: '2026-12-18',
  tipo: 'mejora',
  titulo: {
    es: 'Manos libres: Escape dos veces lo para',
    en: 'Hands-free: press Escape twice to stop it',
    pt: 'Mãos livres: Escape duas vezes para-o',
    fr: 'Mains libres : Échap deux fois l’arrête',
    zh: '免手动：连按两次 Esc 即可停止',
    hi: 'हैंड्स-फ़्री: Escape दो बार दबाने पर रुकता है'
  },
  texto: {
    es: 'En la app de escritorio (Windows y Mac), pulsa Escape dos veces seguidas en cualquier programa y Manos libres deja lo que esté haciendo. Un Escape solo sigue llegando al programa de delante. También lo paran decir «para» o mover tú el ratón.',
    en: 'In the desktop app (Windows and Mac), press Escape twice in a row in any program and Hands-free drops whatever it is doing. A single Escape still reaches the program in front. Saying «stop» or moving the mouse yourself also stops it.',
    pt: 'Na app de computador (Windows e Mac), carrega em Escape duas vezes seguidas em qualquer programa e o Mãos livres deixa o que estiver a fazer. Um Escape sozinho continua a chegar ao programa da frente. Dizer «para» ou mexer tu no rato também o para.',
    fr: 'Dans l’app de bureau (Windows et Mac), appuyez deux fois de suite sur Échap dans n’importe quel programme et Mains libres arrête ce qu’il fait. Un seul Échap arrive toujours au programme au premier plan. Dire « stop » ou bouger vous-même la souris l’arrête aussi.',
    zh: '在桌面应用（Windows 和 Mac）中，在任何程序里连按两次 Esc，免手动就会停下正在做的事。只按一次 Esc 仍会传给前台程序。说“停”或自己移动鼠标也能让它停下。',
    hi: 'डेस्कटॉप ऐप (Windows और Mac) में किसी भी प्रोग्राम में लगातार दो बार Escape दबाइए और हैंड्स-फ़्री जो कर रहा है उसे छोड़ देता है। एक बार Escape अब भी सामने वाले प्रोग्राम तक पहुँचता है। «रुको» कहने या खुद माउस हिलाने से भी यह रुक जाता है।'
  }
} satisfies PatchNote
