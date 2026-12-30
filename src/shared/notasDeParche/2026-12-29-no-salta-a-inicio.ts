import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-29-no-salta-a-inicio',
  fecha: '2026-12-29',
  tipo: 'arreglo',
  titulo: {
    es: 'kywai ya no te saca del chat a Inicio al responder con un hilo abierto o al volver a conectarse',
    en: 'kywai no longer takes you from the chat to Home when it replies with a thread open or when it reconnects',
    pt: 'O kywai não tira mais você do chat para o Início ao responder com um tópico aberto ou ao reconectar',
    fr: 'kywai ne vous renvoie plus du chat à l’Accueil quand il répond avec un fil ouvert ou quand il se reconnecte',
    zh: '在面板中打开话题时收到回复，或重新连接后，kywai 不再把你从聊天带回首页',
    hi: 'थ्रेड खुला होने पर जवाब आने या दोबारा कनेक्ट होने पर kywai अब आपको चैट से होम पर नहीं भेजता'
  }
} satisfies PatchNote
