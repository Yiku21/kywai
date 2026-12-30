import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-30-acelerar-con-rust',
  fecha: '2026-11-30',
  tipo: 'destacado',
  titulo: {
    es: 'Nueva habilidad: tus agentes aceleran lo lento de un programa con Rust, y solo lo activan si demuestran que da las mismas respuestas',
    en: 'New skill: your agents speed up the slow parts of a program with Rust, and only switch it on after proving it gives the same answers',
    pt: 'Nova habilidade: seus agentes aceleram o que é lento em um programa com Rust e só ativam depois de provar que dá as mesmas respostas',
    fr: 'Nouvelle compétence : vos agents accélèrent les parties lentes d’un programme avec Rust, et ne l’activent qu’après avoir prouvé qu’il donne les mêmes résultats',
    zh: '新技能：智能体用 Rust 加速程序里最慢的部分，并且只有证明结果完全一致后才会启用',
    hi: 'नया कौशल: आपके एजेंट प्रोग्राम के धीमे हिस्सों को Rust से तेज़ करते हैं, और तभी चालू करते हैं जब साबित हो जाए कि जवाब बिल्कुल वही हैं'
  },
  texto: {
    es: 'Pídele a un agente «acelera mi programa»: mide dónde se va el tiempo, reescribe en Rust solo esas pocas funciones y repite llamadas reales para comprobar que no cambia nada. Pide tu permiso antes de instalar y se deshace con un comando.',
    en: 'Ask an agent to “speed up my program”: it measures where the time goes, rewrites only those few functions in Rust and replays real calls to check nothing changes. It asks your permission before installing and can be undone with one command.',
    pt: 'Peça a um agente “acelere meu programa”: ele mede onde o tempo vai, reescreve só essas poucas funções em Rust e repete chamadas reais para conferir que nada muda. Pede sua permissão antes de instalar e se desfaz com um comando.',
    fr: 'Demandez à un agent « accélère mon programme » : il mesure où part le temps, réécrit en Rust seulement ces quelques fonctions et rejoue des appels réels pour vérifier que rien ne change. Il vous demande la permission avant d’installer et tout s’annule d’une commande.',
    zh: '对智能体说“加速我的程序”：它会先测出时间花在哪，只把那几个函数用 Rust 重写，再重放真实调用来确认结果不变。安装前会先征得你的同意，一条命令即可撤销。',
    hi: 'एजेंट से कहें “मेरा प्रोग्राम तेज़ करो”: वह देखता है कि समय कहाँ जाता है, सिर्फ़ उन कुछ फ़ंक्शनों को Rust में दोबारा लिखता है और असली कॉल दोहराकर जाँचता है कि कुछ नहीं बदला। इंस्टॉल से पहले आपकी अनुमति लेता है और एक कमांड से वापस हो जाता है।'
  }
} satisfies PatchNote
