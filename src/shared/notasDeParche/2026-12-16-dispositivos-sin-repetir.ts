import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-16-dispositivos-sin-repetir',
  fecha: '2026-12-16',
  tipo: 'arreglo',
  titulo: {
    es: 'Al volver a conectar kywai pocket, un móvil o un equipo, ya no se repite en «Equipos y móviles conectados»: la conexión vieja se quita sola. kywai pocket se identifica por su número de fábrica, que se ve junto al nombre para saber cuál es cuál',
    en: 'Reconnecting kywai pocket, a phone or a computer no longer adds a duplicate to “Connected computers and phones”: the old connection is removed automatically. kywai pocket identifies itself by its factory number, shown next to its name so you know which is which',
    pt: 'Ao reconectar o kywai pocket, um celular ou um computador, ele não aparece mais repetido em «Computadores e celulares conectados»: a conexão antiga é removida sozinha. O kywai pocket se identifica pelo número de fábrica, que aparece ao lado do nome para saber qual é qual',
    fr: 'Reconnecter kywai pocket, un mobile ou un ordinateur ne crée plus de doublon dans « Ordinateurs et mobiles connectés » : l’ancienne connexion est retirée automatiquement. kywai pocket s’identifie par son numéro d’usine, affiché à côté de son nom pour savoir lequel est lequel',
    zh: '重新连接 kywai pocket、手机或电脑时，「已连接的电脑和手机」中不再出现重复项：旧连接会自动移除。kywai pocket 以出厂编号识别，编号显示在名称旁，便于区分',
    hi: 'kywai pocket, फ़ोन या कंप्यूटर को दोबारा जोड़ने पर अब «जुड़े हुए कंप्यूटर और फ़ोन» में वह दोहराया नहीं जाता: पुराना कनेक्शन अपने आप हट जाता है। kywai pocket अपने फ़ैक्टरी नंबर से पहचाना जाता है, जो नाम के पास दिखता है ताकि पता चले कौन-सा कौन है'
  }
} satisfies PatchNote
