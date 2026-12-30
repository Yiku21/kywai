import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-no-releer-entre-hilos',
  fecha: '2026-12-29',
  tipo: 'mejora',
  titulo: {
    es: 'Con varios hilos a la vez o al cambiar de agente, ya no se relee todo el proyecto: cada uno sigue donde iba o recibe los archivos que otro ya encontró',
    en: 'With several threads at once or when the agent changes, the whole project is no longer re-read: each one carries on where it was or gets the files another already found',
    pt: 'Com vários tópicos ao mesmo tempo ou ao mudar de agente, o projeto inteiro já não é relido: cada um continua de onde estava ou recebe os arquivos que outro já encontrou',
    fr: 'Avec plusieurs fils en même temps ou en changeant d’agent, tout le projet n’est plus relu : chacun reprend où il en était ou reçoit les fichiers qu’un autre a déjà trouvés',
    zh: '同时进行多个话题或更换智能体时，不再重读整个项目：各自从中断处继续，或直接获得其他智能体已找到的文件',
    hi: 'एक साथ कई थ्रेड चलने पर या एजेंट बदलने पर अब पूरा प्रोजेक्ट दोबारा नहीं पढ़ा जाता: हर एक वहीं से आगे बढ़ता है या दूसरे की पहले से ढूँढी फ़ाइलें पाता है'
  }
} satisfies PatchNote
