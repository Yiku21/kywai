import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-11-29-voz-y-render-arreglos',
  fecha: '2026-11-29',
  tipo: 'arreglo',
  titulo: {
    es: 'Probar voces ya no se atasca en la nube, y los vídeos vuelven a montarse en Windows',
    en: 'Trying voices no longer jams in the cloud, and videos build on Windows again',
    pt: 'Testar vozes não trava mais na nuvem, e os vídeos voltam a ser montados no Windows',
    fr: 'Essayer des voix ne bloque plus dans le cloud, et les vidéos se montent de nouveau sous Windows',
    zh: '在云端试听声音不再卡住，Windows 上也能重新合成视频',
    hi: 'क्लाउड में आवाज़ें सुनकर देखना अब अटकता नहीं, और Windows पर वीडियो फिर बन जाते हैं'
  },
  texto: {
    es: 'Las voces se generan de una en una en la nube, así que probar varias seguidas ya no agota la memoria. Carmen (una voz de Siri) solo sale en macOS. Y en Windows el montaje del vídeo ya no falla cuando la carpeta de kywai lleva un espacio en el nombre.',
    en: 'Voices are generated one at a time in the cloud, so trying several in a row no longer runs out of memory. Carmen (a Siri voice) only shows on macOS. And on Windows, building a video no longer fails when kywai’s folder has a space in its name.',
    pt: 'As vozes são geradas uma de cada vez na nuvem, então testar várias seguidas não esgota mais a memória. Carmen (uma voz da Siri) só aparece no macOS. E no Windows a montagem do vídeo não falha mais quando a pasta do kywai tem espaço no nome.',
    fr: 'Les voix sont générées une par une dans le cloud : en essayer plusieurs d’affilée n’épuise plus la mémoire. Carmen (une voix de Siri) n’apparaît que sur macOS. Et sous Windows, le montage d’une vidéo n’échoue plus quand le dossier de kywai contient une espace.',
    zh: '云端现在逐个生成声音，连续试听多个不会再耗尽内存。Carmen（Siri 的声音）只在 macOS 上出现。在 Windows 上，kywai 文件夹名里有空格时，合成视频也不会再失败。',
    hi: 'क्लाउड में आवाज़ें एक-एक करके बनती हैं, इसलिए लगातार कई आज़माने पर मेमोरी खत्म नहीं होती। Carmen (Siri की आवाज़) सिर्फ़ macOS पर दिखती है। और Windows पर kywai के फ़ोल्डर के नाम में स्पेस होने पर भी वीडियो बनना अब फेल नहीं होता।'
  }
} satisfies PatchNote
