import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-orden-acelerar',
  fecha: '2026-11-30',
  tipo: 'destacado',
  titulo: {
    es: 'Nueva orden «/acelerar»: un agente hace más rápido un programa tuyo con Rust, probando que da las mismas respuestas',
    en: 'New “/acelerar” command: an agent makes a program of yours faster with Rust, proving it gives the same answers',
    pt: 'Nova ordem “/acelerar”: um agente deixa um programa seu mais rápido com Rust, provando que dá as mesmas respostas',
    fr: 'Nouvelle commande « /acelerar » : un agent accélère l’un de vos programmes avec Rust, en prouvant qu’il donne les mêmes résultats',
    zh: '新命令“/acelerar”：智能体用 Rust 加速你的程序，并证明结果完全一致',
    hi: 'नया आदेश “/acelerar”: एजेंट आपके प्रोग्राम को Rust से तेज़ करता है और साबित करता है कि जवाब वही हैं'
  },
  texto: {
    es: 'Escribe «/acelerar» y la orden con la que ejecutas tu programa. El agente mide dónde se va el tiempo, reescribe en Rust solo esas funciones y solo las activa si repiten las mismas respuestas. Te pide el sí antes de instalar nada, trabaja en una rama o copia aparte y te deja un informe con los números reales. También está en Órbita.',
    en: 'Type “/acelerar” and the command you run your program with. The agent measures where the time goes, rewrites only those functions in Rust and switches them on only if they repeat the same answers. It asks your OK before installing anything, works on a branch or a separate copy and leaves a report with the real numbers. It is in Orbita too.',
    pt: 'Escreva “/acelerar” e o comando com que você executa o programa. O agente mede onde o tempo vai, reescreve só essas funções em Rust e só as ativa se repetirem as mesmas respostas. Pede seu OK antes de instalar qualquer coisa, trabalha em um branch ou cópia separada e deixa um relatório com os números reais. Também está no Órbita.',
    fr: 'Écrivez « /acelerar » et la commande qui lance votre programme. L’agent mesure où part le temps, réécrit en Rust seulement ces fonctions et ne les active que si elles redonnent les mêmes résultats. Il demande votre accord avant d’installer quoi que ce soit, travaille sur une branche ou une copie à part et laisse un rapport avec les vrais chiffres. Disponible aussi dans Órbita.',
    zh: '输入“/acelerar”和你运行程序的命令。智能体会测出时间花在哪，只把这些函数用 Rust 重写，并且只有结果完全一致才会启用。安装任何东西前都会先征得你的同意，在单独的分支或副本里工作，并留下带真实数据的报告。Órbita 里也有。',
    hi: '“/acelerar” लिखें और वह कमांड जिससे आप अपना प्रोग्राम चलाते हैं। एजेंट मापता है कि समय कहाँ जाता है, सिर्फ़ उन फ़ंक्शनों को Rust में दोबारा लिखता है और जवाब वही रहने पर ही उन्हें चालू करता है। कुछ भी इंस्टॉल करने से पहले आपकी अनुमति लेता है, अलग ब्रांच या कॉपी में काम करता है और असली आँकड़ों वाली रिपोर्ट छोड़ता है। यह Órbita में भी है।'
  }
} satisfies PatchNote
