import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-orbita-puente-sin-cierres',
  fecha: '2026-12-21',
  tipo: 'arreglo',
  titulo: {
    es: 'Al preguntar al Pocket por Bluetooth, Órbita ya no se cierra cuando llega la respuesta.',
    en: 'When you ask Pocket something over Bluetooth, Órbita no longer closes when the answer arrives.',
    pt: 'Ao perguntar ao Pocket por Bluetooth, o Órbita não fecha mais quando a resposta chega.',
    fr: 'Quand vous posez une question au Pocket par Bluetooth, Órbita ne se ferme plus à l’arrivée de la réponse.',
    zh: '通过蓝牙向 Pocket 提问时，收到回答后 Órbita 不再闪退。',
    hi: 'Bluetooth से Pocket से कुछ पूछने पर जवाब आते ही Órbita अब बंद नहीं होता।'
  }
} satisfies PatchNote
