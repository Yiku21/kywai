import type { PatchNote } from '../patchNotes'

export default {
  id: '2026-12-03-clientes-nuevos-solo-lo-comprobado',
  fecha: '2026-12-03',
  tipo: 'arreglo',
  titulo: {
    es: 'Clientes nuevos ya no dice que un negocio no tiene Instagram, Facebook o TikTok sin poder comprobarlo. Si su web no deja revisarla, sale «Web sin revisar» en vez de «La web no carga», y el mensaje solo cuenta lo que kywai vio de verdad.',
    en: 'New clients no longer says a business has no Instagram, Facebook or TikTok when it cannot check. If their website blocks the check, it shows «Website not checked» instead of «Website doesn’t load», and the message only mentions what kywai actually saw.',
    pt: 'Novos clientes não diz mais que um negócio não tem Instagram, Facebook ou TikTok sem poder verificar. Se o site não deixa verificar, aparece «Site não verificado» em vez de «O site não carrega», e a mensagem só conta o que o kywai viu de verdade.',
    fr: 'Nouveaux clients ne dit plus qu’une entreprise n’a pas Instagram, Facebook ou TikTok sans pouvoir le vérifier. Si son site bloque la vérification, on voit «Site non vérifié» au lieu de «Le site ne charge pas», et le message ne parle que de ce que kywai a vraiment vu.',
    zh: '“新客户”不再在无法核实时说某个商家没有 Instagram、Facebook 或 TikTok。如果对方网站不允许检查，会显示“网站未核实”而不是“网站打不开”，消息里只写 kywai 真正看到的内容。',
    hi: '«नए ग्राहक» अब जाँच किए बिना यह नहीं कहता कि किसी व्यवसाय का Instagram, Facebook या TikTok नहीं है। अगर उनकी वेबसाइट जाँच रोकती है, तो «वेबसाइट नहीं खुलती» की जगह «वेबसाइट जाँची नहीं गई» दिखता है, और संदेश में सिर्फ़ वही होता है जो kywai ने सच में देखा।'
  }
} satisfies PatchNote
