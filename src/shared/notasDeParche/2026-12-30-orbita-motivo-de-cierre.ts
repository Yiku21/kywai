import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-30-orbita-motivo-de-cierre',
  fecha: '2026-12-30',
  tipo: 'arreglo',
  titulo: {
    es: 'Órbita (Android): la llamada con Nia ya no se cuelga sola si no te despides; si algo falla al hablar con Nia, lo dice en la llamada; y si la app se cierra sola, el motivo queda en Ajustes → Acerca de para copiarlo',
    en: 'Órbita (Android): the call with Nia no longer hangs up by itself unless you say goodbye; if something fails while talking to Nia, the call tells you; and if the app closes by itself, the reason is in Settings → About, ready to copy',
    pt: 'Órbita (Android): a chamada com a Nia já não desliga sozinha se você não se despedir; se algo falhar ao falar com a Nia, a chamada avisa; e se o app fechar sozinho, o motivo fica em Ajustes → Sobre para copiar',
    fr: 'Órbita (Android) : l’appel avec Nia ne raccroche plus tout seul si vous ne dites pas au revoir ; si quelque chose échoue en parlant avec Nia, l’appel vous le dit ; et si l’app se ferme toute seule, la raison est dans Réglages → À propos, prête à copier',
    zh: 'Órbita（Android）：没有说再见时，与 Nia 的通话不再自行挂断；与 Nia 通话出错时，会在通话中说明；如果应用自行关闭，原因会保存在“设置 → 关于”中，可复制',
    hi: 'Órbita (Android): जब तक आप विदा न लें, Nia वाली कॉल अब अपने आप नहीं कटती; Nia से बात करते समय कुछ विफल हो तो कॉल में बताया जाता है; और ऐप अपने आप बंद हो जाए तो कारण सेटिंग्स → परिचय में रहता है, जिसे कॉपी किया जा सकता है'
  }
} satisfies PatchNote
