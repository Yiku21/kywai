import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-21-orbita-reintento-bluetooth',
  fecha: '2026-12-21',
  tipo: 'arreglo',
  titulo: {
    es: 'Si Android agota el tiempo de conexión al Pocket (BT 147), Órbita busca una señal nueva del puente antes de reintentar y conserva la vinculación.',
    en: 'When the Pocket connection times out on Android (BT 147), Órbita waits for a fresh bridge signal before retrying and keeps your pairing.',
    pt: 'Se a conexão com o Pocket expirar no Android (BT 147), o Órbita busca um novo sinal da ponte antes de tentar novamente e mantém o pareamento.',
    fr: 'Si la connexion au Pocket expire sur Android (BT 147), Órbita attend un nouveau signal du relais avant de réessayer et conserve l’appairage.',
    zh: 'Android 连接 Pocket 超时（BT 147）时，Órbita 会先等待新的桥接信号再重试，并保留配对。',
    hi: 'Android पर Pocket से जुड़ने का समय खत्म होने पर (BT 147), Órbita दोबारा कोशिश करने से पहले ब्रिज के नए सिग्नल का इंतज़ार करता है और पेयरिंग बनाए रखता है।'
  }
} satisfies PatchNote
